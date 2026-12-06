// Where the phone may reach one computer, in the order it tries them: a LAN address
// first (same Wi-Fi, no internet), the relay last — the order AIHUB's pairTargets()
// assembles, where the local candidates come first and the relay is the fallback.
export interface LinkTarget { url: string; kind: 'lan' | 'relay' }
export interface SavedTargets { server: string; lanServers?: string[]; lanEnabled?: boolean }

const PRIVATE_HOST = /^(127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|localhost|\[[0-9a-f:]+\])$/i

// A WebSocket address the phone may dial: ws:// or wss://, with a host.
export function validWsUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') && parsed.hostname !== ''
  } catch {
    return false
  }
}

// A LAN address may only name a loopback or private-network host: the phone never
// dials a public address over the "LAN" path, which keeps what it can reach bounded.
export function privateWsUrl(url: string): boolean {
  if (!validWsUrl(url)) return false
  try {
    return PRIVATE_HOST.test(new URL(url).hostname)
  } catch {
    return false
  }
}

// One list, no repeats: the LAN addresses in the order they were given, then the relay.
export function linkCandidates(targets: SavedTargets): LinkTarget[] {
  const seen = new Set<string>()
  const list: LinkTarget[] = []
  const add = (url: string, kind: LinkTarget['kind']) => {
    if (seen.has(url)) return
    seen.add(url)
    list.push({ url, kind })
  }
  if (targets.lanEnabled === true) {
    for (const url of targets.lanServers ?? []) {
      const trimmed = url.trim()
      if (privateWsUrl(trimmed)) add(trimmed, 'lan')
    }
  }
  if (validWsUrl(targets.server)) add(targets.server, 'relay')
  return list
}

// The address the live link came up on, and since when, for the settings readout.
let active: LinkTarget | null = null
let since = 0
export const setActiveTarget = (target: LinkTarget | null): void => {
  if (target !== null && active !== null && target.url === active.url) return
  active = target
  since = target === null ? 0 : Date.now()
}
export const activeTarget = (): LinkTarget | null => active
export const activeSince = (): number => since
