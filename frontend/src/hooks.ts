import { useEffect, useState, useSyncExternalStore } from 'react'
import { changeDemo, firstSource, loadDecision, openSource, switchMemory, type ApiExplained, type DemoAction, type Live, type Source } from './api'
import { LAST_PHASE, PHASE_MS, type Phase } from './stage'

const idle = { live: null, error: null, busy: false }

export function useMedia(query: string) {
  return useSyncExternalStore(
    (change) => {
      const media = matchMedia(query)
      media.addEventListener('change', change)
      return () => media.removeEventListener('change', change)
    },
    () => matchMedia(query).matches,
    () => false, // no window, as in the tests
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

/** The recorded live run. It is fetched only while that source is on, and dropped when it is off. */
export function useLive(source: Source) {
  const [state, setState] = useState<{ live: Live | null; error: string | null; busy: boolean }>(idle)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    setState(idle)
    openSource(source, fetch).then(
      (live) => current && setState({ ...idle, live }),
      (error: Error) => current && setState({ ...idle, error: error.message }),
    )
    return () => {
      current = false
    }
  }, [source, attempt])

  async function change(work: (before: Live) => Promise<Live>) {
    const before = state.live
    if (!before || state.busy) return
    setState({ live: before, error: null, busy: true })
    try {
      setState({ ...idle, live: await work(before) })
    } catch (error) {
      // The change may or may not have been saved, so say so and keep what was last received.
      setState({ live: before, error: (error as Error).message, busy: false })
    }
  }

  const toggle = (id: string, enabled: boolean) => change((live) => switchMemory(fetch, live, id, enabled))
  const demo = (action: DemoAction) => change((live) => changeDemo(fetch, live, action))
  return { ...state, toggle, demo, retry: () => setAttempt((n) => n + 1) }
}

/** One decision with everything recorded about it, fetched when it is opened. */
export function useDecision(id: number | undefined) {
  const [state, setState] = useState<{ id?: number; found?: ApiExplained; error?: string }>({})
  useEffect(() => {
    if (id === undefined) return
    let current = true
    loadDecision(fetch, id).then(
      (found) => current && setState({ id, found }),
      (error: Error) => current && setState({ id, error: error.message }),
    )
    return () => {
      current = false
    }
  }, [id])
  return state.id === id ? state : {}
}

export const openingSource = () => firstSource(fetch, import.meta.env.PROD)
