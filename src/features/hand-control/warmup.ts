const assets = [
  'vision_bundle.mjs',
  'wasm/vision_wasm_module_internal.js',
  'wasm/vision_wasm_module_internal.wasm',
  'hand_landmarker.task',
]

export function createHandWarmup(signal: AbortSignal, mode = import.meta.env?.MODE === 'primary' ? 'primary' : 'public') {
  let task: Promise<boolean> | undefined
  let controller: AbortController | undefined
  let cancelIdle: (() => void) | undefined
  // The authenticated Worker serves every asset with private, no-store.
  let disabled = mode === 'primary' || signal.aborted

  function eligible() {
    if (disabled || signal.aborted || document.hidden) return false
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean, effectiveType?: string } }).connection
    return !connection?.saveData && !/^(slow-)?2g$/.test(connection?.effectiveType ?? '')
  }

  function cancelPending() {
    cancelIdle?.()
    cancelIdle = undefined
  }

  function start() {
    cancelPending()
    if (task || !eligible()) return task
    const base = new URL('hand-v1/', document.baseURI)
    if (base.origin !== location.origin) return
    const batch = controller = new AbortController()
    async function load(path: string) {
      batch.signal.throwIfAborted()
      // Match module imports and the public Worker's credential-free binary fetches.
      const response = await fetch(new URL(path, base), {
        cache: 'force-cache', credentials: path.endsWith('js') ? 'same-origin' : 'omit',
        mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', priority: 'low', signal: batch.signal,
      })
      batch.signal.throwIfAborted()
      if (!response.ok) throw new Error(`Hand asset ${response.status}`)
      if (/\bno-store\b/i.test(response.headers.get('cache-control') ?? '')) {
        disabled = true
        throw new Error('Hand assets cannot be cached')
      }
      await response.arrayBuffer()
    }
    // Check the small bundle before speculatively downloading the model and WASM.
    task = load(assets[0]).then(() => Promise.all(assets.slice(1).map(load))).then(() => {
      if (batch.signal.aborted) return false
      controller = undefined
      return true
    }).catch(() => {
      if (controller === batch) cancel()
      return false
    })
    return task
  }

  function schedule() {
    if (cancelIdle || task || !eligible()) return
    const run = () => { cancelIdle = undefined; void start() }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 750 })
      cancelIdle = () => window.cancelIdleCallback(id)
    } else {
      const id = window.setTimeout(run, 400)
      cancelIdle = () => window.clearTimeout(id)
    }
  }

  function cancel() {
    cancelPending()
    if (!controller) return
    controller.abort()
    controller = undefined
    task = undefined
  }

  function dispose() {
    disabled = true
    cancel()
    signal.removeEventListener('abort', dispose)
  }
  signal.addEventListener('abort', dispose, { once: true })
  return { schedule, start, cancelPending, cancel, dispose }
}
