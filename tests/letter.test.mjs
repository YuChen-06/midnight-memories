import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gsap } from 'gsap'
import { Navigation } from '../src/app/Navigation.ts'
import demo from '../src/content/demo.ts'
import { controlLetter } from '../src/features/letter/playback.ts'

test('a pending or visible invitation locks navigation and preserves the collection page', () => {
  const navigation = new Navigation({
    groups: demo.groups,
    memories: demo.memories.map(memory => ({ ...memory, groupId: demo.groups[0].id })),
  })
  navigation.toggle(demo.groups[0])
  navigation.turnPage(1)
  const page = navigation.pagePhotos
  assert.equal(navigation.openLetter(), true)
  assert.equal(navigation.openLetter(), false)
  navigation.toggle(demo.groups[1])
  assert.equal(navigation.turnPage(1), false)
  assert.equal(navigation.openPhoto(0), undefined)
  assert.equal(navigation.state, 'letter')
  navigation.back()
  assert.equal(navigation.state, 'group-opening')
  assert.deepEqual(navigation.pagePhotos, page)
  navigation.settle()
  assert.equal(navigation.openLetter(), true)
  navigation.back()
  assert.equal(navigation.state, 'group-active')
})

test('the invitation cannot stack on help or a photo, and reopens on the tree', () => {
  const navigation = new Navigation(demo)
  navigation.help = true
  assert.equal(navigation.openLetter(), false)
  navigation.back()
  navigation.openPhoto(0)
  assert.equal(navigation.openLetter(), false)
  navigation.back()
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal(navigation.openLetter(), true)
    navigation.back()
    assert.equal(navigation.state, 'tree')
  }
})

function openLetter(context, reduced = false) {
  const session = new AbortController()
  const motion = new EventTarget()
  motion.matches = reduced
  const states = []
  const scene = { progress: 0 }
  const timeline = gsap.timeline({ paused: true, onComplete: () => states.push('open') })
    .to(scene, { progress: 1, duration: 4, ease: 'none' })
  context.after(() => {
    session.abort()
    timeline.kill()
  })
  const controls = controlLetter(timeline, motion, session.signal, () => {
    states.push('closed')
    session.abort()
    timeline.kill()
  }, () => states.push('closing'))
  function reduce() {
    motion.matches = true
    motion.dispatchEvent(new Event('change'))
  }
  return { ...controls, timeline, scene, states, reduce }
}

test('closing reverses from the current fold without completing the reveal or restarting it', context => {
  const { timeline, scene, dismiss, reveal, states } = openLetter(context)
  timeline.time(1.5)
  const position = scene.progress
  dismiss()
  dismiss()
  reveal()
  assert.equal(timeline.reversed(), true)
  assert.equal(scene.progress, position)
  assert.deepEqual(states, ['closing'])
  timeline.time(0, false)
  assert.equal(scene.progress, 0)
  assert.deepEqual(states, ['closing', 'closed'])
})

test('skipping the reveal still allows a full reverse and a single cleanup', context => {
  const { timeline, reveal, dismiss, states, reduce } = openLetter(context)
  reveal()
  assert.deepEqual(states, ['open'])
  dismiss()
  assert.equal(timeline.reversed(), true)
  timeline.progress(0)
  reduce()
  assert.deepEqual(states, ['open', 'closing', 'closed'])
})

test('reduced motion settles either direction and immediate dismissal has no reverse delay', context => {
  const first = openLetter(context, true)
  first.dismiss()
  assert.deepEqual(first.states, ['open', 'closed'])
  const second = openLetter(context)
  second.timeline.time(1)
  second.reduce()
  assert.deepEqual(second.states, ['open'])
  second.dismiss()
  assert.deepEqual(second.states, ['open', 'closed'])
  const third = openLetter(context)
  third.timeline.time(2)
  third.dismiss()
  third.reduce()
  assert.deepEqual(third.states, ['closing', 'closed'])
  const last = openLetter(context)
  last.dismiss()
  assert.deepEqual(last.states, ['closed'])
})
