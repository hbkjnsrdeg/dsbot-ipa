import { fileChunks } from '../../../ds-bot/src/shared/file-chunks.js'
import { chunkBytes } from './chunk.ts'
import { acquireTransferHold } from './transfer-hold.ts'

export async function downloadFile(call: (endpoint: string, payload: object) => Promise<unknown>, target: object) {
  const releaseHold = acquireTransferHold()
  try {
    const chunks: Uint8Array<ArrayBuffer>[] = []
    let name = 'file'
    let mime = 'application/octet-stream'
    for await (const part of fileChunks(call, target)) {
      if (chunks.length === 0) {
        name = String(part.name || 'file').replace(/[\\/\u0000-\u001f]/g, '_')
        if (name === '.' || name === '..') name = 'file'
        mime = part.mime || mime
      }
      // Guarded like the native save: `new Uint8Array(undefined)` silently makes an empty
      // chunk, so the download finished with a truncated file and no error at all.
      chunks.push(new Uint8Array(chunkBytes(part)))
    }
    return { uri: URL.createObjectURL(new Blob(chunks, { type: mime })), name, mime }
  } finally {
    releaseHold()
  }
}
