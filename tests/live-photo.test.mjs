import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountLivePhoto } from '../src/features/live-photo/LivePhotoPlayer.ts'
import { prepareLiveAutoplay } from '../src/features/live-photo/autoplay.ts'
import { moviePolicy, mountMovie } from '../src/features/live-photo/Movie.ts'

class FakeElement extends EventTarget {
  style = { removeProperty(name) { delete this[name] } }
  attributes = new Map()
  setAttribute(name, value) { this.attributes.set(name, value) }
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

function mounted(overrides = {}, options) {
  const host = new FakeElement()
  const cleanup = mountLivePhoto(host, memory(overrides), options)
  const [video, button, sound] = host.children
  return { host, video, button, sound, cleanup }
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

function preview(context, eligible = () => true) {
  const { document, window } = installDom()
  const frames = new Map()
  let id = 0
  globalThis.requestAnimationFrame = callback => { frames.set(++id, callback); return id }
  globalThis.cancelAnimationFrame = key => frames.delete(key)
  context.after(() => {
    delete globalThis.requestAnimationFrame
    delete globalThis.cancelAnimationFrame
  })
  const lifetime = new AbortController()
  const autoplay = prepareLiveAutoplay(lifetime.signal, eligible)
  const mount = () => mounted({ videoSrc: '/live.mp4' }, { primary: true, autoplay })
  function flush() {
    for (const [key, callback] of frames) {
      frames.delete(key)
      callback()
    }
  }
  return { document, window, autoplay, mount, flush, lifetime }
}

test('Primary Live waits for all three signals in any order and plays muted once', context => {
  for (const last of ['module', 'still', 'animation']) {
    const { autoplay, mount, flush } = preview(context)
    let player
    if (last !== 'module') player = mount()
    if (last !== 'still') autoplay.stillVisible()
    if (last !== 'animation') autoplay.animationFinished()
    flush()
    if (player) assert.equal(player.video.playCalls, 0)
    else player = mount()
    const { button, sound, video, cleanup } = player
    assert.deepEqual([button.textContent, sound, video.src], ['◉ LIVE', undefined, '/live.mp4'])
    assert.equal(video.preload, 'auto')
    autoplay.stillVisible()
    autoplay.animationFinished()
    flush()
    assert.deepEqual([video.playCalls, video.muted, video.playsInline], [1, true, true])
    video.dispatchEvent(new Event('ended'))
    autoplay.stillVisible()
    autoplay.animationFinished()
    flush()
    assert.deepEqual([video.playCalls, video.src, button.textContent], [1, '/live.mp4', '◉ LIVE'])
    assert.ok(video.hidden)
    assert.equal(video.loadCalls, 0)
    button.dispatchEvent(new Event('click'))
    assert.equal(video.playCalls, 2)
    button.dispatchEvent(new Event('click'))
    assert.equal(video.src, '')
    cleanup()
  }
})

test('ineligible, hidden, stale and cancelled visits cannot start or restart autoplay', context => {
  const connection = new EventTarget()
  Object.defineProperty(navigator, 'connection', { configurable: true, value: connection })
  context.after(() => { delete navigator.connection })
  for (const reason of ['ineligible', 'stale', 'saveData', 'hidden', 'pagehide', 'abort', 'manual']) {
    let eligible = reason !== 'ineligible'
    connection.saveData = reason === 'saveData'
    const { autoplay, document, window, mount, lifetime, flush } = preview(context, () => eligible)
    const { video, button, cleanup } = mount()
    if (reason === 'ineligible' || reason === 'saveData') assert.equal(video.src, '')
    autoplay.stillVisible()
    autoplay.animationFinished()
    eligible = reason !== 'stale'
    if (reason === 'hidden') {
      document.hidden = true
      document.dispatchEvent(new Event('visibilitychange'))
      document.hidden = false
    }
    if (reason === 'pagehide') window.dispatchEvent(new Event('pagehide'))
    if (reason === 'abort') lifetime.abort()
    if (reason === 'manual') {
      button.dispatchEvent(new Event('click'))
      video.dispatchEvent(new Event('ended'))
    }
    flush()
    assert.equal(video.playCalls, reason === 'manual' ? 1 : 0, reason)
    cleanup()
  }
})

test('blocked autoplay can replay and only a current first frame replaces the still', async context => {
  const { autoplay, mount, flush } = preview(context)
  const { video, button, cleanup } = mount()
  video.playResult = Promise.reject(new DOMException('', 'NotAllowedError'))
  autoplay.stillVisible()
  autoplay.animationFinished()
  flush()
  await Promise.resolve()
  assert.deepEqual([video.src, button.disabled], ['', false])
  video.playResult = Promise.resolve()
  let frame
  video.requestVideoFrameCallback = callback => { frame = callback; return 1 }
  video.cancelVideoFrameCallback = () => {}
  button.dispatchEvent(new Event('click'))
  video.dispatchEvent(new Event('playing'))
  assert.equal(video.style.opacity, '0')
  const old = frame
  video.dispatchEvent(new Event('abort'))
  button.dispatchEvent(new Event('click'))
  old()
  assert.equal(video.style.opacity, '0')
  frame()
  assert.equal(video.style.opacity, undefined)
  globalThis.matchMedia = () => ({ matches: false })
  context.after(() => { delete globalThis.matchMedia })
  const fade = { cancel() {} }
  video.animate = () => fade
  video.dispatchEvent(new Event('ended'))
  assert.equal(video.src, '/live.mp4')
  fade.onfinish()
  assert.deepEqual([video.hidden, video.src], [true, '/live.mp4'])
  cleanup()
  assert.equal(video.src, '')
})

test('only selected movies on supported sites request autoplay', () => {
  for (const site of ['demo', 'pages', 'primary']) {
    const policy = (...args) => moviePolicy('motion-video', site, ...args)
    assert.equal(policy(true, false, false), 'auto')
    assert.equal(policy(false, false, false), 'manual')
    assert.equal(policy(true, true, false), 'manual')
    assert.equal(policy(true, false, true), 'manual')
    assert.equal(moviePolicy('live-photo', site, true, false, false), 'legacy')
  }
  assert.equal(moviePolicy('motion-video', 'personal', true, false, false), 'legacy')
})

function film(auto = true, hasAudio = true, refusals = 0) {
  installDom()
  const host = new FakeElement()
  const owner = new AbortController()
  const video = new FakeVideo()
  const calls = []
  video.paused = true
  video.play = async () => {
    calls.push(video.muted)
    if (calls.length <= refusals) throw new DOMException('', 'NotAllowedError')
    video.paused = false
    video.dispatchEvent(new Event('playing'))
  }
  video.pause = () => { video.paused = true; video.dispatchEvent(new Event('pause')) }
  document.createElement = tag => tag === 'video' ? video : new FakeElement()
  mountMovie(host, { type: 'motion-video', videoSrc: '/clip.mp4', hasAudio }, auto, owner.signal)
  const [, button, sound, seek] = host.children
  return { calls, owner, video, button, sound, seek }
}

test('movie starts from selection, retains seek position, ends once and releases on navigation', () => {
  const { calls, owner, video, button, sound, seek } = film()
  const click = target => target.dispatchEvent(new Event('click'))
  assert.deepEqual(calls, [false])
  assert.equal(video.playbackRate, 1)
  assert.equal(video.loop, false)
  video.duration = 12
  video.dispatchEvent(new Event('loadedmetadata'))
  assert.equal(seek.max, '12')
  seek.value = '6'
  seek.dispatchEvent(new Event('input'))
  click(button)
  assert.ok(video.paused)
  click(button)
  assert.equal(video.currentTime, 6)
  click(sound)
  assert.ok(video.muted)
  video.dispatchEvent(new Event('ended'))
  assert.equal(button.textContent, '重播')
  assert.equal(video.src, '')
  click(button)
  assert.deepEqual(calls, [false, false, true])
  owner.abort()
  assert.equal(video.src, '')
  click(button)
  assert.equal(calls.length, 3)
})

test('movie policy fallback, double refusal, cancellation and silent clips', async () => {
  for (const refusals of [1, 2]) {
    const { calls, owner, video, button, sound } = film(true, true, refusals)
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(calls, [false, true])
    assert.equal(video.hidden, refusals === 2)
    if (refusals === 1) {
      sound.dispatchEvent(new Event('click'))
      assert.equal(video.muted, false)
      assert.equal(calls.length, 2)
    } else assert.equal(button.textContent, '播放视频')
    owner.abort()
  }
  const cancelled = film(true, true, 1)
  cancelled.owner.abort()
  await Promise.resolve()
  assert.equal(cancelled.calls.length, 1)
  const silent = film(true, false)
  assert.ok(silent.sound.hidden)
  assert.deepEqual(silent.calls, [true])
  silent.owner.abort()
  const manual = film(false)
  assert.equal(manual.video.src, '')
  manual.owner.abort()
})

test('Primary cancels the startup buffer and never revives a departed selection', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const { autoplay, mount, flush, lifetime } = preview(context)
  const { video, cleanup } = mount()
  Object.assign(video, { duration: 2, buffered: { length: 0 }, networkState: 2 })
  autoplay.stillVisible()
  autoplay.animationFinished()
  flush()
  assert.equal(video.playCalls, 0)
  lifetime.abort()
  video.dispatchEvent(new Event('progress'))
  context.mock.timers.tick(4000)
  assert.equal(video.playCalls, 0)
  assert.equal(video.src, '')
  cleanup()
})
