import { gsap } from 'gsap'
import type { LetterContent } from '../../content/experience'
import './letter.css'

export function showLetter(
  content: LetterContent,
  motion: MediaQueryList,
  signal: AbortSignal,
  finish: () => void,
  focusCamera?: (progress: number) => void,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#letter')!
  const paper = dialog.querySelector<HTMLElement>('.letter-paper')!
  const skip = dialog.querySelector<HTMLButtonElement>('#skip-letter')!
  const close = dialog.querySelector<HTMLButtonElement>('.close')!
  const fields = {
    title: content.title, greeting: content.greeting, body: content.body,
    date: content.invitationDate, location: content.invitationLocation,
    closing: content.closing, signature: content.signature,
  }
  for (const [name, value] of Object.entries(fields)) {
    const field = dialog.querySelector<HTMLElement>(`#letter-${name}`)!
    field.textContent = value ?? ''
    field.hidden = !value
  }

  const stage = document.createElement('div')
  stage.className = 'letter-stage'
  stage.innerHTML = `
    <div class="letter-envelope" aria-hidden="true"></div>
    <div class="letter-flap" aria-hidden="true"><span>✦</span></div>
    <div class="letter-sheet">
      <div class="letter-folds" aria-hidden="true"><div></div><div></div><div></div></div>
    </div>
    <div class="letter-pocket" aria-hidden="true"></div>`
  paper.replaceWith(stage)
  stage.querySelector('.letter-sheet')!.append(paper)
  paper.tabIndex = -1
  paper.scrollTop = 0
  const camera = { progress: 0 }
  const update = () => focusCamera?.(camera.progress)
  const context = gsap.context(() => {}, dialog)
  let timeline: gsap.core.Timeline
  let closing = false

  function hideSkip() {
    if (document.activeElement === skip) close.focus({ preventScroll: true })
    skip.hidden = true
  }

  function dismiss() {
    if (closing) return
    closing = true
    if (motion.matches || !timeline.time()) return finish()
    timeline.kill()
    hideSkip()
    dialog.dataset.letterState = 'closing'
    context.add(() => {
      timeline = gsap.timeline({ onComplete: finish })
        .to(stage, { y: 22, scale: .94, opacity: 0, duration: .33, ease: 'power2.in' }, 0)
        .to(dialog, { opacity: 0, duration: .46, ease: 'sine.inOut' }, 0)
        .to(camera, { progress: 0, duration: .52, ease: 'power2.inOut', onUpdate: update }, 0)
    })
  }

  signal.addEventListener('abort', () => {
    context.revert()
    focusCamera?.(0)
    dialog.close()
    stage.replaceWith(paper)
    paper.removeAttribute('tabindex')
    dialog.dataset.letterState = 'closed'
    skip.hidden = true
  }, { once: true })
  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    dismiss()
  }, { signal })
  dialog.addEventListener('click', event => {
    if (event.target === dialog || close.contains(event.target as Node)) dismiss()
  }, { signal })
  skip.addEventListener('click', () => timeline.progress(1), { signal })
  motion.addEventListener('change', () => {
    if (motion.matches) timeline.progress(1)
  }, { signal })

  skip.hidden = motion.matches
  dialog.dataset.letterState = 'opening'
  dialog.showModal()
  close.focus({ preventScroll: true })
  context.add(() => {
    timeline = gsap.timeline({
      paused: true,
      defaults: { ease: 'power2.inOut' },
      onComplete() {
        hideSkip()
        paper.tabIndex = 0
        dialog.dataset.letterState = 'open'
      },
    })
      .from(dialog, { opacity: 0, duration: .75 }, 0)
      .to(camera, { progress: motion.matches ? 0 : 1, duration: .8, onUpdate: update }, 0)
      .from(stage, { scale: .38, rotation: -7, yPercent: 6, opacity: 0, duration: .55 }, .15)
      .to('.letter-flap span', { scale: 1.14, opacity: 0, duration: .25 }, .76)
      .to('.letter-flap', { rotationX: -178, duration: .62 }, .85)
      .set('.letter-flap', { zIndex: 0 }, 1.16)
      .fromTo('.letter-sheet', { scale: .62, yPercent: 0 }, { scale: .7, yPercent: -17, duration: .62 }, 1.32)
      .to('.letter-envelope, .letter-flap, .letter-pocket', { yPercent: 140, autoAlpha: 0, duration: .72 }, 1.32)
      .to('.letter-sheet', { scale: 1, yPercent: 0, duration: .72 }, 1.88)
      .from('.letter-folds :first-child', { rotationX: -179, duration: .64 }, 1.92)
      .from('.letter-folds :last-child', { rotationX: 179, duration: .64 }, 2.05)
      .from(paper, { opacity: 0, duration: .32 }, 2.52)
      .set('.letter-folds', { visibility: 'hidden' }, 2.85)
      .from([...paper.children].filter(child => !child.hasAttribute('hidden')), {
        opacity: 0, y: 9, duration: .44, stagger: .16, ease: 'power2.out',
      }, 2.65)
    if (motion.matches) timeline.progress(1)
    else timeline.play()
  })
}
