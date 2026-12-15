import type { HandControlWorkerPort, HandFrame } from './contract'

export function createHandWorker() {
  return new Worker(new URL('./hand.worker.ts', import.meta.url), { type: 'module' })
}

export function startHandWorker(worker: HandControlWorkerPort) {
  if (typeof document === 'undefined') return worker.postMessage({ type: 'start' })
  const directory = new URL('hand-v1/', document.baseURI)
  if (directory.origin !== location.origin) throw new Error('Invalid hand asset origin')
  worker.postMessage({ type: 'start', assetBase: directory.href })
}

function release(image?: HandFrame['image']) {
  if (image && 'close' in image) image.close()
}

export function createFrameQueue(worker: HandControlWorkerPort, signal: AbortSignal, fail: (message: string) => void) {
  let latest = -Infinity
  let busy: number | undefined
  let pending: HandFrame | undefined
  let timeout: ReturnType<typeof setTimeout>
  signal.addEventListener('abort', () => {
    clearTimeout(timeout)
    release(pending?.image)
    pending = undefined
  }, { once: true })

  function send(frame: HandFrame) {
    busy = frame.timestamp
    timeout = setTimeout(() => fail('Hand detection timed out'), 5000)
    try {
      const { image } = frame
      worker.postMessage(frame, ['data' in image ? image.data.buffer : image])
      return true
    } catch {
      release(frame.image)
      fail('Could not send hand frame')
      return false
    }
  }

  function submit(image: HandFrame['image'], timestamp: number) {
    if (signal.aborted || !Number.isFinite(timestamp) || timestamp < 0 || timestamp <= latest) {
      release(image)
      return false
    }
    latest = timestamp
    const frame: HandFrame = { type: 'frame', image, timestamp }
    if (busy === undefined) return send(frame)
    release(pending?.image)
    pending = frame
    return true
  }

  function complete(timestamp: number) {
    if (busy === undefined || busy !== timestamp) return false
    clearTimeout(timeout)
    busy = undefined
    if (!pending) return true
    const newest = pending
    pending = undefined
    return send(newest)
  }

  return { submit, complete }
}

export async function capture(
  stream: MediaStream, signal: AbortSignal, submit: ReturnType<typeof createFrameQueue>['submit'],
  fail: (message: string) => void,
) {
  const stop = () => {
    for (const track of stream.getTracks()) track.stop()
  }
  if (signal.aborted) return stop()
  signal.addEventListener('abort', stop, { once: true })
  const [track] = stream.getVideoTracks()
  if (!track || track.readyState === 'ended') return fail('Video unavailable')
  track.addEventListener('ended', () => fail('Video ended'), { signal })
  const video = document.createElement('video')
  let callback: number
  signal.addEventListener('abort', () => {
    video.cancelVideoFrameCallback?.(callback)
    video.pause()
    video.srcObject = null
  }, { once: true })
  video.muted = video.playsInline = true
  video.srcObject = stream
  await video.play()
  if (signal.aborted) return
  let last = -Infinity
  let lastMediaTime = -Infinity
  async function next(timestamp: number, metadata: VideoFrameCallbackMetadata) {
    if (signal.aborted) return
    try {
      if (timestamp - last >= 50 && metadata.mediaTime !== lastMediaTime) {
        last = timestamp
        lastMediaTime = metadata.mediaTime
        submit(await createImageBitmap(video), timestamp)
      }
      if (!signal.aborted) callback = video.requestVideoFrameCallback(next)
    } catch {
      fail('Video capture failed')
    }
  }
  callback = video.requestVideoFrameCallback(next)
}
