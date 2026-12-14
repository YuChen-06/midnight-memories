import { start } from './App'
import { validateManifest, type Manifest } from '../content/manifest'
import type { ExperienceConfig } from '../content/experience'

export function launch(signal: AbortSignal, manifest: Manifest, experience: ExperienceConfig) {
  validateManifest(manifest)
  signal.addEventListener('abort', start(manifest, experience), { once: true })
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
