// The switchboard: earlier calls on the left, a person's approval in the middle, the customers on the right.
// Pull a memory's cord out and the bank forgets it. Every result here comes from policy.ts or the API.
import { useEffect, useRef, useState } from 'react'
import { useCanvas } from './canvas'
import { chord, note } from './look/sound'
import { mood, ripple } from './look/loop'
import { clamp, CREAM, HOT, JADE, rgba, still, SUN, t } from './look/util'
import { FalseAlarmNote, Quote, Source, Switch } from './parts'
import type { Item, Story } from './story'
import Loud from './Loud'

export interface Change {
  id: number
  what: string
  results: { name: string; before: string; after: string }[]
}

interface Props {
  story: Story
  busy: boolean
  changes: Change[]
  onApprove: () => void
  onWithdraw: () => void
  onToggle: (id: string, on: boolean, name: string) => void // on: the state wanted
}

interface Cord {
  x: number
  y: number
  vx: number
  vy: number
}

const HOLD = 1.1 // seconds

export default function Decide({ story, busy, changes, onApprove, onWithdraw, onToggle }: Props) {
  const { open, core, lesson } = story
  const board = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const sockets = useRef<Record<string, HTMLElement | null>>({})
  const ends = useRef<Record<string, HTMLElement | null>>({})
  const cords = useRef<Record<string, Cord>>({})
  const drag = useRef<string | null>(null)
  const hold = useRef({ on: false, v: 0 })
  const [ringed, setRinged] = useState(0) // how far the hold has come, for the button's own ring

  const memories: Item[] = core
  const flagged = open.filter((c) => c.flagged)
  const inUse = flagged.length > 0
  const waiting = lesson.canApprove !== null
  const usable = memories.filter((m) => !m.off).length

  const switchOf = (m: Item) => () => !busy && m.switchable && onToggle(m.id, m.off, `the call of ${m.heading}`)

  const canvas = useCanvas(({ g, W, mx, my, dt }) => {
    const box = board.current!.getBoundingClientRect(),
      k = knob.current!.getBoundingClientRect(),
      kx = k.left - box.left + k.width / 2,
      ky = k.top - box.top + k.height / 2,
      R = k.width / 2,
      wide = W > 860
    if (box.top < innerHeight * 0.6 && box.bottom > innerHeight * 0.3) {
      mood.heat = inUse ? 0.9 : Math.max(0.12, hold.current.v * 0.7)
      mood.spots = [0.2, 0.5, 0.8, 0.5]
    }
    if (hold.current.on) {
      hold.current.v = Math.min(1, hold.current.v + dt / HOLD)
      if (hold.current.v >= 1) approve()
    } else hold.current.v *= Math.exp(-dt * 6)
    if (Math.abs(hold.current.v - ringed) > 0.02 || (hold.current.v < 0.01 && ringed)) setRinged(hold.current.v < 0.01 ? 0 : hold.current.v)

    const rope = (ax: number, ay: number, bx: number, by: number, sag: number, colour: number[], alpha: number, width: number, pulse: boolean, loose = false) => {
      const cx = (ax + bx) / 2,
        cy = (ay + by) / 2 + sag + (still ? 0 : Math.sin(t * 1.1 + ay) * 4)
      g.beginPath()
      g.moveTo(ax, ay)
      // On a phone the parts are stacked, so the cords run down the edges, clear of the words.
      const edge = ax > W / 2 ? W - 5 : 7
      if (wide) g.bezierCurveTo(ax + (cx - ax) * 0.9, ay + sag, bx - (bx - cx) * 0.9, by + sag, bx, by)
      else if (loose) g.quadraticCurveTo(cx, cy, bx, by)
      else g.bezierCurveTo(edge, ay + (by - ay) * 0.12, edge, ay + (by - ay) * 0.75, bx, by)
      if (pulse) {
        g.strokeStyle = rgba(colour, 0.18)
        g.lineWidth = width + 9
        g.stroke()
      }
      g.lineCap = 'round'
      g.strokeStyle = rgba(colour, alpha)
      g.lineWidth = width
      g.stroke()
      if (pulse && !still) {
        g.setLineDash([16, 190])
        g.lineDashOffset = -t * 260
        g.strokeStyle = rgba(CREAM, 0.95)
        g.stroke()
        g.setLineDash([])
      }
    }

    // from each earlier call to the approval
    memories.forEach((m, i) => {
      const s = sockets.current[m.id]?.getBoundingClientRect()
      if (!s) return
      const sx = s.left - box.left + s.width / 2,
        sy = s.top - box.top + s.height / 2,
        c = (cords.current[m.id] ??= { x: sx, y: sy, vx: 0, vy: 0 }),
        held = drag.current === m.id,
        tx = held ? mx : m.off ? (wide ? kx - R - 46 - i * 24 : kx + (i ? 1 : -1) * (R + 40)) : sx,
        ty = held ? my : m.off ? ky + (wide ? R * 0.72 + i * 14 : 10) : sy
      if (still || (!m.off && !held && Math.hypot(sx - c.x, sy - c.y) < 3)) Object.assign(c, { x: tx, y: ty, vx: 0, vy: 0 })
      else if (mx > -1e3 || !held) {
        c.vx += ((tx - c.x) * 90 - c.vx * (m.off ? 4 : 13)) * dt
        c.vy += ((ty - c.y) * 90 - c.vy * (m.off ? 4 : 13)) * dt
        c.x += c.vx * dt
        c.y += c.vy * dt
      }
      const on = !m.off && !held
      rope(c.x, c.y, wide ? kx - R : kx + R * 0.8, wide ? ky : ky - R * 0.6, on ? 26 : 90, on ? HOT : CREAM, on ? 1 : 0.7, on ? 5 : 4, on && !lesson.off, !on)
      // the socket, and the plug at the end of the cord
      g.beginPath()
      g.arc(sx, sy, 13, 0, 7)
      g.fillStyle = '#04110f'
      g.fill()
      g.strokeStyle = rgba(CREAM, 0.9)
      g.lineWidth = 2.4
      g.stroke()
      g.beginPath()
      g.arc(c.x, c.y, 8, 0, 7)
      g.fillStyle = rgba(on ? HOT : SUN, 1)
      g.fill()
    })

    // from the approval to each customer
    open.forEach((c) => {
      const e = ends.current[c.id]?.getBoundingClientRect()
      if (!e) return
      const ex = e.left - box.left + e.width / 2,
        ey = e.top - box.top + e.height / 2
      rope(wide ? kx + R : kx - R * 0.8, wide ? ky : ky + R * 0.6, ex, ey, 20, c.flagged ? HOT : JADE, c.flagged ? 1 : 0.4, c.flagged ? 5 : 2.4, c.flagged)
      g.beginPath()
      g.arc(ex, ey, c.flagged ? 10 : 7, 0, 7)
      g.fillStyle = rgba(c.flagged ? HOT : JADE, 1)
      g.fill()
    })

    // the approval's own ring
    g.beginPath()
    g.arc(kx, ky, R + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (waiting ? hold.current.v : 1))
    g.strokeStyle = rgba(waiting ? SUN : inUse ? HOT : CREAM, 1)
    g.lineWidth = 6
    g.stroke()
  })

  function approve() {
    hold.current = { on: false, v: 0 }
    setRinged(0)
    if (!lesson.canApprove || busy) return
    const r = knob.current!.getBoundingClientRect()
    ripple(r.left + r.width / 2, r.top + r.height / 2)
    chord([2, 5, 7, 10], 0.11)
    onApprove()
  }

  const near = (e: React.PointerEvent) => {
    const box = board.current!.getBoundingClientRect(),
      x = e.clientX - box.left,
      y = e.clientY - box.top
    return memories.find((m) => m.switchable && cords.current[m.id] && Math.hypot(cords.current[m.id].x - x, cords.current[m.id].y - y) < 30)
  }
  useEffect(() => {
    if (!inUse) return
    chord([0, 3, 5], 0.09)
  }, [inUse])
  useEffect(() => () => void (mood.heat = 0), [])

  return (
    <section id="decide" className="part">
      <div className="w">
        <Loud as="h2" text={story.landed ? story.landed.join(' ') : story.headlines[3]} />
        <p className="lead">{lesson.text}</p>
      </div>
      <div
        ref={board}
        className="w board"
        onPointerDown={(e) => {
          if (e.pointerType === 'touch' || busy || (e.target as Element).closest('button')) return
          const m = near(e)
          if (!m) return
          drag.current = m.id
          e.currentTarget.setPointerCapture(e.pointerId)
          note(6, 0.06)
        }}
        onPointerUp={(e) => {
          const m = memories.find((x) => x.id === drag.current)
          drag.current = null
          if (!m) return
          const s = sockets.current[m.id]!.getBoundingClientRect(),
            far = Math.hypot(e.clientX - s.left - s.width / 2, e.clientY - s.top - s.height / 2) > 70
          note(far ? 2 : 9)
          if (far !== m.off) switchOf(m)()
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        <canvas ref={canvas} aria-hidden />
        <div className="side">
          <h3>What the bank remembers</h3>
          {memories.map((m) => (
            <div key={m.id} className={`card ${m.off ? 'off' : ''}`}>
              <div>
                <strong>{m.heading}</strong>
                <Quote words={m.quote} lang={m.lang} />
                <span className="verdict">{m.verdict}</span>
              </div>
              {m.switchable && <Switch name={m.name} on={!m.off} busy={busy} onToggle={switchOf(m)} />}
              <i ref={(el) => void (sockets.current[m.id] = el)} className="socket" />
            </div>
          ))}
          <p className="small">{lesson.support}{usable > 0 && ' Pull a cord out to make the bank forget.'}</p>
        </div>
        <div className="middle">
          <div ref={knob} className={`knob ${waiting ? 'waiting' : ''} ${inUse ? 'used' : ''}`}>
            {waiting ? (
              <Hold
                enabled={!!lesson.canApprove && !busy}
                progress={ringed}
                onHold={(on) => {
                  hold.current.on = on
                  if (on) note(4, 0.08, 1.4)
                }}
                onApprove={approve}
              />
            ) : (
              <span>{lesson.off ? 'Lesson switched off' : lesson.needsApproval ? 'Not approved' : 'Approved'}</span>
            )}
          </div>
          {lesson.status && <p className="small">{lesson.status}</p>}
          {!inUse && lesson.idle && <p className="small">{lesson.idle}</p>}
          {lesson.canWithdraw && (
            <button type="button" className="link" onClick={onWithdraw} disabled={busy}>
              Take the approval away and decide yourself
            </button>
          )}
          {lesson.switchable && !waiting && (
            <div className="keep">
              Use this lesson
              <Switch name="the lesson" on={!lesson.off} busy={busy} onToggle={() => onToggle(lesson.id, lesson.off, 'the lesson')} />
            </div>
          )}
        </div>
        <div className="side customers">
          <h3>On the line now</h3>
          {open.map((c) => (
            <div key={c.id} className={`card ${c.flagged ? 'flagged' : ''}`}>
              <i ref={(el) => void (ends.current[c.id] = el)} className="socket" />
              <div>
                <strong>{c.name}</strong>
                <p key={c.result} className="result-text">{c.result}</p>
                {c.note && <span className="verdict">{c.note.text}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="w outcome" aria-live="polite">
        {lesson.ask ? (
          <>
            <p>
              Ask {lesson.ask.to}: <q>{lesson.ask.question}</q>
            </p>
            <p className="small">The system only recommends. It never blocks anyone.</p>
          </>
        ) : (
          !story.needPerson?.length && <p className="calm">Nobody is asked anything more. The bank just keeps watching.</p>
        )}
        {story.needPerson?.map((c) => (
          <div key={c.name} className="person">
            <p>A person must look at {c.name}’s case.</p>
            <p className="small">Why: {c.reason}</p>
          </div>
        ))}
      </div>
      {story.falseAlarm && (
        <div className="w">
          <FalseAlarmNote of={story.falseAlarm} />
        </div>
      )}
      {changes.length > 0 && (
        <div className="w log">
          <h3>What you changed</h3>
          <ol>
            {changes.map((c) => (
              <li key={c.id}>
                <strong>{c.what}</strong>
                {c.results.map((r) => (
                  <span key={r.name} className={r.before === r.after ? '' : 'moved'}>
                    {r.name}: {r.before === r.after ? `still ${r.after.toLowerCase()}` : `${r.before.toLowerCase()}, now ${r.after.toLowerCase()}`}
                  </span>
                ))}
              </li>
            ))}
          </ol>
        </div>
      )}
      <Source>
        {story.notes[3]} {story.notes[4]}
      </Source>
    </section>
  )
}

/** Press and hold, so an approval is never a slip of the mouse. The keyboard approves with Enter. */
function Hold({ enabled, progress, onHold, onApprove }: { enabled: boolean; progress: number; onHold: (on: boolean) => void; onApprove: () => void }) {
  return (
    <button
      type="button"
      disabled={!enabled}
      style={{ '--p': clamp(progress, 0, 1) } as React.CSSProperties}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        onHold(true)
      }}
      onPointerUp={() => onHold(false)}
      onPointerCancel={() => onHold(false)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => e.detail === 0 && onApprove()}
    >
      <small>{enabled ? 'Hold to' : 'Two calls are needed to'}</small>
      <b>Approve lesson</b>
    </button>
  )
}
