// The connection readout's numbers: how long the link has been up, and how the raw
// failures of the link and the computer's own API read to a person. AIHUB shows the
// same three things in its device panel (channel, round trip, "N minutes ago").
export function durationText(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  const seconds = Math.floor(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${String(minutes % 60).padStart(2, '0')}m`
}

export function roundTripText(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '—'
  return `${Math.round(ms)} ms`
}

// Only the page-cursor validation names an internal field the user cannot act on, and
// only that one means the computer's own build is behind: a phone cannot say what its
// host needs. Every other failure keeps the computer's words (with its code), because a
// readable line that hides the reason costs more than an English one that shows it.
export function readableError(message: unknown): string {
  const text = String(message ?? '').trim()
  if (text === '') return ''
  if (/throughSeq must be an integer/i.test(text)) return 'The computer could not read this chat. Update DS Bot on the computer, then try again.'
  if (/beforeSeq must be an integer/i.test(text)) return 'The computer could not read this chat. Update DS Bot on the computer, then try again.'
  if (/HOST_OFFLINE|not listening/i.test(text)) return 'The computer is not answering on this network yet.'
  if (/SESSION_QUERY_SESSION_NOT_FOUND|session\/not-found/i.test(text)) return 'This chat is no longer on the computer.'
  if (/link\/offline|not connected/i.test(text)) return 'Not connected to the computer.'
  // The computer could not work out where the chat ends, so it read nothing at all: an
  // empty screen is the one thing a user cannot act on.
  if (/history\/tail-unavailable|could not work out where this chat ends/i.test(text)) {
    return 'The computer could not find where this chat ends, so nothing could be shown. Try again.'
  }
  // A failure inside the app itself (not the computer's answer): say so plainly, and keep
  // the original line in Settings → Connection & diagnostics where it can be acted on.
  if (/cannot read propert|is not a function|undefined is not an object|of undefined|of null/i.test(text)) {
    return 'The app hit an internal error on this screen. Settings → Connection & diagnostics has the details.'
  }
  return text
}
