import type { HandGesture, HandSample, NormalizedPoint } from './contract'

export const minConfidence = .65
export const trackingGap = 350

type Landmark = NormalizedPoint & { presence?: number }

export function createLandmarkFilter() {
  let previous: HandGesture = 'none'
  let since = 0
  let lastTime = -Infinity

  return (points: Landmark[] | undefined, timestamp: number, aspect: number): HandSample | null => {
    if (!Number.isFinite(timestamp) || timestamp < 0 || timestamp <= lastTime) return null
    if (timestamp - lastTime > trackingGap) previous = 'none'
    lastTime = timestamp
    const missing = () => {
      previous = 'none'
      return null
    }
    if (!points || points.length !== 21 || !Number.isFinite(aspect) || aspect <= 0) return missing()
    let confidence = 1
    for (const point of points) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
        point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return missing()
      const presence = point.presence ?? minConfidence
      if (!Number.isFinite(presence) || presence < minConfidence || presence > 1) return missing()
      confidence = Math.min(confidence, presence)
    }

    const distance = (first: number, second: number) => Math.hypot(
      (points[first].x - points[second].x) * aspect, points[first].y - points[second].y,
    )
    const width = distance(5, 17)
    if (width < .02 || distance(0, 9) < .02) return missing()
    const fingers = [8, 12, 16, 20]
    let candidate: HandGesture = 'none'
    if (distance(4, 8) < width * (previous === 'pinch' ? .42 : .3)) candidate = 'pinch'
    else if (fingers.every(tip => distance(0, tip) > distance(0, tip - 2) * 1.15)) candidate = 'open-palm'
    else if (fingers.every(tip => distance(0, tip) < distance(0, tip - 2))) candidate = 'fist'

    if (candidate !== previous) since = timestamp
    const gesture = timestamp - since >= (candidate === 'pinch' ? 150 : 40) ? candidate : 'none'
    previous = candidate
    const cursor = gesture === 'open-palm' ? points[9] : points[8]
    const position = { x: 1 - 2 * cursor.x, y: 1 - 2 * cursor.y }
    return { position, gesture, confidence, timestamp }
  }
}
