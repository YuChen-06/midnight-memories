import { launch } from './app/launch'
import { start } from './app/App'
import manifest from '#memories'
import experience from '#experience'
import type { RuntimeConfig } from './content/config'

const config: RuntimeConfig = {
  experience,
  loadApp: async () => ({ start }),
  loadManifest: async () => manifest,
}

export function boot(signal: AbortSignal) {
  if (import.meta.env.MODE === 'primary') {
    const logout = document.createElement('button')
    logout.id = 'logout'
    logout.textContent = '退出本次访问'
    document.querySelector('.guide-copy')!.append(logout)
    logout.addEventListener('click', async () => {
      logout.disabled = true
      try {
        const response = await fetch('/api/logout', { method: 'POST', cache: 'no-store' })
        if (response.ok) return location.replace('/')
      } catch {}
      logout.textContent = '退出失败，请重试'
      logout.disabled = false
    }, { signal })
    signal.addEventListener('abort', () => logout.remove(), { once: true })
  }
  return launch(signal, config)
}
