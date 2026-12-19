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

export async function boot(signal: AbortSignal) {
  if (import.meta.env.MODE === 'primary') {
    const session = new AbortController()
    const scoped = AbortSignal.any([signal, session.signal])
    const lock = () => {
      document.querySelector('main')!.hidden = true
      session.abort()
      location.replace('/')
    }
    const started = Date.now()
    const response = await fetch('/api/session', { cache: 'no-store', signal: scoped })
    if (response.status === 401) return lock()
    if (!response.ok) throw new Error('Session unavailable')
    const { remaining, title } = await response.json()
    if (!Number.isInteger(remaining) || remaining < 1 || remaining > 1800) throw new Error('Invalid session')
    const expires = started + remaining * 1000
    const timer = window.setTimeout(lock, expires - Date.now())
    scoped.addEventListener('abort', () => clearTimeout(timer), { once: true })
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() >= expires) lock()
    }, { signal: scoped })
    window.addEventListener('pageshow', event => { if (event.persisted) lock() }, { signal: scoped })
    if (title) config.experience = { ...experience, music: {
      enabled: true, title, src: '/score.mp3', volume: .35, loop: true,
    } }
    const logout = document.createElement('button')
    logout.id = 'logout'
    logout.textContent = '退出本次访问'
    document.querySelector('.guide-copy')!.append(logout)
    logout.addEventListener('click', async () => {
      logout.disabled = true
      try {
        const response = await fetch('/api/logout', { method: 'POST', cache: 'no-store' })
        if (response.ok) return lock()
      } catch {}
      logout.textContent = '退出失败，请重试'
      logout.disabled = false
    }, { signal: scoped })
    scoped.addEventListener('abort', () => logout.remove(), { once: true })
    return launch(scoped, config)
  }
  return launch(signal, config)
}
