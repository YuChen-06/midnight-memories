import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandControl } from '../src/features/hand-control/HandControl.ts'
import { lossGrace } from '../src/features/hand-control/landmarks.ts'

const position = { x: .2, y: -.3 }
const mouse = { kind: 'mouse', position, active: true, velocity: .5, timestamp: 1 }
const sample = { position, strength: .8, confidence: .9, timestamp: 2 }
const ready = { data: { type: 'ready' } }
const message = (input = sample) => ({ data: { type: 'result', timestamp: input?.timestamp, input } })

function submit(control, worker, input = sample) {
  const accepted = control.submitFrame({ close() {} }, input.timestamp)
  worker.onmessage(message(input))
  return accepted
}

function fixture(enabled, options = {}) {
  const inputs = []
  const workers = []
  const control = createHandControl({
    enabled,
    ...options,
    onInput: input => inputs.push(input),
    createWorker(signal) {
      const worker = {
        signal, requests: [], terminations: 0,
        postMessage(request) { this.requests.push(request) },
        terminate() { this.terminations++ },
      }
      workers.push(worker)
      return worker
    },
  })
  return { inputs, workers, control }
}

test('disabled by default, never creates a worker or takes over mouse input', () => {
  const { control, workers, inputs } = fixture()
  control.start()
  control.stop()
  assert.deepEqual(control.snapshot, { state: 'disabled', source: 'mouse' })
  assert.equal(control.acceptMouseInput(mouse), false)
  assert.deepEqual([workers, inputs], [[], []])
})

test('explicit start waits for readiness, tracks the latest source and stops once', () => {
  const { control, workers, inputs } = fixture(true)
  assert.equal(workers.length, 0)
  control.start()
  control.start()
  assert.equal(workers.length, 1)
  const [worker] = workers
  assert.deepEqual(worker.requests, [{ type: 'start' }])
  assert.equal(control.snapshot.state, 'starting')
  worker.onmessage(message())
  assert.equal(control.acceptMouseInput(mouse), true)
  worker.onmessage(ready)
  assert.deepEqual(control.snapshot, { state: 'active', source: 'mouse' })
  assert.ok(submit(control, worker))
  assert.equal(control.snapshot.source, 'hand')
  assert.equal(control.acceptMouseInput(mouse), true)
  assert.equal(control.snapshot.source, 'mouse')
  assert.deepEqual(inputs, [mouse, { ...sample, kind: 'hand', strength: sample.strength * (1 - Math.exp(-50 / 95)) }, mouse])
  control.stop()
  control.stop()
  assert.equal(worker.terminations, 1)
  assert.equal(worker.signal.aborted, true)
  assert.equal(worker.onmessage, null)
  assert.equal(control.acceptMouseInput(mouse), false)
  assert.deepEqual(control.snapshot, { state: 'idle', source: 'mouse' })
})

test('stopping during startup invalidates queued callbacks even after restart', () => {
  const { control, workers, inputs } = fixture(true)
  control.start()
  const { onmessage, onerror } = workers[0]
  control.stop()
  control.start()
  onmessage(ready)
  assert.equal(control.snapshot.state, 'starting')
  workers[1].onmessage(ready)
  onmessage(message())
  onerror()
  assert.equal(control.snapshot.state, 'active')
  assert.deepEqual(inputs, [])
  control.stop()
})

test('missing adapter, denied startup and failed start message allow mouse fallback', () => {
  let terminated = false
  for (const createWorker of [
    undefined,
    () => { throw new Error('Permission denied') },
    () => ({ postMessage() { throw new Error('Failed to start') }, terminate() { terminated = true } }),
  ]) {
    const control = createHandControl({ enabled: true, createWorker })
    control.start()
    assert.equal(control.snapshot.state, 'error')
    assert.equal(control.acceptMouseInput(mouse), true)
    control.stop()
    assert.equal(control.snapshot.state, 'idle')
  }
  assert.ok(terminated)
})

