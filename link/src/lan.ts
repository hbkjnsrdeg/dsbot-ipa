// The LAN link: a small Server that runs on the computer itself, so a phone on the
// same network reaches it without the relay. It speaks the same control frames as
// link/server (hello, hello.ack, connect.request, connect.incoming, handed to the
// HostLink unchanged), so the host logic — and above all the Noise handshake and the
// pairing check inside it — is the same code the relay path uses. A phone that is not
// paired is rejected by that handshake, never by trusting this listener.
//
// It is off unless the user switches it on, and it only ever binds a loopback or
// private address: the caller picks the address, and a public one is refused here too.
import {
  LINK_PATH,
  PROTOCOL_VERSION,
  createControlFrame,
  decodeControlFrame,
  encodeControlFrame,
  utf8ByteLength,
  type ConnectIncomingPayload,
  type ControlFrame,
  type ControlFrameByteLimits,
  type ControlFrameType,
  type HelloAckPayload,
  type HelloPayload,
} from './frames.ts'
import { isPrivateBind } from './lan-address.ts'

/** The Server keeps drawing first; a quiet link still needs a pulse from this side. */
const PING_MS = 25_000
const MAX_PHONES = 8
const RELAY_CAPABILITY = 'transport.relay'

/** The parts of a WebSocket this module uses, so a bundle carries no ws of its own. */
export interface LanSocketLike {
  readyState: number
  bufferedAmount?: number
  send(data: string): void
  close(code?: number, reason?: string): void
  on(event: 'message' | 'close' | 'error', handler: (...args: any[]) => void): void
}

export interface LanListenerOptions {
  host: string
  port: number
  path: string
  onConnection: (socket: LanSocketLike) => void
}

/** Opens the listening socket; the computer supplies it from its own ws package. */
export type LanServerFactory = (options: LanListenerOptions) => Promise<{ port: number; close: () => Promise<void> }>

export interface LanLinkOptions {
  factory: LanServerFactory
  /** Loopback or a private address; anything else is refused. */
  bind: string
  /** 0 picks a free port. */
  port?: number
  version?: string
  onReadyCount?: (count: number) => void
}

export interface LanLinkAddress { url: string; port: number }

interface Phone {
  socket: LanSocketLike
  deviceId?: string
  identityKey?: string
  connectionId?: string
}

const limits: ControlFrameByteLimits = {}

/** One fake socket: the Server's end of the host's side, fed by this listener. */
class HostSocket implements LanSocketLike {
  readyState = 1
  bufferedAmount = 0
  onopen?: () => void
  onmessage?: (event: { data: unknown }) => void
  onclose?: () => void
  onerror?: () => void
  private closed = false
  private readonly outbound: (text: string) => void
  private readonly onEnded: () => void

  constructor(outbound: (text: string) => void, onEnded: () => void) {
    this.outbound = outbound
    this.onEnded = onEnded
  }

  on(event: 'message' | 'close' | 'error', handler: (...args: any[]) => void): void {
    if (event === 'message') this.onmessage = handler as (value: { data: unknown }) => void
    else if (event === 'close') this.onclose = handler as () => void
    else this.onerror = handler as () => void
  }

  /** The host wrote a control frame; the listener answers or forwards it. */
  send(data: string): void {
    if (this.closed) return
    this.outbound(data)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.readyState = 3
    this.onclose?.()
    this.onEnded()
  }

  /** A frame from the listener, handed to the host. */
  deliver(text: string): void {
    if (this.closed) return
    this.onmessage?.({ data: text })
  }

  open(): void {
    queueMicrotask(() => { if (!this.closed) this.onopen?.() })
  }
}

/**
 * Runs the Server side of one computer on its own network: it accepts phones, asks
 * the host for a tunnel per phone, and shuttles frames between them.
 */
export class LanLink {
  private readonly options: LanLinkOptions
  private listener?: { port: number; close: () => Promise<void> }
  private hostSocket?: HostSocket
  private hostReady = false
  private readonly phones = new Map<string, Phone>()
  private pingTimer?: ReturnType<typeof setInterval>
  private connectionSeq = 0
  private readyCount = 0

