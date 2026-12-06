// DSH's session page API requires `throughSeq`: an omitted field is rejected with
// "throughSeq must be an integer greater than or equal to -1", and -1 reads nothing. A
// caller that wants the newest page therefore asks for this Session's tail: the live
// Session's cursor when it is loaded, otherwise the sequence its part record kept.
export async function tailThroughSeq(ctx, sessionId, readSeq) {
  const live = ctx?.sessions?.get?.(sessionId) ?? ctx?.agents?.get?.(sessionId)?.session
  const seq = live?.seq
  if (typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0) return seq - 1
  const stored = typeof readSeq === 'function' ? await readSeq(sessionId).catch(() => undefined) : undefined
  return typeof stored === 'number' && Number.isSafeInteger(stored) && stored >= 0 ? stored - 1 : -1
}
