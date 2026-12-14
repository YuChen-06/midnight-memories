import { createEntry } from './entry'
import './SoftAccessGate.css'

let disposeGate: (() => void) | undefined

export function mountGate(host: HTMLElement, pin: string, onUnlock: () => void): () => void {
  disposeGate?.()
  const entry = createEntry(pin)
  const document = host.ownerDocument
  const root = document.createElement('section')
  root.className = 'soft-gate'
  root.tabIndex = -1
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-labelledby', 'gate-title')
  root.setAttribute('aria-describedby', 'gate-prompt')
  root.innerHTML = `
    <div class="soft-gate__card">
      <div class="soft-gate__star" aria-hidden="true">✦</div>
      <span class="soft-gate__kicker">Private winter archive</span>
      <h2 class="soft-gate__title" id="gate-title">Enter quietly</h2>
      <p class="soft-gate__prompt" id="gate-prompt">Six digits open this personal Christmas world.</p>
      <div id="gate-digits" class="soft-gate__digits" aria-hidden="true">
        ${'<span class="soft-gate__digit" data-filled="false"></span>'.repeat(6)}
      </div>
      <output id="gate-status" class="soft-gate__status" aria-live="polite" aria-atomic="true"></output>
      <div class="soft-gate__keypad" role="group" aria-label="Number pad">
        ${[...'123456789'].map(digit => `<button type="button" data-key="${digit}">${digit}</button>`).join('')}
        <button type="button" id="gate-reset" data-key="reset" aria-label="Reset access code">Reset</button>
        <button type="button" data-key="0">0</button>
        <button type="button" id="gate-backspace" data-key="backspace" aria-label="Delete last digit">Delete</button>
      </div>
    </div>`
  const card = root.querySelector<HTMLElement>('.soft-gate__card')!
  const indicators = root.querySelectorAll<HTMLElement>('.soft-gate__digit')
  const status = root.querySelector('output')!
  const keys = root.querySelectorAll('button')
  const events = new AbortController()
  const { signal } = events
  const prompt = 'Use the keypad or your keyboard.'
  status.textContent = entry.available ? prompt : 'Access code unavailable.'

  function press(key: string) {
    const result = entry.press(key)
    if (!result) return false
    indicators.forEach((indicator, index) => {
      indicator.dataset.filled = String(index < result.count)
    })
    root.dataset.status = result.wrong ? 'error' : 'entering'
    if (result.unlocked) {
      root.dataset.status = 'unlocked'
      status.textContent = 'Welcome in.'
      keys.forEach(button => { button.disabled = true })
      Promise.allSettled(card.getAnimations().map(animation => animation.finished)).then(() => {
        if (!signal.aborted) onUnlock()
      })
    } else if (result.wrong) {
      status.textContent = 'Incorrect code. Please try again.'
    } else {
      status.textContent = result.count ? `${result.count} of 6 digits entered.` : prompt
    }
    return true
  }

  for (const button of keys) {
    button.disabled = !entry.available
    const key = button.dataset.key!
    button.addEventListener('click', () => {
      press(key === 'reset' ? 'Escape' : key === 'backspace' ? 'Backspace' : key)
    }, { signal })
  }
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    if (event.repeat && /^\d$/.test(event.key)) return
    if (press(event.key)) event.preventDefault()
  }, { signal })
  host.replaceChildren(root)
  host.hidden = false
  root.focus({ preventScroll: true })

  disposeGate = () => {
    if (signal.aborted) return
    events.abort()
    if (root.parentNode === host) {
      root.remove()
      host.hidden = true
    }
    disposeGate = undefined
  }
  return disposeGate
}
