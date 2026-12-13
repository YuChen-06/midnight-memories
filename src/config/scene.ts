export const settings = {
  particles: 10000,
  seed: 2512,
  snow: 580,
  pixelRatio: 1.6,
  idleMs: 3500,
  height: 5.85,
  radius: 3.05,
  turns: 3.7,
}

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
