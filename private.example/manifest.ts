import type { Manifest } from '../src/content/manifest'
import thumbnail from './lake-small.webp'
import image from './lake.webp'

export default {
  groups: [{ id: 'winter', title: 'Winter lake', icon: 'snow' }],
  memories: [{
    id: 'lake', groupId: 'winter', title: 'A sample winter sky',
    date: '2025-12-24', note: 'Replace this synthetic landscape with a memory of your own.',
    thumbnail, image, featured: true, type: 'image',
  }],
} satisfies Manifest
