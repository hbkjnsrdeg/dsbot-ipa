// What the phone remembers about a failure that took the interface down. A release build
// has no red box, so without this a crash leaves nothing behind but a closed app: the
// message, the stack and the last few actions are what makes it findable afterwards.
// Nothing here holds a message body, a draft or an attachment: only shapes.
export interface CrashRecord {
  at: number
  // 'uncaught' (an exception nothing caught), 'render' (a screen's error boundary) or 'fatal'.
  kind: string
  message: string
  stack?: string
  // The screen on top when it happened, as a route name.
  route?: string
  // The last steps the reader took, oldest first.
  trail: string[]
}

const KEPT = 12
const MESSAGE_MAX = 400
const STACK_MAX = 4000
const TRAIL_MAX = 24
export const STEP_MAX = 80

let records: CrashRecord[] = []
let trail: string[] = []
const listeners = new Set<() => void>()

const emit = (): void => { for (const listener of [...listeners]) listener() }

export function clip(text: unknown, max: number): string {
  const value = String(text ?? '')
  return value.length > max ? value.slice(0, max) + '…' : value
}

// One recorded step: what was tapped or opened, never what was typed.
export function noteStep(label: string): void {
  const line = clip(label, STEP_MAX).replace(/\s+/g, ' ').trim()
  if (line === '') return
  trail = [...trail, line].slice(-TRAIL_MAX)
}

export function recentSteps(): string[] { return trail }

// Used by the tests and by "Forget the crashes": the step trail belongs to the records.
export function clearSteps(): void { trail = [] }

export function crashRecord(input: { kind?: string; error: unknown; route?: string; at?: number }): CrashRecord {
  const source = input.error
  const message = source instanceof Error ? source.message : String(source ?? '')
  const stack = source instanceof Error && typeof source.stack === 'string' ? source.stack : undefined
  return {
    at: input.at ?? Date.now(),
    kind: input.kind ?? 'uncaught',
    message: clip(message === '' ? 'Unknown error' : message, MESSAGE_MAX),
    ...(stack === undefined ? {} : { stack: clip(stack, STACK_MAX) }),
    ...(input.route === undefined || input.route === '' ? {} : { route: clip(input.route, 80) }),
    trail: [...trail],
  }
}

// Newest first, bounded: a session that keeps failing stops at the cap instead of
// growing a file without end.
export function addCrash(record: CrashRecord): CrashRecord[] {
  records = [record, ...records].slice(0, KEPT)
  emit()
  return records
}

export function recentCrashes(): CrashRecord[] { return records }

export function replaceCrashes(next: CrashRecord[]): void {
  records = Array.isArray(next) ? next.filter(entry => typeof entry?.message === 'string').slice(0, KEPT) : []
  emit()
}

export function clearCrashes(): void { records = []; emit() }

export function subscribeCrashes(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// The report a reader can copy out of Settings: what failed, where, and the steps before
// it. Steps and messages only: no message text, no file names.
export function crashReport(route?: string): string {
  const head = [`DS Bot phone${route === undefined ? '' : ` · ${route}`}`, `steps: ${trail.join(' > ') || '(none)'}`]
  const body = records.map(entry => [
    `--- ${new Date(entry.at).toISOString()} ${entry.kind}${entry.route === undefined ? '' : ` @ ${entry.route}`}`,
    entry.message,
    ...(entry.stack === undefined ? [] : [entry.stack]),
  ].join('\n'))
  return [...head, ...(body.length === 0 ? ['no crashes recorded'] : body)].join('\n\n')
}
