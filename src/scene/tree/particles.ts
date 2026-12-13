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
  const palette = [0x1273f2, 0x00eed0, 0x21c8ff, 0xb4eeff, 0xffb64e].map(hex => new Color(hex))
  const { height, radius } = settings
  const count = snow ? settings.snow : settings.particles
  for (let index = 0; index < count; index++) {
    const phase = random()
    const size = random() ** 4
    if (snow) {
      positions.push((random() - .5) * 25, random() * 13 - 6.5, random() * 17 - 9)
      if (phase < .12) colors.push(1, .54, .19)
      else colors.push(.75, .88, 1)
      traits.push(4.5 + 10 * size, phase, .22 + random() ** 3 * .78)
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
    positions.push(distance * Math.sin(azimuth), elevation + (random() - .5) * (.32 + drift), distance * Math.cos(azimuth))
    const hue = random()
    const color = palette[hue < .09 ? 4 : hue < .24 ? 3 : hue < .52 ? 2 : hue < .76 ? 1 : 0]
    colors.push(color.r, color.g, color.b)
    traits.push(5.7 + size * 10, phase, (.18 + 1.4 * size + random() * .44) * (.38 + reach ** 2))
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('traits', new Float32BufferAttribute(traits, 3))
  const uniforms = {
    time: { value: 0 },
    scale: { value: 1 },
    origin: { value: new Vector3() },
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
      uniform float time, scale, pulse, reveal;
      uniform vec3 origin;
      varying vec3 light;
      varying float sparkle;
      void main() {
        vec3 pos = position;
        float phase = traits.y * 62.83;
        float wave = sin(time * (1.2 + traits.y) + phase);
        float brightness = traits.z * (0.78 + 0.25 * wave);
        #ifdef SNOW
          pos.y = mod(pos.y + 6.5 - time * (0.12 + traits.y * 0.22), 13.0) - 6.5;
          pos.x += sin(time * 0.42 + phase) * 0.38;
          brightness *= reveal;
          sparkle = 0.0;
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
          pos.xz *= 1.0 + 0.012 * sin(time + pos.y) + force * 0.14;
          pos.y += wave * 0.028 + 0.48 * force;
          brightness += 3.0 * force;
          sparkle = step(0.931, traits.y) * smoothstep(-0.4,1.0,wave);
        #endif
        vec4 view = modelViewMatrix * vec4(pos,1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = traits.x * scale * 14.0 / max(2.0,-view.z) * (1.0 + sparkle * 1.9);
        light = color * brightness;
      }`,
    fragmentShader: `
      varying vec3 light;
      varying float sparkle;
      void main() {
        vec2 uv = abs(gl_PointCoord - 0.5) * 2.0;
        float radius = length(uv);
        float halo = exp(-radius * 4.5) * 0.48;
        float core = 1.0 - smoothstep(0.12,0.39,radius * (1.0 + sparkle * 1.9));
        #ifdef SNOW
          core = exp(-radius * radius * 10.0) * .75;
        #endif
        float flare = sparkle * exp(-min(uv.x,uv.y)*24.0) * (1.0-radius) * 1.6;
        gl_FragColor = vec4(light * (core + halo + max(0.0,flare)),1.);
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  return points
}
