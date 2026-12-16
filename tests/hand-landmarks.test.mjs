import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLandmarkFilter, minConfidence } from '../src/features/hand-control/landmarks.ts'

function hand(gesture) {
  const points = Array.from({ length: 21 }, () => ({ x: .5, y: .6 }))
  points[0].y = .9
  points[4].x = .1
  for (const [index, tip] of [8, 12, 16, 20].entries()) {
    const x = .35 + index * .1
    points[tip - 3] = { x, y: .6 }
    points[tip - 2] = { x, y: .4 }
    points[tip] = { x, y: gesture === 'fist' ? .55 : .25 }
  }
  if (gesture === 'pinch') points[4] = { ...points[8] }
  return points
}

test('centre of palm, not index tip, drives one mirrored NDC position', () => {
  const filter = createLandmarkFilter()
  const points = hand('open-palm').map(({ x, y }) => ({ x: x + .1, y }))
  const result = filter(points, 0, 1)
  assert.deepEqual(Object.keys(result).sort(), ['confidence', 'position', 'strength', 'timestamp'])
  assert.ok(Math.abs(result.position.x + .2) < 1e-6)
  assert.ok(Math.abs(result.position.y + .32) < 1e-6)
  points[8].x += .2
  assert.deepEqual(filter(points, 30, 1).position, result.position)
})

test('pinch and thumb motion do not emit discrete actions or alter the palm', () => {
  const open = createLandmarkFilter()(hand('open-palm'), 0, 1)
  const pinch = createLandmarkFilter()(hand('pinch'), 0, 1)
  assert.deepEqual(pinch, open)
  assert.equal(open.strength, minConfidence)
})

test('palm opening has continuous, monotone strength; a closed hand contributes nothing', () => {
  const filter = createLandmarkFilter()
  const points = hand('fist')
  let previous = filter(points, 0, 1).strength
  assert.equal(previous, 0)
  for (let step = 1; step <= 10; step++) {
    for (const tip of [8, 12, 16, 20]) points[tip].y = .39 - step * .012
    const { strength } = filter(points, step, 1)
    assert.ok(strength > previous && strength <= 1)
    previous = strength
  }
})

test('distance, handedness and aspect do not change normalized openness', () => {
  const reference = createLandmarkFilter()(hand('open-palm'), 0, 1)
  for (const aspect of [9 / 16, 1, 16 / 9]) {
    for (const scale of [.25, .65]) {
      for (const side of [-1, 1]) {
        const points = hand('open-palm').map(({ x, y }) => ({
          x: .5 + (x - .5) * side * scale / aspect, y: .5 + (y - .5) * scale, presence: 0,
        }))
        const result = createLandmarkFilter()(points, 0, aspect)
        assert.equal(result.strength, reference.strength)
        assert.equal(result.confidence, minConfidence)
        assert.ok(Math.abs(result.position.x) < 1e-6)
        assert.ok(Math.abs(result.position.y - reference.position.y * scale) < 1e-6)
      }
    }
  }
})

test('weak or missing landmarks produce no sample; confidence scales strength after recovery', () => {
  const filter = createLandmarkFilter()
  const points = hand('open-palm')
  assert.equal(filter(undefined, 1, 1), null)
  points[8].presence = .1
  assert.equal(filter(points, 2, 1), null)
  points.forEach(point => { point.presence = .8 })
  assert.equal(filter(points, 3, 1).strength, .8)
  points[8].presence = Infinity
  assert.equal(filter(points, 4, 1), null)
})

test('palm geometry rejects degenerate width or length', () => {
  const points = hand('open-palm')
  const filter = createLandmarkFilter()
  assert.equal(filter(points.with(5, points[17]), 0, 1), null)
  assert.equal(filter(points.with(0, points[9]), 1, 1), null)
})

test('invalid landmarks, degenerate hands and repeated timestamps produce no sample', () => {
  const points = hand('open-palm')
  const filter = createLandmarkFilter()
  assert.equal(filter(points, NaN, 1), null)
  assert.equal(filter(points, 0, 0), null)
  assert.equal(filter(points.slice(1), 1, 1), null)
  assert.equal(filter(Array(21).fill(points[0]), 2, 1), null)
  assert.equal(filter(points.with(7, { x: NaN, y: .5 }), 3, 1), null)
  assert.equal(filter(points.with(7, { x: .3, y: 1.1 }), 4, 1), null)
  assert.ok(filter(points, 5, 1).strength > 0)
  assert.equal(filter(points, 5, 1), null)
  assert.equal(filter(points, 4, 1), null)
})