test('worker and protocol failures abort resources and allow retry', () => {
  const { control, workers } = fixture(true)
  for (const fail of [
    worker => worker.onmessage({ data: { type: 'error', message: 'Model unavailable' } }),
    worker => worker.onerror(),
    worker => worker.onmessageerror(),
  ]) {
    control.start()
    const worker = workers.at(-1)
    worker.onmessage(ready)
    submit(control, worker)
    fail(worker)
    assert.equal(worker.terminations, 1)
    assert.equal(worker.signal.aborted, true)
    assert.equal(control.snapshot.state, 'error')
    assert.equal(control.snapshot.source, 'mouse')
    assert.ok(control.snapshot.error)
    assert.equal(control.acceptMouseInput(mouse), true)
  }
  control.stop()
})

test('invalid coordinates, malformed events and unsolicited results never reach consumers', () => {
  const { control, workers, inputs } = fixture(true)
  control.start()
  const [worker] = workers
  worker.onmessage(ready)
  worker.onmessage({ data: null })
  worker.onmessage(message(null))
  for (const invalid of [{ position: null }, { position: { x: 2, y: 0 } }, { timestamp: NaN }]) {
    assert.equal(control.acceptMouseInput({ ...mouse, ...invalid }), false)
    worker.onmessage(message({ ...sample, ...invalid }))
  }
  worker.onmessage(message())
  assert.deepEqual(inputs, [])
  control.stop()
  for (const invalid of [{ position: null }, { position: { x: 2, y: 0 } }, { strength: -.01 }, { strength: NaN },
    { strength: 1.01 }, { strength: undefined }, { confidence: 1.1 }, { confidence: Infinity }]) {
    control.start()
    const next = workers.at(-1)
    next.onmessage(ready)
    assert.ok(submit(control, next, { ...sample, ...invalid }))
    assert.equal(control.snapshot.state, 'error')
    assert.equal(next.terminations, 1)
    assert.deepEqual(inputs, [])
  }
  control.dispose()
})

test('camera provider is opt-in, starts once before Worker readiness and denial keeps mouse control', async () => {
  const requests = []
  async function getUserMedia(constraints) {
    requests.push(constraints)
    throw new DOMException('Private device details', 'NotAllowedError')
  }
  fixture(false, { getUserMedia }).control.start()
  const { control, workers } = fixture(true, { getUserMedia })
  assert.deepEqual(requests, [])
  control.start()
  assert.deepEqual(requests, [{
    video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
    audio: false,
  }])
  const [worker] = workers
  await Promise.all([worker.onmessage(ready), worker.onmessage(ready)])
  assert.equal(requests.length, 1)
  assert.deepEqual(control.snapshot, { state: 'error', source: 'mouse', error: 'Video permission denied' })
  assert.equal(control.acceptMouseInput(mouse), true)
  assert.equal(worker.terminations, 1)
  control.dispose()
})

test('a late stream after modal suspension is stopped without touching the next session', async () => {
  const pending = Promise.withResolvers()
  const { control, workers } = fixture(true, { getUserMedia: () => workers.length ? new Promise(() => {}) : pending.promise })
  control.start()
  const first = workers[0].onmessage(ready)
  control.setModal(true)
  control.start()
  control.setModal(false)
  assert.equal(control.snapshot.state, 'idle')
  assert.equal(workers.length, 1)
  control.start()
  const stopped = []
  pending.resolve({ getTracks: () => [1, 2].map(id => ({ stop: () => stopped.push(id) })) })
  await first
  assert.deepEqual(stopped, [1, 2])
  assert.equal(control.snapshot.state, 'starting')
  control.dispose()
  control.dispose()
  control.start()
  assert.deepEqual(workers.map(worker => worker.terminations), [1, 1])
})

