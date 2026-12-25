import { hasIcon } from './icons.ts'

export interface MemoryGroup {
  id: string
  title: string
  icon: string
  hoverLabel?: string
}

interface MemoryDetails {
  id: string
  groupId: string
  title: string
  date?: string
  note: string
  thumbnail: string
  medium?: string
  image: string
  aspectRatio?: number
  featured: boolean
}

export interface ImageMemory extends MemoryDetails {
  type: 'image'
}

export interface LivePhotoMemory extends MemoryDetails {
  type: 'live-photo'
  photoSrc: string
  videoSrc: string
  photoTime?: number
}

export interface MotionVideoMemory extends MemoryDetails {
  type: 'motion-video'
  hasAudio?: boolean
  videoSrc: string
}

export type Memory = ImageMemory | LivePhotoMemory | MotionVideoMemory

export interface Manifest {
  groups: MemoryGroup[]
  memories: Memory[]
  treeSlots?: string[]
}

// Array positions are physical slots. Covers remain independent of hanging prints.
export function hangingPrints(manifest: Manifest) {
  if (!manifest.treeSlots) return manifest.memories.filter(memory => memory.featured)
  const byId = new Map(manifest.memories.map(memory => [memory.id, memory]))
  return manifest.treeSlots.map(id => byId.get(id)!)
}

export function validMedia(source: string) {
  if (typeof source !== 'string' || !source.trim() || source !== source.trim() || source.startsWith('//') || source.includes('\\')) return false
  try {
    const url = new URL(source, 'https://local.invalid')
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

export function validateManifest(manifest: Manifest) {
  const groups = new Set<string>()
  const treeSlots = manifest.treeSlots
  const used = new Set<string>()
  const ids = new Set<string>()
  if (treeSlots !== undefined && (!Array.isArray(treeSlots) || treeSlots.some(id => typeof id !== 'string' || !id.trim()))) {
    throw new Error('Invalid tree slots')
  }
  for (const group of manifest.groups) {
    if (!group.id.trim() || !group.title.trim() || !hasIcon(group.icon) || groups.has(group.id)) {
      throw new Error('Invalid, duplicate or unknown group')
    }
    if (group.hoverLabel !== undefined && (typeof group.hoverLabel !== 'string' ||
      !group.hoverLabel.trim() || group.hoverLabel.length > 32)) throw new Error('Invalid group hint')
    groups.add(group.id)
  }
  for (const memory of manifest.memories) {
    if (!groups.has(memory.groupId)) throw new Error('Unknown group ID')
    if (!memory.id.trim() || ids.has(memory.id)) throw new Error('Invalid or duplicate memory ID')
    ids.add(memory.id)
    used.add(memory.groupId)
    if (typeof memory.title !== 'string' || typeof memory.note !== 'string' || typeof memory.featured !== 'boolean' ||
      (memory.aspectRatio !== undefined && (!Number.isFinite(memory.aspectRatio) || memory.aspectRatio <= 0)) ||
      (memory.date !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(memory.date) ||
        !Number.isFinite(Date.parse(memory.date)) || new Date(memory.date).toISOString().slice(0, 10) !== memory.date))) {
      throw new Error('Invalid memory metadata')
    }
    if (!validMedia(memory.thumbnail) || !validMedia(memory.image) ||
      (memory.medium !== undefined && !validMedia(memory.medium))) throw new Error('Missing or invalid image')
    if (memory.type === 'live-photo') {
      if (!validMedia(memory.photoSrc) || !validMedia(memory.videoSrc) ||
        (memory.photoTime !== undefined && (!Number.isFinite(memory.photoTime) || memory.photoTime < 0))) {
        throw new Error('Invalid Live Photo')
      }
    } else if (memory.type === 'motion-video') {
      if (!validMedia(memory.videoSrc) || (memory.hasAudio !== undefined && typeof memory.hasAudio !== 'boolean')) throw new Error('Invalid Motion Video')
    } else if (memory.type !== 'image') throw new Error('Unknown media type')
  }
  if (treeSlots && (treeSlots.length !== manifest.memories.filter(m => m.featured).length ||
    new Set(treeSlots).size !== treeSlots.length || treeSlots.some(id => !ids.has(id)))) {
    throw new Error('Unknown or duplicate tree slot')
  }
  if (!groups.size || used.size !== groups.size || [...groups].some(group =>
    !manifest.memories.some(memory => memory.groupId === group && memory.featured))) throw new Error('Every group needs an explicit featured memory')
}
