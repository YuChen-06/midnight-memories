import assert from 'node:assert/strict'
import { test } from 'node:test'
import { playback, lowerMusicForOriginal } from '../src/features/music/playback.ts'

function track(config = {}) {
  const audio = Object.assign(new EventTarget(), {
    paused: true, muted: false,
    play() { this.paused = false },
    pause() { this.paused = true },
    removeAttribute(name) { delete this[name] },
    load() {},
  })
  const statuses = []
  const player = playback(audio, { src: 'demo.mp3', ...config }, status => statuses.push(status))
  return { audio, player, statuses }
}

test('only explicit play loads the track, pause keeps it and disposal releases it', async () => {
  const { audio, player } = track()
  assert.deepEqual([audio.preload, audio.src, audio.paused, audio.loop, audio.volume], ['none', undefined, true, true, .6])
  await player.toggle()
  assert.equal(audio.src, 'demo.mp3')
  assert.equal(audio.paused, false)
  await player.toggle()
  assert.equal(audio.paused, true)
  assert.equal(audio.src, 'demo.mp3')
  player.dispose()
  await player.toggle()
  assert.equal(audio.src, undefined)
})

test('a missing track never assigns an audio source', async () => {
  const { player, audio, statuses } = track({ src: '' })
  await player.toggle()
  assert.equal(audio.src, undefined)
  assert.match(statuses.at(-1), /暂无音乐/)
})

test('zero volume and disabled repeat survive initialization, unmute restores volume', () => {
  const { audio, player } = track({ loop: false, volume: 0 })
  assert.deepEqual([audio.volume, audio.loop], [0, false])
  player.setVolume(.3)
  player.toggleMute()
  assert.equal(audio.muted, true)
  player.setVolume(0)
  player.toggleMute()
  assert.deepEqual([audio.volume, audio.muted], [.3, false])
})

test('a rejected play can retry and late failures cannot overwrite a newer status', async () => {
  const { audio, player, statuses } = track()
  audio.play = async () => { throw new Error() }
  await player.toggle()
  assert.match(statuses.at(-1), /重试/)
  const pending = player.toggle()
  audio.dispatchEvent(new Event('error'))
  await pending
  assert.match(statuses.at(-1), /加载失败/)
  audio.dispatchEvent(new Event('playing'))
  assert.equal(statuses.at(-1), '播放中')
})

test('disposal cancels native events and pending rejection feedback', async () => {
  const { audio, player, statuses } = track()
  audio.play = async () => { throw new Error() }
  const pending = player.toggle()
  player.dispose()
  const count = statuses.length
  audio.dispatchEvent(new Event('error'))
  await pending
  assert.equal(statuses.length, count)
})

test('autoplay starts low once, and manual volume or pause overrides a slow start', async () => {
  const { audio, player } = track()
  const ready = Promise.withResolvers()
  let calls = 0
  audio.play = () => {
    calls++
    audio.paused = false
    return ready.promise
  }
  const pending = player.autoplay()
  assert.ok(audio.volume > 0 && audio.volume < .1)
  assert.equal(player.volume, .6)
  await player.autoplay()
  await player.retryAutoplay()
  player.setVolume(.25)
  ready.resolve()
  await pending
  assert.equal(audio.volume, .25)
  await player.toggle()
  await player.retryAutoplay()
  assert.ok(audio.paused)
  assert.equal(calls, 1)
  player.dispose()
})

test('only a policy refusal allows one automatic retry; mute, volume and close cancel it', async () => {
  for (const action of ['retry', 'mute', 'volume', 'dispose', 'error']) {
    const { audio, player, statuses } = track()
    let calls = 0
    audio.play = async () => {
      calls++
      throw new DOMException('', action === 'error' ? 'NotSupportedError' : 'NotAllowedError')
    }
    await player.autoplay()
    assert.ok(audio.paused)
    assert.match(statuses.at(-1), action === 'error' ? /加载失败/ : /已暂停/)
    if (action === 'mute') player.toggleMute()
    if (action === 'volume') player.setVolume(.3)
    if (action === 'dispose') player.dispose()
    await player.retryAutoplay()
    await player.retryAutoplay()
    assert.equal(calls, action === 'retry' ? 2 : 1)
    player.dispose()
  }
})

test('manual adjustment during a pending policy decision prevents any later retry', async () => {
  const { audio, player } = track()
  let calls = 0
  audio.play = async () => {
    calls++
    throw new DOMException('', 'NotAllowedError')
  }
  const pending = player.autoplay()
  player.toggleMute()
  player.toggleMute()
  await pending
  await player.retryAutoplay()
  assert.equal(calls, 1)
  player.dispose()
})

test('ducking follows the latest volume, track and owner, never restarting a user pause', async () => {
  const { player, audio } = track({ next: { src: 'two.mp3', title: 'Two' } })
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  await player.toggle()
  audio.error = { code: 3 }
  audio.readyState = 4
  const old = lowerMusicForOriginal()
  await wait(260)
  assert.equal(audio.paused, false)
  assert.ok(Math.abs(audio.volume - .108) < .001)
  audio.error = null
  const restore = lowerMusicForOriginal()
  old()
  player.setVolume(.4)
  audio.dispatchEvent(new Event('ended'))
  assert.equal(audio.src, 'two.mp3')
  await wait(260)
  assert.ok(Math.abs(audio.volume - .072) < .001)
  await player.toggle()
  restore()
  await wait(520)
  assert.equal(audio.volume, .4)
  assert.equal(audio.paused, true)
  player.dispose()
})

test('one player advances in order, respects repeat and releases its second track', async () => {
  const { audio, player, statuses } = track({ next: { title: 'Snow', src: 'snow.mp3' } })
  await player.toggle()
  assert.equal(audio.loop, false)
  for (const src of ['snow.mp3', 'demo.mp3', 'snow.mp3']) {
    audio.dispatchEvent(new Event('ended'))
    assert.equal(audio.src, src)
  }
  player.toggleLoop()
  audio.dispatchEvent(new Event('ended'))
  assert.equal(statuses.at(-1), '播放完毕')
  player.dispose()
  audio.dispatchEvent(new Event('ended'))
  assert.equal(audio.src, undefined)
})
