import type { HandGesture, HandSample, NormalizedPoint } from './contract'

export const minConfidence = .65
export const trackingGap = 350
export const lossGrace = 140

type Landmark = NormalizedPoint & { presence?: number }

export function createLandmarkFilter() {
  let previous: HandGesture = 'none'
  let held: HandGesture = 'none'
  let since = 0
  let lastTime = -Infinity
  let lastSeen = -Infinity
  const fingers = [8, 12, 16, 20]

  return (points: Landmark[] | undefined, timestamp: number, aspect: number): HandSample | null => {
    if (!Number.isFinite(timestamp) || timestamp < 0 || timestamp <= lastTime) return null
    if (timestamp - lastTime > trackingGap || (lastSeen !== lastTime && timestamp - lastSeen > lossGrace)) {
      previous = held = 'none'
    }
    lastTime = timestamp
    const missing = () => {
      previous = held
      return null
    }
    if (!points || points.length !== 21 || !Number.isFinite(aspect) || aspect <= 0) return missing()
    let confidence = 1
    for (const point of points) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
        point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return missing()
      const presence = point.presence === 0 ? minConfidence : point.presence ?? minConfidence
      if (!Number.isFinite(presence) || presence < minConfidence || presence > 1) return missing()
      confidence = Math.min(confidence, presence)
    }

    const distance = (first: number, second: number) => Math.hypot(
      (points[first].x - points[second].x) * aspect, points[first].y - points[second].y,
    )
    const width = distance(5, 17)
    const length = distance(0, 9)
    if (width < .02 || length < .02) return missing()
    lastSeen = timestamp
    const scale = Math.max(width, length * .65)
    const extension = held === 'open-palm' ? 1.06 : 1.15
    let candidate: HandGesture = 'none'
    if (distance(4, 8) < scale * (held === 'pinch' ? .42 : .3)) candidate = 'pinch'
    else if (fingers.every(tip => distance(0, tip) > distance(0, tip - 2) * extension)) candidate = 'open-palm'
    else if (fingers.every(tip => distance(0, tip) < distance(0, tip - 2))) candidate = 'fist'

    if (candidate !== previous) since = timestamp
    held = timestamp - since >= (candidate === 'pinch' ? 150 : 40) ? candidate : 'none'
    previous = candidate
    const cursor = held === 'open-palm' ? {
      x: (points[0].x + points[5].x + points[9].x + points[13].x + points[17].x) / 5,
      y: (points[0].y + points[5].y + points[9].y + points[13].y + points[17].y) / 5,
    } : points[8]
    const position = { x: 1 - 2 * cursor.x, y: 1 - 2 * cursor.y }
    return { position, gesture: held, confidence, timestamp }
  }
}
