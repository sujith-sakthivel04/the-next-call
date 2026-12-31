// The live run as a switchboard: every cord is something an agent put into Meko, or took out of it, as recorded.
import { useEffect, useMemo, useRef, useState } from 'react'
import { API, dateTime, NOT_RECORDED, type Live } from './api'
import { agents, agentStops, held, places, type AgentId, type PlaceId, type Stop } from './agents'
import { Floor, useCanvas } from './canvas'
import { note } from './look/sound'
import { CREAM, HOT, JADE, rgba, still, t } from './look/util'
import { Source } from './parts'
import Loud from './Loud'

const MOVE = 1300 // milliseconds for each thing an agent does

export default function Agents({ live, act }: { live: Live; act?: string }) {
  const stops = useMemo(() => agentStops(live), [live])
  return (
    <section id="agents" className="part page">
      <Floor top colour="#031512" lamp={['#0f5146', '#08302b']} />
      <div className="w">
        <Loud text="Watch the agents work." />
        <p className="lead">
          Four agents, one shared memory. They hand their work to each other through Meko, and this is the live run as they recorded it.
        </p>
      </div>
      {stops.length ? <Board live={live} stops={stops} act={act} /> : <p className="w">What the agents did: {NOT_RECORDED}.</p>}
      <Source>
        Every cord comes from a step that an agent saved during the run. Quiet hours are left out, and steps outside Meko are in the agent’s
        own record. All of it is synthetic data.
      </Source>
    </section>
  )
}

