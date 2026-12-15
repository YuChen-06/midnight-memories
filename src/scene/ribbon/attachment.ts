import type { CatmullRomCurve3, Vector3 } from 'three'

export type RibbonAttachment = () => void

export function attachToRibbon(path: CatmullRomCurve3, fraction: number, position: Vector3): RibbonAttachment {
  const update = () => path.getPoint(fraction, position)
  update()
  return update
}
