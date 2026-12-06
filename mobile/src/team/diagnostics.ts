// The last few failures the link or the computer answered with, kept so Settings can
// show what actually went wrong. A readable line is useful in the chat; the raw method
// name, argument names and error code are what makes a failure findable afterwards.
export interface FailureRecord {
  at: number
  // The RPC the phone asked for ("chat", "state", "lan-link"…), or "link" for the socket.
  method: string
  // The argument names only: their values may hold a draft or a secret.
  args?: string
  code?: string
  message: string
}

const KEPT = 20
let records: FailureRecord[] = []
const listeners = new Set<() => void>()

const emit = (): void => { for (const listener of [...listeners]) listener() }

// One entry per failure, newest first. Empty messages are dropped: a link that is
// merely reconnecting is not something to keep.
export function noteFailure(record: Omit<FailureRecord, 'at'> & { at?: number }): void {
  const message = String(record.message ?? '').trim()
  if (message === '') return
  const entry: FailureRecord = {
    at: record.at ?? Date.now(),
    method: record.method === '' ? 'link' : record.method,
    ...(record.args === undefined || record.args === '' ? {} : { args: record.args }),
    ...(record.code === undefined || record.code === '' ? {} : { code: record.code }),
    message,
  }
  records = [entry, ...records].slice(0, KEPT)
  emit()
}

export function recentFailures(): FailureRecord[] { return records }

export function clearFailures(): void { records = []; emit() }

export function subscribeFailures(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// The argument names of a request, for the readout: "chat(id, before)", never the values.
export function argNames(args: unknown): string {
  if (args === null || typeof args !== 'object') return ''
  return Object.keys(args as Record<string, unknown>).sort().join(', ')
}

// A failure as one line for the record and the settings list: code first when there is
// one, then the computer's own words, clipped so a stack does not become the message.
export function failureLine(failure: unknown, limit = 300): string {
  const code = typeof (failure as { code?: unknown })?.code === 'string' ? String((failure as { code: string }).code) : ''
  const message = failure instanceof Error ? failure.message : String(failure ?? '')
  const line = [code, message.trim()].filter(part => part !== '').join(': ')
  return line.length > limit ? `${line.slice(0, limit)}…` : line
}

export function failureCode(failure: unknown): string | undefined {
  const code = (failure as { code?: unknown })?.code
  return typeof code === 'string' && code !== '' ? code : undefined
}
