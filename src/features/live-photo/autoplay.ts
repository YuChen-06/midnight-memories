// Each viewer visit owns one opportunity, even if the user interrupts before import().
export function prepareLiveAutoplay(lifetime: AbortSignal, eligible: () => boolean) {
  const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection
  const controller = new AbortController()
  const { signal } = controller
  let visible = false
  let opened = false
  let play: ((signal: AbortSignal) => void) | undefined
  let frame: number | undefined

  function allowed() {
    return !lifetime.aborted && !document.hidden && !connection?.saveData && eligible()
  }

  function cancel() {
    if (frame !== undefined) cancelAnimationFrame(frame)
    controller.abort()
  }

  function schedule() {
    if (signal.aborted || frame !== undefined || !visible || !opened || !play) return
    const start = play
    frame = requestAnimationFrame(() => {
      if (signal.aborted || !allowed()) return cancel()
      start(signal)
    })
  }

  if (!allowed()) cancel()
  else {
    lifetime.addEventListener('abort', cancel, { signal })
    window.addEventListener('pagehide', cancel, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancel() }, { signal })
    connection?.addEventListener?.('change', () => { if (connection.saveData) cancel() }, { signal })
  }

  return {
    get preparation() { return !signal.aborted && allowed() ? signal : undefined },
    stillVisible() { visible = true; schedule() },
    animationFinished() { opened = true; schedule() },
    playerReady(start: (signal: AbortSignal) => void) { play = start; schedule() },
    cancel,
  }
}
