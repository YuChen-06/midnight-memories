export interface MemoryGroup {
  id: string
  title: string
  icon: string
}

interface MemoryDetails {
  id: string
  groupId: string
  title: string
  date: string
  note: string
  thumbnail: string
  image: string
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

export type Memory = ImageMemory | LivePhotoMemory

export interface Manifest {
  groups: MemoryGroup[]
  memories: Memory[]
}
