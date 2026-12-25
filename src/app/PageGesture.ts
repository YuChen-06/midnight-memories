// Track one wheel gesture across the page boundary, including its inertial tail.
export function pageWheel() {
  let last = -Infinity
  let amount = 0
  let axis = ''
  let fired = false
  return (e: Pick<WheelEvent, 'timeStamp' | 'deltaX' | 'deltaY' | 'deltaMode' | 'ctrlKey' | 'metaKey'>, height: number) => {
    if (e.ctrlKey || e.metaKey) return 0
    if (e.timeStamp - last > 180) {
      amount = 0
      fired = false
      axis = ''
    }
    last = e.timeStamp
    axis ||= Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 'x' : 'y'
    const delta = (axis === 'x' ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1)
    if (delta * amount < 0 && Math.abs(delta) >= 10) {
      amount = 0
      fired = false
    }
    if (fired) return 0
    amount += delta
    if (Math.abs(amount) < 36) return 0
    fired = true
    return Math.sign(amount)
  }
}
