import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CatmullRomCurve3, Vector3 } from 'three'
import { author, defineAlbum, defineExperience } from '../src/content/author.ts'
import { validateManifest } from '../src/content/manifest.ts'
import { createOrnaments } from '../src/scene/ornaments/ornaments.ts'

const groups = [{ id: 'snow', title: '冬景', icon: 'snow' }]
const lake = {
  id: 'lake', groupId: 'snow', title: '湖面', date: '2024-02-29', featured: true,
  thumbnail: './lake-small.webp', image: './lake.webp',
}
const album = (...memories) => defineAlbum({ groups, memories })

test('shared copy is independent of album, letter and track selection', () => {
  assert.equal(author.title, 'Merry Christmas')
  assert.equal(author.language, 'zh-CN')
  assert.equal(author.copy.letterHint, '信')
  assert.equal(author.copy.letterAction, '打开信')
  const empty = defineExperience({ privateBuild: true })
  assert.equal(empty.letter.enabled, false)
  assert.equal(empty.music.enabled, false)
  const config = defineExperience({
    privateBuild: true, letter: { body: '松林落雪。' },
    music: { title: 'Winter', src: './winter.mp3', loop: false, volume: 0 },
  })
  assert.equal(config.letter.body, '松林落雪。')
  assert.equal(config.letter.enabled, true)
  assert.equal(config.music.src, './winter.mp3')
  assert.equal(config.music.enabled, true)
  assert.equal(config.music.loop, false)
  assert.equal(config.music.volume, 0)
  assert.throws(() => defineExperience({ privateBuild: true, music: { src: 'javascript:bad', title: 'x' } }))
})

test('album preserves order, empty notes, long Chinese text and both print orientations', t => {
  const note = '雪落在安静的松林里。\n'.repeat(200)
  const portrait = { ...lake, id: 'pine', thumbnail: './pine-sm.webp', image: './pine.webp', note, featured: true }
  const { memories } = album(portrait, { ...lake, featured: true })
  assert.deepEqual(memories.map(photo => [photo.id, photo.note]), [['pine', note], ['lake', '']])
  const images = []
  globalThis.Image = class { constructor() { images.push(this) } }
  t.after(() => { delete globalThis.Image })
  const path = new CatmullRomCurve3([new Vector3(), new Vector3(1, 1, 1)])
  const ornaments = createOrnaments({ groups: [], memories }, path)
  t.after(() => ornaments.dispose())
  for (const [index, ratio] of [.5, 2].entries()) {
    const image = images[index]
    assert.equal(image.src, memories[index].thumbnail)
    Object.assign(image, { naturalWidth: 600 * ratio, naturalHeight: 600 })
    image.onload(new Event('load'))
    const frame = ornaments.find(memories[index])
    const print = frame.children[0]
    assert.ok(Math.abs(frame.scale.x * print.scale.x / (frame.scale.y * print.scale.y) - ratio) < 1e-6)
  }
})

test('authoring rejects missing media, invalid dates, duplicate IDs and unknown albums', () => {
  for (const change of [{ thumbnail: '' }, { image: undefined }, { date: '2025-02-29' }, { groupId: 'other' }]) {
    assert.throws(() => album({ ...lake, ...change }))
  }
  assert.throws(() => album(lake, lake), /duplicate memory/)
})

test('dates may be intentionally unknown and every group needs an explicit representative', () => {
  const unknown = album({ ...lake, date: undefined })
  assert.equal(unknown.memories[0].date, undefined)
  assert.throws(() => defineAlbum({ groups, memories: [{ ...lake, featured: false }] }), /featured/)
  assert.equal(album({ ...lake, featured: true }).memories[0].featured, true)
})

test('only a missing Live Photo movie becomes a still before strict runtime validation', () => {
  const live = { ...lake, type: 'live-photo', photoSrc: './still.jpg', photoTime: 0 }
  for (const videoSrc of [undefined, '']) {
    const still = album({ ...live, videoSrc })
    assert.deepEqual(still, album(lake))
    validateManifest(still)
  }
  assert.equal(album({ ...live, videoSrc: './clip.mov' }).memories[0].photoTime, 0)
  assert.throws(() => album({ ...live, videoSrc: 'javascript:bad' }), /Invalid Live Photo/)
  assert.throws(() => album({ ...live, image: '' }), /image/)
  assert.throws(() => album({ ...lake, type: 'motion-video', videoSrc: '' }), /Motion Video/)
})
