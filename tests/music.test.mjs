import assert from 'node:assert/strict'
import { test } from 'node:test'
import { playback } from '../src/features/music/playback.ts'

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
  assert.match(statuses.at(-1), /No track/)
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
  assert.match(statuses.at(-1), /retry/)
  const pending = player.toggle()
  audio.dispatchEvent(new Event('error'))
  await pending
  assert.match(statuses.at(-1), /unavailable/)
  audio.dispatchEvent(new Event('playing'))
  assert.equal(statuses.at(-1), 'Playing')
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
