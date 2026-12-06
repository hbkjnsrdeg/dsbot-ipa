// DSH's session page API rejects a request that carries no `throughSeq`
// ("throughSeq must be an integer greater than or equal to -1"), and -1 means "no
// events". Two call sites used to spread the field away whenever the tail was unknown,
// which cost the phone its whole chat screen. These read the sources, so they run
// without the harness.
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOST = join(dirname(dirname(fileURLToPath(import.meta.url))), 'src', 'host')

function sources() {
  const found = []
  const walk = dir => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      if (statSync(full).isDirectory()) walk(full)
      else if (entry.endsWith('.js')) found.push([entry, readFileSync(full, 'utf8')])
    }
  }
  walk(HOST)
  return found
}

// A mention in a comment is not a call.
const withoutComments = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1')

// Every complete `sessionController.page(...)` argument text, with the line it starts on.
function pageCalls(text) {
  const calls = []
  for (let at = text.indexOf('sessionController.page('); at !== -1; at = text.indexOf('sessionController.page(', at + 1)) {
    let depth = 0
    let end = at
    for (let index = at + 'sessionController.page('.length - 1; index < text.length; index += 1) {
      const ch = text[index]
      if (ch === '(' || ch === '{' || ch === '[') depth += 1
      else if (ch === ')' || ch === '}' || ch === ']') { depth -= 1; if (depth === 0) { end = index; break } }
    }
    calls.push({ line: text.slice(0, at).split('\n').length, text: text.slice(at, end + 1) })
  }
  return calls
}

test('every session page call names throughSeq', () => {
  const offenders = []
  for (const [name, text] of sources()) {
    for (const call of pageCalls(withoutComments(text))) {
      if (!call.text.includes('throughSeq')) offenders.push(name + ':' + call.line)
    }
  }
  assert.deepEqual(offenders, [])
})

test('the room delta page looks its tail up instead of depending on an agent cursor', () => {
  const text = readFileSync(join(HOST, 'mobile.js'), 'utf8')
  assert.match(text, /throughSeq: agent \? currentSeq : \(await throughSeqOf\(part\.sessionId\)\) \?\? -1/)
  assert.doesNotMatch(text, /\.\.\.\(agent \? \{ throughSeq: currentSeq \} : \{\}\)/)
})
