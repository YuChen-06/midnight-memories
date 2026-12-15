import {
  BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, ShaderMaterial, Vector3,
} from 'three'
import { seeded, settings } from '../../config/scene'

export function createRibbon() {
  const path = new CatmullRomCurve3(Array.from({ length: 241 }, (_, index) => {
    const fraction = index / 240
    const angle = (settings.turns * fraction - .25) * Math.PI * 2
    const radius = .19 + fraction * (settings.radius + .28)
    const height = settings.height * (.48 - .94 * fraction) - Math.cos(angle) * (.065 + fraction * .24)
    return new Vector3(Math.sin(angle) * radius, height, Math.cos(angle) * radius)
  }))
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const segments = 640
  for (let index = 0; index <= segments; index++) {
    const fraction = index / segments
    const center = path.getPoint(fraction)
    const tangent = path.getTangent(fraction)
    const radial = center.clone().setY(0).normalize()
    const across = radial.cross(tangent).normalize()
    across.applyAxisAngle(tangent, .38 + .48 * Math.sin(fraction * 30))
    const normal = tangent.cross(across).normalize()
    const halfWidth = (.036 + fraction * .05) * Math.min(1, .05 + 28 * (1 - fraction))
    for (let corner = 0; corner < 4; corner++) {
      const side = corner === 0 || corner === 3 ? -1 : 1
      const vertex = center.clone().addScaledVector(across, side * halfWidth)
        .addScaledVector(normal, corner < 2 ? .008 : -.008)
      positions.push(...vertex.toArray())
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
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      time: { value: 0 },
      pointer: { value: new Vector3() },
      pointerRadius: { value: 1.05 },
      pointerStrength: { value: 0 },
    },
    vertexShader: `
      varying vec2 coords;
      varying vec3 point, worldPoint;
      varying float facing;
      void main() {
        coords = uv;
        facing = dot(normalize(cameraPosition.xz), normalize(position.xz));
        worldPoint = position;
        point = (modelViewMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * vec4(point, 1.);
      }`,
    fragmentShader: `
      varying vec2 coords;
      varying vec3 point, worldPoint;
      varying float facing;
      uniform float time, pointerRadius, pointerStrength;
      uniform vec3 pointer;
      void main() {
        vec3 normal = normalize(cross(dFdx(point), dFdy(point)));
        vec3 halfway = normalize(normalize(-point) + normalize(vec3(-.5, .8, 1.)));
        float glint = pow(abs(dot(normal, halfway)), 8.);
        float fold = sin(coords.x * 51. - time * .36);
        float band = coords.y - .48 * fold;
        float sheen = exp(-band * band * 4.) * (.26 + .52 * glint);
        vec3 satin = mix(vec3(.44,.125,.025), vec3(1.,.52,.14), .48 + .21 * fold + .29 * coords.y);
        satin += vec3(1.,.77,.46) * sheen;
        float localHighlight = pointerStrength *
          (1.0 - smoothstep(pointerRadius * .28, pointerRadius, distance(worldPoint, pointer)));
        satin += vec3(1.0, .64, .2) * localHighlight * (.48 + .52 * glint);
        float aa = min(.25, .5 * fwidth(coords.y));
        float edge = smoothstep(.84 - aa, .94 + aa, abs(coords.y));
        vec3 gold = mix(satin, vec3(1.55,1.04,.4) * (.94 + .32 * glint), edge);
        gl_FragColor = vec4(gold * (.15 + .85 * smoothstep(-.63,.32,facing)), 1.);
      }`,
  })
  const mesh = new Mesh(geometry, material)
  const random = seeded(42)
  const dust = new InstancedMesh(new OctahedronGeometry(), new MeshBasicMaterial({ color: 0xffcf71 }), 1550)
  dust.material.color.multiplyScalar(1.55)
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
  return { mesh, path, draw }
}
