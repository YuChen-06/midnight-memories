export function frameBudget() {
  let pressure = 0
  let recovery = 0
  let cooldown = 0
  let level = 0

  return (seconds: number) => {
    if (seconds <= 0 || seconds > .5) {
      pressure = recovery = 0
      return level
    }
    cooldown = Math.max(0, cooldown - seconds)
    pressure = seconds > .032 ? pressure + seconds : Math.max(0, pressure - 2 * seconds)
    recovery = seconds < .021 ? recovery + seconds : 0
    if (!cooldown && ((pressure >= 2 && level < 2) || (recovery >= 10 && level > 0))) {
      level += pressure >= 2 ? 1 : -1
      pressure = recovery = 0
      cooldown = 6
    }
    return level
  }
}
