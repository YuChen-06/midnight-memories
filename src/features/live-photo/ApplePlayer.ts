import type { LivePhotoMemory } from '../../content/manifest'

interface Player extends HTMLElement {
  video?: HTMLVideoElement
  photoSrc: string | null
  videoSrc: string | null
  photoTime: number | null
  readonly canPlay: boolean
  readonly loadProgress: number
  play(): boolean
  stop(): void
  updateSize(): void
}

interface Kit {
  VERSION: string
  PlaybackStyle: { FULL: string }
  Player(target: HTMLElement, options: {
    autoplay: boolean
    showsNativeControls: boolean
    proactivelyLoadsVideo: boolean
    playbackStyle: string
  }): Player
}

export function playApplePhoto(
  surface: HTMLElement, memory: LivePhotoMemory, button: HTMLButtonElement,
  ended: () => void, failed: () => void,
) {
  const { photoTime } = memory
  if (photoTime !== undefined && (!Number.isFinite(photoTime) || photoTime < 0)) {
    throw new Error('Invalid Live Photo time')
  }
  const events = new AbortController()
  const { signal } = events
  let player: Player | undefined
  let started = false
  const frame = document.createElement('iframe')
  frame.title = 'Live Photo'
  frame.tabIndex = -1
  frame.allow = "camera 'none'; microphone 'none'"
  frame.style.cssText = 'position:absolute;inset:0;border:none;width:100%;height:100%;visibility:hidden'
  surface.replaceChildren(frame)
  button.textContent = 'Loading LIVE…'
  const root = frame.contentDocument
  if (!root) {
    frame.remove()
    throw new Error('Live Photo frame unavailable')
  }
  const script = root.createElement('script')
  if (!('integrity' in script)) {
    frame.remove()
    throw new Error('Script integrity unavailable')
  }
  script.crossOrigin = 'anonymous'
  script.referrerPolicy = 'no-referrer'
  script.integrity = 'sha384-cQftOuxeKoFOFhlP9WKQl5jkdDyQShiP092xHcoZjav4tY7xUeN3Kxs193BK80Hz'
  script.src = 'https://cdn.apple-livephotoskit.com/lpk/1/livephotoskit.js'

  function ready() {
    if (!player || signal.aborted || started) return
    try {
      const video = player.video
      if (video) {
        video.muted = true
        video.playsInline = true
      }
      if (!player.canPlay || !video) {
        button.textContent = `Loading LIVE · ${Math.round(player.loadProgress * 100)}%`
        return
      }
      const timestamp = player.photoTime
      if (!Number.isFinite(video.duration) || timestamp === null || !Number.isFinite(timestamp) ||
        timestamp < 0 || timestamp >= video.duration ||
        (photoTime !== undefined && timestamp !== photoTime)) return failed()
      started = true
      clearTimeout(timeout)
      if (player.play() === false) return failed()
      if (signal.aborted) return
      frame.style.visibility = 'visible'
      button.textContent = 'Stop LIVE'
    } catch {
      failed()
    }
  }

  function initialize(root: Document) {
    if (signal.aborted) return
    const kit = (frame.contentWindow as Window & { LivePhotosKit?: Kit }).LivePhotosKit
    if (kit?.VERSION !== '1.5.8') return failed()
    const target = root.createElement('div')
    target.style.cssText = 'width:100vw;height:100vh'
    root.body.style.cssText = 'margin:0;overflow:hidden'
    root.body.append(target)
    player = kit.Player(target, {
      autoplay: false, showsNativeControls: false, proactivelyLoadsVideo: true,
      playbackStyle: kit.PlaybackStyle.FULL,
    })
    for (const event of ['photoload', 'videoload', 'canplay']) {
      player.addEventListener(event, ready, { signal })
    }
    player.addEventListener('ended', ended, { signal })
    player.addEventListener('error', failed, { signal })
    player.updateSize()
    player.photoSrc = new URL(memory.photoSrc, document.baseURI).href
    player.videoSrc = new URL(memory.videoSrc, document.baseURI).href
    if (photoTime !== undefined) player.photoTime = photoTime
    ready()
  }
  script.addEventListener('load', () => {
    try {
      initialize(root)
    } catch {
      failed()
    }
  }, { signal })
  script.addEventListener('error', failed, { signal })
  root.head.append(script)
  const timeout = setTimeout(failed, 30000)

  return () => {
    events.abort()
    clearTimeout(timeout)
    try {
      if (!player) return
      const video = player.video
      player.stop()
      player.videoSrc = null
      player.photoSrc = null
      player = undefined
      if (video) {
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
    } finally {
      frame.remove()
    }
  }
}
