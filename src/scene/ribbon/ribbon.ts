import {
  BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, ShaderMaterial, Vector3,
} from 'three'
import { seeded } from '../../config/scene.ts'
import { createSimulation, RibbonFrame, RibbonPath, type RibbonQuality, type RibbonSimulationConfig } from './simulation.ts'

export { RibbonFrame, type RibbonQuality, type RibbonSimulationConfig } from './simulation.ts'

export interface RibbonMaterialConfig {
  topWidth: number
  baseWidth: number
  sheen: number
}

export interface RibbonStyleDefinition {
  name: string
  simulation: RibbonSimulationConfig
  material: RibbonMaterialConfig
}

export const RibbonStyleRegistry = {
  champagne: {
    name: 'Champagne Satin',
    simulation: { wind: 1.09, gravity: .18, stiffness: 32, damping: 5.3 },
    material: { topWidth: .104, baseWidth: .244, sheen: .54 },
  },
} satisfies Record<string, RibbonStyleDefinition>

export type RibbonSystem = ReturnType<typeof createRibbon>

export function createRibbon(style: RibbonStyleDefinition = RibbonStyleRegistry.champagne) {
  const path = new RibbonPath()
  const advance = createSimulation(path, style.simulation)
  const uvs: number[] = []
  const indices: number[] = []
  const segments = 480
  const positions = new Float32BufferAttribute((segments + 1) * 12, 3).setUsage(DynamicDrawUsage)
  const normals = new Float32BufferAttribute((segments + 1) * 12, 3).setUsage(DynamicDrawUsage)
  const frame = new RibbonFrame()
  const vertex = new Vector3()
  function reshape() {
    path.needsUpdate = true
    for (let index = 0; index <= segments; index++) {
      const fraction = index / segments
      const { position, normal, binormal } = path.getFrame(fraction, frame)
      const width = style.material.topWidth + fraction * (style.material.baseWidth - style.material.topWidth)
      const halfWidth = .5 * width * Math.min(1, .05 + 28 * (1 - fraction))
      for (let corner = 0; corner < 4; corner++) {
        const side = corner === 0 || corner === 3 ? -1 : 1
        const face = corner < 2 ? 1 : -1
        vertex.copy(position).addScaledVector(binormal, side * halfWidth).addScaledVector(normal, face * .005)
        positions.setXYZ(4 * index + corner, vertex.x, vertex.y, vertex.z)
        normals.setXYZ(4 * index + corner, face * normal.x, face * normal.y, face * normal.z)
      }
    }
    positions.needsUpdate = normals.needsUpdate = true
  }
  reshape()
  for (let index = 0; index <= segments; index++) {
    const fraction = index / segments
    for (let corner = 0; corner < 4; corner++) {
      const side = corner === 0 || corner === 3 ? -1 : 1
      uvs.push(fraction, side)
      if (index < segments) {
        const current = 4 * index + corner
        const next = 4 * index + (corner + 1) % 4
        indices.push(current, next, current + 4, next, next + 4, current + 4)
      }
    }
  }
  const end = segments * 4
  indices.push(0, 1, 2, 0, 2, 3, end, end+1, end+2, end, end+2, end+3)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setAttribute('normal', normals)
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  geometry.boundingSphere!.radius += .1
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      time: { value: 0 },
      sheen: { value: style.material.sheen },
      pointer: { value: new Vector3() },
      pointerRadius: { value: 1.05 },
      pointerStrength: { value: 0 },
    },
    vertexShader: `
      varying vec2 coords;
      varying vec3 point, worldPoint, surface;
      varying float facing;
      void main() {
        coords = uv;
        surface = normalMatrix * normal;
        facing = dot(normalize(cameraPosition.xz), normalize(position.xz));
        worldPoint = position;
        point = (modelViewMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * vec4(point, 1.);
      }`,
    fragmentShader: `
      varying vec2 coords;
      varying vec3 point, worldPoint, surface;
      varying float facing;
      uniform float sheen, pointerRadius, pointerStrength;
      uniform vec3 pointer;
      void main() {
        vec3 view = normalize(-point);
        vec3 halfway = normalize(view + normalize(vec3(-.48, .85, 1.)));
        vec3 normal = surface * inversesqrt(max(dot(surface, surface), .0001));
        float glint = pow(max(dot(normal, halfway), 0.), 9.);
        float fold = sin(coords.x * 51. + coords.y * .58);
        float reflection = .5 + .5 * sin(85. * coords.x + dot(normal, view) * 5. + .72 * coords.y);
        float band = coords.y - .42 * fold;
        float thread = sin(42. * coords.y) * (1. - smoothstep(.02, .08, fwidth(coords.y)));
        float tone = .4 + .19 * fold + .16 * coords.y + .2 * glint + .02 * thread;
        vec3 satin = mix(vec3(.23, .065, .018), vec3(1., .59, .22), tone);
        satin += vec3(1., .81, .53) * sheen * (.52 * exp(-band * band * 8.)
          + .58 * glint + .82 * pow(reflection, 7.)) * smoothstep(-.2, .25, facing);
        float localHighlight = pointerStrength *
          (1.0 - smoothstep(pointerRadius * .28, pointerRadius, distance(worldPoint, pointer)));
        satin += vec3(1.0, .71, .32) * localHighlight * (.18 + .34 * glint);
        float aa = min(.25, .5 * fwidth(coords.y));
        float edge = smoothstep(.88 - aa, .97 + aa, abs(coords.y));
        vec3 gold = mix(satin, vec3(1.12,.77,.33) * (.86 + .27 * glint), edge);
        gl_FragColor = vec4(gold * (.23 + .77 * smoothstep(-.52,.4,facing)), 1.);
      }`,
  })
  const mesh = new Mesh(geometry, material)
  const random = seeded(42)
  const dust = new InstancedMesh(new OctahedronGeometry(), new MeshBasicMaterial({ color: 0xffcf71 }), 1550)
  dust.material.color.multiplyScalar(1.12)
  const matrix = new Matrix4()
  const fractions = Array.from({ length: dust.count }, () => Math.sqrt(random())).sort((left, right) => left - right)
  for (let index = 0; index < dust.count; index++) {
    const fraction = fractions[index]
    const point = path.getPoint(fraction)
    const spread = .06 + .44 * random() ** 2
    point.x += (random() - .5) * spread
    point.z += (random() - .5) * spread
    point.y += (random() - .5) * spread + Math.sin(41 * fraction) * .13
    const size = .006 + .018 * random() ** 4
    dust.setMatrixAt(index, matrix.makeScale(size, size, size).setPosition(point))
  }
  dust.computeBoundingSphere()
  mesh.add(dust)
  function draw(progress: number) {
    geometry.setDrawRange(0, progress >= 1 ? geometry.index!.count : Math.floor(segments * progress) * 24)
    while (dust.count > 0 && fractions[dust.count - 1] > progress) dust.count--
    while (dust.count < fractions.length && fractions[dust.count] <= progress) dust.count++
  }
  let disposed = false
  function update(delta: number, time: number, quality: RibbonQuality = 'high') {
    if (disposed) return
    if (advance(delta, time, quality)) reshape()
  }
  function dispose() {
    if (disposed) return
    disposed = true
    dust.dispose()
    dust.geometry.dispose()
    dust.material.dispose()
    geometry.dispose()
    material.dispose()
    mesh.removeFromParent()
  }
  return { mesh, path, draw, update, dispose }
}
