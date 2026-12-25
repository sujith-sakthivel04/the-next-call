import { useEffect, useState, useSyncExternalStore } from 'react'
import { LAST_PHASE, PHASE_MS, type Phase } from './stage'

export function useMedia(query: string) {
  return useSyncExternalStore(
    (change) => {
      const media = matchMedia(query)
      media.addEventListener('change', change)
      return () => media.removeEventListener('change', change)
    },
    () => matchMedia(query).matches,
  )
}

/** Becomes true a moment after `value` does, and false at once. */
export function useAfter(value: boolean, delay: number) {
  const [later, setLater] = useState(value)
  useEffect(() => {
    if (!value) return setLater(false)
    const timer = setTimeout(() => setLater(true), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return value && (delay === 0 || later)
}

/**
 * Plays step 3's passes when the viewer arrives from an earlier step, or asks again
 * (`replay` goes up). Otherwise it shows the end.
 */
export function usePhase(step: number, animate: boolean, replay: number): Phase {
  const [seen, setSeen] = useState({ step, replay, play: false, run: 0 })
  if (seen.step !== step || seen.replay !== replay) {
    const asked = seen.replay !== replay || seen.step < 3
    setSeen({ step, replay, play: step === 3 && asked, run: seen.run + 1 })
  }
  const play = animate && seen.play
  const [reached, setReached] = useState({ run: 0, phase: 0 as Phase })

  useEffect(() => {
    if (!play) return
    const timers = PHASE_MS.map((ms, i) =>
      setTimeout(() => setReached({ run: seen.run, phase: (i + 1) as Phase }), ms),
    )
    return () => timers.forEach(clearTimeout)
  }, [play, seen.run])

  if (step < 3) return 0
  if (!play) return LAST_PHASE
  return reached.run === seen.run ? reached.phase : 0
}
