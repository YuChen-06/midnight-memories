import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandControl } from '../src/features/hand-control/HandControl.ts'

const position = { x: .2, y: -.3 }
const mouse = { kind: 'mouse', position, active: true, velocity: .5, timestamp: 1 }
const sample = { position, gesture: 'pinch', confidence: .9, timestamp: 2 }
const ready = { data: { type: 'ready' } }
const message = (input = sample) => ({ data: { type: 'hand-input', input } })

function fixture(enabled) {
  const inputs = []
  const workers = []
  const control = createHandControl({
    enabled,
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
  worker.onmessage(message())
  assert.equal(control.snapshot.source, 'hand')
  assert.equal(control.acceptMouseInput(mouse), true)
  assert.equal(control.snapshot.source, 'mouse')
  assert.deepEqual(inputs, [mouse, { ...sample, kind: 'hand' }, mouse])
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
    worker.onmessage(message())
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

test('invalid coordinates, malformed events and unsupported gestures never reach consumers', () => {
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
  for (const invalid of [{ gesture: 'unknown' }, { confidence: 1.1 }, { confidence: Infinity }]) {
    worker.onmessage(message({ ...sample, ...invalid }))
  }
  assert.deepEqual(inputs, [])
  control.stop()
})
