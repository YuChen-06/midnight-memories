import { launch } from './app/launch'
import config from '#experience'
import type { RuntimeConfig } from './content/config'

if (!config.privateBuild) throw new Error('Personal configuration required')

const runtime: RuntimeConfig = {
  experience: config,
  loadApp: () => import('./app/App'),
  loadManifest: () => import('#memories').then(({ default: manifest }) => manifest),
  loadGate: () => import('./features/soft-gate/SoftAccessGate'),
}

export function boot(signal: AbortSignal) {
  return launch(signal, runtime)
}
