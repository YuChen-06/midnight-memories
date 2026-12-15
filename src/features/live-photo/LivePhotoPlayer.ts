import type { LivePhotoMemory, MotionVideoMemory } from '../../content/manifest'
import { playApplePhoto } from './ApplePlayer.ts'

const failedLabel = 'Motion unavailable'

export function mountLivePhoto(host: HTMLElement, memory: LivePhotoMemory | MotionVideoMemory) {
  const apple = memory.type === 'live-photo' &&
    /^[^?#]+\.jpe?g(?:[?#]|$)/i.test(memory.photoSrc) && /^[^?#]+\.mov(?:[?#]|$)/i.test(memory.videoSrc)
  const idleLabel = apple ? '◉ LIVE' : 'Play Motion Photo'
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = idleLabel
  button.title = apple ? 'Play Live Photo or press and hold' : idleLabel
  const video = apple ? undefined : document.createElement('video')
  const surface = video ?? document.createElement('div')
  if (video) {
    video.preload = 'none'
    video.muted = true
    video.playsInline = true
  } else {
    surface.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'
  }
  surface.hidden = true
  host.replaceChildren(surface, button)
  host.hidden = false

  let disposed = false
  let failed = false
  let attempt = 0
  let playing = false
  let holding = false
  let pointer: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let suppressClick = false
  let releaseApple: (() => void) | undefined
  const events = new AbortController()
  const { signal } = events

  function releaseMedia() {
    attempt++
    playing = holding = false
    clearTimeout(timer)
    pointer = undefined
    surface.hidden = true
    button.hidden = false
    button.disabled = failed
    button.textContent = failed ? failedLabel : idleLabel
    releaseApple?.()
    releaseApple = undefined
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }

  function unavailable() {
    if (!playing) return
    failed = true
    releaseMedia()
  }

  function visibleContext() {
    return !disposed && !host.hidden && !document.hidden
  }

  function suspend() {
    if (playing || pointer !== undefined) releaseMedia()
  }

  video?.addEventListener('playing', () => {
    if (!playing || !video.src) return
    if (!visibleContext()) return suspend()
    surface.hidden = false
    button.hidden = true
  }, { signal })
  video?.addEventListener('ended', suspend, { signal })
  video?.addEventListener('error', unavailable, { signal })

  async function play(hold: boolean) {
    if (playing || failed || !visibleContext()) return
    playing = true
    holding = hold
    const currentAttempt = ++attempt
    try {
      if (!video && apple) {
        surface.hidden = false
        releaseApple = playApplePhoto(surface, memory, button, suspend, unavailable)
        return
      }
      if (!video) return
      button.hidden = true
      video.src = memory.videoSrc
      await video.play()
      if (currentAttempt !== attempt || !visibleContext() || failed) return
      video.hidden = false
    } catch {
      if (currentAttempt === attempt) unavailable()
    }
  }

  function releaseHold() {
    if (holding) suspend()
  }
  host.addEventListener('holdstart', () => play(true), { signal })
  host.addEventListener('holdend', releaseHold, { signal })
  host.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || pointer !== undefined) return
    suppressClick = false
    if (playing || failed) return
    pointer = event.pointerId
    timer = setTimeout(() => {
      suppressClick = true
      void play(true)
    }, 200)
  }, { signal })
  function pointerEnd(event: PointerEvent) {
    if (event.pointerId !== pointer) return
    pointer = undefined
    clearTimeout(timer)
    releaseHold()
  }
  window.addEventListener('pointerup', pointerEnd, { signal })
  window.addEventListener('pointercancel', pointerEnd, { signal })
  host.addEventListener('lostpointercapture', pointerEnd, { signal })
  window.addEventListener('blur', () => {
    if (holding || pointer !== undefined) suspend()
  }, { signal })
  button.addEventListener('click', event => {
    if (suppressClick && event.detail) return
    if (playing) suspend()
    else void play(false)
  }, { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend()
  }, { signal })
  window.addEventListener('pagehide', suspend, { signal })

  return () => {
    if (disposed) return
    disposed = true
    events.abort()
    releaseMedia()
    host.replaceChildren()
    host.hidden = true
  }
}
