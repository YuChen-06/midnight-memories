import type { Manifest, Memory, MemoryGroup } from '../content/manifest'

export class Navigation {
  readonly pageSize = 10
  private readonly manifest: Manifest
  private readonly featured: Memory[]
  private phase: 'tree' | 'group-opening' | 'group-active' | 'group-closing' = 'tree'
  group?: MemoryGroup
  photos: Memory[]
  page = 0
  photo?: number
  help = false

  constructor(manifest: Manifest) {
    this.manifest = manifest
    this.featured = this.photos = manifest.memories.filter(memory => memory.featured)
  }

  get state() {
    if (this.photo !== undefined) return 'memory-detail'
    return this.help ? 'help' : this.phase
  }

  get pagePhotos() {
    const start = this.page * this.pageSize
    return this.photos.slice(start, start + this.pageSize)
  }

  toggle(group: MemoryGroup) {
    if (this.group === group) return this.back()
    this.group = group
    this.photos = this.manifest.memories.filter(memory => memory.groupId === group.id)
    this.page = 0
    this.phase = 'group-opening'
  }

  turnPage(direction: number) {
    const next = this.page + direction
    if (!this.group || next < 0 || next * this.pageSize >= this.photos.length) return false
    this.page = next
    this.phase = 'group-opening'
    return true
  }

  settle() {
    this.phase = this.group ? 'group-active' : 'tree'
  }

  openPhoto(index: number) {
    this.photo = (index + this.photos.length) % this.photos.length
    return this.photos[this.photo]
  }

  back() {
    if (this.photo !== undefined) this.photo = undefined
    else if (this.help) this.help = false
    else if (this.group) {
      this.group = undefined
      this.photos = this.featured
      this.page = 0
      this.phase = 'group-closing'
    }
  }
}
