import type { ExperienceConfig } from './experience'
import type { Manifest } from './manifest'

export interface RuntimeConfig {
  experience: ExperienceConfig
  loadApp: () => Promise<typeof import('../app/App')>
  loadManifest: () => Promise<Manifest>
  loadGate?: () => Promise<typeof import('../features/soft-gate/SoftAccessGate')>
}

export function validPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{6}$/.test(pin)
}
