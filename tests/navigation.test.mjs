import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Navigation } from '../src/app/Navigation.ts'
import { Mesh, PerspectiveCamera, Vector3 } from 'three'
import { createCollection } from '../src/scene/gallery/collection.ts'
import demo from '../src/content/demo.ts'

const [snow, getaways, together] = demo.groups

test('open, toggle the active group and return to the tree', () => {
  const nav = new Navigation(demo)
  assert.equal(nav.state, 'tree')
  nav.toggle(snow)
  assert.equal(nav.state, 'group-opening')
  nav.settle()
  assert.equal(nav.state, 'group-active')
  assert.ok(nav.photos.every(memory => memory.groupId === snow.id))
  nav.toggle(snow)
  assert.equal(nav.state, 'group-closing')
  nav.settle()
  assert.equal(nav.state, 'tree')
  assert.ok(nav.photos.every(memory => memory.featured))
})

test('switch, interrupt, reverse and close before completion', () => {
  const nav = new Navigation(demo)
  nav.toggle(snow)
  nav.settle()
  nav.toggle(getaways)
  assert.equal(nav.group, getaways)
  for (const target of [together, together, snow, getaways, snow]) nav.toggle(target)
  assert.equal(nav.group, snow)
  assert.equal(nav.state, 'group-opening')
  nav.back()
  nav.back()
  assert.equal(nav.state, 'group-closing')
  nav.settle()
  assert.equal(nav.state, 'tree')
})

test('Escape closes only the top layer and restores the collection page', () => {
  const nav = new Navigation({
    groups: [snow],
    memories: demo.memories.map(memory => ({ ...memory, groupId: snow.id })),
  })
  nav.toggle(snow)
  assert.equal(nav.turnPage(-1), false)
  for (let page = 1; page < 5; page++) assert.equal(nav.turnPage(1), true)
  assert.equal(nav.turnPage(1), false)
  nav.settle()
  const page = nav.pagePhotos
  assert.equal(nav.openPhoto(40), page[0])
  assert.equal(nav.state, 'memory-detail')
  assert.equal(nav.openPhoto(50), nav.photos[0])
  nav.back()
  assert.equal(nav.state, 'group-active')
  assert.deepEqual(nav.pagePhotos, nav.photos.slice(0, nav.pageSize))
  nav.back()
  nav.settle()
  assert.equal(nav.state, 'tree')
})

test('detail from tree, help during opening and Escape never replace the underlying state', () => {
  const nav = new Navigation(demo)
  assert.equal(nav.openPhoto(-1), nav.photos.at(-1))
  nav.back()
  assert.equal(nav.state, 'tree')
  nav.toggle(snow)
  nav.help = true
  nav.back()
  assert.equal(nav.state, 'group-opening')
  nav.settle()
  assert.equal(nav.group, snow)
})

test('GSAP interruptions preserve card transforms and only mount the final requested page', () => {
  const camera = new PerspectiveCamera(36, 1.6)
  camera.position.z = 15
  const marker = new Mesh()
  marker.position.set(1, 2, 0)
  marker.userData.group = snow
  const other = new Mesh()
  other.userData.group = getaways
  const mounted = []
  const ornaments = {
    photo(memory) {
      mounted.push(memory)
      const frame = new Mesh()
      frame.userData.memory = memory
      return frame
    },
    release() {},
  }
  const gallery = createCollection(camera, ornaments, { value: 0 }, new Vector3())
  const completed = []
  const first = demo.memories.slice(0, 10)
  const second = demo.memories.slice(10, 20)
  const last = demo.memories.slice(20, 30)
  gallery.show(marker, first, false, () => completed.push('first'))
  gallery.transition.progress(.52)
  const card = gallery.cards[3]
  const position = card.position.clone()
  gallery.show(other, second, false, () => completed.push('other'))
  assert.deepEqual(card.position, position)
  gallery.transition.time(.1)
  assert.ok(card.scale.x > 0)
  gallery.show(marker, first, false, () => completed.push('reverse'))
  gallery.transition.progress(1)
  assert.equal(gallery.cards[3], card)
  gallery.show(marker, second, false, () => completed.push('second'))
  gallery.transition.time(.2)
  gallery.show(marker, last, false, () => completed.push('last'))
  gallery.transition.progress(1)
  assert.deepEqual(mounted, [...first, ...last])
  assert.equal(gallery.cards.length, 10)
  assert.ok(gallery.cards.every(frame => frame.scale.x > 0))
  gallery.show(undefined, [], true, () => completed.push('tree'))
  assert.equal(gallery.transition, undefined)
  assert.equal(gallery.cards.length, 0)
  assert.deepEqual(completed, ['reverse', 'last', 'tree'])
  gallery.dispose()
})
test('a short final page loads only on demand and going back restores the first page', () => {
  const memories = demo.memories.slice(0, 11).map(memory => ({ ...memory, groupId: snow.id }))
  const nav = new Navigation({ groups: [snow], memories })
  nav.toggle(snow)
  const first = nav.pagePhotos
  assert.deepEqual(first, memories.slice(0, 10))
  assert.equal(nav.turnPage(1), true)
  assert.deepEqual(nav.pagePhotos, memories.slice(10))
  assert.equal(nav.turnPage(1), false)
  assert.equal(nav.turnPage(-1), true)
  assert.deepEqual(nav.pagePhotos, first)
})

test('detail navigation follows the selected card across both page boundaries', () => {
  for (const length of [0, 1, 9, 10, 11, 16, 20, 21]) {
    const memories = demo.memories.slice(0, length).map(m => ({ ...m, groupId: snow.id }))
    const nav = new Navigation({ groups: [snow], memories })
    nav.toggle(snow)
    if (!length) {
      assert.equal(nav.openPhoto(0), undefined)
      assert.equal(nav.photo, undefined)
      continue
    }
    for (const n of [0, 9, 10, 9, -1, length]) {
      const actual = nav.openPhoto(n)
      assert.equal(actual, memories[(n + length) % length])
      assert.equal(nav.pagePhotos[nav.photo % nav.pageSize], actual)
      nav.back()
      assert.ok(nav.pagePhotos.includes(actual))
    }
  }
})

test('tree slot order is independent of covers and opens the owning group', () => {
  const nav = new Navigation({ ...demo, treeSlots: ['demo-16', 'demo-3'] })
  assert.equal(nav.openPhoto(0).id, 'demo-16')
  assert.equal(nav.photo, 5)
  assert.equal(nav.photos.length, 10)
  nav.back()
  assert.equal(nav.openPhoto(1).id, 'demo-3')
  assert.equal(nav.photo, 2)
  nav.back()
  assert.equal(nav.state, 'tree')
})

test('a wheel burst owns one axis, respects scale and permits deliberate reversal', async () => {
  const { pageWheel } = await import('../src/app/PageGesture.ts')
  const wheel = pageWheel()
  const send = (timeStamp, deltaX, deltaY, deltaMode = 0, ctrlKey = false) =>
    wheel({ timeStamp, deltaX, deltaY, deltaMode, ctrlKey }, 600)
  assert.equal(send(1, 2, 2, 1), 0)
  assert.equal(send(10, 90, 1, 1), 1)
  assert.equal(send(20, 0, 55), 0)
  assert.equal(send(30, 0, -49), -1)
  assert.equal(send(350, 1, 0, 2), 1)
  assert.equal(send(700, -100, 0, 0, true), 0)
  assert.equal(send(710, -50, 0), -1)
})
