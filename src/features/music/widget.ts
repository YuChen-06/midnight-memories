import { iconPath } from '../../content/icons'
import type { MusicContent } from '../../content/experience'
import './widget.css'

export function musicWidget(host: HTMLElement, toggle: HTMLButtonElement, config: MusicContent, signal: AbortSignal) {
  const root = document.createElement('section')
  root.className = 'music-player'
  root.setAttribute('aria-label', '音乐播放器')
  root.innerHTML = `
    <div class="music-player__head">
      <button type="button" data-action="play" aria-label="播放音乐">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${iconPath('play')}"/></svg>
      </button>
      <div class="music-player__meta" tabindex="0" role="group" aria-label="移动播放器"
           aria-description="方向键移动，Home 复位" title="拖动或长按移动 · 方向键微调 · Home 复位">
        <strong data-role="title"></strong><span data-role="status" role="status"></span>
      </div>
    </div>`
  const play = root.querySelector<HTMLButtonElement>('[data-action="play"]')!
  toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path/></svg>'
  root.querySelector('strong')!.textContent = config.title
  play.parentElement!.append(toggle)
  host.replaceChildren(root)
  host.hidden = false

  function reset(closed = false) {
    play.disabled = !config.src?.trim()
    play.title = '播放音乐'
    play.setAttribute('aria-label', play.title)
    play.querySelector('path')!.setAttribute('d', iconPath('play'))
    root.toggleAttribute('data-closed', closed)
    toggle.querySelector('path')!.setAttribute('d', closed ? iconPath('music') : 'M6 9l6 6 6-6')
    root.dataset.collapsed = 'true'
    toggle.disabled = false
    toggle.title = '打开播放器'
    toggle.setAttribute('aria-label', toggle.title)
    toggle.setAttribute('aria-expanded', 'false')
    toggle.removeAttribute('aria-controls')
    root.querySelector('[data-role="status"]')!.textContent = ''
  }
  reset()
  movable(host, root, signal)
  return { root, play, reset }
}

function movable(host: HTMLElement, root: HTMLElement, signal: AbortSignal) {
  const obstacles = [...document.querySelectorAll<HTMLElement>('#collection, .hints, .tools, #hand-preview')]
  let reserved: DOMRect[] = []
  let edgesX: number[] = []
  let edgesY: number[] = []
  let maxX = 0
  let maxY = 0
  let ratioX = 0
  let ratioY = 1
  let left = 0
  let top = 0
  let drag: { id: number; startX: number; startY: number; left: number; top: number; touch: boolean } | undefined
  let hold: number | undefined

  function free(horizontal: number, vertical: number) {
    for (const rect of reserved) {
      if (horizontal > rect.left && horizontal < rect.right && vertical > rect.top && vertical < rect.bottom) return false
    }
    return true
  }

  function place(nextLeft: number, nextTop: number) {
    left = Math.max(0, Math.min(nextLeft, maxX))
    top = Math.max(0, Math.min(nextTop, maxY))
    if (!free(left, top)) {
      edgesX[0] = left
      edgesY[0] = top
      let distance = Infinity
      for (const horizontal of edgesX) {
        for (const vertical of edgesY) {
          if (!free(horizontal, vertical)) continue
          const shift = Math.hypot(horizontal - nextLeft, vertical - nextTop)
          if (shift < distance) {
            distance = shift
            left = horizontal
            top = vertical
          }
        }
      }
    }
    root.style.setProperty('--edge-light', (18 + 64 * left / Math.max(1, maxX)) + '%')
    root.style.transform = `translate(${left}px, ${top}px)`
  }

  function remember() {
    if (maxX) ratioX = left / maxX
    if (maxY) ratioY = top / maxY
  }

  function finish(event?: PointerEvent) {
    if (!drag || (event && event.pointerId !== drag.id)) return
    const id = drag.id
    drag = undefined
    window.clearTimeout(hold)
    if (root.hasPointerCapture(id)) root.releasePointerCapture(id)
    if (event?.type === 'pointerup' && root.hasAttribute('data-dragging')) remember()
    else place(maxX * ratioX, maxY * ratioY)
    delete root.dataset.dragging
  }

  function measure(entries: ResizeObserverEntry[] = []) {
    // A drag can take over while the controls are still unfolding.
    if (entries.some(entry => entry.target !== root)) finish()
    const bounds = host.getBoundingClientRect()
    const box = root.getBoundingClientRect()
    maxX = Math.max(0, bounds.width - box.width)
    maxY = Math.max(0, bounds.height - box.height)
    reserved = obstacles.map(item => item.getBoundingClientRect()).filter(rect => rect.width && rect.height)
      .map(rect => new DOMRect(rect.left - bounds.left - box.width - 6, rect.top - bounds.top - box.height - 6,
        rect.width + box.width + 12, rect.height + box.height + 12))
    edgesX = [0, ...reserved.flatMap(rect => [rect.left, rect.right]).filter(edge => edge >= 0 && edge <= maxX)]
    edgesY = [0, ...reserved.flatMap(rect => [rect.top, rect.bottom]).filter(edge => edge >= 0 && edge <= maxY)]
    if (drag) place(left, top)
    else place(maxX * ratioX, maxY * ratioY)
  }

  root.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0 || !(event.target instanceof Element) ||
      event.target.closest('button, input')) return
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, left, top, touch: event.pointerType === 'touch' }
    root.setPointerCapture(drag.id)
    if (drag.touch) hold = window.setTimeout(() => { root.dataset.dragging = 'true' }, 180)
  }, { signal })
  root.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    if (!root.hasAttribute('data-dragging')) {
      const distance = Math.hypot(deltaX, deltaY)
      if (drag.touch) {
        if (distance > 8) finish()
        return
      }
      if (distance < 4) return
      root.dataset.dragging = 'true'
    }
    place(drag.left + deltaX, drag.top + deltaY)
  }, { signal })
  root.addEventListener('pointerup', finish, { signal })
  root.addEventListener('pointercancel', finish, { signal })
  root.addEventListener('lostpointercapture', finish, { signal })
  window.addEventListener('blur', () => finish(), { signal })

  function resetPosition() {
    ratioX = 0
    ratioY = 1
    place(0, maxY)
  }
  root.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('[data-action="reset"]')) resetPosition()
  }, { signal })
  root.querySelector<HTMLElement>('.music-player__meta')!.addEventListener('keydown', event => {
    if (drag) return
    switch (event.key) {
      case 'ArrowRight': place(left + 24, top); break
      case 'ArrowLeft': place(left - 24, top); break
      case 'ArrowUp': place(left, top - 24); break
      case 'ArrowDown': place(left, top + 24); break
      case 'Home': resetPosition(); break
      default: return
    }
    if (event.key !== 'Home') remember()
    event.preventDefault()
    event.stopPropagation()
  }, { signal })
  const observer = new ResizeObserver(measure)
  for (const item of [host, root, ...obstacles]) observer.observe(item)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    finish()
  }, { once: true })
  measure()
}
