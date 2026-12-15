export type HandControlState = 'disabled' | 'idle' | 'starting' | 'active' | 'error'

export type HandGesture = 'none' | 'fist' | 'open-palm' | 'pinch'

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
  gesture: HandGesture
  position: NormalizedPoint
  confidence: number
  timestamp: number
}

export type ControlInput = MouseInput | HandInput

/**
 * A future MediaPipe Worker runs inference off the render loop, keeping only the
 * newest pending frame. Send ready after initialization, then one hand in scene
 * coordinates (−1 to 1, up positive). The camera owner must stop its own tracks
 * on abort. Worker termination does not guarantee delivery of a final message.
 */
export type HandControlWorkerEvent =
  | { type: 'ready' }
  | { type: 'hand-input', input: Omit<HandInput, 'kind'> }
  | { type: 'error', message: string }

export interface HandControlWorkerPort extends Pick<Worker, 'onmessage' | 'onerror' | 'onmessageerror' | 'terminate'> {
  postMessage(message: { type: 'start' }): void
}

export interface HandControlSnapshot {
  state: HandControlState
  source: ControlInput['kind']
  error?: string
}

export interface HandControlOptions {
  enabled?: boolean
  createWorker?: (signal: AbortSignal) => HandControlWorkerPort
  onInput?: (input: ControlInput) => void
  onStateChange?: (snapshot: HandControlSnapshot) => void
}
