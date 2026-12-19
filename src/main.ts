import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/dm-sans/latin-500.css'
import './styles/main.css'
import { boot } from '#entry'

function showStaticFallback() {
  const main = document.querySelector<HTMLElement>('main')
  const fallback = document.querySelector<HTMLElement>('#fallback')
  const canvas = document.querySelector<HTMLCanvasElement>('canvas')
  if (!main || !fallback || !canvas) return
  main.inert = false
  main.classList.remove('arriving')
  main.dataset.renderer = 'fallback'
  main.dataset.sceneState = 'reading'
  canvas.hidden = true
  fallback.hidden = false
}

document.querySelector<HTMLButtonElement>('#startup-retry')?.addEventListener('click', () => location.reload())
document.querySelector<HTMLButtonElement>('#startup-read')?.addEventListener('click', showStaticFallback)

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
  if (!lifetime.signal.aborted) {
    document.querySelector<HTMLElement>('#startup-error')!.hidden = false
    showStaticFallback()
  }
})
if (import.meta.hot) import.meta.hot.dispose(() => {
  window.removeEventListener('vite:preloadError', recoverPreload)
  lifetime.abort()
})
