import assert from 'node:assert/strict'
import test from 'node:test'
import { linkCandidates, privateWsUrl, validWsUrl } from './candidates.ts'

const relay = 'wss://relay.dsbot.app/v1/link'

test('the relay alone is the default: the LAN path stays off until it is switched on', () => {
  assert.deepEqual(linkCandidates({ server: relay, lanServers: ['ws://192.168.1.9:8787/v1/link'] }), [{ url: relay, kind: 'relay' }])
})

test('switched on, the LAN addresses come first and the relay is the fallback', () => {
  const list = linkCandidates({ server: relay, lanEnabled: true, lanServers: ['ws://192.168.1.9:8787/v1/link', 'ws://10.0.0.4:8787/v1/link'] })
  assert.deepEqual(list.map(target => target.kind), ['lan', 'lan', 'relay'])
  assert.equal(list[2].url, relay)
})

test('only private and loopback hosts are dialled as LAN', () => {
  assert.equal(privateWsUrl('ws://192.168.0.2:8787/v1/link'), true)
  assert.equal(privateWsUrl('ws://172.16.3.4:8787/v1/link'), true)
  assert.equal(privateWsUrl('ws://127.0.0.1:8787/v1/link'), true)
  assert.equal(privateWsUrl('ws://localhost:8787/v1/link'), true)
  assert.equal(privateWsUrl('ws://172.32.3.4:8787/v1/link'), false)
  assert.equal(privateWsUrl('ws://example.com/v1/link'), false)
  assert.equal(privateWsUrl('http://192.168.0.2:8787/v1/link'), false)
})

test('bad and repeated addresses drop out, and a broken relay leaves nothing to try', () => {
  const list = linkCandidates({ server: relay, lanEnabled: true, lanServers: ['ws://192.168.1.9:8787/v1/link', 'ws://192.168.1.9:8787/v1/link', 'not a url', 'ws://8.8.8.8:8787/v1/link'] })
  assert.deepEqual(list.map(target => target.url), ['ws://192.168.1.9:8787/v1/link', relay])
  assert.deepEqual(linkCandidates({ server: 'nonsense' }), [])
})

test('a WebSocket address needs ws:// or wss:// and a host', () => {
  assert.equal(validWsUrl(relay), true)
  assert.equal(validWsUrl('wss://'), false)
  assert.equal(validWsUrl(''), false)
})
