import {
  CanvasTexture, CatmullRomCurve3, Group, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry,
  Sprite, SpriteMaterial, SRGBColorSpace, TubeGeometry, Vector3, type PerspectiveCamera,
} from 'three'

export function createLetterOrnament(path: CatmullRomCurve3) {
  const root = new Group()
  root.position.copy(path.getPoint(.36))
  const clasp = root.position.clone().setY(0).normalize().multiplyScalar(.78).setY(-.34)
  const cord = new CatmullRomCurve3([new Vector3(), clasp.clone().multiplyScalar(.55).setY(-.09), clasp])
  const thread = new Mesh(new TubeGeometry(cord, 12, .01, 5), new MeshBasicMaterial({ color: 0xffda8f }))
  const pendant = new Group()
  pendant.position.copy(clasp)
  root.add(thread, pendant)

  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 336
  const ink = canvas.getContext('2d')!
  const paper = ink.createLinearGradient(0, 0, 140, 336)
  paper.addColorStop(0, '#fff9e5')
  paper.addColorStop(1, '#e2bf86')
  ink.fillStyle = paper
  ink.fillRect(0, 0, 512, 336)
  ink.strokeStyle = '#bf9351'
  ink.lineWidth = 6
  ink.strokeRect(10, 10, 492, 316)
  ink.stroke(new Path2D('M0 336L256 125 512 336'))
  const flap = new Path2D('M0 0H512L256 201Z')
  ink.shadowColor = '#70441c88'
  ink.shadowBlur = 16
  ink.shadowOffsetY = 8
  ink.fillStyle = '#fff3d3'
  ink.fill(flap)
  ink.stroke(flap)
  const wax = ink.createRadialGradient(238, 176, 4, 256, 198, 60)
  wax.addColorStop(0, '#c24944')
  wax.addColorStop(1, '#741427')
  ink.fillStyle = wax
  ink.beginPath()
  ink.arc(256, 198, 61, 0, Math.PI * 2)
  ink.fill()
  ink.shadowColor = 'transparent'
  ink.strokeStyle = ink.fillStyle = '#ffe2a1'
  ink.beginPath()
  ink.arc(256, 198, 48, 0, Math.PI * 2)
  ink.stroke()
  ink.fill(new Path2D('M256 161L265 189 290 198 265 207 256 235 247 207 222 198 247 189Z'))
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const hit = new Mesh(new PlaneGeometry(1.04, .68), new MeshBasicMaterial({ map }))
  hit.position.y = -.34
  const halo = document.createElement('canvas')
  halo.width = halo.height = 128
  const brush = halo.getContext('2d')!
  const glow = brush.createRadialGradient(64, 64, 0, 64, 64, 64)
  glow.addColorStop(0, '#fff2ae')
  glow.addColorStop(1, '#ffb84d00')
  brush.fillStyle = glow
  brush.fillRect(0, 0, 128, 128)
  const light = new Sprite(new SpriteMaterial({ map: new CanvasTexture(halo), depthWrite: false }))
  light.scale.set(2.25, 1.75, 1)
  light.position.z = -.04
  hit.add(light)
  pendant.add(hit)

  function update(camera: PerspectiveCamera, time: number, hovered: boolean, amount: number) {
    root.visible = amount > 0
    root.scale.setScalar(MathUtils.smoothstep(amount, 0, 1))
    pendant.quaternion.copy(camera.quaternion)
    pendant.rotateZ(-.09 + .035 * Math.sin(time * .8))
    pendant.scale.setScalar(hovered ? 1.1 : 1)
    light.material.opacity = hovered ? .95 : .24
  }
  return { root, hit, update }
}
