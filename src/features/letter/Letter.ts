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
  const dated = /^\d{4}\.\d{2}\.\d{2}$/.test(content.invitationDate) && !content.invitationLocation
  paper.classList.toggle('dated', dated)
  paper.querySelector<HTMLElement>('.letter-kicker')!.textContent = dated ? content.invitationDate : 'From the midnight tree'
  const fields = {
    title: content.title, greeting: content.greeting, body: content.body,
    date: dated ? '' : content.invitationDate, location: content.invitationLocation,
    closing: content.closing, signature: content.signature,
  }
  for (const [name, value] of Object.entries(fields)) {
    const field = dialog.querySelector<HTMLElement>(`#letter-${name}`)!
    field.textContent = value ?? ''
    field.hidden = !value
    if (name === 'date' || name === 'location') field.parentElement!.hidden = !value
  }

  if (dated && content.closing) {
    const latin = content.closing.match(/[A-Za-z][A-Za-z ’'.!-]*$/)
    if (latin) {
      const script = document.createElement('span')
      script.lang = 'en'
      script.textContent = latin[0]
      paper.querySelector('#letter-closing')!.replaceChildren(content.closing.slice(0, latin.index), script)
    }
  }

  // Keep original separators in the DOM for selection and exact copy checks.
  const body = paper.querySelector<HTMLElement>('#letter-body')!
  body.replaceChildren(...content.body.split(/(\d+[ \u00a0]*号|^\n+|\n{2,})/u).map((text, index) => {
    if (!(index % 2)) return text
    const part = document.createElement('span')
    part.className = text.startsWith('\n') ? 'paragraph-gap' : 'date-unit'
    if (part.className === 'paragraph-gap' && index === 1 && content.body.startsWith('\n')) part.classList.add('leading')
    part.textContent = text
    return part
  }))

  dialog.querySelector<HTMLElement>('#letter-title')!.hidden = true
  dialog.setAttribute('aria-label', content.title)

  paper.querySelector('dl')!.hidden = !fields.date && !fields.location
  const stage = document.createElement('div')
  stage.className = 'letter-stage'
  stage.innerHTML = `
    <div class="letter-envelope" aria-hidden="true"></div>
    <div class="letter-ribbon" aria-hidden="true">
      <span class="letter-ribbon-band letter-ribbon-band--vertical"></span>
      <div class="letter-ribbon-band letter-ribbon-band--horizontal">
        <svg class="letter-ribbon-knot" viewBox="-70 -50 140 100" focusable="false">
          <defs>
            <linearGradient id="letter-satin" gradientUnits="userSpaceOnUse" x1="0" y1="-32" x2="20" y2="46">
              <stop stop-color="#9e6124"/>
              <stop offset=".2" stop-color="#ffe295"/>
              <stop offset=".45" stop-color="#a46725"/>
              <stop offset=".7" stop-color="#f3ce7d"/>
              <stop offset="1" stop-color="#96551e"/>
            </linearGradient>
          </defs>
          <path class="letter-ribbon-tail" d="M0 0 C21 7 18 40 51 45"/>
          <path class="letter-ribbon-tail" transform="scale(-1 1)" d="M0 0 C17 11 23 45 46 40"/>
          <path class="letter-ribbon-loop" d="M0 0 C24 -34 57 -44 55 -20 C54 -4 26 -12 0 0"/>
          <path class="letter-ribbon-loop" transform="scale(-1 1)" d="M0 0 C19 -32 53 -40 52 -19 C51 -2 23 -11 0 0"/>
          <rect class="letter-ribbon-center" x="-7" y="-9" width="14" height="18" rx="4"/>
        </svg>
      </div>
      <span class="letter-seal">
        <svg viewBox="0 0 48 48"><path d="M24 4L27 20 42 24 27 28 24 44 21 28 6 24 21 20Z"/><path d="M14 14L24 20 34 14 28 24 34 34 24 28 14 34 20 24Z" opacity=".6"/></svg>
      </span>
    </div>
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
  const hint = () => stage.classList.toggle('more', paper.scrollHeight - paper.scrollTop > paper.clientHeight + 3)
  paper.addEventListener('scroll', hint, { signal, passive: true })
  const size = new ResizeObserver(hint)
  size.observe(paper)
  size.observe(body)
  signal.addEventListener('abort', () => size.disconnect(), { once: true })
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
      .to('.letter-seal', { scale: 1.08, rotation: -9, y: -12, autoAlpha: 0, duration: .24 }, .84)
      // Matching cubic segments let GSAP retrace the thread on a mid-pull close.
      .to('.letter-ribbon-band--horizontal', { scaleX: 1.04, scaleY: .88, duration: .18 }, .8)
      .to('.letter-ribbon-center', { rotation: -12, scale: 1.1, transformOrigin: 'center', duration: .2 }, .93)
      .addLabel('untie', .99)
      .to('.letter-ribbon-loop', {
        attr: { d: 'M0 0 C4 -6 7 -7 7 -4 C7 -2 4 -1 0 0' },
        duration: .37, stagger: .06, ease: 'sine.inOut',
      }, 'untie')
      .to('.letter-ribbon-tail', {
        attr: { d: 'M0 0 C44 4 102 52 160 32' },
        duration: .37, stagger: .06, ease: 'sine.inOut',
      }, 'untie')
      .to('.letter-ribbon-loop, .letter-ribbon-center', { autoAlpha: 0, duration: .1 }, 'untie+=.44')
      .to('.letter-ribbon-tail', {
        attr: { d: 'M0 0 C78 -12 115 42 196 65' }, duration: .24, stagger: .06, ease: 'power2.in',
      }, 'untie+=.42')
      .to('.letter-ribbon-band--horizontal', {
        xPercent: 112, rotation: -4, duration: .4, ease: 'power2.in',
      }, 'untie+=.55')
      .to('.letter-ribbon-band--vertical', {
        yPercent: -112, rotation: 3, duration: .4, ease: 'power2.in',
      }, 'untie+=.6')
      .to('.letter-ribbon', { autoAlpha: 0, duration: .18 }, 'untie+=.82')
      .addLabel('flap', 'untie+=1')
      .to('.letter-flap', { rotationX: 172, duration: .7, ease: 'sine.inOut' }, 'flap')
      .set('.letter-flap', { zIndex: 0 }, 'flap+=.36')
      .set('.letter-lining', { visibility: 'visible' }, 'flap+=.36')
      .fromTo('.letter-sheet', { scale: .62, autoAlpha: 0 }, { autoAlpha: 1, duration: .16 }, 'flap+=.24')
      .addLabel('extract', 'flap+=.39')
      .to('.letter-sheet', { scale: .71, yPercent: -18, rotation: -1.5, duration: .64 }, 'extract')
      .to('.letter-envelope, .letter-flap, .letter-pocket', {
        yPercent: 92, autoAlpha: 0, duration: .66,
      }, 'extract+=.23')
      .to('.letter-sheet', { scale: 1, yPercent: 0, rotation: 0, duration: .83 }, 'extract+=.64')
      .fromTo('.letter-folds', { maxWidth: '96dvh', maxHeight: '175vw' }, {
        maxWidth: '200dvh', maxHeight: '350vw', duration: .66,
      }, 'extract+=.72')
      .from('.letter-folds :first-child', { rotationX: -180, duration: .72, ease: 'sine.inOut' }, 'extract+=.56')
      .from('.letter-folds :last-child', { rotationX: 180, duration: .67, ease: 'sine.inOut' }, 'extract+=.75')
      .from(paper, { opacity: 0, duration: .24 }, 'extract+=1.38')
      .to('.letter-folds', { autoAlpha: 0, duration: .19 }, 'extract+=1.51')
      .from([...paper.children].filter(child => !child.hasAttribute('hidden')), {
        opacity: 0, y: 5, duration: .4, stagger: .065, ease: 'power2.out',
      }, 'extract+=1.49')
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
