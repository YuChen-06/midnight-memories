import type { MusicContent } from '../../content/experience'
import { iconPath } from '../../content/icons'
import { playback } from './playback'
import './MusicPlayer.css'

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
}

function icon(path: string) {
  return `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="${path}"/></svg>`
}

export function mountMusic(root: HTMLElement, config: MusicContent, mode: 'auto' | 'play' | 'expand'): () => void {
  const controls = document.createElement('div')
  controls.id = 'music-controls'
  controls.innerHTML = `
    <audio preload="none"></audio>
    <div class="music-player__options">
      <input data-action="progress" type="range" min="0" step="0.1" value="0" aria-label="播放进度">
      <span data-role="time"></span>
    </div>
    <div class="music-player__options">
      <button type="button" data-action="mute"></button>
      <input data-action="volume" type="range" min="0" max="100" aria-label="音量">
      <button type="button" data-action="loop" aria-label="单曲循环" title="单曲循环">
        ${icon('M17 2l4 4-4 4M21 6H7a4 4 0 0 0-4 4v1m4 11-4-4 4-4m-4 4h14a4 4 0 0 0 4-4v-1')}
      </button>
      <button type="button" data-action="reset" aria-label="复位播放器" title="复位播放器">
        ${icon('M4 10l8-7 8 7v10h-6v-6h-4v6H4z')}
      </button>
      <button type="button" data-action="close" aria-label="最小化播放器" title="最小化播放器">
        ${icon('M5 12h14')}
      </button>
    </div>`
  const audio = controls.querySelector('audio')!
  const status = root.querySelector<HTMLElement>('[data-role="status"]')!
  const time = controls.querySelector<HTMLElement>('[data-role="time"]')!
  const play = root.querySelector<HTMLButtonElement>('[data-action="play"]')!
  const mute = controls.querySelector<HTMLButtonElement>('[data-action="mute"]')!
  const loop = controls.querySelector<HTMLButtonElement>('[data-action="loop"]')!
  const collapse = root.querySelector<HTMLButtonElement>('#music-toggle')!
  const volume = controls.querySelector<HTMLInputElement>('[data-action="volume"]')!
  const progress = controls.querySelector<HTMLInputElement>('[data-action="progress"]')!
  const player = playback(audio, config, message => {
    status.textContent = message
    syncPlay()
  }, title => { root.querySelector<HTMLElement>('[data-role="title"]')!.textContent = title })
  if (config.next) {
    loop.title = '列表循环'
    loop.setAttribute('aria-label', loop.title)
  }
  const { signal } = player
  play.disabled = !config.src?.trim()

  function syncPlay() {
    const playing = !audio.paused && !audio.error && !audio.ended
    play.querySelector('path')!.setAttribute('d', iconPath(playing ? 'pause' : 'play'))
    play.title = playing ? '暂停音乐' : '播放音乐'
    play.setAttribute('aria-label', play.title)
  }

  function syncVolume() {
    const silent = audio.muted || !audio.volume
    const waves = silent ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8m3-11q7 7 0 14'
    const label = silent ? '取消静音' : '静音'
    if (mute.title !== label) mute.innerHTML = icon(`M3 9h4l5-4v14l-5-4H3z${waves}`)
    mute.title = label
    mute.setAttribute('aria-label', mute.title)
    volume.value = String(Math.round(player.volume * 100))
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
  loop.setAttribute('aria-pressed', String(player.loop))
  loop.addEventListener('click', () => {
    player.toggleLoop()
    loop.setAttribute('aria-pressed', String(player.loop))
  }, { signal })
  function show(view: 'expanded' | 'capsule' | 'note') {
    const collapsed = view !== 'expanded'
    const note = view === 'note'
    root.toggleAttribute('data-closed', note)
    collapse.querySelector('path')!.setAttribute('d', note ? iconPath('music') : 'M6 9l6 6 6-6')
    if (note) collapse.setAttribute('aria-description', '拖动或方向键移动，Home 复位，轻点展开')
    else collapse.removeAttribute('aria-description')
    controls.inert = collapsed
    root.dataset.collapsed = String(collapsed)
    collapse.setAttribute('aria-expanded', String(!collapsed))
    collapse.title = note ? '打开播放器' : collapsed ? '展开播放器' : '收起播放器'
    collapse.setAttribute('aria-label', collapse.title)
  }
  collapse.setAttribute('aria-controls', controls.id)
  collapse.addEventListener('click', () => show(controls.inert ? 'expanded' : 'capsule'), { signal })
  controls.querySelector('[data-action="close"]')!.addEventListener('click', () => {
    show('note')
    collapse.focus({ preventScroll: true })
  }, { signal })
  audio.addEventListener('play', syncPlay, { signal })
  audio.addEventListener('volumechange', syncVolume, { signal })
  audio.addEventListener('durationchange', syncTime, { signal })
  audio.addEventListener('timeupdate', syncTime, { signal })
  syncVolume()
  syncTime()
  root.append(controls)
  show(mode === 'expand' ? 'expanded' : 'capsule')
  if (mode === 'auto') {
    void player.autoplay()
    const retry = (event: Event) => {
      if (!event.isTrusted || root.contains(event.target as Node) ||
          document.querySelector('#live .original-audio') || document.hidden) return
      void player.retryAutoplay()
    }
    document.addEventListener('click', retry, { signal })
    document.addEventListener('keydown', e => {
      if (!e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && ['Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(e.key)) retry(e)
    }, { signal })
  }
  if (mode === 'play') void player.toggle()
  return () => {
    player.dispose()
    controls.remove()
  }
}
