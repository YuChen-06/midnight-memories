import { createHandControl } from './HandControl'
import { createHandWorker } from './frames'
import type { HandControlSnapshot, HandInput } from './contract'
export { createHandWarmup } from './warmup'

export function connect(input: (hand: HandInput) => void, update: (state: HandControlSnapshot) => void,
  signal: AbortSignal, preview: HTMLVideoElement) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia ||
    !HTMLVideoElement.prototype.requestVideoFrameCallback || !window.createImageBitmap || !window.Worker) {
    throw new Error('Camera unavailable')
  }
  return createHandControl({
    enabled: true, signal, preview, createWorker: createHandWorker,
    getUserMedia: constraints => navigator.mediaDevices.getUserMedia(constraints),
    onStateChange: update,
    onInput: sample => { if (sample.kind === 'hand') input(sample) },
  })
}
