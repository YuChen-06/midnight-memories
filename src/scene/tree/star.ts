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
    color: 0xffd887, emissive: new Color(0xffaa38), emissiveIntensity: .52, flatShading: true,
  }))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')!
  context.translate(256, 256)
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, 256)
  glow.addColorStop(0, '#fff5c9b0')
  glow.addColorStop(.09, '#ffdb8059')
  glow.addColorStop(.26, '#ffb95427')
  glow.addColorStop(.55, '#e696370c')
  glow.addColorStop(1, '#00000000')
  context.fillStyle = glow
  context.fillRect(-256, -256, 512, 512)
  const ray = context.createLinearGradient(0, 0, 0, 194)
  ray.addColorStop(0, '#fff1c54d')
  ray.addColorStop(1, '#ffe19700')
  context.fillStyle = ray
  for (let index = 0; index < 8; index++) {
    context.rotate(Math.PI / 4)
    context.beginPath()
    context.moveTo(-3, 0)
    context.lineTo(0, index % 2 ? 194 : 122)
    context.lineTo(3, 0)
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
