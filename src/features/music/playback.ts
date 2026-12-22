import type { MusicContent } from '../../content/experience'

let interruptMusic: (() => (() => void) | undefined) | undefined

export function pauseMusicForOriginal() {
  return interruptMusic?.()
}

export function playback(audio: HTMLAudioElement, config: MusicContent, report: (status: string) => void, rename?: (title: string) => void) {
  const first = config.src?.trim()
  let src = first
  let loop = config.loop ?? true
  const volume = config.volume ?? 0.6
  audio.preload = 'none'
  audio.loop = !config.next && loop
  audio.volume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.6
  let lastVolume = audio.volume || 0.6
  let level = audio.volume
  let fade: ReturnType<typeof setInterval> | undefined
  let retry = false
  let adjusted = false
  let request = 0

  const events = new AbortController()
  const { signal } = events
  const failed = '加载失败，点播放重试'
  report(src ? '待播放' : '暂无音乐')
  audio.addEventListener('playing', () => report('播放中'), { signal })
  audio.addEventListener('waiting', () => {
    if (!audio.paused) report('缓冲中…')
  }, { signal })
  audio.addEventListener('pause', () => {
    if (audio.paused && !audio.ended && !audio.error) {
      stopFade()
      report('已暂停')
    }
  }, { signal })
  audio.addEventListener('ended', () => {
    stopFade()
    if (config.next && first && (src === first || loop)) {
      const track = src === first ? config.next : { src: first, title: config.title }
      src = track.src
      rename?.(track.title)
      audio.src = src
      void start(false)
    } else report('播放完毕')
  }, { signal })
  audio.addEventListener('error', () => {
    request++
    retry = false
    stopFade()
    report(failed)
  }, { signal })

  function stopFade() {
    clearInterval(fade)
    fade = undefined
    audio.volume = level
  }

  async function start(automatic: boolean, mayRetry = false) {
    if (signal.aborted || !src) return
    const attempt = ++request
    retry = false
    if (!audio.src || audio.error) audio.src = src
    if (automatic) audio.volume = level * .08
    report('加载中…')
    try {
      await audio.play()
    } catch (error) {
      if (attempt !== request) return
      stopFade()
      const blocked = !audio.error && error instanceof DOMException && error.name === 'NotAllowedError'
      retry = blocked && mayRetry && !adjusted
      report(blocked ? '已暂停，点播放开启' : failed)
      return
    }
    if (attempt !== request || audio.paused || audio.volume >= level) return
    const began = performance.now()
    fade = setInterval(() => {
      const progress = (performance.now() - began) / 1600
      if (progress >= 1 || audio.paused) stopFade()
      else audio.volume = level * (.08 + .92 * progress)
    }, 50)
  }

  // Resume only the track we interrupted, unless a newer music action took over.
  function interrupt() {
    // Firefox can report a decode error while its buffered track is still advancing.
    if (audio.paused || audio.ended || audio.muted || !level) return
    const resumable = !audio.error || audio.readyState >= 2
    const interrupted = ++request
    audio.pause()
    stopFade()
    return () => {
      if (resumable && request === interrupted && audio.paused && !audio.ended) void start(false)
    }
  }
  interruptMusic = interrupt

  return {
    signal,
    get loop() { return loop },
    toggleLoop() {
      loop = !loop
      audio.loop = !config.next && loop
    },
    get volume() { return level },
    autoplay() {
      if (!request && !adjusted) return start(true, true)
    },
    retryAutoplay() {
      if (retry && audio.paused && !audio.muted && level > 0) return start(true)
    },
    async toggle() {
      if (signal.aborted || !src) return
      if (!audio.paused && !audio.error) {
        request++
        audio.pause()
        stopFade()
        return
      }
      return start(false)
    },
    setVolume(value: number) {
      adjusted = true
      retry = false
      level = value
      stopFade()
      if (value > 0) {
        lastVolume = value
        audio.muted = false
      }
    },
    toggleMute() {
      adjusted = true
      retry = false
      if (!level) {
        level = lastVolume
        audio.muted = false
      } else {
        audio.muted = !audio.muted
      }
      stopFade()
    },
    dispose() {
      if (interruptMusic === interrupt) interruptMusic = undefined
      request++
      events.abort()
      clearInterval(fade)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    },
  }
}
