import { validateManifest } from '../content/manifest'
import { type RuntimeConfig, validPin } from '../content/config'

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
  host.hidden = false
  toggle.onclick = async () => {
    toggle.disabled = true
    try {
      const { mountMusic } = await import('../features/music/MusicPlayer')
      if (signal.aborted) return
      const dispose = mountMusic(host, experience.music)
      host.querySelector('button')?.focus()
      host.querySelector('[data-action="close"]')?.addEventListener('click', () => {
        signal.removeEventListener('abort', dispose)
        dispose()
        toggle.disabled = host.hidden = false
        host.replaceChildren(toggle)
        toggle.focus({ preventScroll: true })
      }, { once: true })
      signal.addEventListener('abort', dispose, { once: true })
    } catch {
      toggle.disabled = false
      toggle.title = 'Music unavailable. Try again.'
    }
  }
  signal.addEventListener('abort', () => {
    toggle.onclick = null
    toggle.disabled = false
    host.replaceChildren(toggle)
    host.hidden = true
  }, { once: true })
}
