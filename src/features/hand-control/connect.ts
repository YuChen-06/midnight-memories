import { createHandControl } from './HandControl'
import { createHandWorker } from './frames'
import type { HandControlSnapshot, HandInput } from './contract'

export function connect(input: (hand: HandInput) => void, update: (state: HandControlSnapshot) => void, signal: AbortSignal) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !HTMLVideoElement.prototype.requestVideoFrameCallback) {
    throw new Error('Camera unavailable')
  }
  return createHandControl({
    enabled: true, signal, createWorker: createHandWorker,
    getUserMedia: constraints => navigator.mediaDevices.getUserMedia(constraints),
    onStateChange: update,
    onInput: sample => { if (sample.kind === 'hand') input(sample) },
  })
}
