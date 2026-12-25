import { useEffect, useState, useSyncExternalStore } from 'react'
import { LAST_PHASE, type Phase } from './stage'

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

/** Plays step 3's passes when the viewer arrives from step 2; otherwise shows the end. */
export function usePhase(step: number, animate: boolean): Phase {
  const [seen, setSeen] = useState({ step, from: step })
  if (seen.step !== step) setSeen({ step, from: seen.step })
  const play = animate && step === 3 && seen.from < 3
  const [phase, setPhase] = useState<Phase>(0)

  useEffect(() => {
    if (!play) return
    setPhase(0)
    const timers = [500, 1300, 2100, 2600].map((ms, i) => setTimeout(() => setPhase((i + 1) as Phase), ms))
    return () => timers.forEach(clearTimeout)
  }, [play, seen])

  if (step < 3) return 0
  return play ? phase : LAST_PHASE
}
