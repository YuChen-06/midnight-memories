// Owned by one unlocked app and one manifest. Never retain response bodies or videos.
export function recentPhotos(constrained: boolean) {
  const images = new Map<string, {
    image: HTMLImageElement, expires: number, bytes: number, timer: ReturnType<typeof setTimeout>
  }>()
  const limit = constrained ? 1 : 3
  const budget = (constrained ? 24 : 48) * 1024 ** 2
  let used = 0

  function remove(key: string, reuse = false) {
    const item = images.get(key)
    if (!item) return
    clearTimeout(item.timer)
    images.delete(key)
    used -= item.bytes
    if (reuse && performance.now() < item.expires) return item.image
    item.image.removeAttribute('src')
  }
  function keep(key: string, image: HTMLImageElement, left = performance.now()) {
    const bytes = image.naturalWidth * image.naturalHeight * 4
    const expires = left + 10_000
    const delay = expires - performance.now()
    if (!bytes || bytes > budget || delay <= 0) {
      image.removeAttribute('src')
      return
    }
    remove(key)
    while (images.size >= limit || used + bytes > budget) remove(images.keys().next().value!)
    const timer = setTimeout(() => {
      if (images.get(key)?.timer === timer) remove(key)
    }, delay)
    images.set(key, { image, expires, bytes, timer })
    used += bytes
  }
  return {
    keep,
    take: (key: string) => remove(key, true),
    expire() {
      for (const [key, item] of images) if (performance.now() >= item.expires) remove(key)
    },
    clear() { for (const key of images.keys()) remove(key) },
  }
}
