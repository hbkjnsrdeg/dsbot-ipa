import assert from 'node:assert/strict'
import test from 'node:test'
import { applyMention, mentionPool, mentionQuery, mentionRows } from './mention.ts'

const bots = [
  { id: 'chief', name: 'Chief', role: 'Lead' },
  { id: 'coder', name: 'Coder' },
  { id: 'tester', name: 'Tester' },
]

test('a group offers its members and everyone', () => {
  const room = { id: 'room', name: 'Team', members: ['chief', 'coder'] }
  const rows = mentionRows({ bots, room }, '', 'Everyone')
  assert.deepEqual(rows.map(row => row.name), ['Chief', 'Coder', 'Everyone'])
  assert.equal(rows[0].text, '@Chief ')
  assert.equal(rows[2].text, '@Everyone ')
  assert.equal(rows[2].everyone, true)
})

test('a Bot chat offers the other Bots, never itself or everyone', () => {
  const rows = mentionRows({ bots, selfId: 'coder' }, '', 'Everyone')
  assert.deepEqual(rows.map(row => row.name), ['Chief', 'Tester'])
})

test('the typed word filters, and the everyone word is read in either language', () => {
  const room = { id: 'room', name: 'Team', members: ['chief', 'coder'] }
  assert.deepEqual(mentionRows({ bots, room }, 'co', 'Everyone').map(row => row.name), ['Coder'])
  assert.deepEqual(mentionRows({ bots, room }, '所有', '所有人').map(row => row.name), ['所有人'])
  assert.deepEqual(mentionRows({ bots, room }, 'zzz', 'Everyone'), [])
})

test('only a "@word" at the end of the draft opens the picker', () => {
  assert.deepEqual(mentionQuery('hi @Al'), { query: 'Al', start: 3 })
  assert.deepEqual(mentionQuery('@'), { query: '', start: 0 })
  assert.equal(mentionQuery('a@b'), null)
  assert.equal(mentionQuery('hi @Al there'), null)
  assert.equal(mentionQuery(''), null)
})

test('a pick replaces the typed word and leaves a trailing space', () => {
  assert.equal(applyMention('hi @Al', '@Alice '), 'hi @Alice ')
  assert.equal(applyMention('hi @', '@Alice '), 'hi @Alice ')
  assert.equal(applyMention('hi ', '@Alice '), 'hi @Alice ')
})
test('a half-read roster cannot throw in the composer', () => {
  // The team arrives empty or not at all while reconnecting, and a Bot can be listed
  // before its name: the picker shows what it can instead of failing at `.length`.
  assert.deepEqual(mentionRows({ bots: undefined as never }, '@', 'Everyone'), [])
  assert.deepEqual(mentionRows({ bots: null as never }, '', 'Everyone'), [])
  assert.deepEqual(mentionRows({ bots: [], room: { id: 'r', name: 'R' } as never }, '', 'Everyone'), [])
  const rows = mentionRows({ bots: [{ id: 'x' } as never, { id: 'y', name: 'Y' }] }, '', 'Everyone')
  assert.deepEqual(rows.map(row => row.name), ['', 'Y'])
  assert.deepEqual(mentionPool({ bots: [undefined as never, { id: 'y', name: 'Y' }] }), [{ id: 'y', name: 'Y' }])
})
