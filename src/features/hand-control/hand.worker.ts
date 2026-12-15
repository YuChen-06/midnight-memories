import type { HandControlWorkerEvent, HandControlWorkerRequest, NormalizedPoint } from './contract'
import { createLandmarkFilter, minConfidence } from './landmarks.ts'

interface Detector {
  detectForVideo(image: ImageBitmap | ImageData, timestamp: number): { landmarks: NormalizedPoint[][] }
  close(): void
}

const filter = createLandmarkFilter()
let detector: Detector | undefined
let started = false
let stopped = false

function send(message: HandControlWorkerEvent) {
  self.postMessage(message)
}

self.onmessage = async ({ data }: MessageEvent<HandControlWorkerRequest>) => {
  try {
    if (data.type === 'start' && !started) {
      started = true
      const bundle = new URL('./vision_bundle.mjs', import.meta.url)
      const { FilesetResolver, HandLandmarker } = await import(bundle.href)
      const vision = await FilesetResolver.forVisionTasks(new URL('./wasm', bundle).href, true)
      const model: Detector = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: new URL('./hand_landmarker.task', bundle).href },
        runningMode: 'VIDEO', numHands: 1,
        minHandDetectionConfidence: minConfidence,
        minHandPresenceConfidence: minConfidence,
        minTrackingConfidence: minConfidence,
      })
      if (stopped) return model.close()
      detector = model
      send({ type: 'ready' })
    } else if (data.type === 'frame' && detector) {
      const { image, timestamp } = data
      const result = detector.detectForVideo(image, timestamp)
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
