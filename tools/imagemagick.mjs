import { spawnSync } from 'node:child_process'

export function imageMagick() {
  for (const command of ['magick', 'convert']) {
    const version = spawnSync(command, ['-version'], { encoding: 'utf8' })
    if (version.status === 0 && version.stdout.includes('ImageMagick')) return command
  }
  throw new Error('Install ImageMagick 6 or 7 with WebP support')
}
