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
  assert.deepEqual(nav.pagePhotos, page)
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
