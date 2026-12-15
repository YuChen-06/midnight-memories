import type { MusicContent } from '../../content/experience'
import { iconPath } from '../../content/icons'
import { playback } from './playback'
import './MusicPlayer.css'

let disposePlayer: (() => void) | undefined

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
}

function icon(path: string) {
  return `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="${path}"/></svg>`
}

export function mountMusic(host: HTMLElement, config: MusicContent): () => void {
  disposePlayer?.()
  const root = host.ownerDocument.createElement('section')
  root.className = 'music-player'
  root.setAttribute('aria-label', 'Music player')
  root.innerHTML = `
    <audio preload="none"></audio>
    <div class="music-player__head">
      <button type="button" data-action="play"></button>
      <div class="music-player__meta">
        <strong data-role="title"></strong>
        <output data-role="status" aria-live="polite"></output>
      </div>
      <button type="button" data-action="collapse" aria-label="Collapse music player" aria-expanded="true" aria-controls="music-controls">
        ${icon('M6 9l6 6 6-6')}
      </button>
      <button type="button" data-action="close" aria-label="Close music player">
        ${icon('M6 6l12 12M6 18L18 6')}
      </button>
    </div>
    <div id="music-controls">
      <input data-action="progress" type="range" min="0" step="0.1" value="0" aria-label="Track progress">
      <div class="music-player__options">
        <span data-role="time"></span>
        <button type="button" data-action="mute"></button>
        <input data-action="volume" type="range" min="0" max="100" aria-label="Volume">
        <button type="button" data-action="loop" aria-label="Loop track">
          ${icon('M17 2l4 4-4 4M21 6H7a4 4 0 0 0-4 4v1m4 11-4-4 4-4m-4 4h14a4 4 0 0 0 4-4v-1')}
        </button>
      </div>
    </div>`

  const audio = root.querySelector('audio')!
  const status = root.querySelector('output')!
  const time = root.querySelector<HTMLElement>('[data-role="time"]')!
  const controls = root.querySelector<HTMLElement>('#music-controls')!
  const play = root.querySelector<HTMLButtonElement>('[data-action="play"]')!
  const mute = root.querySelector<HTMLButtonElement>('[data-action="mute"]')!
  const loop = root.querySelector<HTMLButtonElement>('[data-action="loop"]')!
  const collapse = root.querySelector<HTMLButtonElement>('[data-action="collapse"]')!
  const close = root.querySelector<HTMLButtonElement>('[data-action="close"]')!
  const volume = root.querySelector<HTMLInputElement>('[data-action="volume"]')!
  const progress = root.querySelector<HTMLInputElement>('[data-action="progress"]')!
  root.querySelector('strong')!.textContent = config.title
  const player = playback(audio, config, message => {
    status.textContent = message
    syncPlay()
  })
  const { signal } = player
  play.disabled = !config.src?.trim()

  function syncPlay() {
    const playing = !audio.paused && !audio.error && !audio.ended
    play.innerHTML = icon(iconPath(playing ? 'pause' : 'play'))
    play.setAttribute('aria-label', playing ? 'Pause track' : 'Play track')
  }

  function syncVolume() {
    const silent = audio.muted || !audio.volume
    const waves = silent ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8m3-11q7 7 0 14'
    mute.innerHTML = icon(`M3 9h4l5-4v14l-5-4H3z${waves}`)
    mute.setAttribute('aria-label', silent ? 'Unmute track' : 'Mute track')
    volume.value = String(Math.round(audio.volume * 100))
    volume.style.setProperty('--fill', `${volume.value}%`)
    volume.setAttribute('aria-valuetext', `${volume.value}%`)
  }

  function syncTime() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0
    progress.disabled = !duration
    progress.max = String(duration)
    progress.value = String(audio.currentTime)
    progress.style.setProperty('--fill', duration ? `${100 * audio.currentTime / duration}%` : '0%')
    time.textContent = `${formatTime(audio.currentTime)} / ${duration ? formatTime(duration) : '–:––'}`
    progress.setAttribute('aria-valuetext', time.textContent)
  }

  play.addEventListener('click', player.toggle, { signal })
  mute.addEventListener('click', player.toggleMute, { signal })
  volume.addEventListener('input', () => player.setVolume(volume.valueAsNumber / 100), { signal })
  progress.addEventListener('input', () => {
    audio.currentTime = progress.valueAsNumber
    syncTime()
  }, { signal })
  loop.setAttribute('aria-pressed', String(audio.loop))
  loop.addEventListener('click', () => {
    audio.loop = !audio.loop
    loop.setAttribute('aria-pressed', String(audio.loop))
  }, { signal })
  collapse.addEventListener('click', () => {
    controls.hidden = !controls.hidden
    close.hidden = controls.hidden
    root.dataset.collapsed = String(controls.hidden)
    collapse.setAttribute('aria-expanded', String(!controls.hidden))
    collapse.setAttribute('aria-label', controls.hidden ? 'Expand music player' : 'Collapse music player')
  }, { signal })
  audio.addEventListener('play', syncPlay, { signal })
  audio.addEventListener('volumechange', syncVolume, { signal })
  audio.addEventListener('durationchange', syncTime, { signal })
  audio.addEventListener('timeupdate', syncTime, { signal })
  syncVolume()
  syncTime()
  host.replaceChildren(root)
  host.hidden = false

  disposePlayer = () => {
    if (signal.aborted) return
    player.dispose()
    if (root.parentNode === host) {
      root.remove()
      host.hidden = true
    }
    disposePlayer = undefined
  }
  return disposePlayer
}
