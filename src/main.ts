import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/dm-sans/latin-500.css'
import './styles/main.css'
import { boot } from '#entry'
import './styles/glass.css'

const startup = document.querySelector<HTMLElement>('#startup-error')!
function recoverPreload(event: Event) {
  // Once mounted, optional features handle failed imports without losing the scene or audio.
  if (startup.hidden) return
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
boot(lifetime.signal).then(() => { startup.hidden = true }).catch(() => {
  if (!lifetime.signal.aborted) {
    document.querySelector('main')!.dataset.sceneState = 'fatal'
    startup.style.animation = 'none'
  }
})
if (import.meta.hot) import.meta.hot.dispose(() => {
  window.removeEventListener('vite:preloadError', recoverPreload)
  lifetime.abort()
})
