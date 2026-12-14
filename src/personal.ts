import config from '#experience'
import type { ExperienceConfig } from './content/experience'

export async function boot(signal: AbortSignal) {
  const main = document.querySelector('main')!
  main.inert = true
  const experience: ExperienceConfig = config
  if (!experience.privateBuild) throw new Error('Personal configuration required')
  const { enabled, pin } = experience.softGate
  if (enabled) {
    if (!pin || !/^\d{6}$/.test(pin)) throw new Error('Invalid gate configuration')
    const { mountGate } = await import('./features/soft-gate/SoftAccessGate')
    if (signal.aborted) return
    const host = document.querySelector<HTMLElement>('#access-gate')!
    await new Promise<void>(resolve => {
      const dispose = mountGate(host, pin, finish)
      function finish() {
        dispose()
        signal.removeEventListener('abort', finish)
        resolve()
      }
      signal.addEventListener('abort', finish, { once: true })
    })
    if (signal.aborted) return
  }
  const [{ launch }, { default: manifest }] = await Promise.all([import('./app/launch'), import('#memories')])
  if (signal.aborted) return
  main.inert = false
  launch(signal, manifest, experience)
  if (enabled) (main.querySelector<HTMLButtonElement>('#skip:not([hidden])') ?? main.querySelector('canvas')!)?.focus()
}
