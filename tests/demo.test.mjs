import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import demo from '../src/content/demo.ts'
import { createParticles } from '../src/scene/tree/particles.ts'
import { settings } from '../src/config/scene.ts'

test('demo groups reference distinct, local thumbnail and full-size images', () => {
  const groups = new Set(demo.groups.map(group => group.id))
  const images = new Set()
  assert.equal(groups.size, 5)
  assert.equal(demo.memories.length, 50)
  assert.equal(new Set(demo.memories.map(memory => memory.id)).size, demo.memories.length)
  const count = demo.memories.filter(memory => memory.featured).length
  assert.ok(count >= 8 && count <= 12)
  for (const groupId of groups) {
    assert.ok(demo.memories.some(memory => memory.groupId === groupId))
  }
  for (const memory of demo.memories) {
    const expected = memory.id === 'demo-3' ? 'live-photo' : memory.id === 'demo-6' ? 'motion-video' : 'image'
    assert.equal(memory.type, expected)
    if (expected !== 'image') assert.equal(memory.videoSrc, memory.image.replace('.webp', '.mp4'))
    if (expected === 'live-photo') assert.equal(memory.photoSrc, memory.image)
    assert.equal(memory.thumbnail, memory.image.replace(/\.webp$/, '-sm.webp'))
    assert.ok(groups.has(memory.groupId))
    assert.ok(memory.title && memory.note && Number.isFinite(Date.parse(memory.date)))
    for (const path of [memory.thumbnail, memory.image]) {
      assert.match(path, /^\/demo\/[\w-]+\.webp$/)
      const data = readFileSync(new URL(`../public${path}`, import.meta.url))
      assert.equal(data.toString('ascii', 8, 12), 'WEBP')
      images.add(createHash('sha256').update(data).digest('hex'))
    }
  }
  assert.equal(images.size, 2 * demo.memories.length)
})

test('the same seed reproduces all particle attributes', () => {
  for (const snow of [false, true]) {
    const first = createParticles(snow).geometry.attributes
    const second = createParticles(snow).geometry.attributes
    for (const key of ['position', 'color', 'traits']) {
      assert.equal(first[key].count, snow ? settings.snow : settings.particles)
      assert.ok(first[key].array.every(Number.isFinite))
      assert.deepEqual(first[key].array, second[key].array)
    }
  }
})
