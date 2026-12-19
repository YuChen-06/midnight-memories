import { gsap } from 'gsap'
import type { createScene } from './SceneManager'

export function playIntro(scene: ReturnType<typeof createScene>, reduced: boolean, ready?: () => void) {
  const main = document.querySelector('main')!
  const canvas = document.querySelector('canvas')!
  const skip = document.querySelector<HTMLButtonElement>('#enter-tree')!
  if (import.meta.env.MODE === 'primary') {
    try {
      reduced ||= sessionStorage.getItem('tree-arrived') === 'yes'
      sessionStorage.setItem('tree-arrived', 'yes')
    } catch { /* Session storage is optional. */ }
  }
  main.inert = !!scene && !reduced
  if (!scene || reduced) {
    main.classList.remove('arriving')
    ready?.()
    return
  }
  skip.hidden = false
  skip.onclick = finish
  const layers = main.querySelectorAll('canvas, .brand img, h1, .tools, footer')
  const { intro, updateIntro } = scene
  scene.setModal(true)
  const timeline = gsap.timeline({ paused: true, onUpdate: updateIntro, onComplete: finish })
  const started = performance.now()

  function advance() {
    timeline.time((performance.now() - started) / 1000)
  }

  function finish() {
    if (!main.inert) return
    skip.hidden = true
    skip.onclick = null
    gsap.ticker.remove(advance)
    timeline.kill()
    Object.assign(intro, { sky: 1, gather: 1, star: 1, ribbon: 1, ornaments: 1 })
    updateIntro()
    main.classList.remove('arriving')
    gsap.set(layers, { clearProps: 'opacity,transform' })
    main.inert = false
    scene?.setModal(false)
    ready?.()
  }

  Object.assign(intro, { sky: 0, gather: 0, star: 0, ribbon: 0, ornaments: 0 })
  updateIntro()
  timeline.to(canvas, { opacity: 1, duration: .78 }, 0)
    .to(intro, { sky: 1, duration: 1.25, ease: 'sine.out' }, 0)
    .to(intro, { gather: 1, duration: 2.25, ease: 'sine.inOut' }, .4)
    .to(intro, { star: 1, duration: .73, ease: 'back.out(1.7)' }, 2.37)
    .to(intro, { ribbon: 1, duration: 1.3, ease: 'power1.inOut' }, 2.83)
    .to(intro, { ornaments: 1, duration: .94, ease: 'power1.out' }, 3.85)
    .fromTo('.brand img, h1', { y: 8 }, { opacity: 1, y: 0, duration: .65 }, 4.37)
    .to('.tools, footer', { opacity: 1, duration: .53 }, 4.98)
  gsap.ticker.add(advance)
  return finish
}
