import { gsap } from 'gsap'
import type { LetterContent } from '../../content/experience'
import { controlLetter } from './playback.ts'
import './letter.css'

export function showLetter(
  content: LetterContent,
  motion: MediaQueryList,
  signal: AbortSignal,
  finish: () => void,
  focusCamera?: (progress: number) => void,
) {
  if (signal.aborted) return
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
    <div class="letter-ribbon" aria-hidden="true">
      <span class="letter-ribbon-band letter-ribbon-band--horizontal"></span>
      <span class="letter-ribbon-band letter-ribbon-band--vertical"></span>
      <span class="letter-ribbon-knot">
        <span class="letter-ribbon-loop letter-ribbon-loop--left"></span>
        <span class="letter-ribbon-loop letter-ribbon-loop--right"></span>
        <span class="letter-ribbon-tail letter-ribbon-tail--left"></span>
        <span class="letter-ribbon-tail letter-ribbon-tail--right"></span>
        <span class="letter-ribbon-center"></span>
      </span>
    </div>
    <span class="letter-seal" aria-hidden="true">
      <svg viewBox="0 0 48 48"><path d="M24 4L27 20 42 24 27 28 24 44 21 28 6 24 21 20Z"/><path d="M14 14L24 20 34 14 28 24 34 34 24 28 14 34 20 24Z" opacity=".6"/></svg>
    </span>
    <div class="letter-flap" aria-hidden="true">
      <div class="letter-lining"></div>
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

  function hideSkip() {
    if (document.activeElement === skip) close.focus({ preventScroll: true })
    skip.hidden = true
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
  skip.hidden = motion.matches
  dialog.dataset.letterState = 'opening'
  dialog.showModal()
  close.focus({ preventScroll: true })
  context.add(() => {
    const timeline = gsap.timeline({
      paused: true,
      defaults: { ease: 'power2.inOut' },
      onComplete() {
        hideSkip()
        paper.tabIndex = 0
        dialog.dataset.letterState = 'open'
      },
    })
      .from(dialog, { opacity: 0, duration: .55 }, .08)
      .to(camera, { progress: motion.matches ? 0 : 1, duration: .78, onUpdate: update }, 0)
      .from(stage, { scale: .31, rotation: -5, yPercent: 5, opacity: 0, duration: .63, ease: 'power2.out' }, .24)
      .to('.letter-ribbon-knot', { scale: .82, rotation: -8, y: 2, duration: .12 }, .88)
      .to('.letter-ribbon-knot', { scale: 1.08, rotation: 13, y: -13, autoAlpha: 0, duration: .24 }, 1)
      .to('.letter-seal', { scale: 1.08, rotation: -9, y: -12, autoAlpha: 0, duration: .24 }, 1)
      .to('.letter-ribbon-band--horizontal', {
        xPercent: 112, rotation: -4, autoAlpha: 0, duration: .42, ease: 'power2.in',
      }, 1.06)
      .to('.letter-ribbon-band--vertical', {
        yPercent: -112, rotation: 3, autoAlpha: 0, duration: .46, ease: 'power2.in',
      }, 1.1)
      .set('.letter-ribbon', { visibility: 'hidden' }, 1.56)
      .to('.letter-flap', { rotationX: 172, duration: .7, ease: 'sine.inOut' }, 1.42)
      .set('.letter-flap', { zIndex: 0 }, 1.78)
      .set('.letter-lining', { visibility: 'visible' }, 1.78)
      .fromTo('.letter-sheet', { scale: .62, autoAlpha: 0 }, { autoAlpha: 1, duration: .16 }, 1.66)
      .to('.letter-sheet', { scale: .71, yPercent: -18, rotation: -1.5, duration: .64 }, 1.81)
      .to('.letter-envelope, .letter-flap, .letter-pocket', {
        yPercent: 92, autoAlpha: 0, duration: .66,
      }, 2.04)
      .to('.letter-sheet', { scale: 1, yPercent: 0, rotation: 0, duration: .83 }, 2.45)
      .fromTo('.letter-folds', { maxWidth: '96dvh', maxHeight: '175vw' }, {
        maxWidth: '200dvh', maxHeight: '350vw', duration: .66,
      }, 2.53)
      .from('.letter-folds :first-child', { rotationX: -180, duration: .72, ease: 'sine.inOut' }, 2.37)
      .from('.letter-folds :last-child', { rotationX: 180, duration: .67, ease: 'sine.inOut' }, 2.56)
      .from(paper, { opacity: 0, duration: .24 }, 3.19)
      .to('.letter-folds', { autoAlpha: 0, duration: .19 }, 3.32)
      .from([...paper.children].filter(child => !child.hasAttribute('hidden')), {
        opacity: 0, y: 5, duration: .4, stagger: .065, ease: 'power2.out',
      }, 3.3)
    const { dismiss, reveal } = controlLetter(timeline, motion, signal, finish, () => {
      hideSkip()
      dialog.dataset.letterState = 'closing'
    })
    dialog.addEventListener('cancel', event => {
      event.preventDefault()
      dismiss()
    }, { signal })
    dialog.addEventListener('click', event => {
      if (event.target === dialog || close.contains(event.target as Node)) dismiss()
    }, { signal })
    skip.addEventListener('click', reveal, { signal })
  })
}
