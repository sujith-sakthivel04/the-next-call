import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { liveCalls, liveStory, type Source } from './api'
import Agents from './Agents'
import Answer from './Answer'
import Compare from './Compare'
import Decide, { type Change } from './Decide'
import Decisions from './Decisions'
import Drawer, { type Opened } from './Drawer'
import Fool from './Fool'
import Stream from './Stream'
import Header, { pages, type Page } from './Header'
import { useLive } from './hooks'
import LiveStatus from './LiveStatus'
import { mood } from './look/loop'
import { DEEP, EMBER } from './look/silk'
import Impact from './Impact'
import Memory from './Memory'
import Poison from './Poison'
import Questions from './Questions'
import Remember from './Remember'
import { initial, reducer } from './state'
import { sampleCalls, sampleStory, type Call } from './story'
import { tourStops, useTour } from './tour'

const pageNow = (): Page => pages.find(([id]) => `#${id}` === location.hash)?.[0] ?? 'calls'
const PARTS = ['answer', 'remember', 'compare', 'decide']

export default function App({ start = 'sample' }: { start?: Source }) {
  const [state, dispatch] = useReducer(reducer, initial)
  const [source, setSource] = useState<Source>(start)
  const [page, setPage] = useState<Page>(pageNow)
  const [pick, setPick] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [found, setFound] = useState(false)
  const [opened, setOpened] = useState<Omit<Opened, 'call'> & { id: string } | null>(null)
  const live = useLive(source)

  // The one place the two sources meet: exactly one of them is on screen.
  const story = useMemo(
    () => (source === 'sample' ? sampleStory(state) : live.live ? liveStory(live.live, chosen) : null),
    [source, state, live.live, chosen],
  )
  const calls = useMemo(() => (source === 'sample' ? sampleCalls(state) : live.live ? liveCalls(live.live) : null), [source, state, live.live])
  const tour = useTour(story && calls ? tourStops(story, calls.past.length, source === 'live') : [])

  const { changes, begin, forget } = useChanges(story?.open.map((c) => ({ name: c.name, result: c.result })), live.busy, live.error)

  useEffect(() => {
    const go = () => {
      setPage(pageNow())
      scrollTo({ top: 0, behavior: 'instant' })
    }
    const key = (e: KeyboardEvent) => {
      if (!/^[1-4]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest('input,[role=dialog]')) return
      document.getElementById(PARTS[+e.key - 1])?.scrollIntoView({ behavior: 'smooth' })
    }
    addEventListener('hashchange', go)
    addEventListener('keydown', key)
    return () => {
      removeEventListener('hashchange', go)
      removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    mood.colours = page === 'questions' ? EMBER : DEEP
    mood.heat = 0
    if (tour.stop && (tour.stop.page ?? 'calls') !== page) tour.quit()
  }, [page])
  useEffect(() => {
    if (tour.stop) setFound(!!tour.stop.search || tour.stop.part === 'compare')
  }, [tour.stop?.part, tour.stop?.search])

  function onToggle(id: string, on: boolean, name: string) {
    // `on` is the state wanted: true turns a switched-off memory back on.
    begin(on ? `You gave back ${name}` : `You took away ${name}`)
    if (source === 'sample') dispatch({ type: 'toggle', id })
    else live.toggle(id, on)
  }

  function onSource(next: Source) {
    tour.quit()
    setSource(next)
    setPick(null)
    setChosen(null)
    setFound(false)
    forget()
  }

  const open = (id: string, e?: { clientX: number; clientY: number }, compared?: string) =>
    // Opened from the keyboard there is no place, so it opens from the middle.
    setOpened({ id, x: e?.clientX || innerWidth / 2, y: e?.clientY || innerHeight / 2, compared })
  const onOpen = (call: Call, e?: { clientX: number; clientY: number }) => open(call.item.id, e)
  const openCall = opened && [...(calls?.open ?? []), ...(calls?.past ?? [])].find((c) => c.item.id === opened.id)

  return (
    <>
      <Header
        page={page}
        source={source}
        onSource={onSource}
        reset={source === 'sample' ? (changes.length ? 'Reset' : null) : live.live?.demo?.changed ? 'Start again' : null}
        onReset={() => {
          if (source === 'sample') dispatch({ type: 'reset' })
          else live.demo('restart')
          setPick(null)
          forget()
        }}
      />
      <main>
        {!story || !calls ? (
          <LiveStatus error={live.error} onRetry={live.retry} />
        ) : page === 'memory' ? (
          <Memory story={story} past={calls.past} live={live.live} onOpen={onOpen} />
        ) : page !== 'calls' ? (
          !live.live ? (
            <section className="part status-page">
              <div className="w">
                <h1>Only the recorded run has this.</h1>
                <p className="lead">The sample data is made up, so no agent ever asked or decided anything in it.</p>
                <button type="button" className="btn go" onClick={() => onSource('live')}>
                  Open the recorded live run
                </button>
              </div>
            </section>
          ) : page === 'agents' ? (
            <Agents live={live.live} act={tour.stop?.act} />
          ) : page === 'stream' ? (
            <Stream />
          ) : page === 'fool' ? (
            <Fool act={tour.stop?.act} />
          ) : page === 'poison' ? (
            <Poison act={tour.stop?.act} />
          ) : page === 'impact' ? (
            <Impact />
          ) : page === 'questions' ? (
            <Questions live={live.live} />
          ) : (
            <Decisions live={live.live} />
          )
        ) : (
          <>
            <Answer
              key={source}
              story={story}
              calls={calls.open}
              pick={pick}
              onPick={(name) => {
                setPick(name)
                const picked = story.open.find((c) => c.name === name)
                if (picked && story.choices) setChosen(picked.id)
              }}
              onTour={tour.start}
              touring={tour.at === 0}
              long={source === 'live'}
            />
            <Remember story={story} past={calls.past} live={source === 'live'} found={found} onSearch={setFound} onChoose={setChosen} onOpen={onOpen} />
            <Compare
              story={story}
              onChoose={setChosen}
              play={tour.stop?.part === 'compare'}
              onOpen={(id, e) => open(id, e, story.considered.find((c) => c.id === id)?.detail)}
            />
            <Decide
              story={story}
              busy={live.busy}
              changes={changes}
              onApprove={() => {
                begin('You approved the lesson')
                source === 'sample' ? dispatch({ type: 'approve' }) : live.demo('approve')
              }}
              onWithdraw={() => {
                begin('You took the approval away')
                live.demo('withdraw')
              }}
              onToggle={onToggle}
            />
            <nav className="part onward" aria-label="Go on">
              <a href="#agents">
                Watch the agents work <span>Everything they put into Meko, step by step</span>
              </a>
              <a href="#stream">
                2,000 events <span>Sixteen days at one bank, call by call</span>
              </a>
              <a href="#fool">
                Try to fool it <span>Play the scammer, and see what gives you away</span>
              </a>
              <a href="#poison">
                Poison its memory <span>Change what the agents remember, and see if they notice</span>
              </a>
              <a href="#impact">
                What about your bank? <span>Your numbers, and our test’s results</span>
              </a>
              <a href="#memory">
                Open the memory <span>Search every finished call</span>
              </a>
              <a href="#questions">
                See which question is wearing out <span>One rope for each question</span>
              </a>
              <a href="#decisions">
                Replay a decision <span>Step by step, as the agents saved it</span>
              </a>
              <a href="/">
                Back to the front page <span>And the 54 calls of the test</span>
              </a>
            </nav>
          </>
        )}
      </main>
      {source === 'live' && live.live && live.error && (
        <p role="alert" className="alert">
          The change could not be confirmed. {live.error} Shown here: the last answers received.{' '}
          <button type="button" className="link" onClick={live.retry}>
            Load again
          </button>
        </p>
      )}
      {tour.stop && tour.at !== null && (
        <div className="caption" role="status">
          <i key={tour.at} style={{ animationDuration: `${tour.stop.seconds}s` }} aria-hidden />
          <p>{tour.stop.say}</p>
          <button type="button" className="btn" onClick={tour.quit}>
            Stop
          </button>
        </div>
      )}
      {opened && openCall && <Drawer opened={{ ...opened, call: openCall }} busy={live.busy} onClose={() => setOpened(null)} onToggle={onToggle} />}
      <p className="sr" aria-live="polite">
        {story?.open.map((c) => `${c.name}: ${c.result.toLowerCase()}. `).join('')}
      </p>
    </>
  )
}

type Result = { name: string; result: string }

/** What the visitor changed, and what each change did to the recommendations. Kept on this screen only. */
function useChanges(results: Result[] | undefined, busy: boolean, error: string | null) {
  const [changes, setChanges] = useState<Change[]>([])
  const pending = useRef<{ what: string; before: Result[] } | null>(null)
  const [, poke] = useState(0)
  useEffect(() => {
    const p = pending.current
    if (busy || !p || !results) return
    pending.current = null
    if (error) return // it may not have been saved, and the page says so
    setChanges((all) => [
      { id: (all[0]?.id ?? 0) + 1, what: p.what, results: results.map((r, i) => ({ name: r.name, before: p.before[i]?.result ?? r.result, after: r.result })) },
      ...all.slice(0, 5),
    ])
  })
  return {
    changes,
    begin(what: string) {
      if (busy || !results) return
      pending.current = { what, before: results }
      poke((n) => n + 1)
    },
    forget() {
      pending.current = null
      setChanges([])
    },
  }
}
