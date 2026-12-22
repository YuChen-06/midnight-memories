import type { LivePhotoMemory, MotionVideoMemory } from '../../content/manifest'
import { pauseMusicForOriginal } from '../music/playback.ts'
import { playApplePhoto } from './ApplePlayer.ts'
import type { prepareLiveAutoplay } from './autoplay.ts'

export function mountLivePhoto(
  host: HTMLElement, memory: LivePhotoMemory | MotionVideoMemory,
  { primary = false, autoplay, videoControls = false }: { primary?: boolean, videoControls?: boolean, autoplay?: ReturnType<typeof prepareLiveAutoplay> } = {},
) {
  const live = memory.type === 'live-photo'
  const apple = live &&
    /^[^?#]+\.jpe?g(?:[?#]|$)/i.test(memory.photoSrc) && /^[^?#]+\.mov(?:[?#]|$)/i.test(memory.videoSrc)
  const movie = !live && (primary || videoControls)
  const idleLabel = apple || (primary && live) ? '◉ LIVE' : movie ? '播放视频' : 'Play Motion Photo'
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = idleLabel
  button.title = primary && live ? '播放或长按查看实况' : apple ? 'Play Live Photo or press and hold' : idleLabel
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
  const sound = movie ? document.createElement('button') : undefined
  const seek = sound ? document.createElement('input') : undefined
  if (sound && seek) {
    seek.type = 'range'
    seek.setAttribute('aria-label', '视频进度')
    seek.step = '0.1'
    seek.hidden = true
    sound.type = 'button'
    sound.className = 'original-audio'
    sound.textContent = '原声'
    sound.title = '播放原声'
    sound.setAttribute('aria-pressed', 'false')
    host.replaceChildren(surface, button, sound, seek)
  } else host.replaceChildren(surface, button)
  host.hidden = false

  const events = new AbortController()
  const { signal } = events
  let attempt: AbortController | undefined
  let holding = false
  let pointer: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let suppressClick = false
  let releaseApple: (() => void) | undefined
  let resumeMusic: (() => void) | undefined
  let fade: Animation | undefined
  let preparedFrame = false

  function originalAudio(enabled: boolean) {
    if (!video || !sound) return
    if (enabled) resumeMusic = pauseMusicForOriginal()
    video.muted = !enabled
    sound.setAttribute('aria-pressed', String(enabled))
    sound.title = enabled ? '关闭原声' : '播放原声'
    if (!enabled) {
      resumeMusic?.()
      resumeMusic = undefined
    }
  }

  function hideVideo() {
    if (fade) {
      fade.onfinish = null
      fade.cancel()
    }
    fade = undefined
    if (!video?.src) return
    video.hidden = true
    video.style.removeProperty('opacity')
  }

  function clearVideo() {
    preparedFrame = false
    hideVideo()
    if (!video?.src) return
    video.removeAttribute('src')
    video.load()
  }

  function stop(fadeBack = false) {
    clearTimeout(timer)
    pointer = undefined
    holding = false
    attempt?.abort()
    attempt = undefined
    releaseApple?.()
    releaseApple = undefined
    button.hidden = false
    if (!button.disabled) button.textContent = idleLabel
    if (!video) surface.hidden = true
    if (seek) seek.hidden = true
    if (!video?.src) return
    video.pause()
    originalAudio(false)
    // Keep only the current completed Web Live mounted for replay.
    const finish = fadeBack && live ? hideVideo : clearVideo
    if (fadeBack && !video.hidden && !video.style.opacity && video.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      fade = video.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' })
      fade.onfinish = finish
    } else finish()
  }

  function suspend() {
    stop()
  }

  function visibleContext() {
    return !signal.aborted && !host.hidden && !document.hidden
  }

  async function play(mode: 'auto' | 'click' | 'hold' | 'sound', automatic?: AbortSignal) {
    if (attempt || button.disabled || !visibleContext()) return
    hideVideo()
    if (video?.error) clearVideo()
    holding = mode === 'hold'
    const current = attempt = new AbortController()
    const options = { signal: current.signal }
    automatic?.addEventListener('abort', suspend, options)
    function unavailable() {
      if (current.signal.aborted) return
      stop()
      if (mode === 'auto') return
      button.textContent = primary ? '暂时无法播放' : 'Motion unavailable'
      button.disabled = true
      if (sound) sound.hidden = true
    }

    try {
      if (apple) {
        surface.hidden = false
        releaseApple = playApplePhoto(surface, memory, button, suspend, unavailable)
        return
      }
      if (!video) return
      if (primary || movie) button.textContent = live ? '停止 LIVE' : '暂停'
      else button.hidden = true
      if (mode === 'sound') originalAudio(true)
      video.addEventListener('error', unavailable, options)
      video.addEventListener('abort', suspend, options)
      video.addEventListener('ended', () => stop(primary), options)
      const reveal = () => {
        if (current.signal.aborted) return
        if (!visibleContext()) return stop()
        video.hidden = false
        video.style.removeProperty('opacity')
      }
      if (seek) {
        video.addEventListener('loadedmetadata', () => {
          if (!Number.isFinite(video.duration)) return
          seek.max = String(video.duration)
          seek.value = '0'
          seek.hidden = false
        }, options)
        video.addEventListener('timeupdate', () => { seek.value = String(video.currentTime) }, options)
        seek.addEventListener('input', () => { video.currentTime = Number(seek.value) }, options)
        video.addEventListener('pause', () => { button.textContent = '继续' }, options)
        video.addEventListener('playing', () => { button.textContent = '暂停' }, options)
      }
      if (!video.src) video.src = memory.videoSrc
      else if (video.ended) video.currentTime = 0
      if (mode === 'auto' && preparedFrame && video.readyState >= 2) {
        reveal()
      } else if (video.requestVideoFrameCallback) {
        // Keep the still underneath while the first composited frame is pending.
        video.style.opacity = '0'
        video.hidden = false
        const frame = video.requestVideoFrameCallback(reveal)
        current.signal.addEventListener('abort', () => video.cancelVideoFrameCallback(frame))
      } else video.addEventListener('playing', reveal, { ...options, once: true })
      await video.play()
    } catch {
      unavailable()
    }
  }

  if (primary && live && video) {
    const preparation = autoplay?.preparation
    const requested = performance.now()
    if (preparation) {
      if (video.requestVideoFrameCallback) {
        const frame = video.requestVideoFrameCallback(() => { preparedFrame = true })
        preparation.addEventListener('abort', () => video.cancelVideoFrameCallback(frame), { once: true })
      }
      video.preload = 'auto'
      video.src = memory.videoSrc
      preparation.addEventListener('abort', () => {
        if (!attempt && !video.ended && !fade) clearVideo()
      }, { signal, once: true })
    }
    autoplay?.playerReady(automatic => {
      // If throughput trails playback, build a short lead while the still stays visible.
      const pending = new AbortController()
      const start = () => {
        pending.abort()
        if (!automatic.aborted) void play('auto', automatic)
      }
      const ready = () => {
        if (video.error || !video.buffered || video.networkState === video.NETWORK_IDLE) return true
        const lead = video.buffered.length ? video.buffered.end(0) : 0
        const elapsed = (performance.now() - requested) / 1000
        const deficit = video.duration * (1 - lead / Math.max(.001, elapsed))
        return lead >= Math.min(video.duration * .72, Math.max(.32, deficit - .08))
      }
      if (ready()) return start()
      // Browsers may ignore preload. Keep explicit play available throughout.
      const timeout = setTimeout(start, 4800)
      pending.signal.addEventListener('abort', () => clearTimeout(timeout))
      automatic.addEventListener('abort', () => pending.abort(), { signal: pending.signal })
      for (const event of ['progress', 'loadeddata', 'suspend', 'error']) {
        video.addEventListener(event, () => { if (ready()) start() }, { signal: pending.signal })
      }
    })
  }
  if (!movie) {
    host.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || pointer !== undefined || event.target === sound) return
      suppressClick = false
      if (attempt || button.disabled) return
      autoplay?.cancel()
      pointer = event.pointerId
      timer = setTimeout(() => {
        suppressClick = true
        void play('hold')
      }, 200)
    }, { signal })
    function pointerEnd(event: PointerEvent) {
      if (event.pointerId !== pointer) return
      pointer = undefined
      clearTimeout(timer)
      if (holding) stop()
    }
    window.addEventListener('pointerup', pointerEnd, { signal })
    window.addEventListener('pointercancel', pointerEnd, { signal })
    host.addEventListener('lostpointercapture', pointerEnd, { signal })
    window.addEventListener('blur', () => {
      if (holding || pointer !== undefined) stop()
    }, { signal })
  }
  button.addEventListener('click', event => {
    if (suppressClick && event.detail) return
    if (seek && video && attempt && !seek.hidden) {
      const current = attempt
      if (video.paused) void video.play().catch(() => { if (current === attempt) stop() })
      else video.pause()
      return
    }
    const playing = !!attempt
    autoplay?.cancel()
    if (playing) stop()
    else void play('click')
  }, { signal })
  sound?.addEventListener('click', () => {
    if (!video || !visibleContext()) return
    if (attempt) originalAudio(video.muted)
    else {
      autoplay?.cancel()
      void play('sound')
    }
  }, { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  }, { signal })
  window.addEventListener('pagehide', suspend, { signal })

  return () => {
    if (signal.aborted) return
    events.abort()
    autoplay?.cancel()
    stop()
    host.replaceChildren()
    host.hidden = true
  }
}
