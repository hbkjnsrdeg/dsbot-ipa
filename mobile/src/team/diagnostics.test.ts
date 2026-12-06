import assert from 'node:assert/strict'
import { test } from 'node:test'
import { argNames, clearFailures, failureCode, failureLine, noteFailure, recentFailures, subscribeFailures } from './diagnostics.ts'

test('a failure keeps its code, its method and the argument names only', () => {
  clearFailures()
  const failure = Object.assign(new Error('throughSeq must be an integer greater than or equal to -1'), { code: 'gateway/bad-request' })
  noteFailure({ method: 'chat', args: argNames({ id: 'b1', draft: 'secret words' }), code: failureCode(failure), message: failureLine(failure) })
  const [entry] = recentFailures()
  assert.equal(entry.method, 'chat')
  assert.equal(entry.args, 'draft, id')
  assert.equal(entry.code, 'gateway/bad-request')
  assert.match(entry.message, /^gateway\/bad-request: throughSeq must be an integer/)
  assert.equal(JSON.stringify(entry).includes('secret words'), false)
})

test('an empty message is not recorded and listeners hear each real one', () => {
  clearFailures()
  let heard = 0
  const off = subscribeFailures(() => { heard += 1 })
  noteFailure({ method: 'link', message: '   ' })
  assert.equal(recentFailures().length, 0)
  noteFailure({ method: 'state', message: 'gateway/bad-request' })
  assert.equal(recentFailures().length, 1)
  assert.equal(heard, 1)
  off()
  clearFailures()
})

test('the list is newest first and bounded', () => {
  clearFailures()
  for (let index = 0; index < 30; index += 1) noteFailure({ method: 'state', message: `failure ${index}` })
  const list = recentFailures()
  assert.equal(list.length, 20)
  assert.equal(list[0].message, 'failure 29')
})

test('a line without a code is the message alone, clipped', () => {
  clearFailures()
  assert.equal(failureLine(new Error('plain')), 'plain')
  assert.equal(failureCode(new Error('plain')), undefined)
  assert.equal(failureLine('x'.repeat(400)).length, 301)
})
