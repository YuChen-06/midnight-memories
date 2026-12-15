import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { stripTypeScriptTypes } from 'node:module'
import { chromium } from 'playwright'

async function verified(path, checksum) {
  const bytes = await readFile(path)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), checksum)
  return bytes
}

test('Chromium Worker runs HandLandmarker on the first and newest synthetic frames', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'hand-worker-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  const assets = process.env.HAND_ASSETS
  assert.ok(assets, 'Set HAND_ASSETS to the temporary directory containing the pinned tarball and model')
  const archive = join(assets, 'mediapipe-tasks-vision-1.4.0.tgz')
  await verified(archive, '90c7f13f997d961821da79409f9bfa4c943641e5786d2142da26970a74adfae1')
  execFileSync('tar', ['-xzf', archive, '-C', directory])
  const files = new Map([
    ['/', ['text/html', '<!doctype html>']],
    ['/hand_landmarker.task', ['application/octet-stream', await verified(join(assets, 'hand_landmarker.task'),
      'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1')]],
  ])
  for (const name of ['HandControl.ts', 'frames.ts', 'hand.worker.ts', 'landmarks.ts']) {
    const source = await readFile(join('src/features/hand-control', name), 'utf8')
    files.set('/' + name, ['text/javascript', stripTypeScriptTypes(source)])
  }
  for (const name of ['vision_bundle.mjs', 'wasm/vision_wasm_module_internal.js', 'wasm/vision_wasm_module_internal.wasm']) {
    files.set('/' + name, [name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', await readFile(join(directory, 'package', name))])
  }
  const server = createServer((request, response) => {
    const file = files.get(request.url)
    if (!file) return response.writeHead(404).end()
    response.writeHead(200, {
      'content-type': file[0], 'content-security-policy': "default-src 'self' 'wasm-unsafe-eval'",
      'permissions-policy': 'camera=(), microphone=()',
    }).end(file[1])
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  context.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  context.after(() => browser.close())
  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  const result = await page.evaluate(async () => {
    const { createHandControl } = await import('/HandControl.ts')
    const { createHandWorker } = await import('/frames.ts')
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Worker timed out')), 15000)
      const states = []
      const results = []
      const images = []
      const control = createHandControl({
        enabled: true,
        createWorker(signal) {
          const worker = createHandWorker()
          worker.addEventListener('error', event => reject(new Error(event.message)))
          worker.addEventListener('message', ({ data }) => {
            if (data.type === 'result') {
              results.push([data.timestamp, data.input])
              if (results.length === 2) worker.postMessage({ type: 'stop' })
            } else if (data.type === 'stopped') {
              control.stop()
              clearTimeout(timer)
              resolve({ states, results, aborted: signal.aborted, transferred: images.map(image => !image.data.byteLength) })
            }
          })
          return worker
        },
        onInput: () => reject(new Error('Blank frame produced hand input')),
        onStateChange({ state, error }) {
          states.push(state)
          if (state === 'error') reject(new Error(error))
          if (state !== 'active') return
          for (let sequence = 0; sequence < 6; sequence++) {
            const image = new ImageData(256, 256)
            image.data.fill(255)
            images.push(image)
            control.submitFrame(image, 1 + sequence * 60)
          }
        },
      })
      control.start()
    })
  })
  assert.deepEqual(result, {
    states: ['starting', 'active', 'idle'], results: [[1, null], [301, null]], aborted: true,
    transferred: [true, false, false, false, false, true],
  })

  for (const reason of ['pagehide', 'hidden', 'modal', 'ended']) {
    async function exerciseVideo(reason) {
      const { createHandControl } = await import('/HandControl.ts')
      const { createHandWorker } = await import('/frames.ts')
      const canvas = document.createElement('canvas')
      const drawing = canvas.getContext('2d')
      const stream = canvas.captureStream(15)
      const [track] = stream.getVideoTracks()
      const paint = setInterval(() => drawing.fillRect(0, 0, 100, 100), 50)
      const states = []
      const requests = []
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Video timed out')), 15000)
        const control = createHandControl({
          enabled: true,
          createWorker(signal) {
            const worker = createHandWorker()
            worker.addEventListener('message', ({ data }) => {
              if (data.type !== 'result') return
              clearInterval(paint)
              clearTimeout(timer)
              if (reason === 'hidden') {
                Object.defineProperty(document, 'hidden', { value: true, configurable: true })
                document.dispatchEvent(new Event('visibilitychange'))
                control.start()
                delete document.hidden
                document.dispatchEvent(new Event('visibilitychange'))
              } else if (reason === 'modal') {
                control.setModal(true)
                control.start()
                control.setModal(false)
              } else if (reason === 'ended') {
                track.dispatchEvent(new Event('ended'))
              } else {
                window.dispatchEvent(new Event('pagehide'))
                window.dispatchEvent(new Event('pageshow'))
              }
              resolve({ states, requests, aborted: signal.aborted, track: track.readyState, input: data.input })
            })
            return worker
          },
          async getUserMedia(constraints) {
            requests.push(constraints)
            return stream
          },
          onStateChange({ state, error }) {
            states.push(state)
            if (error && error !== 'Video ended') reject(new Error(error))
          },
        })
        control.start()
      })
    }
    await context.test(`synthetic video capture stops on ${reason} and never auto-resumes`, async () => {
      const capture = await page.evaluate(exerciseVideo, reason)
      assert.deepEqual(capture, {
        states: ['starting', 'active', reason === 'ended' ? 'error' : 'idle'], requests: [{ video: true, audio: false }],
        aborted: true, track: 'ended', input: null,
      })
    })
  }

  await context.test('model initialization failure never requests video and preserves mouse input', async () => {
    files.delete('/hand_landmarker.task')
    const failure = await page.evaluate(async () => {
      const { createHandControl } = await import('/HandControl.ts')
      const { createHandWorker } = await import('/frames.ts')
      let requested = false
      const failed = Promise.withResolvers()
      const control = createHandControl({
        enabled: true,
        createWorker: createHandWorker,
        getUserMedia() {
          requested = true
          throw new Error('Unexpected video request')
        },
        onStateChange({ state, error }) {
          if (state === 'error') failed.resolve(error)
        },
      })
      control.start()
      const error = await failed.promise
      const fallback = control.acceptMouseInput({
        kind: 'mouse', position: { x: 0, y: 0 }, active: true, velocity: 0, timestamp: 1,
      })
      control.dispose()
      return { requested, error, fallback }
    })
    assert.deepEqual(failure, { requested: false, error: 'Hand model unavailable', fallback: true })
  })
})
