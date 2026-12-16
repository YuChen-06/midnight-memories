import {
  AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial, Vector3,
} from 'three'
import { seeded, settings } from '../../config/scene.ts'

const tau = Math.PI * 2

export function createParticles(snow = false) {
  const random = seeded(settings.seed + Number(snow))
  const positions: number[] = []
  const colors: number[] = []
  const traits: number[] = []
  const palette = [0x286cff, 0x04efd9, 0x20c5ff, 0xdceaff, 0xffbf61].map(hex => new Color(hex))
  const { height, radius } = settings
  const count = snow ? settings.snow : settings.particles
  for (let index = 0; index < count; index++) {
    const phase = random()
    const size = random() ** 4
    if (snow) {
      positions.push((random() - .5) * 25, random() * 13 - 6.5, random() * 17 - 9)
      if (phase < .12) colors.push(1, .6, .24)
      else colors.push(.72, .86, 1)
      traits.push(4 + 9 * size, phase, .2 + random() ** 3 * .68)
      continue
    }
    const level = random() ** .61
    const branch = Math.floor(level * 10)
    const angle = Math.floor(random() * (8 + branch)) * tau / (8 + branch) + branch * 2.4
    const reach = .12 + .94 * Math.sqrt(random())
    const tip = (branch + 1) / 10
    const loose = random() < .18
    const drift = loose ? random() * .54 * tip : .1 * random()
    const distance = tip * radius * reach + drift
    const azimuth = angle + reach * .42 + (random() - .5) * (.26 + drift)
    const droop = .95 * reach ** 1.55 - .23 * reach ** 8
    const elevation = height / 2 - tip * height + (.68 - droop) * (.45 + tip * .56) + .27 * (1 - tip)
    const lift = random() - .5
    positions.push(distance * Math.sin(azimuth), elevation + lift * (.32 + drift), distance * Math.cos(azimuth))
    const hue = random()
    const color = palette[hue < .09 ? 4 : hue < .24 ? 3 : hue < .52 ? 2 : hue < .76 ? 1 : 0]
    colors.push(color.r, color.g, color.b)
    const branchLight = .94 + .23 * Math.sin(angle * 3 + tip * 11) + lift * .83
    traits.push(5.7 + size * 10, phase, (.22 + 1.28 * size + random() * .44) * (.31 + reach ** 2) * branchLight)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('traits', new Float32BufferAttribute(traits, 3))
  const uniforms = {
    time: { value: 0 },
    scale: { value: 1 },
    origin: { value: new Vector3() },
    pointer: { value: new Vector3() },
    pointerVelocity: { value: new Vector3() },
    pointerRadius: { value: 1.36 },
    trail: { value: new Vector3() },
    palm: { value: new Vector3() },
    palmTrail: { value: new Vector3() },
    palmStrength: { value: 0 },
    detailed: { value: true },
    pointerStrength: { value: 0 },
    pulse: { value: 0 },
    reveal: { value: 1 },
  }
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexColors: true,
    uniforms,
    defines: snow ? { SNOW: 1 } : {},
    vertexShader: `
      attribute vec3 traits;
      uniform float time, scale, pulse, reveal, pointerRadius, pointerStrength;
      uniform vec3 origin, pointer, pointerVelocity;
      varying vec3 light;
      #ifdef SNOW
        varying float focus;
      #else
        varying float sparkle;
        uniform vec3 trail, palm, palmTrail;
        uniform float palmStrength;
        uniform bool detailed;
        vec2 flow(vec3 view, vec3 center, vec3 history, vec3 velocity, float strength, float radius, float phase) {
          vec3 pointerView = (modelViewMatrix * vec4(center, 1.)).xyz;
          float depthScale = -view.z / max(-pointerView.z, .0001);
          float depthFade = 1. - smoothstep(.55, 3.1, pointerView.z - view.z);
          vec2 offset = view.xy - pointerView.xy * depthScale;
          vec2 wake = (mat3(modelViewMatrix) * (center - history)).xy;
          wake /= max(1., length(wake));
          vec2 carry = (mat3(modelViewMatrix) * velocity).xy + wake;
          float speed = length(carry);
          vec2 direction = carry / max(.08, speed);
          float motion = smoothstep(.02, 1.65, speed);
          vec2 crosswind = vec2(-direction.y, direction.x);
          vec2 drift = vec2(sin(view.y * 3.1 + time * .76), cos(view.x * 2.6 - time * .65));
          float variation = sin(phase + time * .83);
          offset += drift * .16 + vec2(variation, cos(phase)) * .075;
          float along = dot(offset, direction);
          vec2 stretched = offset - direction * along * motion * .38;
          float width = radius * clamp(depthScale, .78, 1.24);
          float pointerInfluence = strength * depthFade * exp(-3.2 * dot(stretched, stretched) / (width * width));
          vec2 radial = offset * inversesqrt(dot(offset, offset) + .12);
          vec2 swirl = vec2(-radial.y, radial.x) * (.045 + .04 * variation);
          vec2 displacement = radial * (.15 + .065 * variation) + swirl + drift * .052;
          displacement += vec2(0., .055) + motion * (direction * .17 + crosswind * .09 * variation);
          if (detailed && motion > .001) {
            vec2 tail = offset + wake * .86;
            float wakeInfluence = strength * depthFade * motion * exp(-3.7 * dot(tail, tail));
            displacement *= pointerInfluence;
            return displacement + wakeInfluence * (direction * .11 + crosswind * .075 * variation);
          }
          return displacement * pointerInfluence;
        }
      #endif
      void main() {
        vec3 pos = position;
        float phase = traits.y * 62.83;
        float wave = sin(time * (1.2 + traits.y) + phase);
        float brightness = traits.z * (0.82 + 0.19 * wave);
        #ifdef SNOW
          pos.y = mod(pos.y + 6.5 - time * (0.12 + traits.y * 0.22), 13.0) - 6.5;
          pos.x += sin(time * 0.36 + phase) * 0.32 + sin(time * 0.19 + pos.y) * 0.12;
          brightness *= reveal;
        #else
          if (reveal < 1.0) {
            float delay = 0.29 * traits.y + 0.21 * smoothstep(-3., 3., pos.y);
            float drift = 1.0 - smoothstep(delay, delay + 0.5, reveal);
            float angle = phase + drift * 1.9;
            pos.xz += vec2(cos(angle), sin(angle)) * drift * (3.0 + traits.x * 0.31);
            pos.y += sin(phase * 0.37) * drift * 3.4;
            brightness *= smoothstep(0.0, 0.22, reveal) * (1.0 - 0.89 * drift);
          }
          float force = pulse * exp(-distance(origin, pos) * 1.35);
          pos.y += wave * 0.028 + 0.48 * force;
          brightness += 1.8 * force;
          sparkle = step(0.93, traits.y) * smoothstep(-0.15, 1.0, wave);
        #endif
        vec4 view = modelViewMatrix * vec4(pos,1.);
        gl_PointSize = traits.x * scale * 14.0 / max(2.0,-view.z);
        #ifdef SNOW
          focus = smoothstep(6.0, 13.0, -view.z);
          light = color * brightness * mix(0.34, 1.0, focus);
        #else
          vec3 rest = view.xyz;
          if (pointerStrength > .0001)
            view.xy += flow(rest, pointer, trail, pointerVelocity, pointerStrength, pointerRadius, phase);
          if (palmStrength > .0001)
            view.xy += flow(rest, palm, palmTrail, palm - palmTrail, palmStrength * 2.3, pointerRadius * 1.55, phase);
          float depth = smoothstep(-1.3, 1.05, view.z - modelViewMatrix[3].z);
          light = color * brightness * mix(vec3(.21, .24, .32), vec3(1.2), depth);
          gl_PointSize *= 1.0 + sparkle * 1.55;
        #endif
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec3 light;
      #ifdef SNOW
        varying float focus;
      #else
        varying float sparkle;
      #endif
      void main() {
        vec2 uv = abs(gl_PointCoord - 0.5) * 2.0;
        float radius = length(uv);
        #ifdef SNOW
          float glow = exp(-radius * radius * mix(5.0, 14.0, focus));
        #else
          float core = 1.0 - smoothstep(0.12, 0.4, radius * (1.0 + sparkle * 1.55));
          float halo = exp(-radius * 4.5) * 0.42;
          float flare = sparkle * exp(-min(uv.x, uv.y) * 22.0) * max(0.0, 1.0 - radius);
          float glow = core + halo + flare;
        #endif
        gl_FragColor = vec4(light * glow, 1.);
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  return points
}
