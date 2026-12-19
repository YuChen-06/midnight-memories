const assets = [
  'vision_bundle.mjs',
  'wasm/vision_wasm_module_internal.js',
  'wasm/vision_wasm_module_internal.wasm',
  'hand_landmarker.task',
]

export function createHandWarmup(signal: AbortSignal) {
  let task: Promise<boolean> | undefined
  let controller: AbortController | undefined
  let idle: number | undefined

  function start() {
    if (task || signal.aborted || document.hidden) return task
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean, effectiveType?: string } }).connection
    if (connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? '')) return
    controller = new AbortController()
    signal.addEventListener('abort', () => controller?.abort(), { once: true })
    const base = new URL('hand-v1/', document.baseURI)
    task = Promise.all(assets.map(path => fetch(new URL(path, base), {
      cache: 'force-cache', credentials: 'same-origin', signal: controller!.signal,
    }).then(response => {
      if (!response.ok) throw new Error(`Hand asset ${response.status}`)
      return response.arrayBuffer()
    }))).then(() => true).catch(() => false)
    return task
  }

  function schedule() {
    if (idle !== undefined || task || signal.aborted) return
    const run = () => { idle = undefined; void start() }
    if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(run, { timeout: 750 })
    else idle = window.setTimeout(run, 400)
  }

  return {
    schedule,
    start,
    dispose() {
      if (idle !== undefined) {
        if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle)
        else window.clearTimeout(idle)
      }
      idle = undefined
      controller?.abort()
      controller = undefined
      task = undefined
    },
  }
}