function Board({ live, stops, act }: { live: Live; stops: Stop[]; act?: string }) {
  const review = Math.max(0, stops.findIndex((s) => s.agent === 'review'))
  const [at, setAt] = useState(review) // it opens on the first review, where everything comes together
  const [step, setStep] = useState(99)
  const [playing, setPlaying] = useState(false)
  const stop = stops[Math.min(at, stops.length - 1)]
  const now = Math.min(step, stop.moves.length - 1)
  const move = stop.moves[now]
  const counts = held([...stops.slice(0, at), { ...stop, moves: stop.moves.slice(0, now + 1) }])
  const extra = stops.some((s) => s.agent === 'loader')

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (now < stop.moves.length - 1) return setStep(now + 1)
      if (at >= stops.length - 1) return setPlaying(false)
      setAt(at + 1)
      setStep(0)
      if (!stops[at + 1].quick) note(3 + (at % 8), 0.05)
    }, stop.quick ? MOVE * 0.35 : stop.agent ? MOVE : MOVE * 2.4)
    return () => clearTimeout(timer)
  }, [playing, at, now, stop, stops])

  // The tour starts where the pattern is found, just before the approval.
  useEffect(() => {
    if (act !== 'play') return
    setAt(Math.max(0, stops.findIndex((s) => s.agent === null) - 1))
    setStep(0)
    setPlaying(true)
  }, [act])

  const go = (i: number) => {
    setPlaying(false)
    note(3 + (i % 10))
    setAt(i)
    setStep(99)
  }

  const board = useRef<HTMLDivElement>(null)
  const ends = useRef<Record<string, HTMLElement | null>>({})
  const cords = useMemo(() => {
    const used = new Map<string, [AgentId, PlaceId]>()
    for (const s of stops.slice(0, at)) for (const m of s.moves) if (s.agent && m.place) used.set(`${s.agent} ${m.place}`, [s.agent, m.place])
    return [...used.values()]
  }, [stops, at])
  const canvas = useCanvas(({ g }) => {
    const box = board.current!.getBoundingClientRect()
    const cord = (agent: string, place: string, colour: number[], alpha: number, width: number, flow: -1 | 0 | 1) => {
      const a = ends.current[agent]?.getBoundingClientRect(),
        b = ends.current[place]?.getBoundingClientRect()
      if (!a || !b) return
      const ax = a.right + 12 - box.left,
        ay = a.top + a.height / 2 - box.top,
        bx = b.left - 12 - box.left,
        by = b.top + b.height / 2 - box.top,
        sway = still ? 0 : Math.sin(t * 1.1 + ay) * 5
      g.beginPath()
      g.moveTo(ax, ay)
      g.bezierCurveTo(ax + (bx - ax) * 0.45, ay + sway, bx - (bx - ax) * 0.45, by + sway, bx, by)
      g.lineCap = 'round'
      if (flow) {
        g.strokeStyle = rgba(colour, 0.2)
        g.lineWidth = width + 10
        g.stroke()
      }
      g.strokeStyle = rgba(colour, alpha)
      g.lineWidth = width
      g.stroke()
      if (flow && !still) {
        g.setLineDash([14, 110])
        g.lineDashOffset = -flow * t * 240
        g.strokeStyle = rgba(CREAM, 0.95)
        g.stroke()
        g.setLineDash([])
      }
      for (const [x, y] of [[ax, ay], [bx, by]]) {
        g.beginPath()
        g.arc(x, y, flow ? 7 : 4, 0, 7)
        g.fillStyle = rgba(colour, flow ? 1 : alpha)
        g.fill()
      }
    }
    for (const [a, p] of cords) cord(a, p, CREAM, 0.2, 1.6, 0)
    // While it plays, one thing at a time. Standing still, everything this agent did.
    const lit = playing ? (move ? [move] : []) : stop.moves
    if (stop.agent) for (const m of lit) if (m.place) cord(stop.agent, m.place, m.read ? JADE : HOT, 1, 4, m.read ? -1 : 1)
  })
  const on = (p: PlaceId) => (playing ? move?.place === p : stop.moves.some((m) => m.place === p))

  return (
    <>
      <div className="w chapters" role="group" aria-label="Parts of the run">
        <button
          type="button"
          className="btn go"
          onClick={() => {
            if (playing) return setPlaying(false)
            if (step === 99) {
              setAt(at === review || at === stops.length - 1 ? 0 : at)
              setStep(0)
            }
            setPlaying(true)
          }}
        >
          {playing ? 'Pause' : 'Play the run'}
        </button>
        {stops.map((s, i) => s.chapter && (
          <button key={s.key} type="button" className="btn" aria-pressed={i === at} onClick={() => go(i)}>
            {s.chapter}
          </button>
        ))}
      </div>
      <div className="w doing" aria-live={playing ? 'off' : 'polite'}>
        <h2>
          <span>{stop.who}</span> {stop.title}
        </h2>
        <p>{stop.when}</p>
      </div>
      <div ref={board} className="w exchange">
        <canvas ref={canvas} aria-hidden />
        <div className="team">
          {[...agents, ...(extra ? [{ id: 'loader' as const, name: 'Loader', what: 'Copies in finished calls, once' }] : [])].map((a) => (
            <div key={a.id} ref={(el) => void (ends.current[a.id] = el)} className={`${a.id} ${stop.agent === a.id ? 'on' : ''}`}>
              <strong>{a.name}</strong>
              <span>{a.what}</span>
            </div>
          ))}
        </div>
        <div className="meko">
          <Loud as="h2" text="Meko" />
          {places.map((p) => (
            <div key={p.id} ref={(el) => void (ends.current[p.id] = el)} className={on(p.id) ? 'on' : ''}>
              <b>{p.id === 'playbook' ? '' : counts[p.id]}</b>
              <strong>{p.name}</strong>
              <span>{p.what}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="w scrub">
        <input
          type="range"
          data-cur="Drag"
          min={0}
          max={stops.length - 1}
          value={at}
          aria-label="Go to a step of the run"
          aria-valuetext={`${stop.who} ${stop.title}`}
          onChange={(e) => go(+e.target.value)}
        />
        <p>
          {at + 1} of {stops.length}
        </p>
      </div>
      <div className="w did">
        <ol>
          {stop.moves.map((m, i) => (
            <li key={i} className={`${i > now ? 'later' : ''} ${m.place ? (m.read ? 'read' : 'saved') : ''}`}>
              <strong>{m.text}</strong>
              {m.rows.map((r) => (
                <span key={r}>{r}</span>
              ))}
              {m.id && <code>{m.id}</code>}
            </li>
          ))}
        </ol>
        {stop.failure && <p>Failed: {stop.failure}</p>}
        {stop.steps.length > 0 && (
          <details>
            <summary>The agent’s own record, {stop.steps.length} steps</summary>
            <p className="small">Meko conversation {stop.conversation ?? NOT_RECORDED}</p>
            <ol className="record">
              {stop.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </details>
        )}
      </div>
      <Proof live={live} stops={stops} />
    </>
  )
}

/** Each part of Meko the run used, with something real from it. */
function Proof({ live, stops }: { live: Live; stops: Stop[] }) {
  const n = held(stops)
  const last = <T,>(list: T[]) => list.at(-1)
  const passages = last(stops.flatMap((s) => s.moves).filter((m) => m.place === 'playbook'))?.rows.at(-1)
  const report = live.lessons.find((l) => l.report)
  const rows: [string, string, React.ReactNode][] = [
    ['Memory', `${n.signals + n.finished + n.lessons} memories`, 'Signals, finished calls and lessons, each with where it came from.'],
    ['Datapacks', '4, kept apart', 'Raw signals, finished calls, approved lessons, and the agents’ records never mix.'],
    ['Conversations and traces', `${n.traces} records`, 'One conversation for each agent run, with every step it took.'],
    ['Knowledge base', passages ?? NOT_RECORDED, 'What the last review found in the fraud playbook.'],
    [
      'Artifacts',
      `${n.reports} case ${n.reports === 1 ? 'report' : 'reports'}`,
      report ? (
        <a href={`${API}/lessons/${encodeURIComponent(report.id)}/report`} target="_blank" rel="noreferrer">
          Open {report.report!.filename}
        </a>
      ) : (
        `The report: ${NOT_RECORDED}.`
      ),
    ],
    [
      'Self-learning',
      live.learnings ? `${live.learnings.searches} searches measured` : NOT_RECORDED,
      live.learnings ? `Meko rated ${live.learnings.strong} of them strong, on ${dateTime(live.learnings.read_at)}. The Memory page has the rest.` : 'Meko’s own view of its searches.',
    ],
  ]
  return (
    <div className="w proof">
      <Loud as="h2" text="What it used in Meko" />
      <dl>
        {rows.map(([part, count, text]) => (
          <div key={part}>
            <dt>{part}</dt>
            <dd>
              <strong>{count}</strong>
              <span>{text}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
