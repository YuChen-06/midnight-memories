import type { LivePhotoMemory } from '../../content/manifest'

const idleLabel = 'Play Motion Photo'
const failedLabel = 'Motion unavailable'

export function mountLivePhoto(host: HTMLElement, memory: LivePhotoMemory) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = idleLabel
  const video = document.createElement('video')
  video.preload = 'none'
  video.muted = true
  video.playsInline = true
  video.hidden = true
  host.replaceChildren(video, button)
  host.hidden = false

  let disposed = false
  let failed = false
  let attempt = 0
  const events = new AbortController()
  const { signal } = events

  function still() {
    video.hidden = true
    button.hidden = false
  }

  function releaseMedia() {
    video.pause()
    video.removeAttribute('src')
    video.load()
  }

  function reset() {
    failed = false
    button.disabled = false
    button.textContent = idleLabel
    still()
  }

  function unavailable() {
    if (disposed || failed) return
    failed = true
    attempt++
    releaseMedia()
    still()
    button.textContent = failedLabel
    button.disabled = true
  }

  function visibleContext() {
    return !disposed && !host.hidden && !document.hidden
  }

  function suspend() {
    if (disposed || failed) return
    attempt++
    releaseMedia()
    reset()
  }

  video.addEventListener('playing', () => {
    if (!video.src) return
    if (!visibleContext() || failed) {
      suspend()
      return
    }
    video.hidden = false
    button.hidden = true
  }, { signal })
  video.addEventListener('ended', () => {
    if (disposed || failed) return
    attempt++
    releaseMedia()
    reset()
  }, { signal })
  video.addEventListener('error', unavailable, { signal })
  button.addEventListener('click', async () => {
    if (disposed || failed || !visibleContext()) return
    const currentAttempt = ++attempt
    button.hidden = true
    video.hidden = true
    if (!video.src) video.src = memory.videoSrc
    try {
      await video.play()
      if (currentAttempt !== attempt || !visibleContext() || failed) return
      video.hidden = false
    } catch {
      if (currentAttempt === attempt) unavailable()
    }
  }, { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend()
  }, { signal })
  window.addEventListener('pagehide', suspend, { signal })

  return () => {
    if (disposed) return
    disposed = true
    attempt++
    events.abort()
    releaseMedia()
    host.replaceChildren()
    host.hidden = true
  }
}
