import type { MusicContent } from '../../content/experience'

let duckMusic: (() => (() => void) | undefined) | undefined

export function lowerMusicForOriginal() {
  return duckMusic?.()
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
  let gain = 1
  let intro = 1
  let ramp: ReturnType<typeof setInterval> | undefined
  let owner = 0
  let lowered = false
  let resume: number | undefined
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
    intro = 1
    applyVolume()
  }

  async function start(automatic: boolean, mayRetry = false) {
    if (signal.aborted || !src) return
    const attempt = ++request
    retry = false
    if (!audio.src || audio.error) audio.src = src
    if (automatic) { intro = .08; applyVolume() }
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
    if (attempt !== request || audio.paused || intro === 1) return
    const began = performance.now()
    fade = setInterval(() => {
      const progress = (performance.now() - began) / 1600
      if (progress >= 1 || audio.paused) stopFade()
      else { intro = .08 + .92 * progress; applyVolume() }
    }, 50)
  }

  function applyVolume() {
    const value = level * intro * gain
    audio.volume = value
    // Some mobile media stacks expose a read-only effective volume.
    if (lowered && !audio.paused && !audio.muted && Math.abs(audio.volume - value) > .01) {
      resume = ++request
      audio.pause()
    }
  }

  function rampTo(target: number, duration: number) {
    clearInterval(ramp)
    const from = gain
    const began = performance.now()
    ramp = setInterval(() => {
      const t = Math.min(1, (performance.now() - began) / duration)
      gain = from + (target - from) * t
      if (t === 1) clearInterval(ramp)
      applyVolume()
    }, 20)
  }

  function lower() {
    const id = ++owner
    lowered = true
    rampTo(.18, 200)
    return () => {
      if (id !== owner || signal.aborted || !lowered) return
      lowered = false
      rampTo(1, 440)
      if (resume === request && audio.paused && !audio.ended && !document.hidden) void start(false)
      resume = undefined
    }
  }
  duckMusic = lower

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
      if (retry && !lowered && audio.paused && !audio.muted && level > 0) return start(true)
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
      if (duckMusic === lower) duckMusic = undefined
      request++
      events.abort()
      clearInterval(ramp)
      clearInterval(fade)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    },
  }
}
