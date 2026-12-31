import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { liveCalls, liveStory, type Source } from './api'
import Agents from './Agents'
import Answer from './Answer'
import Arrive, { type Asked } from './Arrive'
import Compare from './Compare'
import Decide, { type Change } from './Decide'
import Decisions from './Decisions'
import Dial, { type OnGo } from './Dial'
import { lines, markTried } from './dial'
import Drawer, { type Opened } from './Drawer'
import Fool from './Fool'
import Stream from './Stream'
import Header, { pages, type Page } from './Header'
import { useLive } from './hooks'
import LiveStatus from './LiveStatus'
import { mood } from './look/loop'
import { DEEP, EMBER } from './look/silk'
import { turnPage } from './look/turn'
import Impact from './Impact'
import Memory from './Memory'
import Onward from './Onward'
import Phone from './Phone'
import Poison from './Poison'
import Questions from './Questions'
import Remember from './Remember'
import Safe from './Safe'
import { initial, reducer } from './state'
import { sampleCalls, sampleStory, type Call } from './story'
import { tourStops, useTour } from './tour'
import Loud from './Loud'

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
  const [asked, setAsked] = useState<Asked | null>(null) // what was dialled last
  const [left, setLeft] = useState<{ page: Page; y: number }>({ page: 'calls', y: 0 }) // where you were before the dial
  const returning = useRef<number | null>(null)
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
    let on = pageNow()
    const go = () => {
      const to = pageNow(),
        y = returning.current ?? 0
      if (to === 'dial' && on !== 'dial') setLeft({ page: on, y: scrollY })
      returning.current = null
      on = to
      turnPage(() => {
        flushSync(() => {
          setPage(pageNow())
          setOpened(null)
        })
        scrollTo({ top: y, behavior: 'instant' })
      })
    }
    const back = () => setOpened(null)
    // Pages start at their top, and closing a call must not move the page behind it.
    history.scrollRestoration = 'manual'
    const key = (e: KeyboardEvent) => {
      if (!/^[1-4]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest('input,[role=dialog]')) return
      document.getElementById(PARTS[+e.key - 1])?.scrollIntoView({ behavior: 'smooth' })
    }
    addEventListener('hashchange', go)
    addEventListener('popstate', back)
    addEventListener('keydown', key)
    return () => {
      removeEventListener('hashchange', go)
      removeEventListener('popstate', back)
      removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    document.title = page === 'calls' ? 'The Next Call' : `${pages.find(([id]) => id === page)![1]} · The Next Call`
    mood.colours = page === 'questions' ? EMBER : DEEP
    mood.heat = 0
    if (tour.stop && (tour.stop.page ?? 'calls') !== page) tour.quit()
    if (asked && asked.go.page !== page) setAsked(null)
    // a page that was opened has been tried, however you got there
    for (const l of lines) if (page !== 'calls' && l.go.page === page) markTried(l.digit)
  }, [page])
  useEffect(() => {
    if (tour.stop) setFound(!!tour.stop.search || tour.stop.part === 'compare')
  }, [tour.stop?.part, tour.stop?.search])

  const arrived = asked && asked.go.page === page && story && calls && !tour.stop ? asked : null
  const act = tour.stop?.act ?? arrived?.go.act
  // What the calls page does by itself when it was dialled. The other pages get `act`.
  useEffect(() => {
    if (!arrived || page !== 'calls') return
    if (arrived.go.act === 'search') setFound(true)
    if (arrived.go.act === 'whole' && calls!.open[0]) open(calls!.open[0].item.id)
    if (arrived.go.act === 'tour') {
      setAsked(null)
      tour.start()
    }
  }, [arrived?.n])
  const back = {
    name: pages.find(([id]) => id === left.page)![1],
    href: `#${left.page}`,
    go() {
      returning.current = left.y
      location.hash = left.page
    },
  }
  const onGo: OnGo = (line, go) => {
    markTried(line.digit)
    tour.quit()
    const wanted = go.act === 'sample' ? 'sample' : 'live'
    if (source !== wanted) onSource(wanted)
    setAsked({ n: (asked?.n ?? 0) + 1, line, go })
  }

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

  const open = (id: string, e?: { clientX: number; clientY: number }, compared?: string) => {
    // An open call is a step in the browser's history, so Back closes it and stays on the page.
    if (!opened) history.pushState({ call: id }, '')
    // Opened from the keyboard there is no place, so it opens from the middle.
    setOpened({ id, x: e?.clientX || innerWidth / 2, y: e?.clientY || innerHeight / 2, compared })
  }
  const shut = () => {
    setOpened(null)
    if (history.state?.call) history.back()
  }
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
        <Safe key={`${source} ${page}`}>
        {page === 'dial' ? (
          <Dial onGo={onGo} back={back} />
        ) : !story || !calls ? (
          <LiveStatus error={live.error} onRetry={live.retry} />
        ) : page === 'memory' ? (
          <Memory story={story} past={calls.past} live={live.live} onOpen={onOpen} />
        ) : page !== 'calls' ? (
          !live.live ? (
            <section className="part status-page">
              <div className="w">
                <Loud text="Only the recorded run has this." />
                <p className="lead">The sample data is made up, so no agent ever asked or decided anything in it.</p>
                <button type="button" className="btn go" onClick={() => onSource('live')}>
                  Open the recorded live run
                </button>
              </div>
            </section>
          ) : page === 'agents' ? (
            <Agents live={live.live} act={act} />
          ) : page === 'stream' ? (
            <Stream />
          ) : page === 'fool' ? (
            <Fool act={act} />
          ) : page === 'poison' ? (
            <Poison act={act} />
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
          </>
        )}
        </Safe>
        {story && calls && page !== 'dial' && (page === 'calls' || page === 'memory' || live.live) && <Onward page={page} />}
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
      {arrived?.go.hint && <Arrive key={arrived.n} asked={arrived} onGo={onGo} onClose={() => setAsked(null)} />}
      <Phone page={page} away={!!arrived || !!tour.stop || !!opened} onGo={onGo} back={back} />
      {opened && openCall && (
        <Safe key={opened.id}>
          <Drawer opened={{ ...opened, call: openCall }} busy={live.busy} onClose={shut} onToggle={onToggle} />
        </Safe>
      )}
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
