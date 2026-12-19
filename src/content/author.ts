import type { ExperienceConfig, LetterContent, MusicContent } from './experience.ts'
import {
  validMedia, validateManifest,
  type ImageMemory, type LivePhotoMemory, type Manifest, type Memory, type MotionVideoMemory,
} from './manifest.ts'

// Shared by every build. Content flows from the selected entry, never into this module.
export const author = {
  title: 'Merry Christmas',
  language: 'zh-CN',
  accent: '#f8d493',
  copy: {
    letterTitle: '一封信',
    letterHint: '有一封信，给你',
    letterAction: '拆开这封信',
  },
} as const

type Photo = Omit<ImageMemory, 'type' | 'note' | 'featured'> & { note?: string; featured?: boolean } & (
  | { type?: 'image' }
  | Pick<MotionVideoMemory, 'type' | 'videoSrc'>
  | Pick<LivePhotoMemory, 'type' | 'photoSrc' | 'photoTime'> & { videoSrc?: string }
)

export function defineAlbum(input: { groups: Manifest['groups']; memories: Photo[] }): Manifest {
  const memories = input.memories.map((photo, index): Memory => {
    const { note = '', featured = index === 0 } = photo
    if (photo.type === 'motion-video') return { ...photo, note, featured }
    if (photo.type !== 'live-photo') return { ...photo, note, featured, type: photo.type ?? 'image' }
    const { photoSrc, videoSrc, photoTime, ...still } = photo
    if (videoSrc === undefined || videoSrc === '') return { ...still, note, featured, type: 'image' }
    return { ...photo, note, featured, videoSrc }
  })
  const manifest = { groups: input.groups, memories }
  validateManifest(manifest)
  return manifest
}

interface Story {
  privateBuild: true
  letter?: Partial<LetterContent> & { body: string }
  music?: Omit<MusicContent, 'enabled'> & { src: string }
  softGate?: ExperienceConfig['softGate']
}

export function defineExperience({ letter, music, softGate }: Story): ExperienceConfig {
  if (music && !validMedia(music.src)) throw new Error('Missing or invalid music')
  return {
    privateBuild: true,
    softGate: softGate ?? { enabled: false },
    letter: {
      enabled: !!letter, title: author.copy.letterTitle, greeting: '', body: '',
      invitationDate: '', invitationLocation: '', signature: '', ...letter,
    },
    music: { enabled: !!music, title: '', loop: true, volume: .6, ...music },
  }
}