test('a stream without live video is released, including all additional tracks', async () => {
  let stopped = 0
  const ended = { readyState: 'ended', stop: () => stopped++ }
  const { control, workers } = fixture(true, {
    getUserMedia: async () => ({ getVideoTracks: () => [ended], getTracks: () => [ended, ended] }),
  })
  control.start()
  await workers[0].onmessage(ready)
  assert.equal(stopped, 2)
  assert.equal(control.snapshot.state, 'error')
  assert.equal(workers[0].terminations, 1)
})

test('only the newest pending bitmap survives and stale results cannot advance the queue', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const released = []
  const image = id => ({ close: () => released.push(id) })
  const owner = new AbortController()
  const { control, workers, inputs } = fixture(true, { signal: owner.signal })
  control.start()
  const [worker] = workers
  assert.equal(control.submitFrame(image(0), 0), false)
  worker.onmessage(ready)
  for (let timestamp = 1; timestamp <= 6; timestamp++) {
    assert.ok(control.submitFrame(image(timestamp), timestamp))
  }
  assert.equal(control.submitFrame(image(7), 5), false)
  const result = (timestamp, input) => worker.onmessage({ data: { type: 'result', timestamp, input } })
  result(2, sample)
  assert.deepEqual(inputs, [])
  assert.equal(worker.requests.length, 2)
  result(1, { ...sample, timestamp: 1 })
  assert.equal(control.snapshot.source, 'hand')
  result(1, null)
  assert.equal(control.snapshot.source, 'hand')
  result(6, null)
  context.mock.timers.tick(lossGrace - 6)
  assert.equal(control.snapshot.source, 'hand')
  context.mock.timers.tick(1)
  assert.equal(control.snapshot.source, 'mouse')
  control.submitFrame(image(8), 8)
  control.submitFrame(image(9), 9)
  owner.abort()
  control.start()
  assert.deepEqual(worker.requests.slice(1).map(frame => frame.timestamp), [1, 6, 8])
  assert.deepEqual(released, [0, 2, 3, 4, 5, 7, 9])
  assert.equal(worker.terminations, 1)
  assert.equal(control.snapshot.state, 'idle')
})

test('brief loss holds the source without replaying palm input, prolonged loss resets smoothing', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const { control, workers, inputs } = fixture(true)
  control.start()
  const [worker] = workers
  worker.onmessage(ready)
  function frame(timestamp, x) {
    assert.ok(control.submitFrame({ close() {} }, timestamp))
    const input = x === undefined ? null : { ...sample, timestamp, position: { x, y: 0 } }
    worker.onmessage({ data: { type: 'result', timestamp, input } })
  }
  frame(0, 0)
  frame(50)
  assert.equal(inputs.length, 1)
  assert.equal(control.snapshot.source, 'hand')
  frame(100, .1)
  context.mock.timers.tick(lossGrace)
  assert.equal(control.snapshot.source, 'hand')
  assert.ok(inputs.at(-1).position.x > 0 && inputs.at(-1).position.x < .1)
  frame(150)
  frame(200)
  frame(250)
  assert.equal(control.snapshot.source, 'mouse')
  assert.equal(inputs.length, 2)
  frame(300, -.8)
  assert.equal(inputs.at(-1).position.x, -.8)
  control.dispose()
})

test('slow jitter is filtered more strongly than a fast sweep; palm strength rises and falls gradually', () => {
  function response(offset) {
    const { control, workers, inputs } = fixture(true)
    control.start()
    const [worker] = workers
    worker.onmessage(ready)
    const send = (timestamp, x, strength) =>
      submit(control, worker, { ...sample, timestamp, position: { x, y: 0 }, strength })
    send(0, 0, 1)
    send(50, offset, 1)
    send(100, -.3, 0)
    assert.ok(inputs[0].strength > 0 && inputs[0].strength < inputs[1].strength && inputs[1].strength < 1)
    assert.ok(inputs[2].strength > 0 && inputs[2].strength < inputs[1].strength)
    send(800, -.3, 0)
    assert.equal(inputs.at(-1).position.x, -.3)
    assert.equal(inputs.at(-1).strength, 0)
    control.dispose()
    return inputs[1].position.x / offset
  }
  const slow = response(.002)
  const fast = response(.7)
  assert.ok(0 < slow && slow < .4 && fast > .6 && fast < 1)
})

