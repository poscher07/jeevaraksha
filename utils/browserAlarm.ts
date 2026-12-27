export function startBrowserAlarmTone(): (() => void) | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null

  const context = new window.AudioContext()
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  let stopped = false

  oscillator.type = 'square'
  oscillator.frequency.value = 880
  gain.gain.value = 0.12
  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start()

  context.resume().catch((error: unknown) => {
    console.error('Unable to start the browser emergency alarm tone:', error)
  })

  return () => {
    if (stopped) return
    stopped = true
    oscillator.stop()
    context.close().catch((error: unknown) => {
      console.error('Unable to close the browser emergency alarm tone:', error)
    })
  }
}
