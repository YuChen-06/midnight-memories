import { validateManifest, type Manifest, type Memory } from './manifest.ts'
import type { LetterContent } from './experience.ts'

export interface PrimaryContent {
  version: 1
  manifest: Manifest
  letter: LetterContent
}

const mediaPrefix = '/primary-content/media/'
const mediaPattern = /^\/primary-content\/media\/[A-Za-z0-9._-]+\.(?:webp|mp4)$/

function text(value: unknown, required = true): value is string {
  return typeof value === 'string' && (!required || value.trim().length > 0)
}

function exactKeys(value: object, allowed: readonly string[], required = allowed) {
  const actual = Object.keys(value)
  if (actual.some(key => !allowed.includes(key)) || required.some(key => !actual.includes(key))) {
    throw new Error('Primary content contains an unsupported field')
  }
}

function checkMedia(source: unknown) {
  if (!text(source) || !source.startsWith(mediaPrefix) || !mediaPattern.test(source) || source.includes('..')) {
    throw new Error('Primary content references an invalid media path')
  }
}

function checkMemoryMedia(memory: Memory) {
  for (const source of [memory.thumbnail, memory.medium, memory.image]) {
    if (source !== undefined) {
      checkMedia(source)
      if (!source.endsWith('.webp')) throw new Error('Expected a WebP image')
    }
  }
  if (memory.type !== 'image') {
    checkMedia(memory.videoSrc)
    if (!memory.videoSrc.endsWith('.mp4')) throw new Error('Expected an MP4 movie')
  }
  if (memory.type === 'live-photo' && memory.photoSrc !== memory.image) throw new Error('Invalid Live still')
}

export function validatePrimaryContent(value: unknown): asserts value is PrimaryContent {
  if (!value || typeof value !== 'object' || (value as { version?: unknown }).version !== 1) {
    throw new Error('Unsupported Primary content package')
  }
  const content = value as Partial<PrimaryContent>
  if (!content.manifest || !content.letter) throw new Error('Incomplete Primary content package')
  exactKeys(content, ['version', 'manifest', 'letter'])
  exactKeys(content.manifest, ['groups', 'memories', 'treeSlots'], ['groups', 'memories'])
  content.manifest.groups.forEach(group => exactKeys(group, ['id', 'title', 'icon', 'hoverLabel'], ['id', 'title', 'icon']))
  validateManifest(content.manifest)
  if (content.manifest.groups.length > 12 ||
    content.manifest.memories.filter(memory => memory.featured).length !== content.manifest.groups.length ||
    content.manifest.groups.some(group => !text(group.icon))) {
    throw new Error('Expected one cover per group and at most twelve groups')
  }
  content.manifest.memories.forEach(memory => {
    const required = ['id', 'groupId', 'title', 'note', 'thumbnail', 'image', 'featured', 'type']
    exactKeys(memory, memory.type === 'image'
      ? ['id', 'groupId', 'title', 'date', 'note', 'thumbnail', 'medium', 'image', 'aspectRatio', 'featured', 'type']
      : memory.type === 'live-photo'
        ? ['id', 'groupId', 'title', 'date', 'note', 'thumbnail', 'medium', 'image', 'aspectRatio', 'featured', 'type', 'photoSrc', 'videoSrc', 'photoTime']
        : ['id', 'groupId', 'title', 'date', 'note', 'thumbnail', 'medium', 'image', 'aspectRatio', 'featured', 'type', 'videoSrc', 'hasAudio'], required)
    checkMemoryMedia(memory)
  })
  const letter = content.letter
  exactKeys(letter, ['enabled', 'title', 'greeting', 'body', 'invitationDate', 'invitationLocation', 'closing', 'signature'],
    ['enabled', 'title', 'greeting', 'body', 'invitationDate', 'invitationLocation', 'signature'])
  if (letter.enabled !== true || !text(letter.title) || !text(letter.greeting, false) || !text(letter.body) ||
    !text(letter.invitationDate, false) || !text(letter.invitationLocation, false) ||
    !text(letter.signature, false) || (letter.closing !== undefined && !text(letter.closing, false))) {
    throw new Error('Invalid Primary letter content')
  }
}

export async function loadPrimaryContent(signal: AbortSignal, onUnauthorized?: () => void): Promise<PrimaryContent> {
  const response = await fetch('/primary-content/content.json', { cache: 'no-store', signal })
  if (response.status === 401) onUnauthorized?.()
  if (!response.ok) throw new Error('Primary content unavailable')
  const content: unknown = await response.json()
  validatePrimaryContent(content)
  return content
}