test('frame transfer failure releases the bitmap and falls back to mouse', () => {
  const { control, workers } = fixture(true)
  control.start()
  const [worker] = workers
  worker.onmessage(ready)
  worker.postMessage = () => { throw new Error('Transfer failed') }
  let releases = 0
  assert.equal(control.submitFrame({ close: () => releases++ }, 10), false)
  assert.equal(releases, 1)
  assert.equal(worker.terminations, 1)
  assert.equal(control.snapshot.state, 'error')
  assert.equal(control.acceptMouseInput(mouse), true)
})

test('confidence, timestamps and silence gate smoothed hand positions', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const { control, workers, inputs } = fixture(true)
  control.start()
  const [worker] = workers
  worker.onmessage(ready)
  const send = (timestamp, x, confidence = .9) =>
    submit(control, worker, { ...sample, timestamp, position: { x, y: 0 }, confidence })
  send(0, 0, .2)
  send(1, -1)
  send(1, 1)
  send(0, 1)
  send(31, 1)
  assert.equal(inputs.length, 2)
  assert.ok(inputs[1].position.x > -1 && inputs[1].position.x < 0)
  send(32, 1, .1)
  assert.equal(control.snapshot.source, 'mouse')
  send(33, 1)
  assert.equal(inputs.at(-1).position.x, 1)
  context.mock.timers.tick(400)
  assert.equal(control.snapshot.source, 'mouse')
  send(500, -1)
  assert.equal(inputs.at(-1).position.x, -1)
  control.stop()
})

test('hung startup and inference release the worker and allow retry', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const { control, workers } = fixture(true)
  control.start()
  context.mock.timers.tick(15000)
  assert.equal(control.snapshot.state, 'error')
  control.start()
  workers[1].onmessage(ready)
  control.submitFrame({ close() {} }, 0)
  context.mock.timers.tick(5000)
  assert.equal(control.snapshot.state, 'active')
  context.mock.timers.tick(10000)
  assert.equal(control.snapshot.state, 'error')
  control.start()
  workers[2].onmessage(ready)
  submit(control, workers[2])
  control.submitFrame({ close() {} }, 3)
  context.mock.timers.tick(5000)
  assert.equal(control.snapshot.state, 'error')
  assert.deepEqual(workers.map(worker => worker.terminations), [1, 1, 1])
  assert.equal(control.acceptMouseInput(mouse), true)
})

test('waiting for permission is independent of model readiness; cancel releases a late stream', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const pending = Promise.withResolvers()
  const { control, workers } = fixture(true, { getUserMedia: () => pending.promise })
  control.start()
  workers[0].onmessage(ready)
  context.mock.timers.tick(120000)
  assert.equal(control.snapshot.state, 'starting')
  control.stop()
  let released = 0
  pending.resolve({ getTracks: () => [{ stop: () => released++ }] })
  await pending.promise
  assert.equal(released, 1)
  assert.equal(workers[0].terminations, 1)
  assert.equal(control.snapshot.state, 'idle')
})

test('worker construction failure still stops tracks arriving after the click', async () => {
  const pending = Promise.withResolvers()
  const order = []
  const control = createHandControl({
    enabled: true,
    getUserMedia() { order.push('camera'); return pending.promise },
    createWorker() { order.push('worker'); throw new Error() },
  })
  control.start()
  assert.deepEqual(order, ['camera', 'worker'])
  pending.resolve({ getTracks: () => [{ stop: () => order.push('stop') }] })
  await pending.promise
  assert.deepEqual(order, ['camera', 'worker', 'stop'])
  assert.equal(control.snapshot.state, 'error')
})
