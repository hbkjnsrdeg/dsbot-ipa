import { Directory, File, FileMode, Paths } from 'expo-file-system'
import { fileChunks } from '../../../ds-bot/src/shared/file-chunks.js'
import { acquireTransferHold } from './transfer-hold.ts'
import { chunkBytes } from './chunk.ts'
import type { DownloadProgress } from './download-progress.ts'

// Saving a file: the host sends it in bounded chunks, each written before the next is
// asked for, so a long file reports its progress as it lands and can be cancelled
// between chunks (the partial folder is removed).
export async function downloadFile(call: (endpoint: string, payload: object) => Promise<unknown>, target: object, options: {
  onProgress?: (progress: DownloadProgress) => void
  signal?: AbortSignal
} = {}) {
  const dir = new Directory(Paths.cache, 'downloads', `${Date.now()}-${Math.random().toString(36).slice(2)}`)
  dir.create({ intermediates: true })
  const releaseHold = acquireTransferHold()
  const started = Date.now()
  let received = 0
  let file: File | undefined
  let handle: ReturnType<File['open']> | undefined
  let saved: { uri: string; name: string; mime: string } | undefined
  try {
    for await (const part of fileChunks(call, target)) {
      options.signal?.throwIfAborted()
      if (file === undefined) {
        const name = String(part.name || 'file').replace(/[\\/\u0000-\u001f]/g, '_')
        file = new File(dir, name === '.' || name === '..' ? 'file' : name)
        file.create()
        handle = file.open(FileMode.Truncate)
        saved = { uri: file.uri, name: file.name, mime: part.mime || 'application/octet-stream' }
      }
      // Checked first: a chunk without bytes used to throw at `data.length`, inside a
      // progress callback, which is how a save took the whole screen down.
      const data = chunkBytes(part)
      await handle!.writeBytes(data)
      received += data.length
      const total = typeof part.size === 'number' && Number.isFinite(part.size) && part.size > 0 ? part.size : undefined
      const seconds = Math.max(0.001, (Date.now() - started) / 1000)
      options.onProgress?.({ received, ...(total === undefined ? {} : { total }), bytesPerSecond: received / seconds })
    }
    return saved!
  } catch (error) {
    handle?.close()
    handle = undefined
    try { dir.delete() } catch {}
    throw error
  } finally {
    handle?.close()
    releaseHold()
  }
}
