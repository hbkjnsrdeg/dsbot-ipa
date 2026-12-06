import assert from 'node:assert/strict'
import test from 'node:test'
import { WebSocketServer } from 'ws'
import { HostLink } from '../src/host.ts'
import { LanLink, type LanListenerOptions } from '../src/lan.ts'
import { deviceIdFor, generateKeyPair } from '../src/keys.ts'
import { RelayTransport } from '../src/relay-transport.ts'
import { RpcClient } from '../src/rpc-client.ts'
import { SecureTransport } from '../src/secure-transport.ts'

const factory = async ({ host, port, path, onConnection }: LanListenerOptions) => {
  const server = new WebSocketServer({ host, port })
  server.on('connection', (socket: any, request: any) => {
    const requested = new URL(typeof request?.url === 'string' ? request.url : '/', 'http://local').pathname
    if (requested !== path) { socket.close(1008, 'Not here'); return }
    onConnection(socket)
  })
  await new Promise<void>((resolve, reject) => { server.once('listening', () => resolve()); server.once('error', reject) })
  const bound = server.address() as { port: number }
  return { port: bound.port, close: () => new Promise<void>(resolve => { server.close(() => resolve()) }) }
}

test('a phone on the same network reaches the computer without the relay', async () => {
  const hostKeys = generateKeyPair()
  const hostDeviceId = deviceIdFor(hostKeys.publicKey)
  const lan = new LanLink({ factory, bind: '127.0.0.1', port: 0 })
  const address = await lan.start()
  assert.match(address.url, /^ws:\/\/127\.0\.0\.1:\d+\/v1\/link$/)

  const host = new HostLink({
    url: address.url,
    createSocket: () => lan.createHostSocket(),
    identity: { deviceId: hostDeviceId, ...hostKeys } as any,
    accessToken: 'host-token',
    admits: () => true,
    authorize: () => true,
    handle: async (method: string, params: unknown) => ({ method, params }),
  })
  host.start()
  await host.waitOnline(5_000)

  const phoneKeys = generateKeyPair()
  const phone = { deviceId: deviceIdFor(phoneKeys.publicKey), ...phoneKeys, accessToken: 'phone-token' }
  const relay = new RelayTransport(address.url, {
    deviceId: phone.deviceId,
    identityKey: phoneKeys.publicKey,
    accessToken: phone.accessToken,
    targetDeviceId: hostDeviceId,
  })
  const secure = new SecureTransport(relay, phone as any, { deviceId: hostDeviceId, identityKey: hostKeys.publicKey }, { hello: { name: 'phone' } })
  const client = new RpcClient(secure)
  await client.connect()
  const answer = await client.rpc('ping', { hello: 'lan' })
  assert.deepEqual(answer, { method: 'ping', params: { hello: 'lan' } })
  void client.close()
  await host.stop()
  await lan.stop()
})

test('the LAN link refuses a public address and can be closed', async () => {
  const lan = new LanLink({ factory, bind: '8.8.8.8', port: 0 })
  await assert.rejects(() => lan.start(), /private address/)
  const loopback = new LanLink({ factory, bind: '127.0.0.1', port: 0 })
  const address = await loopback.start()
  assert.ok(address.port > 0)
  await loopback.stop()
  assert.equal(loopback.port, undefined)
})
