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
import { handAssets } from '../tools/hand-assets.ts'

const constraints = {
  video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
  audio: false,
}

async function verified(path, checksum) {
  const bytes = await readFile(path)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), checksum)
  return bytes
}

test('Chromium Worker runs HandLandmarker on the first and newest synthetic frames', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'hand-worker-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  const assets = process.env.HAND_ASSETS
  if (assets) {
    const archive = join(assets, 'mediapipe-tasks-vision-1.4.0.tgz')
    await verified(archive, '90c7f13f997d961821da79409f9bfa4c943641e5786d2142da26970a74adfae1')
    execFileSync('tar', ['-xzf', archive, '-C', directory])
  }
  const runtime = assets ? join(directory, 'package') : 'node_modules/@mediapipe/tasks-vision'
  const root = '/midnight-memories/'
  const base = root + 'hand-v1/'
  const files = new Map([
    [root, ['text/html', '<!doctype html>']],
    [base + 'hand_landmarker.task', ['application/octet-stream', await verified(join(assets ?? 'public/hand-v1', 'hand_landmarker.task'),
      'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1')]],
  ])
  for (const name of ['HandControl.ts', 'frames.ts', 'hand.worker.ts', 'landmarks.ts']) {
    const source = await readFile(join('src/features/hand-control', name), 'utf8')
    files.set('/' + name, ['text/javascript', stripTypeScriptTypes(source)])
  }
  for (const name of ['vision_bundle.mjs', 'wasm/vision_wasm_module_internal.js', 'wasm/vision_wasm_module_internal.wasm']) {
    files.set(base + name, [name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', await verified(join(runtime, name), handAssets.get(name))])
  }
  const requests = new Set()
  const probeRequests = []
  const server = createServer((request, response) => {
    requests.add(request.url)
    if (request.url === '/probe/hand_landmarker.task') {
      probeRequests.push([request.method, request.headers.cookie, request.headers.authorization, request.headers.referer])
      return response.writeHead(302, { location: '/unexpected-redirect' }).end()
    }
    const file = files.get(request.url)
    if (!file) return response.writeHead(404).end()
    response.writeHead(200, {
      'content-type': file[0], 'content-security-policy': "default-src 'self' 'wasm-unsafe-eval'",
      'permissions-policy': 'camera=(self), microphone=()',
    }).end(file[1])
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  context.after(() => server.close())
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--use-fake-device-for-media-stream'],
  })
  context.after(() => browser.close())
  const page = await browser.newPage()
  const origin = `http://127.0.0.1:${server.address().port}`
  const external = []
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    external.push(url.origin)
    return route.abort()
  })
  await page.goto(origin + root)
  assert.ok(![...requests].some(path => path.startsWith(base)))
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
  for (const path of files.keys()) if (path.startsWith(base)) assert.ok(requests.has(path), path)

  await context.test('explicit start captures only fake camera video and dispose releases it', async () => {
    await page.context().grantPermissions(['camera'], { origin })
    const result = await page.evaluate(async () => {
      const { createHandControl } = await import('/HandControl.ts')
      const { createHandWorker } = await import('/frames.ts')
      const processed = Promise.withResolvers()
      const calls = []
      let stream
      const control = createHandControl({
        enabled: true,
        createWorker() {
          const worker = createHandWorker()
          worker.addEventListener('message', ({ data }) => {
            if (data.type === 'result') processed.resolve()
          })
          return worker
        },
        async getUserMedia(constraints) {
          calls.push(constraints)
          stream = await navigator.mediaDevices.getUserMedia(constraints)
          return stream
        },
        onStateChange({ error }) {
          if (error) processed.reject(new Error(error))
        },
      })
      const initial = calls.length
      control.start()
      await processed.promise
      control.dispose()
      return { initial, calls, tracks: stream.getTracks().map(track => [track.kind, track.readyState]) }
    })
    assert.deepEqual(result, { initial: 0, calls: [constraints], tracks: [['video', 'ended']] })
  })

  await context.test('Worker rejects foreign asset directories before import', async () => {
    const result = await page.evaluate(async () => {
      const { createHandWorker } = await import('/frames.ts')
      const worker = createHandWorker()
      const first = new Promise(resolve => worker.onmessage = ({ data }) => resolve(data))
      worker.postMessage({ type: 'start', assetBase: 'https://example.invalid/hand-v1/' })
      const response = await first
      worker.terminate()
      return response
    })
    assert.deepEqual(result, { type: 'error', message: 'Hand model unavailable' })
  })

  await context.test('import-time telemetry, extra URLs, credentials, redirects and Worker logs are blocked', async () => {
    files.set('/probe/vision_bundle.mjs', ['text/javascript', `
      for (const method of ['debug', 'info', 'warn', 'error', 'log', 'trace', 'table']) console[method]('worker-probe')
      const model = new URL('hand_landmarker.task', import.meta.url)
      for (const [url, init] of [
        ['https://odml.pa.googleapis.com/v1/log', { method: 'POST', body: 'probe' }],
        ['https://example.invalid/hand_landmarker.task'],
        [model, { method: 'POST' }],
        [model.href + '?extra=1'],
        [new URL('wasm/other.js', import.meta.url)],
        [model, { credentials: 'include', headers: { Authorization: 'probe' }, redirect: 'follow' }],
      ]) {
        try {
          await fetch(url, init)
          self.postMessage('unexpected')
        } catch (error) {
          self.postMessage(error.message === 'Blocked hand request' ? 'blocked' : 'network-error')
        }
      }
      self.postMessage('done')
    `])
    await page.context().addCookies([{ name: 'probe', value: 'test', url: origin }])
    const logs = []
    const record = entry => { if (entry.text().includes('worker-probe')) logs.push(entry.type()) }
    page.on('console', record)
    const messages = await page.evaluate(async () => {
      const { createHandWorker } = await import('/frames.ts')
      const worker = createHandWorker()
      const events = []
      return new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          if (data === 'done' || data.type === 'error') {
            worker.terminate()
            resolve(events)
          } else events.push(data)
        }
        worker.onerror = event => reject(new Error(event.message))
        worker.postMessage({ type: 'start', assetBase: location.origin + '/probe/' })
      })
    })
    page.off('console', record)
    assert.deepEqual(messages, [...Array(5).fill('blocked'), 'network-error'])
    assert.deepEqual(probeRequests, [['GET', undefined, undefined, undefined]])
    assert.ok(!requests.has('/unexpected-redirect'))
    assert.deepEqual(logs, [])
    assert.deepEqual(external, [])
  })

  for (const failure of ['startup', 'inference']) {
    await context.test(`GPU ${failure} failure retries on CPU once with the same frame`, async () => {
      files.set('/vision_bundle.mjs', ['text/javascript', `
        export const FilesetResolver = { forVisionTasks: () => ({}) }
        export const HandLandmarker = {
          async createFromOptions(vision, { baseOptions: { delegate } }) {
            self.postMessage({ type: 'delegate', delegate })
            if (delegate === 'GPU' && '${failure}' === 'startup') throw new Error()
            return {
              close() { self.postMessage({ type: 'closed', delegate }) },
              detectForVideo(image, timestamp) {
                if (delegate === 'GPU' || image.data[0] !== timestamp) throw new Error()
                return { landmarks: [] }
              },
            }
          },
        }
      `])
      const events = await page.evaluate(async () => {
        const { createHandWorker } = await import('/frames.ts')
        const worker = createHandWorker()
        return new Promise((resolve, reject) => {
          const events = []
          worker.onmessage = ({ data }) => {
            events.push(data.delegate ? data.type + '-' + data.delegate : data.type)
            if (data.type === 'ready') {
              const image = new ImageData(2, 2)
              image.data[0] = 42
              worker.postMessage({ type: 'frame', image, timestamp: 42 }, [image.data.buffer])
            }
            if (data.type === 'result') worker.postMessage({ type: 'stop' })
            if (data.type === 'stopped') resolve(events)
            if (data.type === 'error') reject(new Error(data.message))
          }
          worker.onerror = event => reject(new Error(event.message))
          worker.postMessage({ type: 'start' })
        })
      })
      assert.deepEqual(events, [
        'delegate-GPU',
        ...failure === 'startup' ? ['delegate-CPU', 'ready'] : ['ready', 'closed-GPU', 'delegate-CPU'],
        'result', 'closed-CPU', 'stopped',
      ])
    })
  }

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
        states: ['starting', 'active', reason === 'ended' ? 'error' : 'idle'], requests: [constraints],
        aborted: true, track: 'ended', input: null,
      })
    })
  }

  await context.test('model initialization failure releases parallel camera capture and preserves mouse input', async () => {
    files.delete(base + 'hand_landmarker.task')
    const failure = await page.evaluate(async () => {
      const { createHandControl } = await import('/HandControl.ts')
      const { createHandWorker } = await import('/frames.ts')
      const stream = document.createElement('canvas').captureStream(15)
      let requested = false
      const failed = Promise.withResolvers()
      const control = createHandControl({
        enabled: true,
        createWorker: createHandWorker,
        getUserMedia() {
          requested = true
          return Promise.resolve(stream)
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
      return { requested, error, fallback, track: stream.getVideoTracks()[0].readyState }
    })
    assert.deepEqual(failure, { requested: true, error: 'Hand model unavailable', fallback: true, track: 'ended' })
  })
  assert.deepEqual(external, [])
})
