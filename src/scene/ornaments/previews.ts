import { hangingPrints } from '../../content/manifest.ts'
import type { Manifest } from '../../content/manifest'

// One queue per scene. Decoded sources can outlive a page, GPU resources cannot.
export function createPreviews(manifest: Manifest, changed: (url: string) => void) {
  const covers = hangingPrints(manifest).map(m => m.thumbnail)
  const groups = manifest.groups.map(g => manifest.memories.filter(m => m.groupId === g.id && !covers.includes(m.thumbnail)))
  const later = new Set<string>()
  for (let i = 0; groups.some(group => i < group.length); i++) {
    for (const group of groups) if (group[i]) later.add(group[i].thumbnail)
  }
  const ready = new Map<string, HTMLImageElement>()
  const failed = new Set<string>()
  const active = new Map<string, () => void>()
  const decoding = new Set<string>()
  const retries = new Set<string>()
  let required = new Set(covers)
  let showingPage = false
  let paused = false
  let idle = false
  let slowUntil = 0
  let disposed = false
  let bytes = 0
  const device = navigator as Navigator & {
    deviceMemory?: number, connection?: { saveData?: boolean, effectiveType?: string, downlink?: number }
  }
  const small = (device.deviceMemory ?? 8) <= 4
  const budget = (small ? 12 : 36) * 1024 ** 2
  const size = (image: HTMLImageElement) => image.naturalWidth * image.naturalHeight * 4
  function trim() {
    for (const [url, image] of ready) {
      if (bytes <= budget) break
      if (!required.has(url)) {
        bytes -= size(image)
        ready.delete(url)
      }
    }
  }
  function start(url: string) {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    const started = performance.now()
    const timer = setTimeout(() => finish(false), 12_000)
    function cancel() {
      clearTimeout(timer)
      active.delete(url)
      decoding.delete(url)
      image.onload = image.onerror = null
      image.removeAttribute('src')
    }
    function finish(ok: boolean) {
      if (active.get(url) !== cancel) return
      clearTimeout(timer)
      active.delete(url)
      decoding.delete(url)
      image.onload = image.onerror = null
      // WebGL can delay load/decode callbacks long after the transfer finished.
      const transfer = image.src && performance.getEntriesByName(image.src, 'resource').at(-1)
      if (transfer && transfer.startTime >= started - 1 && transfer.duration > 900) {
        slowUntil = performance.now() + 5000
      }
      if (ok) {
        ready.set(url, image)
        bytes += size(image)
        trim()
      } else {
        image.removeAttribute('src')
        window.dispatchEvent(new Event('preview-error'))
        if (!required.has(url) || retries.has(url)) failed.add(url)
        else retries.add(url)
      }
      if (ready.has(url) || failed.has(url)) changed(url)
      pump()
    }
    active.set(url, cancel)
    image.onload = () => {
      if (active.get(url) !== cancel) return
      decoding.add(url)
      void image.decode().then(() => finish(true), () => finish(false))
      pump()
    }
    image.onerror = () => finish(false)
    image.src = url
  }
  function pump() {
    if (paused || disposed) return
    const network = device.connection
    const audio = document.querySelector('audio')
    const constrained = small || network?.saveData || /2g|3g/.test(network?.effectiveType ?? '') ||
      (network?.downlink ?? 10) < 1 || performance.now() < slowUntil ||
      (audio && !audio.paused && audio.readyState < 3)
    // On fast links dispatch the visible page in one turn. Waiting for load
    // events between batches added a full render stall to each subsequent row.
    const width = showingPage && !constrained && network?.effectiveType === '4g' ? 10 : 4
    for (const url of required) {
      if (active.size - decoding.size >= width || active.size >= Math.max(8, width)) return
      if (active.has(url) || failed.has(url) || ready.has(url)) continue
      later.delete(url)
      start(url)
    }
    if (active.size || !idle || !later.size || constrained) return
    const url = later.values().next().value!
    later.delete(url)
    start(url)
  }
  function prepare(urls: string[]) {
    showingPage = urls.length > 0
    required = new Set([...urls, ...covers])
    for (const [url, cancel] of active) {
      if (!required.has(url)) cancel()
    }
    for (const url of urls.length ? urls : covers) {
      if (failed.delete(url)) retries.delete(url)
    }
    trim()
    pump()
  }
  function pause(value: boolean) {
    paused = value
    if (paused) {
      for (const [url, cancel] of active) {
        if (!required.has(url)) later.add(url)
        cancel()
      }
    } else pump()
  }
  const tick = setInterval(pump, 1000)
  pump()
  return {
    prepare, pause, ready, failed,
    warm() { if (!idle) { idle = true; pump() } },
    retry(url: string) {
      if (!failed.delete(url)) return false
      retries.delete(url)
      pump()
      return true
    },
    dispose() {
      disposed = true
      clearInterval(tick)
      for (const cancel of active.values()) cancel()
      for (const image of ready.values()) image.removeAttribute('src')
      ready.clear()
    },
  }
}
