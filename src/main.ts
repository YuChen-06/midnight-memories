import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/dm-sans/latin-500.css'
import './styles/main.css'
import { boot } from '#entry'

function recoverPreload(event: Event) {
  const key = `christmas-tree-memory:preload:${import.meta.env.BASE_URL}`
  try {
    if (sessionStorage.getItem(key) === import.meta.url) return
    sessionStorage.setItem(key, import.meta.url)
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
}

window.addEventListener('vite:preloadError', recoverPreload)
const lifetime = new AbortController()
boot(lifetime.signal).catch(() => {
  if (!lifetime.signal.aborted) document.querySelector<HTMLElement>('#startup-error')!.hidden = false
})
if (import.meta.hot) import.meta.hot.dispose(() => {
  window.removeEventListener('vite:preloadError', recoverPreload)
  lifetime.abort()
})
