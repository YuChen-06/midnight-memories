import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Navigation } from '../src/app/Navigation.ts'
import demo from '../src/content/demo.ts'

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
