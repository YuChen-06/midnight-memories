import type {
  ControlInput, HandControlOptions, HandControlSnapshot, HandControlWorkerPort, HandInput, MouseInput, NormalizedPoint,
} from './contract'

function validPoint(point: NormalizedPoint) {
  return Number.isFinite(point?.x) && Math.abs(point.x) <= 1 &&
    Number.isFinite(point.y) && Math.abs(point.y) <= 1
}

function validHand(input: unknown): input is Omit<HandInput, 'kind'> {
  if (!input || typeof input !== 'object') return false
  const sample = input as HandInput
  return validPoint(sample.position) && Number.isFinite(sample.timestamp) &&
    Number.isFinite(sample.confidence) && sample.confidence >= 0 && sample.confidence <= 1 &&
    ['none', 'fist', 'open-palm', 'pinch'].includes(sample.gesture)
}

export function createHandControl(options: HandControlOptions = {}) {
  const enabled = options.enabled === true
  let snapshot: HandControlSnapshot = { state: enabled ? 'idle' : 'disabled', source: 'mouse' }
  let session: AbortController | undefined

  function update(next: HandControlSnapshot) {
    snapshot = next
    options.onStateChange?.({ ...next })
  }

  function end(error?: string) {
    if (!session && snapshot.state !== 'error') return
    session?.abort()
    session = undefined
    update(error ? { state: 'error', source: 'mouse', error } : { state: 'idle', source: 'mouse' })
  }

  function emit(input: ControlInput) {
    if (snapshot.source !== input.kind) update({ ...snapshot, source: input.kind })
    options.onInput?.(input)
  }

  function start() {
    if (!enabled || session) return
    session = new AbortController()
    const { signal } = session
    update({ state: 'starting', source: 'mouse' })
    if (signal.aborted) return
    if (!options.createWorker) return end('Hand tracking unavailable')

    const fail = (message: string) => {
      if (!signal.aborted) end(message || 'Hand tracking failed')
    }
    let worker: HandControlWorkerPort
    try {
      worker = options.createWorker(signal)
      if (signal.aborted) return worker.terminate()
      signal.addEventListener('abort', () => {
        worker.onmessage = worker.onerror = worker.onmessageerror = null
        worker.terminate()
      }, { once: true })
      worker.onerror = () => fail('Hand tracking worker failed')
      worker.onmessageerror = () => fail('Unreadable hand tracking message')
      worker.onmessage = ({ data }) => {
        if (signal.aborted) return
        if (data?.type === 'error') return fail(typeof data.message === 'string' ? data.message : '')
        if (data?.type === 'ready' && snapshot.state === 'starting') {
          update({ state: 'active', source: 'mouse' })
        } else if (snapshot.state === 'active' && data?.type === 'hand-input' && validHand(data.input)) {
          const { position, timestamp, confidence, gesture } = data.input
          emit({ kind: 'hand', position, timestamp, confidence, gesture })
        }
      }
      worker.postMessage({ type: 'start' })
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

  return {
    get snapshot() { return { ...snapshot } },
    start,
    stop: () => end(),
    acceptMouseInput,
  }
}
