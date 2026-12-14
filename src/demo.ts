import { launch } from './app/launch'
import manifest from '#memories'
import experience from '#experience'

export async function boot(signal: AbortSignal) {
  launch(signal, manifest, experience)
}
