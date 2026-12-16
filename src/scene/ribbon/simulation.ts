import { CatmullRomCurve3, Vector3 } from 'three'
import { settings } from '../../config/scene.ts'

export type RibbonQuality = 'high' | 'medium' | 'low' | 'static'

export interface RibbonSimulationConfig {
  wind: number
  gravity: number
  stiffness: number
  damping: number
}

export class RibbonFrame {
  position = new Vector3()
  tangent = new Vector3()
  normal = new Vector3()
  binormal = new Vector3()
}

const segments = 240
const anchorStride = 24
const maxOffset = .055

function radiusAt(fraction: number) {
  return .19 + fraction * (settings.radius + .28)
}

export class RibbonPath extends CatmullRomCurve3 {
  declare needsUpdate: boolean

  constructor() {
    super(Array.from({ length: segments + 1 }, (_, index) => {
      const fraction = index / segments
      const angle = (settings.turns * fraction - .25) * Math.PI * 2
      const radius = radiusAt(fraction)
      const height = settings.height * (.48 - .94 * fraction) - Math.cos(angle) * (.065 + fraction * .24)
      return new Vector3(Math.sin(angle) * radius, height, Math.cos(angle) * radius)
    }))
  }

  getFrame(fraction: number, frame = new RibbonFrame()) {
    const { position, tangent, normal, binormal } = frame
    this.getPoint(fraction, position)
    this.getPoint(Math.max(0, fraction - .0001), normal)
    this.getPoint(Math.min(1, fraction + .0001), tangent).sub(normal).normalize()
    normal.copy(position).setY(0).normalize()
    binormal.crossVectors(tangent, normal).normalize()
    const twist = 1.1 * (Math.hypot(position.x, position.z) - radiusAt(fraction))
    binormal.applyAxisAngle(tangent, .25 + .47 * Math.sin(fraction * 30) + .11 * Math.cos(fraction * 57) + twist)
    normal.crossVectors(binormal, tangent).normalize()
    return frame
  }
}

export function createSimulation(path: RibbonPath, config: RibbonSimulationConfig) {
  const nodes = path.points
  const rest = nodes.map(point => point.clone())
  const previous = nodes.map(point => point.clone())
  const radial = rest.map(point => point.clone().setY(0).normalize())
  const freedom = rest.map((_, index) => Math.sin(index % anchorStride * Math.PI / anchorStride))
  const lengths = [1, 2].map(stride => rest.slice(stride).map((point, index) => point.distanceTo(rest[index])))
  const offset = new Vector3()
  const velocity = new Vector3()
  let remainder = 0
  let quality: RibbonQuality = 'static'

  function step(stride: number, interval: number, time: number) {
    const drag = Math.exp(-config.damping * interval)
    for (let index = stride; index < segments; index += stride) {
      if (index % anchorStride === 0) continue
      const node = nodes[index]
      const phase = index / segments * 37 - time * 1.65
      const wind = config.wind * freedom[index]
      const pressure = wind * (1.22 * Math.sin(phase) + .32 * Math.sin(phase * 1.7 + time))
      velocity.subVectors(node, previous[index]).multiplyScalar(drag)
      previous[index].copy(node)
      offset.subVectors(rest[index], node).multiplyScalar(config.stiffness)
      offset.addScaledVector(radial[index], pressure)
      offset.y += wind * .54 * Math.cos(phase) - config.gravity
      node.add(velocity).addScaledVector(offset, interval * interval)
    }

    for (let pass = 0; pass < (stride === 1 ? 3 : 2); pass++) {
      for (let index = 0; index < segments; index += stride) {
        const left = nodes[index]
        const right = nodes[index + stride]
        const fixedLeft = index % anchorStride === 0
        const fixedRight = (index + stride) % anchorStride === 0
        offset.subVectors(right, left)
        const stretch = 1 - lengths[stride - 1][index] / Math.max(1e-8, offset.length())
        if (!fixedLeft) left.addScaledVector(offset, fixedRight ? stretch : stretch * .5)
        if (!fixedRight) right.addScaledVector(offset, fixedLeft ? -stretch : -stretch * .5)
      }
      for (let index = stride; index < segments; index += stride) {
        if (index % anchorStride === 0) continue
        offset.subVectors(nodes[index - stride], rest[index - stride])
          .add(nodes[index + stride]).sub(rest[index + stride]).multiplyScalar(.5)
        const node = nodes[index]
        node.lerp(offset.add(rest[index]), .075)
        offset.subVectors(node, rest[index]).clampLength(0, maxOffset)
        node.copy(rest[index]).add(offset)
      }
    }
  }

  return function advance(delta: number, time: number, next: RibbonQuality) {
    const still = next === 'static' || next === 'low'
    if (next !== quality) {
      quality = next
      remainder = 0
      for (let index = 0; index <= segments; index++) {
        if (still) nodes[index].copy(rest[index])
        previous[index].copy(nodes[index])
      }
      if (still) return true
    }
    if (still || delta <= 0) return false
    const stride = quality === 'medium' ? 2 : 1
    const interval = stride / 60
    remainder += Math.min(delta, .1)
    if (remainder + 1e-9 < interval) return false
    while (remainder + 1e-9 >= interval) {
      remainder -= interval
      step(stride, interval, time - remainder)
    }
    if (stride === 2) {
      for (let index = 1; index < segments; index += 2) {
        offset.subVectors(nodes[index - 1], rest[index - 1]).add(nodes[index + 1]).sub(rest[index + 1])
        nodes[index].copy(rest[index]).addScaledVector(offset, .5)
      }
    }
    return true
  }
}
