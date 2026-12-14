import type { LivePhotoMemory } from '../../content/manifest'

export function mountLivePhoto(host: HTMLElement, memory: LivePhotoMemory) {
  const button = document.createElement('button')
  button.textContent = 'Play Motion Photo'
  const video = document.createElement('video')
  video.preload = 'none'
  video.muted = true
  video.playsInline = true
  video.hidden = true
  host.replaceChildren(video, button)
  host.hidden = false
  function still() {
    video.hidden = true
    button.hidden = false
  }
  function unavailable() {
    still()
    button.textContent = 'Motion unavailable'
    button.disabled = true
  }
  video.onended = still
  video.onerror = unavailable
  button.onclick = async () => {
    if (!video.src) video.src = memory.videoSrc
    button.hidden = true
    try {
      await video.play()
      if (video.isConnected) video.hidden = false
    } catch {
      unavailable()
    }
  }
  return () => {
    video.onended = video.onerror = button.onclick = null
    video.pause()
    video.removeAttribute('src')
    video.load()
    host.replaceChildren()
    host.hidden = true
  }
}
