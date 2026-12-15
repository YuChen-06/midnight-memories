import { validateManifest } from '../content/manifest'
import { type RuntimeConfig, validPin } from '../content/config'
import { musicWidget } from '../features/music/widget'

export async function launch(signal: AbortSignal, config: RuntimeConfig) {
  const { experience } = config
  const { enabled, pin } = experience.softGate
  if (enabled) {
    if (!validPin(pin)) throw new Error('Invalid gate configuration')
    if (!config.loadGate) throw new Error('Gate unavailable')
    const { mountGate } = await config.loadGate()
    if (signal.aborted) return
    const host = document.querySelector<HTMLElement>('#access-gate')!
    await new Promise<void>(resolve => {
      const dispose = mountGate(host, pin, finish)
      function finish() {
        dispose()
        signal.removeEventListener('abort', finish)
        resolve()
      }
      signal.addEventListener('abort', finish, { once: true })
    })
    if (signal.aborted) return
  }
  const [{ start }, resolvedManifest] = await Promise.all([config.loadApp(), config.loadManifest()])
  if (signal.aborted) return
  validateManifest(resolvedManifest)
  signal.addEventListener('abort', start(resolvedManifest, experience), { once: true })
  if (!experience.music.enabled) return
  const host = document.querySelector<HTMLElement>('#music')!
  const toggle = document.querySelector<HTMLButtonElement>('#music-toggle')!
  const { root, play, reset } = musicWidget(host, toggle, experience.music, signal)
  let dispose: (() => void) | undefined
  async function open(event: MouseEvent) {
    if (dispose || toggle.disabled) return
    const playNow = event.currentTarget === play
    toggle.disabled = play.disabled = true
    try {
      const { mountMusic } = await import('../features/music/MusicPlayer')
      if (signal.aborted) return
      reset()
      dispose = mountMusic(root, experience.music, playNow)
      root.querySelector('[data-action="close"]')!.addEventListener('click', () => {
        dispose?.()
        dispose = undefined
        reset(true)
        toggle.focus({ preventScroll: true })
      }, { once: true })
      const target = play.disabled ? toggle : play
      target.focus({ preventScroll: true })
    } catch {
      reset()
      toggle.title = 'Music unavailable. Try again.'
    }
  }
  toggle.addEventListener('click', open, { signal })
  play.addEventListener('click', open, { signal })
  signal.addEventListener('abort', () => {
    dispose?.()
    toggle.disabled = false
    toggle.removeAttribute('aria-expanded')
    toggle.removeAttribute('aria-controls')
    toggle.replaceChildren()
    host.replaceChildren(toggle)
    host.hidden = true
  }, { once: true })
}
