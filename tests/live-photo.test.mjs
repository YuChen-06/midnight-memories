import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountLivePhoto } from '../src/features/live-photo/LivePhotoPlayer.ts'

class FakeElement extends EventTarget {
  children = []
  hidden = false
  textContent = ''
  disabled = false
  type = ''

  replaceChildren(...children) {
    this.children = children
  }
}

class FakeVideo extends FakeElement {
  preload = ''
  muted = false
  playsInline = false
  currentTime = 0
  src = ''
  playCalls = 0
  pauseCalls = 0
  loadCalls = 0
  playResult = Promise.resolve()

  play() {
    this.playCalls++
    return this.playResult
  }

  pause() {
    this.pauseCalls++
  }

  removeAttribute(name) {
    if (name === 'src') this.src = ''
  }

  load() {
    this.loadCalls++
  }
}

function installDom() {
  const document = new EventTarget()
  document.hidden = false
  document.createElement = tag => tag === 'video' ? new FakeVideo() : new FakeElement()
  const window = new EventTarget()
  globalThis.document = document
  globalThis.window = window
  return { document, window }
}

function pointer(type, pointerId = 1) {
  const event = new Event(type)
  Object.assign(event, { button: 0, isPrimary: true, pointerId })
  return event
}

function memory(overrides = {}) {
  return {
    id: 'lake',
    groupId: 'winter',
    title: 'Lake',
    date: '2026-10-10',
    note: '',
    thumbnail: '/lake-thumb.webp',
    image: '/lake.webp',
    featured: true,
    type: 'live-photo',
    photoSrc: '/lake-still.webp',
    videoSrc: '/lake.mov',
    ...overrides,
  }
}

function mounted(overrides = {}) {
  const host = new FakeElement()
  const cleanup = mountLivePhoto(host, memory(overrides))
  const [video, button] = host.children
  return { host, video, button, cleanup }
}

test('loads motion only after an explicit click and reveals it after playback starts', async () => {
  installDom()
  const { video, button } = mounted()
  assert.deepEqual([video.src, video.preload, video.hidden, button.hidden], ['', 'none', true, false])

  button.dispatchEvent(new Event('click'))
  assert.equal(video.src, '/lake.mov')
  assert.equal(video.playCalls, 1)
  assert.equal(video.hidden, true)
  video.dispatchEvent(new Event('playing'))
  assert.deepEqual([video.hidden, button.hidden], [false, true])
})

test('keeps the still fallback when an error races a pending play', async () => {
  installDom()
  const { video, button } = mounted()
  let resolvePlay
  video.playResult = new Promise(resolve => { resolvePlay = resolve })

  const pending = Promise.resolve().then(() => button.dispatchEvent(new Event('click')))
  await pending
  video.dispatchEvent(new Event('error'))
  resolvePlay()
  await Promise.resolve()

  assert.deepEqual([video.hidden, button.hidden, button.disabled, button.textContent], [true, false, true, 'Motion unavailable'])
})

test('stops and returns to the still when the document becomes hidden', async () => {
  const { document } = installDom()
  const { video, button } = mounted()
  button.dispatchEvent(new Event('click'))
  video.dispatchEvent(new Event('playing'))

  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))

  assert.deepEqual([video.pauseCalls, video.src, video.loadCalls, video.hidden, button.hidden, button.disabled], [1, '', 1, true, false, false])
})

test('keeps the native video position unchanged by the still timestamp', () => {
  installDom()
  const { video } = mounted({ photoTime: 1.25 })
  video.currentTime = 0.75
  video.dispatchEvent(new Event('loadedmetadata'))
  assert.equal(video.currentTime, 0.75)
})

test('releases the source when playback fails or ends', () => {
  installDom()
  const failed = mounted()
  failed.button.dispatchEvent(new Event('click'))
  failed.video.dispatchEvent(new Event('error'))
  assert.deepEqual([failed.video.src, failed.video.pauseCalls, failed.video.loadCalls], ['', 1, 1])

  const ended = mounted()
  ended.button.dispatchEvent(new Event('click'))
  ended.video.dispatchEvent(new Event('ended'))
  assert.deepEqual([ended.video.src, ended.video.pauseCalls, ended.video.loadCalls, ended.button.disabled], ['', 1, 1, false])
})

test('cleanup invalidates late playback and releases the native source', async () => {
  installDom()
  const { host, video, button, cleanup } = mounted()
  let resolvePlay
  video.playResult = new Promise(resolve => { resolvePlay = resolve })
  const pending = Promise.resolve().then(() => button.dispatchEvent(new Event('click')))
  await pending

  cleanup()
  resolvePlay()
  await Promise.resolve()

  assert.deepEqual([video.pauseCalls, video.src, video.loadCalls, host.hidden, host.children.length, video.hidden], [1, '', 1, true, 0, true])
})

test('explicit motion-video supports click, long press, release and cancellation', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const { window } = installDom()
  const { host, video, button, cleanup } = mounted({ type: 'motion-video', videoSrc: '/clip.mp4' })
  assert.deepEqual([video.muted, video.playsInline, video.src], [true, true, ''])
  host.dispatchEvent(pointer('pointerdown'))
  context.mock.timers.tick(199)
  assert.equal(video.playCalls, 0)
  window.dispatchEvent(pointer('pointercancel'))
  context.mock.timers.tick(200)
  assert.equal(video.playCalls, 0)
  host.dispatchEvent(pointer('pointerdown'))
  host.dispatchEvent(pointer('pointerdown', 2))
  context.mock.timers.tick(200)
  window.dispatchEvent(pointer('pointerup', 2))
  assert.deepEqual([video.playCalls, video.src], [1, '/clip.mp4'])
  window.dispatchEvent(pointer('pointerup'))
  button.dispatchEvent(Object.assign(new Event('click'), { detail: 1 }))
  assert.deepEqual([video.src, video.hidden, button.hidden], ['', true, false])
  button.dispatchEvent(new Event('click'))
  assert.equal(video.src, '/clip.mp4')
  window.dispatchEvent(new Event('pagehide'))
  assert.equal(video.src, '')
  host.dispatchEvent(pointer('pointerdown'))
  context.mock.timers.tick(200)
  window.dispatchEvent(pointer('pointercancel'))
  assert.equal(video.src, '')
  cleanup()
  host.dispatchEvent(pointer('pointerdown'))
  context.mock.timers.tick(200)
  assert.equal(video.playCalls, 3)
})

test('old live-photo MP4 entries never request Apple playback', () => {
  installDom()
  const { video, button, cleanup } = mounted({ photoSrc: './photo.jpg', videoSrc: './clip.mp4' })
  button.dispatchEvent(new Event('click'))
  assert.equal(video.src, './clip.mp4')
  cleanup()
})
