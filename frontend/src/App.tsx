import { useEffect, useReducer, useRef, useState } from 'react'
import { daniel, elena, lesson, pastCases } from './data'
import Evidence from './Evidence'
import { useMedia } from './hooks'
import Notes from './Notes'
import { recommend } from './policy'
import Scene from './Scene'
import { steps } from './stage'
import { initial, reducer } from './state'
import TopBar from './TopBar'

// Pinning needs room, and is motion in itself.
const PINNED = '(min-width: 64rem) and (min-height: 37rem) and (prefers-reduced-motion: no-preference)'

export default function App() {
  const [state, dispatch] = useReducer(reducer, initial)
  const [pick, setPick] = useState<string | null>(null)
  const [step, setStep] = useState(1)
  const pinned = useMedia(PINNED)
  const track = useRef<HTMLDivElement>(null)

  /** How far the page must scroll for each step of the pinned stage. */
  const stepHeight = () => track.current!.offsetHeight / steps.length

  useEffect(() => {
    if (!pinned) return
    const follow = () => {
      const header = document.querySelector('header')!.offsetHeight
      const passed = header - track.current!.getBoundingClientRect().top
      setStep(Math.min(steps.length, Math.max(1, Math.round(passed / stepHeight()) + 1)))
    }
    follow()
    addEventListener('scroll', follow, { passive: true })
    addEventListener('resize', follow)
    return () => {
      removeEventListener('scroll', follow)
      removeEventListener('resize', follow)
    }
  }, [pinned])

  function goTo(n: number) {
    setStep(n)
    if (!pinned) return document.getElementById(`step-${n}`)!.scrollIntoView()
    const header = document.querySelector('header')!.offsetHeight
    const top = track.current!.getBoundingClientRect().top + scrollY - header
    // Jump, so the lines travel straight from this step to the one chosen.
    scrollTo({ top: top + (n - 1) * stepHeight(), behavior: 'instant' })
  }

  const scene = (n: number) => (
    <Scene step={n} state={state} dispatch={dispatch} pick={pick} onPick={setPick} onStep={goTo} animate={pinned} />
  )
  const says = (c: typeof elena) =>
    recommend(c, lesson, pastCases, state.off, state.approved) === 'ask_another_question'
      ? `${c.name}: ask another question.`
      : `${c.name}: keep monitoring.`

  return (
    <>
      <TopBar
        step={step}
        onStep={goTo}
        onReset={() => {
          dispatch({ type: 'reset' })
          setPick(null)
          goTo(1)
        }}
      />
      <main>
        {pinned ? (
          <div ref={track} style={{ height: `calc(${steps.length} * (100svh - 3.5rem))` }}>
            <div className="sticky top-14 h-[calc(100svh-3.5rem)]">
              <div className="page grid h-full grid-cols-[minmax(0,1fr)_240px] gap-x-10 py-[min(3vh,2rem)]">
                <div className="min-h-0">{scene(step)}</div>
                <div className="self-end">
                  <Notes step={step} />
                </div>
              </div>
            </div>
          </div>
        ) : (
          steps.map((s, i) => (
            <section key={s.name} id={`step-${i + 1}`} aria-label={`Step ${i + 1}: ${s.name}`} className="page scroll-mt-24 border-b border-rule py-10">
              {scene(i + 1)}
              <div className="mt-8">
                <Notes step={i + 1} />
              </div>
            </section>
          ))
        )}
        <Evidence state={state} dispatch={dispatch} />
      </main>
      <p className="sr-only" aria-live="polite">
        {pinned ? `Step ${step} of ${steps.length}: ${steps[step - 1].headline}` : ''}
      </p>
      <p className="sr-only" aria-live="polite">
        {says(elena)} {says(daniel)}
      </p>
    </>
  )
}
