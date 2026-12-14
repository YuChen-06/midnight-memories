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
    <div class="letter-flap" aria-hidden="true">
      <span><svg viewBox="0 0 40 40"><path d="M20 1L24 16 39 20 24 24 20 39 16 24 1 20 16 16Z"/></svg></span>
    </div>
    <div class="letter-sheet">
      <div class="letter-folds" aria-hidden="true"><div></div><div></div><div></div></div>
    </div>
    <div class="letter-pocket" aria-hidden="true"></div>`
  const winter = document.createElement('div')
  winter.className = 'letter-winter'
  winter.setAttribute('aria-hidden', 'true')
  winter.innerHTML = `
    <svg viewBox="0 0 220 60" width="220" height="60">
      <defs>
        <path id="letter-fir" d="M0 0l-5 13 3-1-6 10 4-1-7 10 5-1-8 10 13-3v6h2v-6l12 3-7-10 4 1-7-11 5 2-6-10 3 1Z"/>
        <path id="letter-star" d="M0-5L1-1 4 0 1 1 0 5-1 1-4 0-1-1Z"/>
      </defs>
      <g fill="#b0823f">
        <path d="M115 2a12 12 0 1 0 11 18A13 13 0 0 1 115 2"/>
        <use href="#letter-star" x="80" y="12"/><use href="#letter-star" x="147" y="20"/>
        <circle cx="53" cy="22" r="1.5"/><circle cx="96" cy="21" r="1"/>
        <circle cx="135" cy="6" r="1"/><circle cx="166" cy="12" r="1.5"/>
      </g>
      <path stroke="#859389" stroke-width="1" d="M38 47Q83 42 94 34T148 43L187 47M77 50Q128 37 171 51"/>
      <g fill="#728579">
        <use href="#letter-fir" transform="translate(40 29) scale(.46)"/>
        <use href="#letter-fir" transform="translate(78 23) scale(.55)"/>
        <use href="#letter-fir" transform="translate(135 29) scale(.37)"/>
        <use href="#letter-fir" transform="translate(174 23) scale(.62)"/>
      </g>
      <g fill="#2c5149">
        <use href="#letter-fir" x="62" y="5"/>
        <use href="#letter-fir" transform="translate(150 29) scale(.5)"/>
        <use href="#letter-fir" transform="translate(161 16) scale(.81)"/>
        <path d="M0 52Q66 38 112 55Q66 41 0 52M106 59Q144 41 220 53Q147 44 106 59"/>
      </g>
    </svg>`
  paper.prepend(winter)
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
    winter.remove()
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
      .from(dialog, { opacity: 0, duration: .65 }, .18)
      .to(camera, { progress: motion.matches ? 0 : 1, duration: .8, onUpdate: update }, 0)
      .from(stage, { scale: .29, rotation: -6, yPercent: 3, opacity: 0, duration: .56 }, .38)
      .to('.letter-flap span', { scale: 1.16, rotation: 14, y: -8, opacity: 0, duration: .29 }, .99)
      .to('.letter-flap', { rotationX: 175, duration: .66 }, 1.12)
      .set('.letter-flap', { zIndex: 0 }, 1.45)
      .fromTo('.letter-sheet', { scale: .64, autoAlpha: 0 }, { autoAlpha: 1, duration: .14 }, 1.24)
      .to('.letter-sheet', { scale: .72, yPercent: -19, duration: .61 }, 1.52)
      .to('.letter-envelope, .letter-flap, .letter-pocket', {
        yPercent: 115, rotation: 4, autoAlpha: 0, duration: .69,
      }, 1.69)
      .to('.letter-sheet', { scale: 1, yPercent: 0, duration: .8 }, 2.13)
      .from('.letter-folds :first-child', { rotationX: -180, duration: .69 }, 2.12)
      .from('.letter-folds :last-child', { rotationX: 180, duration: .69 }, 2.29)
      .from(paper, { opacity: 0, duration: .27 }, 2.86)
      .set('.letter-folds', { visibility: 'hidden' }, 3.14)
      .from([...paper.children].filter(child => !child.hasAttribute('hidden')), {
        opacity: 0, y: 6, duration: .42, stagger: .1, ease: 'power2.out',
      }, 2.96)
    if (motion.matches) timeline.progress(1)
    else timeline.play()
  })
}