  constructor(options: LanLinkOptions) {
    this.options = options
  }

  /** Bind and start answering. Resolves with the address a phone should dial. */
  async start(): Promise<LanLinkAddress> {
    if (this.listener !== undefined) throw new Error('The LAN link is already listening.')
    if (!isPrivateBind(this.options.bind)) throw new Error('The LAN link only binds a loopback or private address.')
    const listener = await this.options.factory({ host: this.options.bind, port: this.options.port ?? 0, path: LINK_PATH, onConnection: socket => this.accept(socket) })
    this.listener = listener
    this.pingTimer = setInterval(() => this.ping(), PING_MS)
    ;(this.pingTimer as { unref?: () => void }).unref?.()
    const host = this.options.bind.includes(':') ? `[${this.options.bind}]` : this.options.bind
    return { url: `ws://${host}:${listener.port}${LINK_PATH}`, port: listener.port }
  }

  /** Close the phone sockets and the listening socket itself. */
  async stop(): Promise<void> {
    if (this.pingTimer !== undefined) clearInterval(this.pingTimer)
    this.pingTimer = undefined
    for (const phone of [...this.phones.values()]) { try { phone.socket.close(1001, 'The LAN link closed') } catch {} }
    this.phones.clear()
    this.hostSocket?.close()
    this.hostSocket = undefined
    this.hostReady = false
    this.setReady(0)
    const listener = this.listener
    this.listener = undefined
    if (listener !== undefined) await listener.close()
  }

  get port(): number | undefined { return this.listener?.port }

  /** The socket HostLink joins this listener with; it is this computer's own end. */
  createHostSocket(): LanSocketLike {
    const socket = new HostSocket(text => this.fromHost(text), () => { if (this.hostSocket === socket) { this.hostSocket = undefined; this.hostReady = false } })
    this.hostSocket = socket
    this.hostReady = false
    socket.open()
    return socket
  }

  // A frame for the host goes in by deliver(), the way it arrives from a socket; a
  // frame for a phone goes out by send(). Both are the same control frame on the wire.
  private send(socket: LanSocketLike, type: ControlFrameType, payload: unknown): void {
    let text: string
    try { text = encodeControlFrame(createControlFrame(type, payload), limits) } catch { return }
    if (socket instanceof HostSocket) { socket.deliver(text); return }
    try { socket.send(text) } catch {}
  }

  private ack(socket: LanSocketLike): void {
    this.send(socket, 'hello.ack', {
      protocol: PROTOCOL_VERSION,
      serverVersion: this.options.version ?? 'ds-bot/lan',
      connectionSessionId: `lan-${this.listener?.port ?? 0}`,
      heartbeatIntervalMs: PING_MS,
      maxControlFrameBytes: LAN_CONTROL_FRAME_BYTES,
      maxRelayFrameBytes: 1024 * 1024,
      capabilities: [RELAY_CAPABILITY],
    } satisfies HelloAckPayload)
  }

  private accept(socket: LanSocketLike): void {
    if (this.phones.size >= MAX_PHONES) { try { socket.close(1013, 'Too many phones') } catch {}; return }
    const phone: Phone = { socket }
    socket.on('message', (raw: unknown) => this.fromPhone(phone, raw))
    socket.on('close', () => this.drop(phone))
    socket.on('error', () => this.drop(phone))
    this.phones.set(`pending-${this.phones.size}-${Date.now()}`, phone)
  }

  private drop(phone: Phone): void {
    for (const [key, entry] of this.phones) if (entry === phone) this.phones.delete(key)
    try { phone.socket.close() } catch {}
    this.setReady(this.readyPhones())
  }

  private readyPhones(): number {
    let count = 0
    for (const phone of this.phones.values()) if (phone.connectionId !== undefined) count += 1
    return count
  }

  private setReady(count: number): void {
    if (count === this.readyCount) return
    this.readyCount = count
    this.options.onReadyCount?.(count)
  }

  private text(raw: unknown): string | undefined {
    if (typeof raw === 'string') return raw
    if (raw instanceof ArrayBuffer) return new TextDecoder().decode(raw)
    if (ArrayBuffer.isView(raw)) return new TextDecoder().decode(raw as ArrayBufferView as Uint8Array)
    return undefined
  }

