import type { MotionVideoMemory } from '../../content/manifest'
import { lowerMusicForOriginal } from '../music/playback.ts'

export function moviePolicy(type: string, site: string, selected: boolean, paused: boolean, saveData: boolean) {
  if (type !== 'motion-video' || !['primary', 'demo', 'pages'].includes(site)) return 'legacy'
  return selected && !paused && !saveData ? 'auto' : 'manual'
}

// One visit owns one element. No module await between the selection and play().
export function mountMovie(host: HTMLElement, movie: MotionVideoMemory, auto: boolean, signal: AbortSignal) {
  const video = document.createElement('video')
  const play = document.createElement('button')
  const sound = document.createElement('button')
  const seek = document.createElement('input')
  const options = { signal }
  let audible = movie.hasAudio !== false
  let muted = !audible
  let active = false
  let generation = 0
  let restore: (() => void) | undefined
  video.playsInline = true
  video.loop = false
  video.preload = 'none'
  video.defaultPlaybackRate = video.playbackRate = 1
  video.hidden = seek.hidden = true
  play.type = sound.type = 'button'
  play.textContent = '播放视频'
  sound.className = 'original-audio'
  seek.type = 'range'
  seek.step = '.1'
  seek.setAttribute('aria-label', '视频进度')
  host.replaceChildren(video, play, sound, seek)
  host.hidden = false

  function sync() {
    sound.hidden = !audible
    sound.textContent = video.muted ? '开启原声' : '关闭原声'
    sound.setAttribute('aria-pressed', String(!video.muted))
    if (active && audible && !video.paused && !video.muted && video.volume > 0) {
      restore ??= lowerMusicForOriginal()
    } else {
      restore?.()
      restore = undefined
    }
  }

  function reset(label: string) {
    generation++
    active = false
    video.pause()
    video.hidden = seek.hidden = true
    if (video.src) {
      video.removeAttribute('src')
      video.load()
    }
    play.textContent = label
    sync()
  }

  async function start() {
    if (signal.aborted || document.hidden) return
    const id = ++generation
    video.muted = muted
    if (!video.src) video.src = movie.videoSrc
    video.hidden = false
    sync()
    try {
      try {
        await video.play()
      } catch (error) {
        if (id !== generation) return
        if (!(error instanceof DOMException && error.name === 'NotAllowedError') || video.muted) throw error
        video.muted = muted = true
        sync()
        await video.play()
      }
    } catch (error) {
      if (id !== generation) return
      const reason = error instanceof DOMException ? error.name : ''
      reset(reason === 'NotSupportedError' ? '格式不支持' : reason === 'NetworkError' ? '重试视频' : '播放视频')
    }
  }

  video.addEventListener('loadedmetadata', () => {
    if (!video.src || !Number.isFinite(video.duration)) return
    const tracks = (video as HTMLVideoElement & { audioTracks?: { length: number } }).audioTracks
    if (tracks?.length === 0) audible = false
    seek.max = String(video.duration)
    seek.value = '0'
    seek.hidden = false
    sync()
  }, options)
  video.addEventListener('timeupdate', () => { seek.value = String(video.currentTime) }, options)
  video.addEventListener('volumechange', sync, options)
  video.addEventListener('playing', () => {
    if (!video.src || video.paused) return
    active = true
    play.textContent = '暂停'
    sync()
  }, options)
  video.addEventListener('pause', () => {
    if (!video.src || !video.paused) return
    active = false
    play.textContent = '继续'
    sync()
  }, options)
  video.addEventListener('error', () => {
    if (video.error) reset(video.error.code === 4 ? '格式不支持' : '重试视频')
  }, options)
  video.addEventListener('ended', () => reset('重播'), options)
  seek.addEventListener('input', () => { video.currentTime = Number(seek.value) }, options)
  play.addEventListener('click', () => {
    if (video.paused) void start()
    else { generation++; video.pause() }
  }, options)
  sound.addEventListener('click', () => {
    muted = video.muted = !video.muted
    sync()
  }, options)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && video.src) reset('播放视频')
  }, options)
  window.addEventListener('pagehide', () => reset('播放视频'), options)
  signal.addEventListener('abort', () => {
    reset('播放视频')
    host.replaceChildren()
    host.hidden = true
  }, { once: true })
  video.muted = muted
  sync()
  if (auto) void start()
}
