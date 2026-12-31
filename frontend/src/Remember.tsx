// Every finished call as one line. Move across them to read one, press to open it, or let the bank search them
// for the calls closest to a customer who is on the line now.
import { useEffect, useMemo, useRef, useState } from 'react'
import { bump, Floor, longest, place, useCanvas } from './canvas'
import { note } from './look/sound'
import { CREAM, clamp, HOT, JADE, mix, rgba, still, SUN, t } from './look/util'
import { Choice, Source } from './parts'
import type { Call, Story } from './story'
import Loud from './Loud'

export type Show = 'all' | 'takeover' | 'genuine'

interface Props {
  story: Story
  past: Call[]
  live: boolean
  found: boolean // the search has been run
  onSearch: (on: boolean) => void
  onChoose: (caseId: string) => void
  onOpen: (call: Call, e?: { clientX: number; clientY: number }) => void
}

const SEAT = 0.68 // how far down its share of the field a found call's line hangs, with room for its words

export default function Remember({ story, past, live, found, onSearch, onChoose, onOpen }: Props) {
  const [show, setShow] = useState<Show>('all')
  const [heard, setHeard] = useState(-1)
  const field = useRef<HTMLDivElement>(null)
  const voice = useRef<HTMLDivElement>(null)
  const chosen = story.open.find((c) => c.id === story.chosen)!
  const results = story.considered
  const count = (s: Show) => (s === 'all' ? past.length : past.filter((c) => c.outcome === s).length)
  const read = heard >= 0 ? past[heard] : undefined

  const lines = useMemo(
    () => past.map((c) => ({ y: 0, a: 0.4, bump: 0, pluck: 0, at: place(c.item.marks, longest([c.item.marks])) })),
    [past],
  )
  const eye = useRef({ y: 0, open: 0, h: 60, w: 300 })
  const keyed = useRef(false) // read with the arrow keys, until the mouse moves
  useEffect(() => setHeard(-1), [found, show, past.length])

  const canvas = useCanvas(({ g, W, H, my, ease, dt }) => {
    const n = past.length,
      e = eye.current,
      over = my > -1e3
    if (over) keyed.current = false
    const reading = !found && (over || keyed.current)
    if (reading && over) {
      const i = clamp(Math.floor((my / H) * n), 0, n - 1)
      if (i !== heard && (show === 'all' || past[i].outcome === show)) {
        lines[i].pluck = 10
        note(Math.round((1 - i / n) * 18), 0.05)
        setHeard(i)
      }
    }
    const box = voice.current!
    e.open += ((reading && heard >= 0 ? 1 : 0) - e.open) * ease(8)
    e.h += (box.offsetHeight / 2 + 14 - e.h) * ease(10)
    e.w += (Math.min(W * 0.6, box.offsetWidth / 2 + 90) - e.w) * ease(10)
    const middle = clamp(keyed.current ? ((heard + 0.5) / n) * H : over ? my : e.y, Math.min(e.h, H / 2), Math.max(H - e.h, H / 2))
    e.y += (middle - e.y) * ease(9)
    box.style.transform = `translate(-50%, ${e.y - box.offsetHeight / 2}px)`
    box.style.opacity = String(clamp(e.open * 2 - 1, 0, 1))

    past.forEach((c, i) => {
      const l = lines[i],
        rank = found ? results.findIndex((r) => r.id === c.item.id) : -1,
        hit = rank >= 0,
        fits = show === 'all' || c.outcome === show,
        rest = ((i + 0.5) / n) * H,
        goal = hit ? H * ((rank + SEAT) / results.length) : found ? (W <= 860 || i < n / 2 ? (i / n) * 28 + 2 : H - (1 - i / n) * 28 - 2) : rest
      l.y = l.y ? l.y + (goal - l.y) * ease(hit ? 5 : 4) : rest
      l.a += ((hit ? 1 : found || !fits ? 0.1 : c.item.off ? 0.12 : i === heard && e.open > 0.5 ? 1 : 0.5) - l.a) * ease(6)
      l.bump += ((hit ? Math.min(54, (H / results.length) * 0.42) : n > 20 ? 9 : 30) - l.bump) * ease(5)
      l.pluck *= Math.exp(-dt * 3)
      const colour = c.outcome === 'takeover' ? HOT : hit && c.outcome === 'genuine' ? JADE : CREAM,
        from = hit && W > 760 ? W * 0.4 : 0,
        xs = l.at.map((v) => from + 20 + v * (W - from - 40)),
        side = l.y < e.y ? -1 : 1,
        clear = e.h + Math.min(14, Math.abs(l.y - e.y) * 0.12)
      g.beginPath()
      for (let q = 0; q <= W + 8; q += n > 20 ? 7 : 3) {
        let y = l.y - bump(q, xs, hit ? 12 : 9, l.bump) + (still ? 0 : Math.sin(q * 0.005 + t * 0.7 + i * 0.3) * 1.6)
        y += Math.sin((Math.PI * q) / W) * Math.sin(q * 0.03 + t * 30) * l.pluck
        if (e.open > 0.02) {
          const d = (q - W / 2) / e.w,
            part = e.open * Math.exp(-(d ** 6) * 0.6),
            off = side * (y - e.y)
          if (off < clear * part) y = e.y + side * clear * part
        }
        g.lineTo(q, y)
      }
      if (hit) {
        g.strokeStyle = rgba(colour, 0.16)
        g.lineWidth = 11
        g.stroke()
      }
      g.strokeStyle = rgba(i === heard && e.open > 0.5 ? SUN : mix(CREAM, colour, hit ? 1 : 0.8), l.a)
      g.lineWidth = hit || (i === heard && e.open > 0.5) ? 2.6 : 1.1
      g.stroke()
    })
  })

  return (
    <section id="remember" className="part">
      <Floor colour="#04110f" />
      <div className="w">
        <Loud as="h2" text={story.headlines[1]} />
        <p className="lead">
          {found
            ? live
              ? `The ${results.length} closest calls to ${chosen.name}’s, as Meko returned them. Press one to open it.`
              : `The earlier calls ${chosen.name}’s is compared with. Press one to open it.`
            : `${past.length} finished calls are on record. Move across the lines to read them. Press one to open the whole call.`}
        </p>
      </div>
      <div
        ref={field}
        className={`field ${found ? 'found' : ''}`}
        tabIndex={found ? -1 : 0}
        role="application"
        data-cur={found ? undefined : 'Open'}
        aria-label={`${past.length} finished calls. Press the up and down arrow keys to read them, and Enter to open one.`}
        onClick={(e) => !found && read && onOpen(read, e)}
        onKeyDown={(e) => {
          if (found) return
          if (e.key === 'Enter' && read) {
            e.preventDefault() // or the same press would also press Close in the call that opens
            return onOpen(read)
          }
          const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
          if (!step) return
          e.preventDefault()
          keyed.current = true
          const shown = past.flatMap((c, i) => (show === 'all' || c.outcome === show ? [i] : []))
          const at = shown.indexOf(heard)
          setHeard(shown[clamp(at + step, 0, shown.length - 1)])
          note(8, 0.05)
        }}
      >
        <canvas ref={canvas} aria-hidden />
        <div ref={voice} className="voice" aria-live={keyed.current ? 'polite' : 'off'}>
          {read && (
            <>
              <p className="who">
                {read.item.heading} · {read.item.verdict}
              </p>
              <p className="words" lang={read.item.lang}>“{read.line.text}”</p>
              {read.line.english && <p className="english">{read.line.english}</p>}
            </>
          )}
        </div>
        {found &&
          results.map((r, i) => {
            const call = past.find((c) => c.item.id === r.id)
            return (
              <button
                key={r.id}
                type="button"
                className="result"
                data-cur="Open"
                style={{ top: `${((i + SEAT) / results.length) * 100}%`, animationDelay: `${i * 0.18 + 0.25}s` }}
                onClick={(e) => call && onOpen(call, e)}
              >
                <strong>{r.heading}</strong>
                <span className={r.verdict === 'Takeover' ? 'hot' : r.verdict === 'Genuine' ? 'jade' : ''}>{r.verdict}</span>
                {r.detail && <span>{r.detail}</span>}
              </button>
            )
          })}
        {found && !results.length && <p className="nothing">{story.captions[0]}</p>}
      </div>
      <div className="w bar">
        {!found ? (
          <Choice
            label="Which calls to show"
            value={show}
            onChange={setShow}
            options={[
              ['all', `All ${count('all')}`],
              ['takeover', `Takeovers ${count('takeover')}`],
              ['genuine', `Genuine ${count('genuine')}`],
            ]}
          />
        ) : (
          story.choices && (
            <Choice label="Customer to search for" value={story.chosen} onChange={onChoose} options={story.choices.map((c) => [c.id, `Closest to ${c.name}`])} />
          )
        )}
        <button type="button" className={found ? 'btn' : 'btn go'} onClick={() => onSearch(!found)}>
          {found ? 'Show every call again' : `Find calls like ${chosen.name}’s`}
        </button>
      </div>
      <Source>{story.notes[1]}</Source>
    </section>
  )
}
