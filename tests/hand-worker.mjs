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

const workerSource = `
import { FilesetResolver, HandLandmarker } from '/vision_bundle.mjs'
let detector
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'start') {
      const vision = await FilesetResolver.forVisionTasks('/wasm', true)
      detector = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: '/hand_landmarker.task' },
        runningMode: 'VIDEO', numHands: 1,
      })
      postMessage({ type: 'ready' })
    } else if (data.type === 'frame') {
      const hands = detector.detectForVideo(data.image, 1 + data.sequence * 60).landmarks.length
      postMessage({ type: 'result', sequence: data.sequence, hands })
    } else if (data.type === 'stop') {
      detector.close()
      postMessage({ type: 'stopped' })
      self.close()
    }
  } catch (error) {
    postMessage({ type: 'error', message: String(error) })
  }
}`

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
    ['/worker.js', ['text/javascript', workerSource]],
    ['/control.js', ['text/javascript', stripTypeScriptTypes(await readFile('src/features/hand-control/HandControl.ts', 'utf8'))]],
    ['/hand_landmarker.task', ['application/octet-stream', await verified(join(assets, 'hand_landmarker.task'),
      'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1')]],
  ])
  for (const name of ['vision_bundle.mjs', 'wasm/vision_wasm_module_internal.js', 'wasm/vision_wasm_module_internal.wasm']) {
    files.set('/' + name, [name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', await readFile(join(directory, 'package', name))])
  }
  const server = createServer((request, response) => {
    const file = files.get(request.url)
    if (!file) return response.writeHead(404).end()
    response.writeHead(200, { 'content-type': file[0], 'content-security-policy': "default-src 'self' 'wasm-unsafe-eval'" }).end(file[1])
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  context.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  context.after(() => browser.close())
  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  const result = await page.evaluate(async () => {
    const { createHandControl } = await import('/control.js')
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Worker timed out')), 15000)
      const states = []
      const results = []
      let worker, pending, busy = false
      function send(sequence) {
        busy = true
        const image = new ImageData(256, 256)
        image.data.fill(255)
        worker.postMessage({ type: 'frame', sequence, image }, [image.data.buffer])
      }
      const control = createHandControl({
        enabled: true,
        createWorker(signal) {
          worker = new Worker('/worker.js', { type: 'module' })
          worker.addEventListener('error', event => reject(new Error(event.message)))
          worker.addEventListener('message', ({ data }) => {
            if (data.type === 'result') {
              results.push([data.sequence, data.hands])
              busy = false
              if (pending === undefined) return worker.postMessage({ type: 'stop' })
              send(pending)
              pending = undefined
            } else if (data.type === 'stopped') {
              control.stop()
              clearTimeout(timer)
              resolve({ states, results, aborted: signal.aborted })
            }
          })
          return worker
        },
        onStateChange({ state, error }) {
          states.push(state)
          if (state === 'error') reject(new Error(error))
          if (state !== 'active') return
          for (let sequence = 0; sequence < 6; sequence++) {
            if (busy) pending = sequence
            else send(sequence)
          }
        },
      })
      control.start()
    })
  })
  assert.deepEqual(result, { states: ['starting', 'active', 'idle'], results: [[0, 0], [5, 0]], aborted: true })
})
