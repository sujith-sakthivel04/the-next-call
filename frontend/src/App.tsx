import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { liveStory, type Source } from './api'
import Decisions from './Decisions'
import Evidence from './Evidence'
import { useLive, useMedia } from './hooks'
import LiveEvidence from './LiveEvidence'
import LiveStatus from './LiveStatus'
import Notes from './Notes'
import Questions from './Questions'
import Scene from './Scene'
import { steps } from './stage'
import { initial, reducer } from './state'
import { sampleStory } from './story'
import TopBar, { type Page } from './TopBar'

// Pinning needs room, and is motion in itself. Smaller windows stack the steps.
const PINNED = '(min-width: 80rem) and (min-height: 40rem) and (prefers-reduced-motion: no-preference)'

export default function App({ start = 'sample' }: { start?: Source }) {
  const [state, dispatch] = useReducer(reducer, initial)
  const [pick, setPick] = useState<string | null>(null)
  const [step, setStep] = useState(1)
  const [replay, setReplay] = useState(0)
  const [source, setSource] = useState<Source>(start)
  const [chosen, setChosen] = useState<string | null>(null)
  const [page, setPage] = useState<Page>('steps')
  const after = useRef<number | null>(null) // the step asked for while another page was open
  const live = useLive(source)
  const pinned = useMedia(PINNED)
  const track = useRef<HTMLDivElement>(null)

  /** How far the page must scroll for each step of the pinned stage. */
  const stepHeight = () => track.current!.offsetHeight / steps.length

  // The one place the two sources meet: exactly one of them is on screen.
  const story = source === 'sample' ? sampleStory(state) : live.live ? liveStory(live.live, chosen) : null
  const ready = !!story

  useEffect(() => {
    const follow = () => {
      if (pinned && !track.current) return
      const header = document.querySelector('header')!.offsetHeight
      if (pinned) {
        const passed = header - track.current!.getBoundingClientRect().top
        setStep(Math.min(steps.length, Math.max(1, Math.round(passed / stepHeight()) + 1)))
      } else {
        // Stacked: the step whose section has reached the upper part of the screen.
        const reached = [...document.querySelectorAll('section[id^="step-"]')].filter(
          (s) => s.getBoundingClientRect().top < header + innerHeight / 3,
        )
        setStep(Math.max(1, reached.length))
      }
    }
    follow()
    addEventListener('scroll', follow, { passive: true })
    addEventListener('resize', follow)
    return () => {
      removeEventListener('scroll', follow)
      removeEventListener('resize', follow)
    }
  }, [pinned, ready, page])

  // The steps are back on the page: go to the one that was asked for.
  useLayoutEffect(() => {
    if (page !== 'steps' || after.current === null) return
    const n = after.current
    after.current = null
    goTo(n)
  }, [page])

  function goTo(n: number) {
    if (page !== 'steps') {
      after.current = n
      return setPage('steps')
    }
    setStep(n)
    if (!story) return
    // Choosing step 3, even when already there, plays it again.
    if (n === 3) setReplay((r) => r + 1)
    if (!pinned) return document.getElementById(`step-${n}`)!.scrollIntoView()
    const header = document.querySelector('header')!.offsetHeight
    const top = track.current!.getBoundingClientRect().top + scrollY - header
    // Jump, so the lines travel straight from this step to the one chosen.
    scrollTo({ top: top + (n - 1) * stepHeight(), behavior: 'instant' })
  }

  function onToggle(id: string, on: boolean) {
    // `on` is the state wanted: true turns a switched-off memory back on.
    if (source === 'sample') dispatch({ type: 'toggle', id })
    else live.toggle(id, on)
  }

  function onPick(name: string) {
    setPick(name)
    const picked = story?.open.find((c) => c.name === name)
    if (picked) setChosen(picked.id)
  }

  function onSource(next: Source) {
    setSource(next)
    setPick(null)
    setChosen(null)
    setPage('steps')
    setStep(1)
    scrollTo({ top: 0, behavior: 'instant' })
  }

  const scene = (n: number) => (
    <Scene
      key={source}
      step={n}
      story={story!}
      source={source}
      onToggle={onToggle}
      onApprove={() => (source === 'sample' ? dispatch({ type: 'approve' }) : live.demo('approve'))}
      onWithdraw={() => live.demo('withdraw')}
      busy={live.busy}
      pick={pick}
      onPick={onPick}
      onChoose={(id) => {
        setChosen(id)
        setReplay((r) => r + 1)
      }}
      onStep={goTo}
      animate={pinned}
      replay={replay}
    />
  )

  return (
    <>
      <TopBar
        step={step}
        onStep={goTo}
        source={source}
        onSource={onSource}
        page={page}
        onPage={(next) => {
          setPage(next)
          scrollTo({ top: 0, behavior: 'instant' })
        }}
        reset={source === 'sample' ? 'Reset' : live.live?.demo?.changed ? 'Start again' : null}
        onReset={() => {
          if (source === 'sample') dispatch({ type: 'reset' })
          else live.demo('restart')
          setPick(null)
          goTo(1)
        }}
      />
      <main>
        {!story ? (
          <LiveStatus error={live.error} onRetry={live.retry} />
        ) : page === 'questions' && live.live ? (
          <Questions live={live.live} />
        ) : page === 'decisions' && live.live ? (
          <Decisions live={live.live} />
        ) : (
          <>
            {source === 'live' && live.error && (
              <p role="alert" className="page py-2 font-semibold text-changed">
                The change could not be confirmed. {live.error} Shown below: the last answers received.{' '}
                <button type="button" onClick={live.retry} className="underline underline-offset-4">Load again</button>
              </p>
            )}
            {pinned ? (
              <div ref={track} style={{ height: `calc(${steps.length} * (100svh - 3.5rem))` }}>
                <div className="sticky top-14 h-[calc(100svh-3.5rem)]">
                  <div className="page flex h-full flex-col pt-[min(3vh,2rem)] pb-2">
                    <div className="min-h-0 flex-1">{scene(step)}</div>
                    <div className="mt-2">
                      <Notes text={story.notes[step - 1]} />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              steps.map((s, i) => (
                <section key={s.name} id={`step-${i + 1}`} aria-label={`Step ${i + 1}: ${s.name}`} className="page scroll-mt-24 border-b border-rule py-10">
                  {scene(i + 1)}
                  <div className="mt-8">
                    <Notes text={story.notes[i]} />
                  </div>
                </section>
              ))
            )}
            {source === 'sample' ? (
              <Evidence state={state} dispatch={dispatch} />
            ) : (
              <LiveEvidence live={live.live!} busy={live.busy} onToggle={onToggle} />
            )}
          </>
        )}
      </main>
      <p className="sr-only" aria-live="polite">
        {pinned && story && page === 'steps' ? `Step ${step} of ${steps.length}: ${story.headlines[step - 1]}` : ''}
      </p>
      <p className="sr-only" aria-live="polite">
        {story?.open.map((c) => `${c.name}: ${c.result.toLowerCase()}. `).join('')}
      </p>
    </>
  )
}
