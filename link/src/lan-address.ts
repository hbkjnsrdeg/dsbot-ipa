// Which addresses the LAN link may listen on, and which one a phone on this network
// can actually dial. Loopback and the three private IPv4 ranges only: a public
// address is never bound, so the listener never faces the internet.
export interface InterfaceAddress { address: string; family?: string | number; internal?: boolean }

const LOOPBACK = /^(127\.|::1$|localhost$)/
const PRIVATE_V4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/

const isV4Family = (family: string | number | undefined): boolean => family === undefined || family === 4 || family === 'IPv4'

/** Whether a listener may bind this address at all. */
export function isPrivateBind(address: string): boolean {
  const host = address.trim()
  if (host === '' || host === '0.0.0.0' || host === '::') return false
  return LOOPBACK.test(host) || PRIVATE_V4.test(host)
}

// Virtual adapters (VMware, Hyper-V, WSL, VPN) hold private addresses too, and a phone
// on the Wi-Fi cannot dial them. The real adapters are preferred by name, then order.
const REAL_ADAPTER = /wi-?fi|wlan|wireless|ethernet|以太网|无线/i
// "vEthernet (WSL)" contains "Ethernet", so the virtual names are dropped first.
const VIRTUAL_ADAPTER = /vEthernet|vmware|hyper-?v|wsl|virtual|vbox|docker|npcap|loopback|tap|tun|zerotier|tailscale/i

/** The one address a phone on this network is most likely to reach. */
export function preferredLanAddress(interfaces: Record<string, InterfaceAddress[] | undefined>): string | undefined {
  const found: { name: string; address: string }[] = []
  for (const [name, list] of Object.entries(interfaces)) {
    if (VIRTUAL_ADAPTER.test(name)) continue
    for (const entry of list ?? []) {
      if (entry.internal === true || !isV4Family(entry.family)) continue
      if (!PRIVATE_V4.test(entry.address)) continue
      if (found.some(candidate => candidate.address === entry.address)) continue
      found.push({ name, address: entry.address })
    }
  }
  found.sort((a, b) => Number(REAL_ADAPTER.test(b.name)) - Number(REAL_ADAPTER.test(a.name)))
  return found[0]?.address
}

/** The private IPv4 addresses this computer has, in interface order. */
export function privateAddresses(interfaces: Record<string, InterfaceAddress[] | undefined>): string[] {
  const found: string[] = []
  for (const list of Object.values(interfaces)) {
    for (const entry of list ?? []) {
      if (entry.internal === true || !isV4Family(entry.family)) continue
      if (!PRIVATE_V4.test(entry.address)) continue
      if (!found.includes(entry.address)) found.push(entry.address)
    }
  }
  return found
}
