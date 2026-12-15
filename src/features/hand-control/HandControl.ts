import type {
  ControlInput, HandControlOptions, HandControlSnapshot, HandControlWorkerPort, HandFrame, HandInput, MouseInput, NormalizedPoint,
} from './contract'
import { capture, createFrameQueue, startHandWorker } from './frames.ts'
import { lossGrace, minConfidence, trackingGap } from './landmarks.ts'

function validPoint(point: NormalizedPoint) {
  return Number.isFinite(point?.x) && Math.abs(point.x) <= 1 &&
    Number.isFinite(point.y) && Math.abs(point.y) <= 1
}

function validHand(input: unknown): input is Omit<HandInput, 'kind'> {
  if (!input || typeof input !== 'object') return false
  const sample = input as HandInput
  return validPoint(sample.position) && Number.isFinite(sample.timestamp) && sample.timestamp >= 0 &&
    Number.isFinite(sample.confidence) && sample.confidence >= 0 && sample.confidence <= 1 &&
    ['none', 'fist', 'open-palm', 'pinch'].includes(sample.gesture)
}

export function createHandControl(options: HandControlOptions = {}) {
  const enabled = options.enabled === true
  let snapshot: HandControlSnapshot = { state: enabled ? 'idle' : 'disabled', source: 'mouse' }
  let session: AbortController | undefined
  let frames: ReturnType<typeof createFrameQueue> | undefined
  let modal = false
  let disposed = false
  const page = typeof document === 'undefined' ? undefined : document

  function update(next: HandControlSnapshot) {
    snapshot = next
    options.onStateChange?.({ ...next })
  }

  function end(error?: string) {
    if (!session && snapshot.state !== 'error') return
    const current = session
    session = undefined
    frames = undefined
    current?.abort()
    update(error ? { state: 'error', source: 'mouse', error } : { state: 'idle', source: 'mouse' })
  }

  function emit(input: ControlInput) {
    const current = session
    if (snapshot.source !== input.kind) update({ ...snapshot, source: input.kind })
    if (session === current) options.onInput?.(input)
  }

  function start() {
    if (!enabled || session || disposed || modal || page?.hidden || options.signal?.aborted) return
    session = new AbortController()
    const { signal } = session
    options.signal?.addEventListener('abort', () => end(), { signal })
    page?.addEventListener('visibilitychange', () => { if (page.hidden) end() }, { signal })
    page?.defaultView?.addEventListener('pagehide', () => end(), { signal })
    update({ state: 'starting', source: 'mouse' })
    if (signal.aborted) return
    if (!options.createWorker) return end('Hand tracking unavailable')

    const fail = (message: string) => {
      if (!signal.aborted) end(message || 'Hand tracking failed')
    }
    let lastTime = -Infinity
    let position: NormalizedPoint | undefined
    let palm = false
    let expiry: ReturnType<typeof setTimeout>
    let missing = false
    function lost() {
      clearTimeout(expiry)
      missing = false
      position = undefined
      if (!signal.aborted && snapshot.source === 'hand') update({ state: 'active', source: 'mouse' })
    }

    function missedFrame(timestamp: number) {
      if (!position) return
      const remaining = lossGrace - (timestamp - lastTime)
      if (remaining <= 0) return lost()
      if (missing) return
      missing = true
      clearTimeout(expiry)
      expiry = setTimeout(lost, remaining)
    }

    function receive(input: unknown) {
      if (!validHand(input) || input.timestamp <= lastTime) return
      const { timestamp, confidence, gesture } = input
      const elapsed = timestamp - lastTime
      lastTime = timestamp
      if (confidence < minConfidence) return lost()
      const nextPalm = gesture === 'open-palm'
      if (!position || snapshot.source !== 'hand' || elapsed > (missing ? lossGrace : trackingGap) || palm !== nextPalm) {
        position = { ...input.position }
      } else {
        const dx = input.position.x - position.x
        const dy = input.position.y - position.y
        const speed = Math.min(1, Math.hypot(dx, dy) * 500 / elapsed)
        const blend = 1 - Math.exp(-elapsed / (120 - speed * 75))
        position.x += dx * blend
        position.y += dy * blend
      }
      palm = nextPalm
      missing = false
      clearTimeout(expiry)
      expiry = setTimeout(lost, trackingGap)
      emit({ kind: 'hand', position: { ...position }, timestamp, confidence, gesture })
    }

    let worker: HandControlWorkerPort
    try {
      worker = options.createWorker(signal)
      if (signal.aborted) return worker.terminate()
      const queue = createFrameQueue(worker, signal, fail)
      const startup = setTimeout(() => fail('Hand tracking startup timed out'), options.getUserMedia ? 90000 : 15000)
      let ready = false
      signal.addEventListener('abort', () => {
        clearTimeout(startup)
        clearTimeout(expiry)
        worker.onmessage = worker.onerror = worker.onmessageerror = null
        worker.terminate()
      }, { once: true })
      worker.onerror = () => fail('Hand tracking worker failed')
      worker.onmessageerror = () => fail('Unreadable hand tracking message')
      worker.onmessage = async ({ data }) => {
        if (signal.aborted) return
        if (data?.type === 'error') return fail(typeof data.message === 'string' ? data.message : '')
        if (data?.type === 'ready' && !ready) {
          ready = true
          clearTimeout(startup)
          if (options.getUserMedia) {
            try {
              const stream = await options.getUserMedia({ video: true, audio: false })
              await capture(stream, signal, queue.submit, fail)
            } catch {
              return fail('Video access unavailable')
            }
          }
          if (signal.aborted) return
          frames = queue
          update({ state: 'active', source: 'mouse' })
        } else if (snapshot.state === 'active' && data?.type === 'hand-input') {
          receive(data.input)
        } else if (snapshot.state === 'active' && data?.type === 'result' && queue.complete(data.timestamp)) {
          if (data.input === null) return missedFrame(data.timestamp)
          if (!validHand(data.input) || data.input.timestamp !== data.timestamp) return fail('Invalid hand result')
          receive(data.input)
        }
      }
      startHandWorker(worker)
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : 'Hand tracking unavailable')
    }
  }

  function acceptMouseInput(input: MouseInput) {
    if (snapshot.state === 'idle' || snapshot.state === 'disabled' || input?.kind !== 'mouse' ||
      !validPoint(input.position) || typeof input.active !== 'boolean' || !Number.isFinite(input.timestamp) ||
      !Number.isFinite(input.velocity) || input.velocity < 0) return false
    emit(input)
    return true
  }

  function submitFrame(image: HandFrame['image'], timestamp: number) {
    if (frames) return frames.submit(image, timestamp)
    if ('close' in image) image.close()
    return false
  }

  return {
    get snapshot() { return { ...snapshot } },
    start,
    stop: () => end(),
    setModal(open: boolean) {
      modal = open
      if (open) end()
    },
    dispose() {
      disposed = true
      end()
    },
    submitFrame,
    acceptMouseInput,
  }
}
