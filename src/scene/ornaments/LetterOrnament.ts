import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, Group, MathUtils,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, ShapeGeometry,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, type PerspectiveCamera,
} from 'three'
import { seeded } from '../../config/scene.ts'
import { attachToRibbon } from '../ribbon/attachment.ts'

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
  const clasp = new Mesh(new BoxGeometry(.115, .106, .065), gold)
  clasp.position.set(0, -.12, .018)
  pendant.add(loop, clasp)
  root.add(thread, pendant)

  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 336
  const ink = canvas.getContext('2d')!
  const paper = ink.createLinearGradient(0, 0, 140, 336)
  paper.addColorStop(0, '#d8b47e')
  paper.addColorStop(.45, '#ffefcc')
  paper.addColorStop(1, '#d5ad78')
  ink.fillStyle = paper
  ink.fillRect(0, 0, 512, 336)
  ink.strokeStyle = '#b4894b'
  ink.lineWidth = 5
  ink.shadowColor = '#70441c88'
  ink.shadowBlur = 14
  const pocket = new Path2D('M0 336L256 135 512 336Z')
  ink.fillStyle = '#f9e5bd'
  ink.fill(pocket)
  ink.stroke(pocket)
  const flap = new Path2D('M0 0H512L271 191Q256 204 241 191Z')
  ink.shadowOffsetY = 12
  ink.fillStyle = '#fff6df'
  ink.fill(flap)
  ink.stroke(flap)
  ink.shadowColor = 'transparent'
  ink.strokeRect(9, 9, 494, 318)
  ink.lineWidth = 2
  ink.stroke(new Path2D('M16 0L256 177 496 0'))
  const random = seeded(2512)
  ink.fillStyle = '#73411916'
  for (let index = 0; index < 9000; index++) ink.fillRect(random() * 512, random() * 336, 2, 1)
  ink.fillStyle = '#6b361e80'
  ink.shadowColor = '#672f20aa'
  ink.shadowBlur = 12
  ink.fillRect(228, 0, 56, 18)
  ink.beginPath()
  ink.arc(256, 190, 68, 0, Math.PI * 2)
  ink.fill()
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const hit = new Mesh(new PlaneGeometry(1.04, .68), new MeshBasicMaterial({ map }))
  hit.userData.anchor = root.position
  hit.position.y = -.44
  const layers = new Mesh(new BoxGeometry(1.04, .68, .04), new MeshBasicMaterial({ color: 0xc39960 }))
  layers.position.z = -.021
  const wax = new Mesh(new CylinderGeometry(.138, .145, .045, 32), new MeshStandardMaterial({
    color: 0xab2437, roughness: .48,
  }))
  wax.rotation.x = Math.PI / 2
  wax.position.set(0, -.044, .023)
  const rim = new Mesh(new TorusGeometry(.105, .008, 6, 32), gold)
  rim.position.set(0, -.044, .048)
  const star = new Shape()
  star.moveTo(0, .085)
  for (let index = 1; index < 8; index++) {
    const angle = index * Math.PI / 4
    const radius = index % 2 ? .029 : .085
    star.lineTo(Math.sin(angle) * radius, Math.cos(angle) * radius)
  }
  rim.add(new Mesh(new ShapeGeometry(star), new MeshBasicMaterial({ color: 0xffe6a6 })))
  hit.add(layers, wax, rim)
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
