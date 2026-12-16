import type { HandSample, NormalizedPoint } from './contract'

export const minConfidence = .65
export const trackingGap = 350
export const lossGrace = 140

type Landmark = NormalizedPoint & { presence?: number }

export function createLandmarkFilter() {
  let lastTime = -Infinity
  const fingers = [8, 12, 16, 20]

  return (points: Landmark[] | undefined, timestamp: number, aspect: number): HandSample | null => {
    if (!Number.isFinite(timestamp) || timestamp < 0 || timestamp <= lastTime) return null
    lastTime = timestamp
    if (!points || points.length !== 21 || !Number.isFinite(aspect) || aspect <= 0) return null
    let confidence = 1
    for (const point of points) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
        point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return null
      const presence = point.presence === 0 ? minConfidence : point.presence ?? minConfidence
      if (!Number.isFinite(presence) || presence < minConfidence || presence > 1) return null
      confidence = Math.min(confidence, presence)
    }

    const distance = (first: number, second: number) => Math.hypot(
      (points[first].x - points[second].x) * aspect, points[first].y - points[second].y,
    )
    const width = distance(5, 17)
    const length = distance(0, 9)
    if (width < .02 || length < .02) return null
    const scale = Math.max(width, length * .65)
    let extension = 0
    for (const tip of fingers) {
      const reach = (distance(0, tip) - distance(0, tip - 2)) / scale
      extension += Math.max(0, Math.min(1, (reach - .04) / .4))
    }
    const openness = extension / fingers.length
    const strength = openness * openness * (3 - 2 * openness) * confidence
    const palm = {
      x: (points[0].x + points[5].x + points[9].x + points[13].x + points[17].x) / 5,
      y: (points[0].y + points[5].y + points[9].y + points[13].y + points[17].y) / 5,
    }
    const position = { x: 1 - 2 * palm.x, y: 1 - 2 * palm.y }
    return { position, strength, confidence, timestamp }
  }
}
