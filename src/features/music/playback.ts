import type { MusicContent } from '../../content/experience'

export function playback(audio: HTMLAudioElement, config: MusicContent, report: (status: string) => void) {
  const src = config.src?.trim()
  const volume = config.volume ?? 0.6
  audio.preload = 'none'
  audio.loop = config.loop ?? true
  audio.volume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.6
  let lastVolume = audio.volume || 0.6
  let request = 0
  let disposed = false

  const events = new AbortController()
  const { signal } = events
  const failed = 'Track unavailable. Press play to retry.'
  report(src ? 'Ready to play' : 'No track available')
  audio.addEventListener('playing', () => report('Playing'), { signal })
  audio.addEventListener('waiting', () => {
    if (!audio.paused) report('Buffering…')
  }, { signal })
  audio.addEventListener('pause', () => {
    if (audio.paused && !audio.ended && !audio.error) report('Paused')
  }, { signal })
  audio.addEventListener('ended', () => report('Finished'), { signal })
  audio.addEventListener('error', () => {
    request++
    report(failed)
  }, { signal })

  return {
    signal,
    async toggle() {
      if (disposed || !src) return
      const attempt = ++request
      if (!audio.paused && !audio.error) {
        audio.pause()
        return
      }
      if (!audio.src || audio.error) audio.src = src
      report('Loading…')
      try {
        await audio.play()
      } catch {
        if (attempt === request) report(audio.error ? failed : 'Playback blocked. Press play to retry.')
      }
    },
    setVolume(value: number) {
      audio.volume = value
      if (value > 0) {
        lastVolume = value
        audio.muted = false
      }
    },
    toggleMute() {
      if (!audio.volume) {
        audio.volume = lastVolume
        audio.muted = false
      } else {
        audio.muted = !audio.muted
      }
    },
    dispose() {
      disposed = true
      request++
      events.abort()
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    },
  }
}
