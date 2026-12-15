import type { SceneAction } from '../../app/SceneManager'
import type { HandControlSnapshot, HandInput } from './contract'

export function mountHandControl(action: (input: SceneAction) => void) {
  const toggle = document.querySelector<HTMLButtonElement>('#hand')!
  const info = document.querySelector<HTMLElement>('#hand-info')!
  const enable = document.querySelector<HTMLButtonElement>('#enable-hand')!
  const status = document.querySelector<HTMLElement>('#hand-status')!
  const cursor = document.querySelector<HTMLElement>('#hand-cursor')!
  const live = document.querySelector<HTMLElement>('#live')!
  const events = new AbortController()
  const { signal } = events
  let control: ReturnType<typeof import('./HandControl').createHandControl> | undefined
  let pending = 0
  let timer: ReturnType<typeof setTimeout>
  let palm: number | undefined
  let pinched = false
  let selected = -Infinity
  let holding = false
  let target: Element | null = null
  let overTree = false
  let dialog: Element | null = null

  function release() {
    if (holding) live.dispatchEvent(new Event('holdend'))
    holding = pinched = false
  }
  function leave() {
    if (overTree) action({ type: 'leave' })
    overTree = false
    target?.removeAttribute('data-hand-hover')
    target = null
    cursor.hidePopover()
  }
  function clear() {
    leave()
    release()
    palm = undefined
  }
  function input({ position, gesture, timestamp }: HandInput) {
    if (gesture !== 'pinch') release()
    if (gesture === 'open-palm') {
      leave()
      if (palm === undefined) palm = position.x
      const movement = position.x - palm
      if (Math.abs(movement) > .018) {
        action({ type: 'rotate', angle: Math.max(-.055, Math.min(.055, movement * .85)) })
        palm = position.x
      }
      return
    }
    palm = undefined
    if (gesture === 'fist') return leave()
    const point = {
      clientX: (1 + position.x) * innerWidth / 2, clientY: (1 - position.y) * innerHeight / 2,
      pointerType: 'hand', buttons: 0, timeStamp: timestamp,
    }
    const active = document.querySelector('dialog[open]')
    if (active !== dialog) {
      cursor.hidePopover()
      dialog = active
    }
    if (!cursor.matches(':popover-open')) cursor.showPopover()
    cursor.style.transform = `translate(${point.clientX - 7}px,${point.clientY - 7}px)`
    const hit = document.elementFromPoint(point.clientX, point.clientY)
    const button = hit?.closest('dialog button, #collection button, #index button, #memories') ?? null
    if (target !== button) {
      target?.removeAttribute('data-hand-hover')
      target = button
      target?.setAttribute('data-hand-hover', '')
    }
    const tree = hit instanceof HTMLCanvasElement && !active
    if (tree) action({ type: 'hover', point })
    else if (overTree) action({ type: 'leave' })
    overTree = tree
    if (gesture !== 'pinch' || pinched) return
    pinched = true
    if (timestamp - selected < 500) return
    selected = timestamp
    if (hit && live.contains(hit)) {
      holding = true
      live.dispatchEvent(new Event('holdstart'))
    } else if (button instanceof HTMLButtonElement) button.click()
    else if (tree) action({ type: 'select', point })
  }
  function update({ state, source }: HandControlSnapshot) {
    if (source !== 'hand') clear()
    if (toggle.dataset.state === state) return
    toggle.dataset.state = state
    const running = state === 'active' || state === 'starting'
    toggle.setAttribute('aria-pressed', String(running))
    toggle.setAttribute('aria-label', running ? 'Stop hand control' : 'Hand control')
    clearTimeout(timer)
    status.hidden = state === 'idle'
    status.textContent = state === 'error' ? 'Camera unavailable. You can still tap or drag.'
      : state === 'starting' ? 'Preparing hand control…' : running ? 'Hand control active' : ''
    if (state === 'error') timer = setTimeout(() => { status.hidden = true }, 5000)
  }
  function stop() {
    pending++
    control?.stop()
    update({ state: 'idle', source: 'mouse' })
  }
  toggle.hidden = !window.isSecureContext
  toggle.addEventListener('click', () => {
    if (toggle.getAttribute('aria-pressed') === 'true') stop()
    else info.togglePopover()
  }, { signal })
  enable.addEventListener('click', async event => {
    if (!event.isTrusted || !info.matches(':popover-open') || document.hidden) return
    info.hidePopover()
    toggle.focus()
    const attempt = ++pending
    selected = -Infinity
    update({ state: 'starting', source: 'mouse' })
    try {
      const { connect } = await import('./connect')
      if (pending !== attempt || signal.aborted || document.hidden) return
      control ??= connect(input, update, signal)
      control.start()
    } catch {
      if (pending === attempt) update({ state: 'error', source: 'mouse' })
    }
  }, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() }, { signal })
  window.addEventListener('pagehide', stop, { signal })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open], :popover-open:not(#hand-cursor)') &&
      toggle.getAttribute('aria-pressed') === 'true' && document.querySelector<HTMLElement>('#collection')!.hidden) stop()
  }, { signal })
  document.querySelector('canvas')!.addEventListener('webglcontextlost', stop, { signal })
  return () => {
    stop()
    events.abort()
    control?.dispose()
    toggle.hidden = true
    info.hidePopover()
  }
}
