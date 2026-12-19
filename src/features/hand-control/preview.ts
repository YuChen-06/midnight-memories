import { iconPath } from '../../content/icons'
import './preview.css'

export function mountPreview(status: HTMLElement, stop: () => void, signal: AbortSignal) {
  const panel = document.createElement('div')
  panel.id = 'hand-preview'
  panel.hidden = true
  status.after(panel)
  panel.append(status)
  const video = document.createElement('video')
  video.setAttribute('aria-hidden', 'true')
  video.disablePictureInPicture = true

  function button(name: string, icon: string) {
    const item = document.createElement('button')
    item.type = 'button'
    panel.append(item)
    label(item, name, icon)
    return item
  }
  function label(item: HTMLButtonElement, name: string, icon: string) {
    item.title = name
    item.setAttribute('aria-label', name)
    item.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path d="${icon === 'fold' ? 'M5 12h14' : iconPath(icon)}"/></svg>`
  }
  const zoom = button('放大预览', 'expand')
  zoom.className = 'preview-zoom'
  const fold = button('收起预览', 'fold')
  const close = button('关闭摄像头', 'close')
  close.addEventListener('click', () => {
    stop()
    document.getElementById('hand')?.focus({ preventScroll: true })
  }, { signal })
  function enlarge(large: boolean) {
    panel.toggleAttribute('data-large', large)
    label(zoom, large ? '缩小预览' : '放大预览', large ? 'shrink' : 'expand')
  }
  zoom.addEventListener('click', () => enlarge(!panel.hasAttribute('data-large')), { signal })
  function collapse(hidden: boolean) {
    panel.toggleAttribute('data-collapsed', hidden)
    fold.setAttribute('aria-expanded', String(!hidden))
    label(fold, hidden ? '摄像头使用中，显示预览' : '收起预览', hidden ? 'hand' : 'fold')
  }
  fold.setAttribute('aria-description', '收起后拖动或按方向键移动，Home 复位')

  const header = document.querySelector('header')!
  const footer = document.querySelector('footer')!
  const obstacles = [...document.querySelectorAll('.tools, .brand, #collection, .hints')]
  let x = 1, y = 1
  let drag: { id: number, left: number, top: number, dx: number, dy: number } | undefined
  let suppressClick = false

  function place(left?: number, top?: number) {
    if (panel.hidden) return
    const bounds = header.getBoundingClientRect()
    const bottom = footer.getBoundingClientRect().bottom
    const { width, height } = panel.getBoundingClientRect()
    const maxX = Math.max(0, bounds.width - width)
    const maxY = Math.max(0, bottom - bounds.top - height)
    const targetX = left ?? bounds.left + x * maxX
    const targetY = top ?? bounds.top + y * maxY
    let px = Math.min(bounds.left + maxX, Math.max(bounds.left, targetX))
    let py = Math.min(bounds.top + maxY, Math.max(bounds.top, targetY))
    for (const item of obstacles) {
      const r = item.getBoundingClientRect()
      if (!r.width || px + width <= r.left - 6 || px >= r.right + 6 ||
        py + height <= r.top - 6 || py >= r.bottom + 6) continue
      const options = [[r.left - width - 6, py], [r.right + 6, py], [px, r.top - height - 6], [px, r.bottom + 6]]
      let best = Infinity
      for (const [a, b] of options) {
        if (a < bounds.left || a > bounds.left + maxX || b < bounds.top || b > bounds.top + maxY) continue
        const distance = Math.hypot(a - targetX, b - targetY)
        if (distance < best) { px = a; py = b; best = distance }
      }
    }
    if (left !== undefined && maxX) x = (px - bounds.left) / maxX
    if (top !== undefined && maxY) y = (py - bounds.top) / maxY
    panel.style.transform = `translate(${px + width - bounds.right}px,${py + height - bottom}px)`
  }
  const notify = () => panel.dispatchEvent(new Event('previewmove'))
  function layout() {
    panel.style.setProperty('--video-width', Math.sqrt(innerWidth * innerHeight * .01 * 4 / 3) + 'px')
    place()
    notify()
  }
  const observer = new ResizeObserver(layout)
  for (const item of [panel, ...obstacles]) observer.observe(item)
  window.addEventListener('resize', layout, { signal })
  window.addEventListener('pointerdown', event => {
    if (drag && event.pointerId !== drag.id) finish()
  }, { signal, capture: true })
  fold.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button || drag || !panel.hasAttribute('data-collapsed')) return
    suppressClick = false
    const { left, top } = panel.getBoundingClientRect()
    drag = { id: e.pointerId, left, top, dx: e.clientX - left, dy: e.clientY - top }
    fold.setPointerCapture(e.pointerId)
  }, { signal })
  fold.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return
    const left = e.clientX - drag.dx, top = e.clientY - drag.dy
    if (!suppressClick && Math.hypot(left - drag.left, top - drag.top) < 5) return
    suppressClick = true
    panel.dataset.dragging = ''
    place(left, top)
  }, { signal })
  function finish(e?: PointerEvent) {
    if (!drag || (e && drag.id !== e.pointerId)) return
    const { id } = drag
    drag = undefined
    delete panel.dataset.dragging
    if (fold.hasPointerCapture(id)) fold.releasePointerCapture(id)
    if (suppressClick) notify()
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    fold.addEventListener(type, finish, { signal })
  }
  window.addEventListener('blur', () => finish(), { signal })
  fold.addEventListener('click', event => {
    if (event.detail && suppressClick) { suppressClick = false; return }
    collapse(!panel.hasAttribute('data-collapsed'))
  }, { signal })
  fold.addEventListener('keydown', e => {
    if (!panel.hasAttribute('data-collapsed') || drag) return
    const { left, top } = panel.getBoundingClientRect()
    switch (e.key) {
      case 'ArrowLeft': place(left - 24, top); break
      case 'ArrowRight': place(left + 24, top); break
      case 'ArrowUp': place(left, top - 24); break
      case 'ArrowDown': place(left, top + 24); break
      case 'Home': x = y = 1; place(); break
      default: return
    }
    e.preventDefault()
    e.stopPropagation()
    notify()
  }, { signal })
  signal.addEventListener('abort', () => {
    observer.disconnect()
    finish()
    panel.before(status)
    panel.remove()
  }, { once: true })
  function start() {
    panel.insertBefore(video, zoom)
    enlarge(false)
    collapse(false)
    suppressClick = false
  }
  return { panel, video, start, finish }
}
