import assert from 'node:assert/strict'
import { test } from 'node:test'
import demo from '../src/content/demo.ts'
import { validateManifest } from '../src/content/manifest.ts'

test('reject invalid group membership, duplicate IDs, invalid dates and missing media', () => {
  validateManifest(demo)
  const memory = demo.memories[0]
  for (const change of [{ groupId: 'unknown' }, { id: demo.memories[1].id }, { date: '2026-02-30' },
    { thumbnail: '' }, { image: '' }, { medium: 'javascript:void(0)' }, { image: 'http://media.invalid/photo.jpg' },
    { type: 'live-photo' }]) {
    assert.throws(() => validateManifest({ ...demo, memories: [{ ...memory, ...change }, ...demo.memories.slice(1)] }))
  }
  assert.throws(() => validateManifest({ ...demo, groups: [...demo.groups, demo.groups[0]] }))
})

test('Live Photo carries an optional timestamp, fallback and separate still and motion sources', () => {
  const live = { ...demo.memories[0], type: 'live-photo', medium: '/medium.avif', photoSrc: '/still.jpg', videoSrc: '/clip.mov' }
  const validate = photoTime => validateManifest({ groups: [demo.groups[0]], memories: [{ ...live, photoTime }] })
  validate()
  validate(0.5)
  assert.throws(() => validate(-1))
  assert.throws(() => validate(Infinity))
  assert.throws(() => validate(NaN))
})

test('motion-video uses the normal still and requires a safe video URL', () => {
  const validate = videoSrc => validateManifest({
    groups: [demo.groups[0]], memories: [{ ...demo.memories[0], type: 'motion-video', videoSrc }],
  })
  validate('./motion.mp4')
  validate('https://example.org/clip.mov')
  for (const invalid of ['', undefined, 'http://example.org/movie.mov', '//example.org', 'javascript:void(0)']) {
    assert.throws(() => validate(invalid), /Invalid Motion Video/)
  }
})
