import assert from 'node:assert/strict'
import test from 'node:test'
import { downloadLabel, percentOf, sizeText } from './download-progress.ts'

test('the percentage needs a known total', () => {
  assert.equal(percentOf({ received: 512, total: 1024, bytesPerSecond: 0 }), 50)
  assert.equal(percentOf({ received: 2048, total: 1024, bytesPerSecond: 0 }), 100)
  assert.equal(percentOf({ received: 512, bytesPerSecond: 0 }), undefined)
  assert.equal(percentOf({ received: 512, total: 0, bytesPerSecond: 0 }), undefined)
})

test('sizes read in KB and MB', () => {
  assert.equal(sizeText(512), '512 B')
  assert.equal(sizeText(2048), '2 KB')
  assert.equal(sizeText(3 * 1024 * 1024), '3.0 MB')
})

test('the row names the file, the progress and the speed', () => {
  assert.equal(downloadLabel('report.pdf', { received: 430, total: 1024, bytesPerSecond: 1.2 * 1024 * 1024 }), 'report.pdf · 42% · 1.2 MB/s')
  assert.equal(downloadLabel('', { received: 2048, bytesPerSecond: 0 }), 'File · 2 KB')
})
