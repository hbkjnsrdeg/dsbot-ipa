import assert from 'node:assert/strict'
import test from 'node:test'
import { durationText, readableError, roundTripText } from './connection-info.ts'

test('durations read in seconds, minutes and hours', () => {
  assert.equal(durationText(0), '—')
  assert.equal(durationText(42_000), '42s')
  assert.equal(durationText(192_000), '3m 12s')
  assert.equal(durationText(3_840_000), '1h 04m')
})

test('round trips are whole milliseconds, and unknown is a dash', () => {
  assert.equal(roundTripText(87.6), '88 ms')
  assert.equal(roundTripText(null), '—')
  assert.equal(roundTripText(-1), '—')
})

test('a validation failure becomes something to do about it', () => {
  assert.match(readableError('throughSeq must be an integer greater than or equal to -1'), /Update DS Bot on the computer/)
  assert.equal(readableError('This file is no longer available'), 'This file is no longer available')
  assert.equal(readableError(''), '')
})

test('a chat whose end the computer cannot find says so, not blank', () => {
  for (const text of [
    'history/tail-unavailable: The computer could not work out where this chat ends',
    'The computer could not work out where this chat ends',
  ]) {
    const line = readableError(text)
    assert.match(line, /could not find where this chat ends/)
    assert.match(line, /Try again/)
    assert.doesNotMatch(line, /tail-unavailable|work out where/)
  }
})

test('another rejected request keeps the computer own words', () => {
  // Only a page cursor means the computer build is behind; a bare bad request must
  // reach the reader, or the reason for a failure disappears behind advice.
  assert.equal(readableError('gateway/bad-request'), 'gateway/bad-request')
  assert.match(readableError('session/not-found: no such session'), /no longer on the computer/)
})
test('an error inside the app is said plainly, never as a JS message', () => {
  const line = readableError("Cannot read property 'length' of undefined")
  assert.match(line, /internal error/)
  assert.doesNotMatch(line, /Cannot read property/)
  assert.match(readableError('undefined is not an object'), /internal error/)
  // The computer's own words still come through unchanged.
  assert.equal(readableError('gateway/bad-request'), 'gateway/bad-request')
})
