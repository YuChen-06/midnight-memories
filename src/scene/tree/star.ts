import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Float32BufferAttribute, Group,
  Mesh, MeshStandardMaterial, Sprite, SpriteMaterial, SRGBColorSpace,
} from 'three'
import { settings } from '../../config/scene.ts'

export function createStar() {
  const group = new Group()
  group.position.y = settings.height / 2 + .32
  const vertices = [0, 0, .139, 0, 0, -.139]
  const faces: number[] = []
  for (const [ring, depth] of [.048, .028, -.028, -.048].entries()) {
    for (let index = 0; index < 10; index++) {
      const angle = index * Math.PI / 5
      const radius = (index % 2 ? .146 : .326) * (ring === 0 || ring === 3 ? .9 : 1)
      vertices.push(-Math.sin(angle) * radius, Math.cos(angle) * radius, depth)
      const current = 2 + ring * 10 + index
      const next = 2 + ring * 10 + (index + 1) % 10
      if (ring === 0) faces.push(0, current, next)
      if (ring === 3) faces.push(1, next, current)
      else faces.push(current, current + 10, next, current + 10, next + 10, next)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const star = new Mesh(geometry, new MeshStandardMaterial({
    color: 0xffdc90, emissive: 0xffab46, emissiveIntensity: .2,
    metalness: .54, roughness: .38, flatShading: true,
  }))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')!
  context.translate(256, 256)
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, 256)
  glow.addColorStop(0, '#fff5c978')
  glow.addColorStop(.09, '#ffdb8044')
  glow.addColorStop(.26, '#ffb95422')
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
  halo.material.opacity = .62
  halo.scale.setScalar(1.72)
  group.add(star, halo)
  return group
}
