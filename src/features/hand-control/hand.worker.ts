import type { HandControlWorkerEvent, HandControlWorkerRequest, NormalizedPoint } from './contract'
import { createLandmarkFilter, minConfidence } from './landmarks.ts'

interface Detector {
  detectForVideo(image: ImageBitmap | ImageData, timestamp: number): { landmarks: NormalizedPoint[][] }
  close(): void
}

const filter = createLandmarkFilter()
let detector: Detector | undefined
let createCPU: (() => Promise<Detector>) | undefined
let started = false
let stopped = false

function send(message: HandControlWorkerEvent) {
  self.postMessage(message)
}

function restrictRuntime(base: URL) {
  for (const key of Object.getOwnPropertyNames(console)) {
    if (typeof Reflect.get(console, key) === 'function') Reflect.set(console, key, () => {})
  }
  const allowed = new Set([
    'hand_landmarker.task',
    'wasm/vision_wasm_module_internal.js',
    'wasm/vision_wasm_module_internal.wasm',
  ].map(file => new URL(file, base).href))
  const fetchAsset = globalThis.fetch.bind(globalThis)
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init)
    if (request.method !== 'GET' || !allowed.has(request.url)) throw new TypeError('Blocked hand request')
    return fetchAsset(request.url, {
      mode: 'same-origin', credentials: import.meta.env?.MODE === 'primary' ? 'same-origin' : 'omit',
      redirect: 'error', referrerPolicy: 'no-referrer', signal: request.signal,
    })
  }
}

self.onmessage = async ({ data }: MessageEvent<HandControlWorkerRequest>) => {
  try {
    if (data.type === 'start' && !started) {
      started = true
      const base = new URL(data.assetBase ?? '/', self.location.href)
      if (base.origin !== self.location.origin || !['http:', 'https:'].includes(base.protocol) ||
        !base.pathname.endsWith('/') || base.username || base.password) throw new Error('Invalid hand assets')
      restrictRuntime(base)
      const bundle = new URL('vision_bundle.mjs', base)
      const { FilesetResolver, HandLandmarker } = await import(bundle.href)
      const vision = await FilesetResolver.forVisionTasks(new URL('wasm', base).href, true)
      const create = (delegate: 'GPU' | 'CPU'): Promise<Detector> => HandLandmarker.createFromOptions(vision, {
        baseOptions: { delegate, modelAssetPath: new URL('hand_landmarker.task', base).href },
        runningMode: 'VIDEO', numHands: 1,
        minHandDetectionConfidence: minConfidence,
        minHandPresenceConfidence: minConfidence,
        minTrackingConfidence: minConfidence,
      })
      let model: Detector
      try {
        model = await create('GPU')
        createCPU = () => create('CPU')
      } catch {
        if (stopped) return
        model = await create('CPU')
      }
      if (stopped) return model.close()
      detector = model
      send({ type: 'ready' })
    } else if (data.type === 'frame' && detector) {
      const { image, timestamp } = data
      let result
      try {
        result = detector.detectForVideo(image, timestamp)
      } catch {
        if (!createCPU) throw new Error('Hand detection failed')
        const fallback = createCPU
        createCPU = undefined
        detector.close()
        detector = undefined
        const model = await fallback()
        if (stopped) return model.close()
        detector = model
        result = detector.detectForVideo(image, timestamp)
      }
      const input = filter(result.landmarks[0], timestamp, image.width / image.height)
      send({ type: 'result', timestamp, input })
    } else if (data.type === 'stop') {
      stopped = true
      detector?.close()
      send({ type: 'stopped' })
      self.close()
    } else {
      send({ type: 'error', message: 'Unexpected hand tracking request' })
    }
  } catch {
    send({ type: 'error', message: detector ? 'Hand detection failed' : 'Hand model unavailable' })
  } finally {
    if (data?.type === 'frame' && 'close' in data.image) data.image.close()
  }
}
