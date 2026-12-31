// Sixteen days of a bank as sixteen lines. Every bump is an account event, every circle a call to support.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Floor, useCanvas } from './canvas'
import { note } from './look/sound'
import { CREAM, HOT, rgba, still, SUN } from './look/util'
import { Source } from './parts'
import { DAY, duration, fateOf, stream, tally, type Fate, type StreamData } from './stream'
import Loud from './Loud'

const SECONDS = 28 // for the whole stream

export default function Stream({ data = stream }: { data?: StreamData }) {
  const days = Math.ceil(data.events.at(-1)! / DAY),
    end = days * DAY
  const time = useRef(end)
  const [now, setNow] = useState(end)
  const [playing, setPlaying] = useState(false)
  const lines = useMemo(() => {
    const rows: number[][] = Array.from({ length: days }, () => [])
    for (const e of data.events) rows[Math.min(days - 1, Math.floor(e / DAY))].push((e % DAY) / DAY)
    return rows
  }, [data, days])
  const n = tally(data, now)
  const result = data.result
  const cases = result ? Object.values(result.cases) : []
  const takeovers = cases.filter((c) => c.takeover).length,
    innocent = cases.length - takeovers
  const caught = cases.filter((c) => c.caught).length,
    asked = cases.filter((c) => !c.takeover && c.asked !== null).length

  useEffect(() => {
    if (!playing) return
    // Each event gets the same time, so quiet days pass quickly.
    const total = data.events.length
    const from = performance.now() - (data.events.filter((e) => e <= time.current).length / total) * SECONDS * 1000
    let shown = tally(data, time.current)
    const timer = setInterval(() => {
      time.current = data.events[Math.floor(((performance.now() - from) / (SECONDS * 1000)) * total)] ?? end
      const next = tally(data, time.current)
      if (next.caught > shown.caught) note(12)
      else if (next.missed > shown.missed) note(0)
      else if (next.calls > shown.calls) note(6, 0.03)
      shown = next
      setNow(time.current)
      if (time.current >= end) setPlaying(false)
    }, 80)
    return () => clearInterval(timer)
  }, [playing, data, end])

  const canvas = useCanvas(({ g, W, H }) => {
    const left = W < 700 ? 46 : 84,
      wide = W - left - 14,
      gap = H / days,
      at = time.current
    g.font = `600 ${W < 700 ? 13 : 15}px 'Gabarito Variable', sans-serif`
    for (let d = 0; d < days; d++) {
      const y = gap * (d + 0.72),
        done = Math.max(0, Math.min(1, at / DAY - d))
      g.fillStyle = rgba(CREAM, done > 0 ? 0.9 : 0.55)
      g.fillText(W < 700 ? `${d + 1}` : `Day ${d + 1}`, 0, y + 5)
      g.strokeStyle = rgba(CREAM, 0.16)
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(left, y)
      g.lineTo(left + wide, y)
      g.stroke()
      if (!done) continue
      g.strokeStyle = rgba(CREAM, 0.72)
      g.lineWidth = 1.5
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(left, y)
      const w = Math.max(1.6, wide / 420),
        tall = gap * 0.42
      let x = left
      for (const e of lines[d]) {
        if (e > done) break
        const p = left + e * wide
        if (p - w > x) g.lineTo(p - w, y)
        g.lineTo(p, y - tall)
        x = p + w
        g.lineTo(x, y)
      }
      g.lineTo(Math.max(x, left + done * wide), y)
      g.stroke()
      if (done < 1) {
        g.fillStyle = rgba(SUN, 1)
        g.beginPath()
        g.arc(left + done * wide, y, 6, 0, 7)
        g.fill()
      }
    }
    for (const c of data.calls) {
      if (c.at > at) continue
      const x = left + ((c.at % DAY) / DAY) * wide,
        y = gap * (Math.floor(c.at / DAY) + 0.72)
      mark(g, x, y, fateOf(result?.cases[c.id], at), Math.min(10, gap * 0.3))
    }
  })

  const jump = (minute: number) => {
    setPlaying(false)
    time.current = minute
    setNow(minute)
  }

  return (
    <section id="stream" className="part page">
      <Floor top colour="#120d04" lamp={['#6b4a12', '#33260b']} />
      <div className="w">
        <Loud text="2,000 events." />
        <p className="lead">
          {days} days at one bank: {data.events.length.toLocaleString('en')} account events and {data.calls.length} calls to support.{' '}
          {result
            ? `${takeovers} of the callers were being robbed, and every one of them passed the bank’s check.`
            : 'The agents have not worked through this stream yet, so there is no result to show. This is what will reach them.'}
        </p>
        <div className="chapters">
          <button
            type="button"
            className="btn go"
            onClick={() => {
              if (playing) return setPlaying(false)
              if (still) return jump(end)
              if (time.current >= end) jump(0)
              setPlaying(true)
            }}
          >
            {playing ? 'Pause' : `Play the ${days} days`}
          </button>
        </div>
        <dl className="counts" aria-live="off">
          <div>
            <dd>{n.events.toLocaleString('en')}</dd>
            <dt>events</dt>
          </div>
          <div>
            <dd>{n.calls}</dd>
            <dt>calls</dt>
          </div>
          {result && (
            <>
              <div className="hot">
                <dd>{n.caught}</dd>
                <dt>takeovers caught before the money left</dt>
              </div>
              <div>
                <dd>{n.missed}</dd>
                <dt>takeovers missed</dt>
              </div>
              <div>
                <dd>{n.false}</dd>
                <dt>genuine customers asked once more</dt>
              </div>
            </>
          )}
        </dl>
      </div>
      <div className="w days">
        <div style={{ height: `clamp(${days * 26}px, 74vh, ${days * 46}px)` }}>
          <canvas ref={canvas} role="img" aria-label={`${days} lines, one a day, with a bump for each account event and a circle for each call`} />
        </div>
        <div className="scrub">
          <input
            type="range"
            data-cur="Drag"
            min={0}
            max={end}
            step={60}
            value={Math.round(now)}
            aria-label="Go to a time in the stream"
            aria-valuetext={`Day ${Math.min(days, Math.floor(now / DAY) + 1)}`}
            onChange={(e) => jump(+e.target.value)}
          />
          <p>Day {Math.min(days, Math.floor(now / DAY) + 1)}</p>
        </div>
        <ul className="legend">
          {(result ? (['caught', 'missed', 'false', 'fine'] as Fate[]) : (['waiting'] as Fate[])).map((f) => (
            <li key={f}>
              <Mark fate={f} /> {names[f]}
            </li>
          ))}
        </ul>
      </div>
      {result && (
        <div className="w proof">
          <Loud as="h2" text="What shared memory changed" />
          <table className="ways">
            <thead>
              <tr>
                <th scope="col">The bank’s way</th>
                <th scope="col">Takeovers caught</th>
                <th scope="col">Genuine customers asked once more</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">No shared memory</th>
                <td>0 of {takeovers}</td>
                <td>0 of {innocent}</td>
              </tr>
              <tr>
                <th scope="row">Only the order of events</th>
                <td>
                  {result.order_only.caught} of {takeovers}
                </td>
                <td>
                  {result.order_only.innocent_asked} of {innocent}
                </td>
              </tr>
              <tr className="ours">
                <th scope="row">The Next Call</th>
                <td>
                  {caught} of {takeovers}
                </td>
                <td>
                  {asked} of {innocent}
                </td>
              </tr>
            </tbody>
          </table>
          {result.known > 0 && (
            <p className="lead">
              {result.known} takeovers came after the bank had a lesson about that scam, and it caught {result.known_caught === result.known ? 'all' : result.known_caught} of them. The other{' '}
              {takeovers - result.known} came before there was a lesson to use.
            </p>
          )}
          {result.median_early !== null && (
            <p className="lead">Half of the catches came at least {duration(result.median_early)} before the money would have left.</p>
          )}
          <p className="lead">
            Without shared memory the number is 0 by design: every caller passed the check, so nothing would ever make the bank ask again.
          </p>
        </div>
      )}
      <Source>
        {result
          ? `One live run with Meko and Gemini, shown as it came out. A script approved the lessons (${result.lessons.length}) in this run, not a person. The connection to Meko dropped once, early on, and the run continued from the same step. `
          : ''}
        The stream is synthetic, and we wrote it ourselves, so it shows how the app works and is not an independent test.
      </Source>
    </section>
  )
}

