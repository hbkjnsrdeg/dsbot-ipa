// The OpenCode Go usage the computer's own dock shows (the dsh-ocgo-usage plugin),
// read over the link: the same three windows and percentages, and nothing else — the
// cookie stays on the computer.
export interface OcgoWindow { kind?: string; percent?: number; resetInSec?: number; status?: string }
export interface OcgoUsage {
  available?: boolean
  updatedAt?: number
  rolling?: OcgoWindow
  weekly?: OcgoWindow
  monthly?: OcgoWindow
  error?: string
  message?: string
}

const WINDOWS: [string, keyof OcgoUsage][] = [['5h', 'rolling'], ['wk', 'weekly'], ['mo', 'monthly']]

// One line, like the computer's dock: "GO · 5h 2% · wk 67% · mo 33%". Null when the
// computer has no such plugin, it failed, or it has no window to show.
export function usageLine(view: OcgoUsage | null | undefined): string | null {
  if (view === null || view === undefined || view.available === false) return null
  const parts: string[] = []
  for (const [label, key] of WINDOWS) {
    const window = view[key] as OcgoWindow | undefined
    const percent = window?.percent
    if (typeof percent !== 'number' || !Number.isFinite(percent)) continue
    parts.push(`${label} ${Math.round(percent)}%`)
  }
  if (parts.length === 0) return null
  return ['GO', ...parts].join(' · ')
}
