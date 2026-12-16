export type HandControlState = 'disabled' | 'idle' | 'starting' | 'active' | 'error'

export interface NormalizedPoint {
  x: number
  y: number
}

export interface MouseInput {
  kind: 'mouse'
  position: NormalizedPoint
  velocity: number
  active: boolean
  timestamp: number
}

export interface HandInput {
  kind: 'hand'
  strength: number
  position: NormalizedPoint
  confidence: number
  timestamp: number
}

export type ControlInput = MouseInput | HandInput

export type HandSample = Omit<HandInput, 'kind'>
export type HandFrame = { type: 'frame', timestamp: number, image: ImageData | ImageBitmap }
export type HandControlWorkerRequest = { type: 'start', assetBase?: string } | HandFrame | { type: 'stop' }

export type HandControlWorkerEvent =
  | { type: 'ready' }
  | { type: 'result', timestamp: number, input: HandSample | null }
  | { type: 'stopped' }
  | { type: 'error', message: string }

export interface HandControlWorkerPort extends Pick<Worker, 'onmessage' | 'onerror' | 'onmessageerror' | 'terminate'> {
  postMessage(message: HandControlWorkerRequest, transfer?: Transferable[]): void
}

export interface HandControlSnapshot {
  state: HandControlState
  source: ControlInput['kind']
  error?: string
}

export interface HandControlOptions {
  enabled?: boolean
  createWorker?: (signal: AbortSignal) => HandControlWorkerPort
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>
  preview?: HTMLVideoElement
  signal?: AbortSignal
  onInput?: (input: ControlInput) => void
  onStateChange?: (snapshot: HandControlSnapshot) => void
}
