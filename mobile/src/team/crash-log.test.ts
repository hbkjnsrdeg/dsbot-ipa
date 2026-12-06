import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addCrash, clearCrashes, clearSteps, clip, crashRecord, crashReport, noteStep, recentCrashes, recentSteps, replaceCrashes, subscribeCrashes } from './crash-log.ts'

test('a record keeps the message, the stack, the route and the steps before it', () => {
  clearCrashes()
  clearSteps()
  noteStep('open drawer')
  noteStep('tap  +')
  const error = new TypeError("Cannot read property 'length' of undefined")
  const record = crashRecord({ error, route: 'Chat', at: 1700000000000 })
  assert.equal(record.kind, 'uncaught')
  assert.match(record.message, /length/)
  assert.equal(record.route, 'Chat')
  assert.deepEqual(record.trail, ['open drawer', 'tap +'])
  assert.equal(record.at, 1700000000000)
})

test('the list is newest first, bounded, and clears', () => {
  clearCrashes()
  let heard = 0
  const off = subscribeCrashes(() => { heard += 1 })
  for (let index = 0; index < 20; index += 1) addCrash(crashRecord({ error: new Error(`boom ${index}`), at: index }))
  assert.equal(recentCrashes().length, 12)
  assert.equal(recentCrashes()[0].message, 'boom 19')
  assert.equal(heard, 20)
  clearCrashes()
  assert.equal(recentCrashes().length, 0)
  off()
})

test('a stored list with rubbish entries keeps only what can be shown', () => {
  replaceCrashes([{ at: 1, kind: 'uncaught', message: 'kept', trail: [] }, { at: 2 } as never, null as never])
  assert.equal(recentCrashes().length, 1)
  assert.equal(recentCrashes()[0].message, 'kept')
  replaceCrashes(undefined as never)
  assert.equal(recentCrashes().length, 0)
})

test('text is clipped so one long stack cannot fill the file', () => {
  assert.equal(clip('x'.repeat(10), 4), 'xxxx…')
  assert.equal(clip(undefined, 4), '')
})

test('steps are clipped, flattened and capped', () => {
  clearCrashes()
  clearSteps()
  for (let index = 0; index < 30; index += 1) noteStep(`step   ${index}`)
  assert.equal(recentSteps().length, 24)
  assert.equal(recentSteps().at(-1), 'step 29')
  noteStep('   ')
  assert.equal(recentSteps().at(-1), 'step 29')
})

test('the copied report names the screen, the steps and every crash', () => {
  clearCrashes()
  clearSteps()
  noteStep('open chat')
  addCrash(crashRecord({ error: new TypeError("Cannot read property 'length' of undefined"), route: 'Chat' }))
  const report = crashReport('Chat')
  assert.match(report, /DS Bot phone · Chat/)
  assert.match(report, /steps: open chat/)
  assert.match(report, /Cannot read property 'length' of undefined/)
  clearCrashes()
  assert.match(crashReport(), /no crashes recorded/)
})