export function controlLetter(
  timeline: gsap.core.Timeline,
  motion: MediaQueryList,
  signal: AbortSignal,
  finish: () => void,
  onClosing: () => void,
) {
  let closing = false
  function reveal() {
    if (!closing) timeline.progress(1)
  }
  function dismiss() {
    if (closing) return
    closing = true
    if (motion.matches || !timeline.time()) return finish()
    onClosing()
    timeline.timeScale(3.5).reverse()
  }
  timeline.eventCallback('onReverseComplete', finish)
  motion.addEventListener('change', () => {
    if (!motion.matches) return
    if (closing) finish()
    else reveal()
  }, { signal })
  if (motion.matches) reveal()
  else timeline.play()
  return { dismiss, reveal }
}
