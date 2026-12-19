import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, Group, LatheGeometry, MathUtils,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, ShapeGeometry,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, type PerspectiveCamera,
} from 'three'
import { attachToRibbon } from '../ribbon/attachment.ts'

// The knot in the opening dialog sits 44% of the way down the paper.
const tieHeight = .44

function envelopePaper() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 336
  const ink = canvas.getContext('2d')!
  const sides = ink.createLinearGradient(0, 0, 512, 80)
  sides.addColorStop(0, '#fff2d6')
  sides.addColorStop(.5, '#c99f6d')
  sides.addColorStop(1, '#f3d6a6')
  ink.fillStyle = sides
  ink.fillRect(0, 0, 512, 336)

  const pocket = ink.createLinearGradient(100, 135, 250, 336)
  pocket.addColorStop(0, '#fff8df')
  pocket.addColorStop(1, '#edd0a0')
  ink.fillStyle = pocket
  ink.shadowColor = '#6a411e99'
  ink.shadowBlur = 6
  ink.shadowOffsetY = -2
  ink.fill(new Path2D('M0 336L256 135 512 336Z'))

  const flap = ink.createLinearGradient(180, 0, 245, 204)
  flap.addColorStop(0, '#fffae8')
  flap.addColorStop(1, '#f2d9ae')
  ink.fillStyle = flap
  ink.shadowColor = '#643611ab'
  ink.shadowOffsetY = 6
  ink.fill(new Path2D('M0 0H512V6L266 202Q256 209 246 202L0 6Z'))
  ink.shadowColor = 'transparent'
  ink.fillStyle = '#ac8159'
  ink.fillRect(0, 330, 512, 6)
  ink.fillStyle = '#fff5d8'
  ink.fillRect(0, 327, 512, 3)

  // Bake the satin and contact shadows once so the thin bands share the paper's mipmaps.
  ink.translate(256, 336 * tieHeight)
  const satin = ink.createLinearGradient(-5, 0, 5, 0)
  satin.addColorStop(0, '#825121')
  satin.addColorStop(.42, '#ffe297')
  satin.addColorStop(1, '#a16a2d')
  ink.fillStyle = satin
  ink.shadowColor = '#58281391'
  ink.shadowBlur = 4
  ink.shadowOffsetY = 3
  ink.fillRect(-5, -150, 10, 340)
  ink.save()
  ink.rotate(Math.PI / 2)
  ink.fillRect(-5, -256, 10, 512)
  ink.restore()
  ink.lineWidth = 8
  ink.strokeStyle = '#c18e46'
  for (let side = 0; side < 2; side++) {
    ink.stroke(new Path2D('M0 0C28 -44 78 -49 63 -18Q59 -10 0 0Q28 42 54 45'))
    ink.scale(-1, 1)
  }
  ink.shadowBlur = 9
  ink.shadowOffsetY = 7
  ink.fillStyle = '#612a20'
  ink.beginPath()
  ink.arc(0, 0, 46, 0, Math.PI * 2)
  ink.fill()

  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

function waxSeal() {
  // A recessed stamp inside a slightly uneven bead of poured wax.
  const profile = [
    new Vector2(.093, .001), new Vector2(.098, .013), new Vector2(.09, .028),
    new Vector2(.079, .031), new Vector2(.069, .019), new Vector2(.062, .018), new Vector2(0, .018),
  ]
  const geometry = new LatheGeometry(profile, 36)
  const { position } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const angle = Math.atan2(x, z)
    const scale = 1 + .042 * Math.sin(5 * angle) + .026 * Math.sin(8 * angle)
    position.setXYZ(i, x * scale, position.getY(i), z * scale)
  }
  geometry.rotateX(Math.PI / 2)
  const wax = new Mesh(geometry, new MeshStandardMaterial({ color: 0x9d2f3c, roughness: .68 }))
  const star = new Shape()
  star.moveTo(0, .057)
  for (let index = 1; index < 8; index++) {
    const angle = index * Math.PI / 4
    const radius = index % 2 ? .019 : .057
    star.lineTo(Math.sin(angle) * radius, Math.cos(angle) * radius)
  }
  const stamp = new Mesh(new ShapeGeometry(star), new MeshBasicMaterial({ color: 0xf6d38f }))
  stamp.position.z = .019
  wax.add(stamp)
  return wax
}

export function createLetterOrnament(path: CatmullRomCurve3) {
  const root = new Group()
  const updateAttachment = attachToRibbon(path, .36, root.position)
  const anchor = root.position.clone().setY(0).normalize().multiplyScalar(.69).setY(-.39)
  const cord = new CatmullRomCurve3([new Vector3(), anchor.clone().multiplyScalar(.55).setY(-.09), anchor])
  const gold = new MeshStandardMaterial({
    color: 0xe0b265, metalness: .42, roughness: .55,
  })
  const thread = new Mesh(new TubeGeometry(cord, 12, .009, 6), gold)
  const pendant = new Group()
  pendant.position.copy(anchor)
  const loop = new Mesh(new TorusGeometry(.047, .012, 6, 20), gold)
  loop.position.y = -.04
  const clasp = new Mesh(new BoxGeometry(.082, .089, .052), gold)
  clasp.position.set(0, -.112, .016)
  pendant.add(loop, clasp)
  root.add(thread, pendant)

  const map = envelopePaper()
  const hit = new Mesh(new PlaneGeometry(1.04, .68), new MeshBasicMaterial({ map }))
  hit.userData.anchor = root.position
  hit.position.y = -.44
  const layers = new Mesh(new BoxGeometry(1.04, .68, .026), new MeshBasicMaterial({ color: 0xc5a37a }))
  layers.position.z = -.015
  const wax = waxSeal()
  wax.position.y = .68 * (.5 - tieHeight)
  hit.add(layers, wax)
  pendant.scale.setScalar(.75)
  pendant.add(hit)

  function update(camera: PerspectiveCamera, time: number, hovered: boolean, amount: number) {
    updateAttachment()
    root.visible = amount > 0
    root.scale.setScalar(MathUtils.smoothstep(amount, 0, 1))
    pendant.quaternion.copy(camera.quaternion)
    pendant.rotateZ(-.1 + .064 * Math.sin(time * 1.08))
    pendant.rotateY(.12 + .085 * Math.sin(time * .76))
    hit.material.color.setScalar(hovered ? 1 : .88)
  }
  return { root, hit, update }
}