  private fromPhone(phone: Phone, raw: unknown): void {
    const text = this.text(raw)
    if (text === undefined) return
    let frame: ControlFrame
    try { frame = decodeControlFrame(text, limits) } catch { try { phone.socket.close(1002, 'Bad frame') } catch {}; return }
    const payload = (frame.payload ?? {}) as Record<string, unknown>
    if (frame.type === 'hello') {
      const hello = payload as Partial<HelloPayload>
      if (hello.role !== 'client' || typeof hello.deviceId !== 'string' || typeof hello.identityKey !== 'string') {
        try { phone.socket.close(1008, 'Only phones connect here') } catch {}
        return
      }
      phone.deviceId = hello.deviceId
      phone.identityKey = hello.identityKey
      this.ack(phone.socket)
      return
    }
    if (frame.type === 'ping') { this.send(phone.socket, 'pong', payload); return }
    if (frame.type === 'connect.request') {
      this.connect(phone)
      return
    }
    if (frame.type !== 'secure.handshake' && frame.type !== 'relay' && frame.type !== 'error') return
    const connectionId = typeof payload.connectionId === 'string' ? payload.connectionId : undefined
    if (connectionId === undefined || connectionId !== phone.connectionId) return
    this.toHost(text)
  }

  private connect(phone: Phone): void {
    if (phone.deviceId === undefined || phone.identityKey === undefined) { this.send(phone.socket, 'connect.rejected', { connectionId: 'none', code: 'INVALID_MESSAGE', message: 'Hello first' }); return }
    if (!this.hostReady || this.hostSocket === undefined) {
      this.send(phone.socket, 'connect.rejected', { connectionId: 'none', code: 'HOST_OFFLINE', message: 'The computer is not listening' })
      return
    }
    this.connectionSeq += 1
    const connectionId = `lan-${this.connectionSeq}-${Date.now()}`
    phone.connectionId = connectionId
    for (const [key, entry] of this.phones) if (entry === phone) { this.phones.delete(key); this.phones.set(connectionId, phone); break }
    this.send(this.hostSocket, 'connect.incoming', {
      connectionId,
      clientDeviceId: phone.deviceId,
      clientIdentityKey: phone.identityKey,
    } satisfies ConnectIncomingPayload)
  }

  private toHost(text: string): void { this.hostSocket?.deliver(text) }

  /** The host's own frames: its hello is answered here, the rest goes to its phone. */
  private fromHost(text: string): void {
    let frame: ControlFrame
    try { frame = decodeControlFrame(text, limits) } catch { this.hostSocket?.close(); return }
    const payload = (frame.payload ?? {}) as Record<string, unknown>
    if (frame.type === 'hello') {
      const hello = payload as Partial<HelloPayload>
      if (hello.role !== 'host') { this.hostSocket?.close(); return }
      this.hostReady = true
      if (this.hostSocket !== undefined) this.ack(this.hostSocket)
      return
    }
    if (frame.type === 'ping') { if (this.hostSocket !== undefined) this.send(this.hostSocket, 'pong', payload); return }
    const connectionId = typeof payload.connectionId === 'string' ? payload.connectionId : undefined
    if (connectionId === undefined) return
    const phone = this.phones.get(connectionId)
    if (phone === undefined) return
    if (frame.type === 'connect.rejected' || frame.type === 'error') {
      try { phone.socket.send(text) } catch {}
      this.drop(phone)
      return
    }
    try { phone.socket.send(text) } catch { this.drop(phone) }
    if (frame.type === 'connect.accepted') this.setReady(this.readyPhones())
  }

  private ping(): void {
    if (this.hostSocket !== undefined && this.hostReady) this.send(this.hostSocket, 'ping', {})
    for (const phone of this.phones.values()) if (phone.connectionId !== undefined) this.send(phone.socket, 'ping', {})
  }
}

/** Kept beside the link: the byte budget a control frame must stay under. */
export const LAN_CONTROL_FRAME_BYTES = 64 * 1024
export const lanFrameBytes = (text: string): number => utf8ByteLength(text)
