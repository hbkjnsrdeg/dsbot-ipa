import assert from 'node:assert/strict'
import test from 'node:test'
import { usageLine } from './ocgo-usage.ts'

test('the chip line reads like the computer dock', () => {
  const view = {
    available: true,
    rolling: { kind: 'rolling', percent: 2, resetInSec: 60, status: 'ok' },
    weekly: { kind: 'weekly', percent: 67, resetInSec: 60, status: 'ok' },
    monthly: { kind: 'monthly', percent: 33, resetInSec: 60, status: 'ok' },
  }
  assert.equal(usageLine(view), 'GO · 5h 2% · wk 67% · mo 33%')
})

test('nothing to show stays quiet', () => {
  assert.equal(usageLine(null), null)
  assert.equal(usageLine({ available: false }), null)
  assert.equal(usageLine({ available: true, error: 'noconfig', message: 'no cookie' }), null)
  assert.equal(usageLine({ available: true, rolling: { percent: 5 } }), 'GO · 5h 5%')
})
