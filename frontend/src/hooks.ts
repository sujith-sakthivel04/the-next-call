import { useEffect, useRef, useState, type RefObject } from 'react'
import { changeDemo, firstSource, loadDecision, openSource, switchMemory, type ApiExplained, type DemoAction, type Live, type Source } from './api'
import { hush, speak } from './look/sound'
import type { Said } from './story'

const idle = { live: null, error: null, busy: false }

/** Plays a chat one message at a time, out loud when the sound is on. */
export function usePlayback(chat: Said[]) {
  const [at, setAt] = useState(-1) // the message being said; -1 before the call is answered
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing || at < 0 || !chat[at]) return
    speak({ lang: chat[at].lang, text: chat[at].text, en: chat[at].english })
    const timer = setTimeout(
      () => (at < chat.length - 1 ? setAt(at + 1) : setPlaying(false)),
      Math.min(6500, Math.max(1600, 900 + chat[at].text.length * 42)),
    )
    return () => clearTimeout(timer)
  }, [playing, at, chat])
  useEffect(() => hush, []) // a closed call does not go on talking
  return {
    at,
    playing,
    ended: chat.length > 0 && at === chat.length - 1 && !playing,
    play() {
      setAt(0)
      setPlaying(true)
    },
    stop() {
      setPlaying(false)
      hush()
    },
    goTo(i: number) {
      setPlaying(false)
      setAt(i)
      speak({ lang: chat[i].lang, text: chat[i].text, en: chat[i].english })
    },
  }
}

/** Calls back once, the first time the element is well on screen. */
export function useSeen(ref: RefObject<HTMLElement | null>, back: () => void) {
  const latest = useRef(back)
  latest.current = back
  useEffect(() => {
    const watch = new IntersectionObserver(
      (e) => {
        if (!e[0].isIntersecting) return
        watch.disconnect()
        latest.current()
      },
      { threshold: 0.45 },
    )
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [ref])
}

/** The recorded live run. It is fetched only while that source is on, and dropped when it is off. */
export function useLive(source: Source) {
  const [state, setState] = useState<{ live: Live | null; error: string | null; busy: boolean }>(idle)
  const [attempt, setAttempt] = useState(0)
  const visit = useRef(0) // goes up whenever the source is read afresh, so an answer from before is dropped

  useEffect(() => {
    let current = true
    visit.current++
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
    const mine = visit.current
    const show = (next: typeof state) => mine === visit.current && setState(next)
    setState({ live: before, error: null, busy: true })
    try {
      show({ ...idle, live: await work(before) })
    } catch (error) {
      // The change may or may not have been saved, so say so and keep what was last received.
      show({ live: before, error: (error as Error).message, busy: false })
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
