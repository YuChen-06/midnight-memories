import { hangingPrints } from '../content/manifest.ts'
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
  private letter = false

  constructor(manifest: Manifest) {
    this.manifest = manifest
    this.featured = this.photos = hangingPrints(manifest)
  }

  get state() {
    if (this.letter) return 'letter'
    if (this.photo !== undefined) return 'memory-detail'
    return this.help ? 'help' : this.phase
  }

  get pagePhotos() {
    const start = this.page * this.pageSize
    return this.photos.slice(start, start + this.pageSize)
  }

  toggle(group: MemoryGroup) {
    if (this.letter) return
    if (this.group === group) return this.back()
    this.group = group
    this.photos = this.manifest.memories.filter(memory => memory.groupId === group.id)
    this.page = 0
    this.phase = 'group-opening'
  }

  turnPage(direction: number) {
    if (this.letter) return false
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
    if (this.letter || !this.photos.length) return
    if (!this.group && this.photo === undefined && this.manifest.treeSlots) {
      const selected = this.featured[index]
      if (!selected) return
      this.photos = this.manifest.memories.filter(memory => memory.groupId === selected.groupId)
      index = this.photos.indexOf(selected)
    }
    this.photo = (index % this.photos.length + this.photos.length) % this.photos.length
    if (this.group) this.page = Math.floor(this.photo / this.pageSize)
    return this.photos[this.photo]
  }

  openLetter() {
    if (this.letter || this.help || this.photo !== undefined) return false
    this.letter = true
    return true
  }

  back() {
    if (this.letter) this.letter = false
    else if (this.photo !== undefined) {
      this.photo = undefined
      if (!this.group) this.photos = this.featured
    }
    else if (this.help) this.help = false
    else if (this.group) {
      this.group = undefined
      this.photos = this.featured
      this.page = 0
      this.phase = 'group-closing'
    }
  }
}
