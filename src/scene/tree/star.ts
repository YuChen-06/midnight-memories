import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group,
  Mesh, MeshStandardMaterial, Sprite, SpriteMaterial, SRGBColorSpace,
} from 'three'
import { settings } from '../../config/scene'

export function createStar() {
  const group = new Group()
  group.position.y = settings.height / 2 + .32
  const vertices = [0, 0, .15]
  const faces: number[] = []
  for (let index = 0; index < 10; index++) {
    const angle = index * Math.PI / 5
    const radius = index % 2 ? .158 : .378
    vertices.push(-Math.sin(angle) * radius, Math.cos(angle) * radius, 0)
    faces.push(0, index + 1, (index + 1) % 10 + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(faces)
  const star = new Mesh(geometry, new MeshStandardMaterial({
    color: 0xffce65, emissive: new Color(0xffa322), emissiveIntensity: .86, flatShading: true,
  }))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')!
  context.translate(256, 256)
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, 256)
  glow.addColorStop(0, '#fffde5')
  glow.addColorStop(.12, '#ffd76868')
  glow.addColorStop(.32, '#da913226')
  glow.addColorStop(.62, '#8356190c')
  glow.addColorStop(.84, '#4c310708')
  glow.addColorStop(1, '#00000000')
  context.fillStyle = glow
  context.fillRect(-256, -256, 512, 512)
  for (let index = 0; index < 8; index++) {
    context.rotate(Math.PI / 4)
    context.beginPath()
    context.moveTo(-4, 0)
    context.lineTo(0, index % 2 ? 254 : 152)
    context.lineTo(4, 0)
    context.fill()
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const halo = new Sprite(new SpriteMaterial({ map, blending: AdditiveBlending, depthWrite: false }))
  halo.position.z = .16
  halo.scale.setScalar(2.9)
  group.add(star, halo)
  return group
}
