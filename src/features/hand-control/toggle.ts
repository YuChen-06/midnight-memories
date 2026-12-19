import { connect, createHandWarmup } from './connect'
import type { HandControlSnapshot, HandInput } from './contract'
import './preview.css'

export function mountHandControl(action: (input: { type: 'palm', x: number, y: number, strength: number }) => void) {
  const toggle = document.querySelector<HTMLButtonElement>('#hand')!
  const info = document.querySelector<HTMLElement>('#hand-info')!
  const enable = document.querySelector<HTMLButtonElement>('#enable-hand')!
  const status = document.querySelector<HTMLElement>('#hand-status')!
  const canvas = document.querySelector('canvas')!
  const preview = document.createElement('video')
  preview.setAttribute('aria-hidden', 'true')
  preview.disablePictureInPicture = true
  const panel = document.createElement('div')
  const fold = document.createElement('button')
  panel.id = 'hand-preview'
  panel.hidden = true
  status.after(panel)
  panel.append(status, fold)

  const events = new AbortController()
  const { signal } = events
  const warmup = createHandWarmup(signal)
  let control: ReturnType<typeof connect> | undefined
  let timer: ReturnType<typeof setTimeout>
  let tracking = false

  function showPreview(visible: boolean) {
    panel.toggleAttribute('data-collapsed', !visible)
    fold.textContent = visible ? '隐藏预览' : '显示预览'
    fold.setAttribute('aria-expanded', String(visible))
  }
  fold.addEventListener('click', () => showPreview(panel.hasAttribute('data-collapsed')), { signal })

  function input({ position, strength }: HandInput) {
    tracking = true
    action({ type: 'palm', x: position.x, y: position.y, strength })
  }

  function update({ state, source, error }: HandControlSnapshot) {
    if (source !== 'hand' && (tracking || state === 'idle' || state === 'error')) {
      tracking = false
      action({ type: 'palm', x: 0, y: 0, strength: 0 })
    }
    if (state === 'active' && toggle.dataset.state === state) return
    if (state === 'starting') {
      panel.insertBefore(preview, fold)
      showPreview(true)
    }
    const running = state === 'active' || state === 'starting'
    if (!running) {
      warmup.cancel()
      preview.remove()
    }
    toggle.dataset.state = state
    toggle.setAttribute('aria-pressed', String(running))
    toggle.setAttribute('aria-label', state === 'starting' ? '取消启用手势' : running ? '关闭手势和摄像头' : '手势互动')
    clearTimeout(timer)
    panel.hidden = status.hidden = state === 'idle'
    if (state === 'error') {
      status.textContent = error === 'Video permission denied' ? '未获摄像头授权，仍可拖动探索。'
        : error === 'Video access unavailable' ? '未找到可用的摄像头。'
        : error === 'Unsupported' ? '此浏览器暂不支持手势互动。'
        : '手势暂不可用，已关闭摄像头。'
      timer = setTimeout(() => { panel.hidden = status.hidden = true }, 5000)
    } else {
      status.textContent = state === 'starting' ? '正在准备手势…' : running ? '摄像头使用中' : ''
    }
  }

  const stop = () => {
    warmup.cancel()
    control?.stop()
  }
  toggle.hidden = !window.isSecureContext
  toggle.addEventListener('click', () => {
    if (toggle.getAttribute('aria-pressed') === 'true') stop()
    else if (info.togglePopover()) warmup.schedule()
  }, { signal })
  enable.addEventListener('click', event => {
    if (!event.isTrusted || !info.matches(':popover-open') || document.hidden || document.querySelector('dialog[open]')) return
    // Let active requests populate the HTTP cache, but never queue a second
    // download behind a Worker that is already starting.
    warmup.cancelPending()
    try {
      control ??= connect(input, update, signal, preview)
      control.start()
    } catch {
      update({ state: 'error', source: 'mouse', error: 'Unsupported' })
    }
    info.hidePopover()
    toggle.focus()
  }, { signal })
  toggle.addEventListener('focus', () => {
    if (toggle.getAttribute('aria-pressed') !== 'true') warmup.schedule()
  }, { signal })
  toggle.addEventListener('blur', () => {
    if (!info.matches(':popover-open')) warmup.cancel()
  }, { signal })
  info.addEventListener('beforetoggle', event => {
    if (event.newState === 'closed' && toggle.getAttribute('aria-pressed') !== 'true') warmup.cancel()
  }, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) warmup.cancel() }, { signal })
  window.addEventListener('pagehide', warmup.cancel, { signal })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open], :popover-open, #collection:not([hidden])')) stop()
  }, { signal })
  const dialogs = new MutationObserver(() => {
    if (document.querySelector('dialog[open]')) stop()
  })
  for (const dialog of document.querySelectorAll('dialog')) dialogs.observe(dialog, { attributeFilter: ['open'] })
  canvas.addEventListener('webglcontextlost', () => {
    stop()
    toggle.disabled = true
    info.hidePopover()
  }, { signal })
  canvas.addEventListener('webglcontextrestored', () => { toggle.disabled = false }, { signal })
  return () => {
    dialogs.disconnect()
    events.abort()
    control?.dispose()
    clearTimeout(timer)
    toggle.hidden = true
    toggle.disabled = false
    info.hidePopover()
    status.hidden = true
    panel.before(status)
    panel.remove()
  }
}
