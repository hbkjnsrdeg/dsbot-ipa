// A transfer's one line: what is being saved, how far it got, and how fast — the
// fields AIHUB's own download row shows (its locale table keys it under
// `chat.*`/transfer with a percent and a rate). Pure, so it is testable off-device.
export interface DownloadProgress { received: number; total?: number; bytesPerSecond: number }

const KB = 1024
const MB = KB * 1024

export function sizeText(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes >= MB) return `${(bytes / MB).toFixed(bytes >= 10 * MB ? 0 : 1)} MB`
  if (bytes >= KB) return `${(bytes / KB).toFixed(0)} KB`
  return `${Math.round(bytes)} B`
}

/** 0–100 while the total is known, otherwise undefined (an unknown-size stream). */
export function percentOf(progress: DownloadProgress): number | undefined {
  const total = progress.total
  if (typeof total !== 'number' || !Number.isFinite(total) || total <= 0) return undefined
  return Math.max(0, Math.min(100, Math.round((progress.received / total) * 100)))
}

/** The row's text: "report.pdf · 42% · 1.2 MB/s", or without a percent when unknown. */
export function downloadLabel(name: string, progress: DownloadProgress): string {
  const percent = percentOf(progress)
  const parts = [name || 'File']
  parts.push(percent === undefined ? sizeText(progress.received) : `${percent}%`)
  const rate = progress.bytesPerSecond
  if (Number.isFinite(rate) && rate > 0) parts.push(`${sizeText(rate)}/s`)
  return parts.join(' · ')
}
