import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frameBudget } from '../src/app/frameBudget.ts'

test('quality ignores spikes and background gaps and only recovers after a stable window', () => {
  const sample = frameBudget()
  const run = (count, delta) => {
    let level
    for (let frame = 0; frame < count; frame++) level = sample(delta)
    return level
  }
  assert.equal(run(20, .05), 0)
  assert.equal(sample(45), 0)
  assert.equal(run(30, .05), 0)
  assert.equal(run(12, .05), 1)
  assert.equal(run(50, .05), 1)
  assert.equal(run(80, .05), 2)
  assert.equal(run(500, .016), 2)
  assert.equal(run(140, .016), 1)
  assert.equal(run(640, .016), 0)
})
