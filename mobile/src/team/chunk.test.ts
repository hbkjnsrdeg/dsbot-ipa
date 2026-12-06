import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chunkBytes } from './chunk.ts'

test('a chunk with bytes is handed back as it came', () => {
  const bytes = new Uint8Array([1, 2, 3])
  assert.equal(chunkBytes({ data: bytes }), bytes)
  assert.equal(chunkBytes({ data: bytes }).length, 3)
})

test('a chunk without bytes fails readably instead of throwing a TypeError', () => {
  for (const part of [{}, { data: undefined }, { data: null }, null, undefined, { data: 'not-bytes' }]) {
    assert.throws(() => chunkBytes(part), (error: unknown) => {
      const typed = error as { message?: string; code?: string }
      assert.equal(typed.code, 'file/incomplete')
      assert.match(String(typed.message), /incomplete/)
      assert.doesNotMatch(String(typed.message), /Cannot read propert/)
      return true
    })
  }
})
