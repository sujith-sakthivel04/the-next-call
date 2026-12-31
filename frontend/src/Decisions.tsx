// How one decision was made, played back from what the agents saved at the time.
import { useEffect, useState, type ReactNode } from 'react'
import { decisionChoices, NOT_RECORDED, walkthrough, type Live, type Walkthrough } from './api'
import { Floor, longest, place, useCanvas, Wave } from './canvas'
import { useDecision } from './hooks'
import { note } from './look/sound'
import { CREAM, rgba, still, SUN, t } from './look/util'
import { FalseAlarmNote, Quote, Source } from './parts'
import Loud from './Loud'

export default function Decisions({ live }: { live: Live }) {
  const choices = decisionChoices(live)
  const [picked, setPicked] = useState<number | null>(null)
  // After a switch or a restart the picked one may be gone; the newest takes its place.
  const chosen = choices.find((c) => c.id === picked) ?? choices[0]
  const { found, error } = useDecision(chosen?.id)
  const shown = found && walkthrough(live, found)
  return (
    <section id="decisions" className="part page night">
      <Floor top colour="#070d15" lamp={['#22384d', '#0f1b2b']} />
      <div className="w">
        <Loud text="Replay a decision." />
        <p className="lead">Every step below was saved by the agents while they worked. Pick a decision and press play.</p>
        {!choices.length && <p>Decisions: {NOT_RECORDED}.</p>}
        <div className="tapes" role="group" aria-label="Decisions">
          {choices.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === chosen.id} onClick={() => (note(7), setPicked(c.id))}>
              <strong>{c.customer}</strong>
              <span>{c.result}</span>
              <small>{c.when}</small>
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="w">This decision could not be opened. {error}</p>}
      {shown ? <Tape key={chosen.id} w={shown} /> : !error && chosen && <p role="status" className="w">Opening the decision…</p>}
      <Source>Scores, reasons and steps are shown as saved during the run. Nothing is worked out again here.</Source>
    </section>
  )
}

const SECONDS = 6 // for each stop, while it plays by itself

function Tape({ w }: { w: Walkthrough }) {
  const parts = stops(w)
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => (at < parts.length - 1 ? (note(3 + at * 2), setAt(at + 1)) : setPlaying(false)), SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [playing, at])
  const go = (i: number) => {
    setPlaying(false)
    note(3 + i * 2)
    setAt(i)
  }
  return (
    <>
      <div className="w player">
        <button
          type="button"
          className="btn go"
          onClick={() => {
            if (!playing && at === parts.length - 1) setAt(0)
            setPlaying(!playing)
          }}
        >
          {playing ? 'Pause' : at === parts.length - 1 ? 'Play again' : 'Play'}
        </button>
        <div className="reel">
          <Reel at={at} count={parts.length} playing={playing} />
          {parts.map(([title], i) => (
            <button key={title} type="button" aria-label={title} style={{ left: `${(i / (parts.length - 1)) * 100}%` }} aria-current={i === at ? 'step' : undefined} onClick={() => go(i)}>
              <span>{title}</span>
            </button>
          ))}
        </div>
      </div>
      <div key={at} className="w stop" aria-live="polite">
        <h2>
          {parts[at][0]}
        </h2>
        <div>{parts[at][1]}</div>
      </div>
      <div className="w">
        <details>
          <summary>{w.steps.length ? `The agent’s own record, ${w.steps.length} steps` : `The agent’s own record: ${NOT_RECORDED}`}</summary>
          {w.failure && <p>Failed: {w.failure}</p>}
          {w.steps.length > 0 && (
            <>
              <p className="small">Meko conversation {w.conversation}</p>
              <ol className="record">
                {w.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </>
          )}
        </details>
      </div>
    </>
  )
}

/** The wire the decision runs along: gold up to where it is now, with a pulse while it plays. */
function Reel({ at, count, playing }: { at: number; count: number; playing: boolean }) {
  const [x] = useState({ v: 0 })
  const ref = useCanvas(({ g, W, H, ease }) => {
    const pad = 12,
      goal = pad + ((W - 2 * pad) * at) / (count - 1)
    x.v = x.v ? x.v + (goal - x.v) * ease(4) : goal
    const y = (q: number) => H / 2 + (still ? 0 : Math.sin(q * 0.01 + t * 1.6) * 3) - Math.exp(-(((q - x.v) / 16) ** 2)) * 16
    for (const [from, to, colour, width] of [
      [0, W, rgba(CREAM, 0.4), 2],
      [0, x.v, '#ffc861', 4],
    ] as const) {
      g.beginPath()
      for (let q = from; q <= to; q += 3) g.lineTo(q, y(q))
      g.strokeStyle = colour
      g.lineWidth = width
      g.stroke()
    }
    if (!playing || still) return
    const q = (t * 320) % W
    g.beginPath()
    g.arc(q, y(q), 5, 0, 7)
    g.fillStyle = rgba(SUN, 1)
    g.fill()
  })
  return <canvas ref={ref} aria-hidden />
}

function stops(w: Walkthrough): [string, ReactNode][] {
  const best = Math.max(0.01, ...w.closest.map((c) => c.score ?? 0))
  return [
    [
      'What the bank knew',
      <>
        <p className="big">
          {w.customer} was asked “{w.question}” {w.passed}
        </p>
        <Quote words={w.item.quote} lang={w.item.lang} />
        <Wave name={w.customer} marks={w.item.marks} at={place(w.item.marks, longest([w.item.marks]))} tone="sun" />
      </>,
    ],
    [
      'What it searched for',
      w.searches.length ? (
        <ul className="searches">
          {w.searches.map((s, i) => (
            <li key={i} style={{ '--i': i } as React.CSSProperties}>
              <h3>In {s.where}, in Meko</h3>
              <p>{s.query}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="big">Nothing. {w.steps.length ? 'No search is recorded for this decision.' : 'Code decided from the bank’s own records.'}</p>
      ),
    ],
    [
      'What came back',
      w.closest.length ? (
        <ul className="closest">
          {w.closest.map((c, i) => (
            <li key={c.id} className={c.counted && w.flagged ? 'counted' : ''} style={{ '--i': i, '--w': `${((c.score ?? 0) / best) * 100}%` } as React.CSSProperties}>
              <h3>
                {c.title} · {c.outcome} <b>{c.score?.toFixed(3) ?? NOT_RECORDED}</b>
              </h3>
              <i aria-hidden />
              <p>
                {c.reason}, {c.order}.{' '}
                <strong>{c.counted === null ? `Whether it counted: ${NOT_RECORDED}.` : c.counted ? 'It counted.' : 'It did not count.'}</strong>
              </p>
              <p className="small">Gemini on the reason: {c.why}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="big">No finished cases were compared.</p>
      ),
    ],
    [
      'What the rule said',
      <>
        <p className={`big verdict-big ${w.flagged ? 'hot' : ''}`}>{w.result}</p>
        <p className="lead">{w.rule}</p>
        <p className="small">Code checks the order of events and applies this rule. No language model decides. Made after: {w.trigger}.</p>
        {w.falseAlarm && <FalseAlarmNote of={w.falseAlarm} />}
      </>,
    ],
    ...(w.ask
      ? ([
          [
            'What to ask next',
            <>
              <p className="big">“{w.ask.question}”</p>
              <p className="small">From {w.ask.source}. The system only recommends.</p>
            </>,
          ],
        ] as [string, ReactNode][])
      : []),
  ]
}
