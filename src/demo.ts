import { launch } from './app/launch'
import { start } from './app/App'
import manifest from '#memories'
import experience from '#experience'
import type { RuntimeConfig } from './content/config'

function runtime(): RuntimeConfig {
  return {
    experience,
    loadApp: async () => ({ start }),
    loadManifest: async () => manifest,
  }
}

export async function boot(signal: AbortSignal) {
  const config = runtime()
  if (import.meta.env.MODE === 'primary') {
    const session = new AbortController()
    const scoped = AbortSignal.any([signal, session.signal])
    const clear = () => {
      if (scoped.aborted) return
      document.documentElement.hidden = true
      session.abort()
      document.body.replaceChildren()
    }
    const lock = () => {
      clear()
      location.replace('/')
    }
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('midnight-session') : null
    channel?.addEventListener('message', lock, { signal: scoped })
    scoped.addEventListener('abort', () => channel?.close(), { once: true })
    window.addEventListener('storage', event => {
      if (event.key === 'midnight-logout') lock()
    }, { signal: scoped })
    const started = Date.now()
    const response = await fetch('/api/session', { cache: 'no-store', signal: scoped })
    if (response.status === 401) return lock()
    if (!response.ok) throw new Error('Session unavailable')
    const { remaining, title, nextTitle, album } = await response.json()
    if (!Number.isInteger(remaining) || remaining < 1 || remaining > 1800) throw new Error('Invalid session')
    const expires = started + remaining * 1000
    const timer = window.setTimeout(lock, expires - Date.now())
    scoped.addEventListener('abort', () => clearTimeout(timer), { once: true })
    let resume = 0
    document.addEventListener('visibilitychange', async () => {
      const turn = ++resume
      if (document.hidden) {
        document.documentElement.style.visibility = 'hidden'
        return
      }
      if (Date.now() >= expires) return lock()
      try {
        const check = await fetch('/api/session', { cache: 'no-store', signal: scoped })
        if (turn !== resume || scoped.aborted) return
        if (!check.ok || Date.now() >= expires) return lock()
        document.documentElement.style.removeProperty('visibility')
        window.dispatchEvent(new Event('session-resumed'))
      } catch { if (turn === resume && !scoped.aborted) lock() }
    }, { signal: scoped })
    window.addEventListener('pagehide', event => {
      if (event.persisted) window.addEventListener('pageshow', lock, { once: true })
      clear()
    }, { signal: scoped })
    if (title) config.experience = { ...experience, music: {
      enabled: true, title, src: '/score.mp3',
      next: nextTitle ? { src: '/score-2.mp3', title: nextTitle } : undefined, volume: .35, loop: true,
    } }
    if (album === true) {
      const { loadPrimaryContent } = await import('./content/primary')
      const content = loadPrimaryContent(scoped, lock)
      let checking = false
      const checkSession = async () => {
        if (checking) return
        checking = true
        try {
          const check = await fetch('/api/session', { cache: 'no-store', signal: scoped })
          if (check.status === 401 && !scoped.aborted) lock()
        } catch { /* an offline media error can use the existing fallback */ }
        finally { checking = false }
      }
      window.addEventListener('preview-error', checkSession, { signal: scoped })
      document.addEventListener('error', event => {
        const media = event.target
        if ((media instanceof HTMLMediaElement || media instanceof HTMLImageElement) &&
          media.currentSrc.startsWith(location.origin + '/primary-content/')) void checkSession()
      }, { capture: true, signal: scoped })
      config.experience = { ...config.experience }
      config.loadManifest = async () => {
        const privateContent = await content
        config.experience.letter = privateContent.letter
        return privateContent.manifest
      }
    }
    const logout = document.createElement('button')
    logout.id = 'logout'
    logout.textContent = '退出本次访问'
    document.querySelector('.guide-copy')!.append(logout)
    logout.addEventListener('click', async () => {
      logout.disabled = true
      try {
        const response = await fetch('/api/logout', { method: 'POST', referrerPolicy: 'same-origin', cache: 'no-store' })
        if (response.ok) {
          channel?.postMessage('logout')
          try { localStorage.setItem('midnight-logout', String(Date.now())) } catch {}
          return lock()
        }
      } catch {}
      logout.textContent = '退出失败，请重试'
      logout.disabled = false
    }, { signal: scoped })
    scoped.addEventListener('abort', () => logout.remove(), { once: true })
    return launch(scoped, config)
  }
  return launch(signal, config)
}
