import { launch } from './app/launch'
import { start } from './app/App'
import manifest from '#memories'
import experience from '#experience'
import type { RuntimeConfig } from './content/config'

const config: RuntimeConfig = {
  experience,
  loadApp: async () => ({ start }),
  loadManifest: async () => manifest,
}

export function boot(signal: AbortSignal) {
  return launch(signal, config)
}
