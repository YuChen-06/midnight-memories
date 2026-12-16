import { validateManifest } from '../content/manifest'
import { type RuntimeConfig, validPin } from '../content/config'
import { musicWidget } from '../features/music/widget'
import { mountMusic } from '../features/music/MusicPlayer'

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
  function open(event?: MouseEvent) {
    if (dispose) return
    reset()
    dispose = mountMusic(root, experience.music, !event ? 'auto' : event.currentTarget === play ? 'play' : 'expand')
    root.querySelector('[data-action="close"]')!.addEventListener('click', () => {
      dispose?.()
      dispose = undefined
      reset(true)
      toggle.focus({ preventScroll: true })
    }, { once: true, signal })
  }
  toggle.addEventListener('click', open, { signal })
  play.addEventListener('click', open, { signal })
  if (!experience.privateBuild) open()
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
