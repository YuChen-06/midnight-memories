import { iconPath } from '../../content/icons'
import type { MusicContent } from '../../content/experience'
import './widget.css'

export function musicWidget(host: HTMLElement, toggle: HTMLButtonElement, config: MusicContent, signal: AbortSignal) {
  const root = document.createElement('section')
  root.className = 'music-player'
  root.setAttribute('aria-label', 'Music player')
  root.innerHTML = `
    <div class="music-player__head">
      <button type="button" data-action="drag" aria-label="Move music player" aria-description="Use arrow keys to dock. Home resets position." title="Drag or use arrow keys · Home to reset">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1"/></svg>
      </button>
      <button type="button" data-action="play" aria-label="Play track">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${iconPath('play')}"/></svg>
      </button>
    </div>`
  const handle = root.querySelector<HTMLButtonElement>('[data-action="drag"]')!
  const play = root.querySelector<HTMLButtonElement>('[data-action="play"]')!
  toggle.innerHTML = `
    <span class="music-player__meta"><strong data-role="title"></strong><span data-role="status" role="status"></span></span>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>`
  toggle.querySelector('strong')!.textContent = config.title
  play.parentElement!.append(toggle)
  host.replaceChildren(root)
  host.hidden = false

  function reset(closed = false) {
    play.disabled = !config.src?.trim()
    play.title = 'Play track'
    play.setAttribute('aria-label', play.title)
    play.querySelector('path')!.setAttribute('d', iconPath('play'))
    root.toggleAttribute('data-closed', closed)
    toggle.querySelector('path')!.setAttribute('d', closed ? iconPath('music') : 'M6 9l6 6 6-6')
    root.dataset.collapsed = 'true'
    toggle.disabled = false
    toggle.title = `Open music player · ${config.title}`
    toggle.setAttribute('aria-label', 'Open music player')
    toggle.setAttribute('aria-expanded', 'false')
    toggle.removeAttribute('aria-controls')
    toggle.querySelector('[data-role="status"]')!.textContent = ''
  }
  reset()
  dock(host, root, handle, signal)
  return { root, play, reset }
}

function dock(host: HTMLElement, root: HTMLElement, handle: HTMLButtonElement, signal: AbortSignal) {
  let right = false
  let bottom = true
  let drag: { id: number; offsetX: number; offsetY: number } | undefined
  const obstacles = [...document.querySelectorAll<HTMLElement>('#memories, #collection, .hints')]
  let bounds: DOMRect
  let reserved: DOMRect[] = []
  let maxX = 0
  let maxY = 0

  function position(left: number, top: number) {
    const offset = Math.max(0, Math.min(left, maxX))
    const start = bounds.left + offset
    let limit = Math.min(top, maxY)
    for (const rect of reserved) {
      if (bounds.top + limit >= rect.bottom + 8) continue
      if (rect.right + 8 > start && rect.left - 8 < start + bounds.width - maxX) {
        limit = Math.min(limit, maxY - (bounds.bottom - rect.top + 8))
      }
    }
    root.style.transform = `translate(${offset}px, ${Math.max(0, limit)}px)`
  }

  function snap(animate = false) {
    root.toggleAttribute('data-snap', animate)
    position(right ? maxX : 0, bottom ? maxY : 0)
  }

  function measure() {
    bounds = host.getBoundingClientRect()
    const box = root.getBoundingClientRect()
    maxX = Math.max(0, bounds.width - box.width)
    maxY = Math.max(0, bounds.height - box.height)
    reserved = obstacles.map(item => item.getBoundingClientRect()).filter(rect => rect.width)
      .sort((first, second) => second.top - first.top)
    if (drag && handle.hasPointerCapture(drag.id)) handle.releasePointerCapture(drag.id)
    drag = undefined
    delete root.dataset.dragging
    snap()
  }

  handle.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return
    const box = root.getBoundingClientRect()
    drag = { id: event.pointerId, offsetX: event.clientX - box.left, offsetY: event.clientY - box.top }
    handle.setPointerCapture(event.pointerId)
    root.dataset.dragging = 'true'
    root.removeAttribute('data-snap')
    position(box.left - bounds.left, box.top - bounds.top)
  }, { signal })
  handle.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return
    position(event.clientX - bounds.left - drag.offsetX, event.clientY - bounds.top - drag.offsetY)
  }, { signal })
  function finish(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return
    if (event.type === 'pointerup') {
      right = event.clientX - bounds.left - drag.offsetX > maxX / 2
      bottom = event.clientY - bounds.top - drag.offsetY > maxY / 2
    }
    drag = undefined
    delete root.dataset.dragging
    snap(true)
  }
  handle.addEventListener('pointerup', finish, { signal })
  handle.addEventListener('pointercancel', finish, { signal })
  handle.addEventListener('lostpointercapture', finish, { signal })
  handle.addEventListener('keydown', event => {
    if (drag) return
    switch (event.key) {
      case 'ArrowRight': right = true; break
      case 'ArrowLeft': right = false; break
      case 'ArrowUp': bottom = false; break
      case 'ArrowDown': bottom = true; break
      case 'Enter':
      case ' ':
      case 'Home': right = false; bottom = true; break
      default: return
    }
    event.preventDefault()
    event.stopPropagation()
    snap(true)
  }, { signal })
  const observer = new ResizeObserver(measure)
  for (const item of [host, root, ...obstacles]) observer.observe(item)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    if (drag && handle.hasPointerCapture(drag.id)) handle.releasePointerCapture(drag.id)
  }, { once: true })
  measure()
}
