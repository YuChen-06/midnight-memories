// The HTML remains readable without modules or WebGL.
function lock() {
  document.body.replaceChildren()
  location.replace('/')
}
if (typeof BroadcastChannel !== 'undefined') {
  new BroadcastChannel('midnight-session').onmessage = lock
}
addEventListener('storage', event => { if (event.key === 'midnight-logout') lock() })
addEventListener('pagehide', () => document.body.replaceChildren())
addEventListener('pageshow', event => { if (event.persisted) lock() })
const started = Date.now()
fetch('/api/session', { cache: 'no-store' }).then(async response => {
  if (!response.ok) return lock()
  const { remaining, album } = await response.json()
  if (!album || !Number.isInteger(remaining) || remaining < 1 || remaining > 1800) return lock()
  const expires = started + remaining * 1000
  setTimeout(lock, expires - Date.now())
  let resume = 0
  document.addEventListener('visibilitychange', async () => {
    const turn = ++resume
    if (document.hidden) {
      document.documentElement.style.visibility = 'hidden'
      return
    }
    if (Date.now() >= expires) return lock()
    try {
      const check = await fetch('/api/session', { cache: 'no-store' })
      if (turn !== resume) return
      if (!check.ok || Date.now() >= expires) return lock()
      document.documentElement.style.removeProperty('visibility')
    } catch { if (turn === resume) lock() }
  })
}).catch(lock)
