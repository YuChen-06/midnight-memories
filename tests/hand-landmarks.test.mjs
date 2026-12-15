import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLandmarkFilter, lossGrace, minConfidence, trackingGap } from '../src/features/hand-control/landmarks.ts'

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

test('one mirrored index position and a gesture only after consecutive matching detections', () => {
  const filter = createLandmarkFilter()
  let timestamp = 0
  for (const gesture of ['pinch', 'open-palm', 'fist']) {
    const points = hand(gesture)
    const first = filter(points, timestamp += 40, 4 / 3)
    assert.equal(first.gesture, 'none')
    assert.equal(first.confidence, minConfidence)
    assert.ok(Math.abs(first.position.x - .3) < 1e-6)
    assert.equal(first.position.y, gesture === 'fist' ? 1 - 2 * .55 : .5)
    if (gesture === 'pinch') assert.equal(filter(points, timestamp += 110, 4 / 3).gesture, 'none')
    assert.equal(filter(points, timestamp += 40, 4 / 3).gesture, gesture)
  }
})

test('small distance fluctuations cannot re-trigger a held pinch', () => {
  const filter = createLandmarkFilter()
  const points = hand('pinch')
  filter(points, 0, 1)
  assert.equal(filter(points, 160, 1).gesture, 'pinch')
  points[4].x += .11
  assert.equal(filter(points, 220, 1).gesture, 'pinch')
  points[4].x += .05
  assert.equal(filter(points, 270, 1).gesture, 'none')
  points[4].x -= .05
  assert.notEqual(filter(points, 470, 1).gesture, 'pinch')
})

test('unset zero presence works at different distances, handedness and video aspect ratios', () => {
  for (const aspect of [9 / 16, 1, 16 / 9]) {
    for (const scale of [.25, .65]) {
      for (const side of [-1, 1]) {
        for (const gesture of ['pinch', 'open-palm']) {
          const filter = createLandmarkFilter()
          const points = hand(gesture).map(({ x, y }) => ({
            x: .5 + (x - .5) * side * scale / aspect, y: .5 + (y - .5) * scale, presence: 0,
          }))
          points[4].x += side * scale * .06 / aspect
          assert.equal(filter(points, 0, aspect).gesture, 'none')
          const result = filter(points, 160, aspect)
          assert.equal(result.gesture, gesture)
          assert.equal(result.confidence, minConfidence)
          const expected = gesture === 'pinch' ? side * .3 * scale / aspect : 0
          assert.ok(Math.abs(result.position.x - expected) < 1e-6)
          points[8].presence = .05
          assert.equal(filter(points, 200, aspect), null)
        }
      }
    }
  }
})

test('occlusion cannot complete a pinch dwell or retrigger a stable pinch', () => {
  const filter = createLandmarkFilter()
  const points = hand('pinch')
  filter(points, 0, 1)
  assert.equal(filter(undefined, 95, 1), null)
  assert.equal(filter(points, 160, 1).gesture, 'none')
  assert.equal(filter(points, 310, 1).gesture, 'pinch')
  assert.equal(filter(undefined, 360, 1), null)
  points[4].x += .11
  assert.equal(filter(points, 410, 1).gesture, 'pinch')
  assert.equal(filter(undefined, 460, 1), null)
  points[4].x -= .11
  assert.equal(filter(points, 411 + lossGrace, 1).gesture, 'none')
})

test('hysteresis applies only after a stable pinch or open palm', () => {
  const filter = createLandmarkFilter()
  const points = hand('pinch')
  filter(points, 0, 1)
  points[4].x += .105
  assert.notEqual(filter(points, 160, 1).gesture, 'pinch')
  const open = hand('open-palm')
  assert.equal(filter(open, 210, 1).gesture, 'open-palm')
  open[12].y = .35
  assert.equal(filter(open, 260, 1).gesture, 'open-palm')
  open[12].y = .41
  assert.equal(filter(open, 310, 1).gesture, 'none')
})

test('loss, tracking gaps and weak presence reset gesture history', () => {
  const filter = createLandmarkFilter()
  const points = hand('pinch')
  filter(points, 0, 1)
  assert.equal(filter(undefined, 1, 1), null)
  assert.equal(filter(points, 2, 1).gesture, 'none')
  assert.equal(filter(points, 3 + trackingGap, 1).gesture, 'none')
  points[8].presence = .1
  assert.equal(filter(points, 4 + trackingGap, 1), null)
  points.forEach(point => { point.presence = .8 })
  const next = filter(points, 5 + trackingGap, 1)
  assert.equal(next.gesture, 'none')
  assert.equal(next.confidence, .8)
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
  assert.equal(filter(points, 5, 1).gesture, 'none')
  assert.equal(filter(points, 5, 1), null)
  assert.equal(filter(points, 4, 1), null)
})
