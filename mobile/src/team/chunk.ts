// A download chunk's bytes, checked before anything indexes them. The save runs inside a
// progress callback, where a TypeError used to reach the screen as "cannot read property
// 'length' of undefined"; a chunk without bytes is now one readable failure.
export function chunkBytes(part: unknown): Uint8Array {
  const data = (part as { data?: unknown } | null | undefined)?.data
  // Bytes, not just something with a length: a string or a plain object would reach
  // writeBytes and fail there with a message nobody can act on.
  const bytes = ArrayBuffer.isView(data) && typeof (data as { length?: unknown }).length === 'number'
  if (!bytes) throw Object.assign(new Error('The file arrived incomplete. Try the download again.'), { code: 'file/incomplete' })
  return data as Uint8Array
}