const names: Record<Fate, string> = {
  caught: 'Takeover, caught in time',
  missed: 'Takeover, missed',
  false: 'Genuine, asked once more',
  fine: 'Genuine, left alone',
  waiting: 'A call to support',
}

/** Each kind differs in shape as well as colour. */
function mark(g: CanvasRenderingContext2D, x: number, y: number, fate: Fate, r: number) {
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.fillStyle = fate === 'caught' ? rgba(HOT, 1) : '#120d04'
  g.fill()
  g.strokeStyle = rgba(fate === 'caught' ? HOT : fate === 'missed' || fate === 'false' ? SUN : CREAM, fate === 'fine' ? 0.7 : 1)
  g.lineWidth = fate === 'fine' ? 1.5 : 2.5
  g.stroke()
  g.beginPath()
  const s = r * 0.45
  if (fate === 'missed') {
    g.moveTo(x - s, y - s)
    g.lineTo(x + s, y + s)
    g.moveTo(x + s, y - s)
    g.lineTo(x - s, y + s)
    g.stroke()
  } else if (fate === 'false') {
    g.arc(x, y, s * 0.8, 0, 7)
    g.fillStyle = rgba(SUN, 1)
    g.fill()
  }
}

function Mark({ fate }: { fate: Fate }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current!.getContext('2d')!
    g.setTransform(2, 0, 0, 2, 0, 0)
    g.clearRect(0, 0, 26, 26)
    mark(g, 13, 13, fate, 9)
  }, [fate])
  return <canvas ref={ref} width={52} height={52} aria-hidden />
}
