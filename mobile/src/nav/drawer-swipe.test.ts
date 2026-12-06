import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('drawer swipe is a non-overlay ancestor, follows the finger, and only opens for deliberate right swipes on Chat', () => {
  const source = readFileSync(new URL('./Drawer.tsx', import.meta.url), 'utf8')
  assert.match(source, /enabled\(!shown && edgeEnabled\)/)
  // The edge gesture must move the panel during the drag; without it the screen shows no
  // response until the finger lifts, which reads as a drawer that never opens.
  assert.match(source, /onUpdate\(e => \{ x\.value = Math\.min\(0, Math\.max\(-width, -width \+ e\.translationX\)\) \}\)/)
  assert.match(source, /activeOffsetX\(\[-8, 12\]\)/)
  // A right swipe may begin with a little leftward drift; failing on it made the pull dead.
  assert.doesNotMatch(source, /failOffsetX/)
  assert.match(source, /failOffsetY\(\[-40, 40\]\)/)
  // A right swipe opens the drawer from anywhere on the root chat, the way the AIHUB client
  // behaves; a start position gate was what made it feel dead.
  assert.doesNotMatch(source, /absoluteX/)
  assert.match(source, /e\.numberOfTouches !== 1/)
  assert.match(source, /manager\.fail\(\)/)
  // A released drag that misses the threshold springs back instead of leaving the panel open.
  assert.match(source, /e\.translationX >= Math\.min\(40, width \* 0\.3\) \|\| e\.velocityX > 350/)
  assert.match(source, /runOnJS\(snapTo\)\(passed \? 0 : -width\)/)
  assert.match(source, /<GestureDetector gesture=\{edgePan\}>\s*<View[^>]*>\{children\}<\/View>/)
  assert.doesNotMatch(source, /styles\.edge/)
  const shell = readFileSync(new URL('./ShellB.tsx', import.meta.url), 'utf8')
  assert.match(shell, /edgeEnabled=\{top === 'Chat'\}/)
})

test('message scrollers keep native scroll priority without activating on touch-down', () => {
  for (const file of ['markdown.tsx', 'view.tsx']) {
    const source = readFileSync(new URL(`../screens/chat/${file}`, import.meta.url), 'utf8')
    assert.match(source, /<GHScrollView\s+horizontal\s+disallowInterruption/)
    assert.doesNotMatch(source, /shouldActivateOnStart/)
  }
})
