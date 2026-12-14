import { validPin } from '../../content/config.ts'

export function createEntry(pin: string) {
  const available = validPin(pin)
  let digits = ''
  return {
    available,
    press(key: string) {
      if (!available || digits.length === 6) return
      if (key === 'Backspace') digits = digits.slice(0, -1)
      else if (key === 'Escape' || key === 'Delete') digits = ''
      else if (/^\d$/.test(key)) digits += key
      else return

      const unlocked = digits === pin
      const wrong = digits.length === 6 && !unlocked
      if (wrong) digits = ''
      return { count: digits.length, wrong, unlocked }
    },
  }
}
