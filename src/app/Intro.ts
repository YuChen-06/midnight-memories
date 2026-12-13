import { gsap } from 'gsap'
import type { createScene } from './SceneManager'

export function playIntro(scene: ReturnType<typeof createScene>, reduced: boolean) {
  const main = document.querySelector('main')!
  const skip = document.querySelector<HTMLButtonElement>('#skip')!
  const canvas = document.querySelector('canvas')!
  if (!scene || reduced) {
    main.classList.remove('arriving')
    return
  }
  const layers = main.querySelectorAll('canvas, .brand img, h1, .brand p, .tools, footer')
  const { intro, updateIntro } = scene
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  const timeline = gsap.timeline({ paused: true, onUpdate: updateIntro, onComplete: finish })

  function finish() {
    if (listeners.signal.aborted) return
    listeners.abort()
    timeline.kill()
    Object.assign(intro, { sky: 1, gather: 1, star: 1, ribbon: 1, ornaments: 1 })
    updateIntro()
    main.classList.remove('arriving')
    gsap.set(layers, { clearProps: 'opacity,transform' })
    if (document.activeElement === skip) canvas.focus({ preventScroll: true })
    skip.hidden = true
  }

  skip.hidden = false
  main.addEventListener('click', finish, { ...options, capture: true })
  canvas.addEventListener('pointerdown', finish, options)
  canvas.addEventListener('wheel', finish, options)
  main.addEventListener('focusin', event => { if (event.target !== skip) finish() }, options)
  document.addEventListener('keydown', event => { if (event.key === 'Escape') finish() }, options)
  Object.assign(intro, { sky: 0, gather: 0, star: 0, ribbon: 0, ornaments: 0 })
  updateIntro()
  timeline.to(canvas, { opacity: 1, duration: .78 }, 0)
    .to(intro, { sky: 1, duration: 1.25, ease: 'sine.out' }, 0)
    .to(intro, { gather: 1, duration: 2.25, ease: 'sine.inOut' }, .4)
    .to(intro, { star: 1, duration: .73, ease: 'back.out(1.7)' }, 2.37)
    .to(intro, { ribbon: 1, duration: 1.3, ease: 'power1.inOut' }, 2.83)
    .to(intro, { ornaments: 1, duration: .94, ease: 'power1.out' }, 3.85)
    .fromTo('.brand img, h1', { y: 8 }, { opacity: 1, y: 0, duration: .65 }, 4.37)
    .to('.brand p', { opacity: 1, duration: .6 }, 4.67)
    .to('.tools, footer', { opacity: 1, duration: .53 }, 4.98)
    .play()
  return finish
}
