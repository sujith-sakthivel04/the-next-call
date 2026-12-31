// The whole app on a telephone dial. Turn it, press a number or type one, and that line tells you what it is, why it is
// there and how we checked it. Then it takes you there. The numbers lie still and the wheel turns over them, as on a real one.
import { useEffect, useRef, useState } from 'react'
import { Floor, Rope, useCanvas } from './canvas'
import { between, lines, markTried, nextLine, rest, STOP, things, tried, turnOf, type Go, type Line } from './dial'
import { chord, note } from './look/sound'
import { clamp, CREAM, mix, rgba, still, t } from './look/util'
import { Source } from './parts'
import Loud from './Loud'

export type OnGo = (line: Line, go: Go) => void

const RAD = Math.PI / 180
const RING = 0.75 // how far out the holes are, and how big, as parts of the wheel
const HOLE = 0.155
const WHEEL = 0.46 // the wheel, as a part of the canvas
const DARK = [4, 17, 15]
const css = (c: number[]) => `rgb(${c})`

export default function Dial({ onGo, first = null }: { onGo: OnGo; first?: number | null }) {
  const [picked, setPicked] = useState<number | null>(first)
  const [look, setLook] = useState<number | null>(null)
  const [short, setShort] = useState(false) // let go before the stop
  const [ringing, setRinging] = useState(false)
  const [done] = useState(tried)
  const panel = useRef<HTMLDivElement>(null)
  const line = lines.find((l) => l.digit === picked)
  const shown = lines.find((l) => l.digit === look) ?? line

  function connect(digit: number) {
    const i = lines.findIndex((l) => l.digit === digit)
    setPicked(digit)
    setLook(null)
    setShort(false)
    setRinging(true)
    chord([5 + i, 9 + i], 0.07, 0.9, 90)
    const top = panel.current?.getBoundingClientRect().top ?? 0
    if (top > innerHeight * 0.55) panel.current!.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  }
  useEffect(() => {
    if (!ringing) return
    const timer = setTimeout(() => setRinging(false), 1500)
    return () => clearTimeout(timer)
  }, [ringing, picked])

  const wheel = useWheel(connect, () => setShort(true), shown?.colour ?? CREAM)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!/^\d$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return
      wheel.dial(+e.key)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const next = nextLine(picked, done)
  const lit = mix(shown?.colour ?? [120, 140, 130], DARK, 0.62)
  return (
    <section id="dial" className="part page">
      <Floor top colour="#04110f" lamp={[css(lit), css(mix(lit, DARK, 0.6))]} />
      <div className="w exchange-of">
        <div className="phone" style={{ '--line': css(shown?.colour ?? CREAM) } as React.CSSProperties}>
          <div className="plate" role="group" aria-label="Telephone dial">
            {lines.map((l, i) => (
              <button
                key={l.digit}
                type="button"
                data-cur="Turn"
                className={done.includes(l.digit) ? 'tried' : ''}
                aria-label={`${l.digit}: ${l.go.name}${done.includes(l.digit) ? ', tried' : ''}`}
                aria-pressed={l.digit === picked}
                style={
                  {
                    left: `${50 + 100 * WHEEL * RING * Math.cos(rest(i) * RAD)}%`,
                    top: `${50 + 100 * WHEEL * RING * Math.sin(rest(i) * RAD)}%`,
                    width: `${200 * WHEEL * HOLE}%`,
                    '--own': css(l.colour),
                  } as React.CSSProperties
                }
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'mouse') return
                  note(6 + i, 0.04, 0.4)
                  setLook(l.digit)
                }}
                onPointerLeave={() => setLook(null)}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && setLook(l.digit)}
                onBlur={() => setLook(null)}
                {...wheel.hold(i)}
              >
                {l.digit}
              </button>
            ))}
          </div>
          <canvas ref={wheel.ref} aria-hidden />
          <div className="hub" aria-hidden>
            {shown ? (
              <>
                <b key={shown.digit}>{shown.digit}</b>
                <span>{shown.go.name}</span>
              </>
            ) : (
              <span>{short ? 'Turn it all the way to the stop' : 'Turn me, or press a number'}</span>
            )}
          </div>
        </div>
        <div ref={panel} className="told" aria-live="polite">
          {line ? (
            <div key={line.digit}>
              <Loud text={line.go.name} />
              <dl>
                <dt>What it does</dt>
                <dd>{line.what}</dd>
                <dt>Why it is there</dt>
                <dd>{line.why}</dd>
                <dt>How we checked it</dt>
                <dd>{line.check}</dd>
              </dl>
              <div className="buttons">
                <To line={line} go={line.go} onGo={onGo} className="btn go">
                  Use it now
                </To>
                {next && (
                  <button type="button" className="btn" onClick={() => wheel.dial(next.digit)}>
                    Dial {next.digit}
                  </button>
                )}
              </div>
              <p className="straight">Or go straight to</p>
              <ul className="inside">
                {line.more.map((go) => (
                  <li key={go.name}>
                    <To line={line} go={go} onGo={onGo} />
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <Loud text="Dial anything." />
              <p className="lead">
                Ten numbers, and {things} things you can do in this app. Turn the dial with your finger or mouse, press a number, or type it.
                It tells you what is on that line, why it is there and how we checked it. Then you use it.
              </p>
              <div className="buttons">
                <button type="button" className="btn go" onClick={() => wheel.dial((next ?? lines[0]).digit)}>
                  Dial {(next ?? lines[0]).digit} for me
                </button>
                <a className="btn" href="#book" onClick={(e) => (e.preventDefault(), document.getElementById('book')!.scrollIntoView({ behavior: still ? 'auto' : 'smooth' }))}>
                  Read the phone book
                </a>
              </div>
            </>
          )}
          <p className="tally">
            {done.length ? `${done.length} of ${lines.length} numbers tried` : 'No number tried yet'}
          </p>
        </div>
      </div>
      <Rope state={ringing ? 'speaking' : 'quiet'} tone={ringing ? 'sun' : 'cream'} />
      <div id="book" className="w">
        <Loud as="h2" text="The phone book." />
        <p className="lead">Everything on one page. Press a name to go straight there.</p>
        <ol>
          {lines.map((l) => (
            <li key={l.digit} style={{ '--own': css(l.colour) } as React.CSSProperties}>
              <b aria-hidden>{l.digit}</b>
              <div>
                <To line={l} go={l.go} onGo={onGo} className="name" />
                <ul>
                  {l.more.map((go) => (
                    <li key={go.name}>
                      <To line={l} go={go} onGo={onGo} />
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <Source>
        Most of it works on the recorded live run, so nothing here calls Meko or Gemini. All of it is synthetic data. The numbers you have
        tried are kept only in this tab.
      </Source>
    </section>
  )
}

function To({ line, go, onGo, className, children }: { line: Line; go: Go; onGo: OnGo; className?: string; children?: React.ReactNode }) {
  return (
    <a
      className={className}
      href={go.page ? `#${go.page}` : '/'}
      onClick={(e) => {
        markTried(line.digit)
        // opened in another tab, this one stays where it is
        if (go.page && !e.ctrlKey && !e.metaKey && !e.shiftKey) onGo(line, go)
      }}
    >
      {children ?? go.name}
    </a>
  )
}

/** The turning wheel: held and turned by hand, or by itself, and then its spring takes it back. */
function useWheel(connect: (digit: number) => void, letGo: () => void, colour: number[]) {
  const w = useRef({ a: 0, i: -1, mode: 'rest' as 'rest' | 'held' | 'out' | 'back', from: 0, moved: 0, shake: 0, queue: -1, colour, heard: 0 })
  const latest = useRef({ connect, letGo })
  latest.current = { connect, letGo }

  const start = (i: number) => {
    const s = w.current
    if (still) return latest.current.connect(lines[i].digit)
    if (s.mode !== 'rest') return void (s.queue = i)
    Object.assign(s, { i, mode: 'out', heard: 0 })
  }
  const reached = () => {
    const s = w.current
    s.mode = 'back'
    s.shake = 9
    note(2, 0.1, 0.5)
    latest.current.connect(lines[s.i].digit)
  }

  const ref = useCanvas(({ g, W, H, mx, my, dt, ease }) => {
    const s = w.current,
      R = W * WHEEL,
      cx = W / 2,
      cy = H / 2
    if (s.mode === 'out') {
      s.a = Math.min(turnOf(s.i), s.a + dt * 520)
      if (s.a >= turnOf(s.i)) reached()
    } else if (s.mode === 'back') {
      s.a = still ? 0 : Math.max(0, s.a - dt * 400)
      if (!s.a) {
        s.mode = 'rest'
        s.shake = 6
        if (s.queue >= 0) {
          const i = s.queue
          s.queue = -1
          start(i)
        }
      }
    }
    // a click for each hole that passes
    const passed = Math.floor(s.a / 28)
    if (passed !== s.heard) note(s.mode === 'back' ? 11 : 14, 0.05, 0.12)
    s.heard = passed
    s.shake *= Math.exp(-dt * 3.4)
    s.colour = s.colour.map((v, k) => v + (colour[k] - v) * ease(7))
    const c = s.colour.map(Math.round),
      turned = s.a * RAD

    g.beginPath()
    g.arc(cx, cy, R, 0, 7)
    const lx = mx > -1e3 ? mx : cx - R * 0.4,
      ly = my > -1e3 ? my : cy - R * 0.5,
      light = g.createRadialGradient(lx, ly, 0, lx, ly, R * 1.7)
    light.addColorStop(0, css(mix(c, [255, 255, 255], 0.28)))
    light.addColorStop(0.35, css(c))
    light.addColorStop(1, css(mix(c, DARK, 0.42)))
    g.fillStyle = light
    g.fill()
    // the holes show the numbers that lie beneath
    const holes = lines.map((_, i) => [cx + Math.cos(rest(i) * RAD + turned) * R * RING, cy + Math.sin(rest(i) * RAD + turned) * R * RING])
    g.globalCompositeOperation = 'destination-out'
    for (const [x, y] of holes) {
      g.beginPath()
      g.arc(x, y, R * HOLE, 0, 7)
      g.fill()
    }
    g.globalCompositeOperation = 'source-over'
    holes.forEach(([x, y], i) => {
      g.beginPath()
      g.arc(x, y, R * HOLE, 0, 7)
      const held = i === s.i && s.mode !== 'rest'
      g.strokeStyle = held ? css(CREAM) : css(mix(c, DARK, 0.5))
      g.lineWidth = held ? 5 : 2.5
      g.stroke()
    })
    g.beginPath()
    g.arc(cx, cy, R * 0.5, 0, 7)
    g.fillStyle = css(DARK)
    g.fill()
    // its edges are phone lines, and they shake with it
    for (const [r, width, a] of [[1.035, 2.4, 1], [1.065, 1.2, 0.5], [0.5, 2.4, 1]]) {
      g.beginPath()
      for (let d = 0; d <= 360; d += 3) {
        const wave = still ? 0 : Math.sin(d * RAD * 18 + t * 40) * s.shake * 0.5 + Math.sin(d * RAD * 5 + t * 1.3 + r * 9) * 1.4
        g.lineTo(cx + Math.cos(d * RAD + turned) * (R * r + wave), cy + Math.sin(d * RAD + turned) * (R * r + wave))
      }
      g.closePath()
      g.strokeStyle = rgba(CREAM, a)
      g.lineWidth = width
      g.stroke()
    }
    // the finger stop
    const at = (r: number, d: number): [number, number] => [cx + Math.cos(d * RAD) * R * r, cy + Math.sin(d * RAD) * R * r]
    g.lineCap = 'round'
    for (const [width, fill] of [[R * 0.105, css(DARK)], [R * 0.07, css(CREAM)]] as const) {
      g.beginPath()
      g.moveTo(...at(1.055, STOP + 17))
      g.quadraticCurveTo(...at(1.0, STOP + 13), ...at(0.66, STOP + 13))
      g.strokeStyle = fill
      g.lineWidth = width
      g.stroke()
    }
  })

  const angle = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) / RAD
  }
  const free = () => {
    const s = w.current
    if (s.mode !== 'held') return
    s.mode = 'back'
    if (s.moved > 6) latest.current.letGo()
  }
  return {
    ref,
    dial: (digit: number) => start(lines.findIndex((l) => l.digit === digit)),
    hold: (i: number) => ({
      onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
        const s = w.current
        s.moved = 0
        if (e.button || s.mode !== 'rest') return
        e.currentTarget.setPointerCapture(e.pointerId)
        Object.assign(s, { i, mode: 'held', from: angle(e), heard: 0 })
      },
      onPointerMove(e: React.PointerEvent) {
        const s = w.current
        if (s.mode !== 'held') return
        const now = angle(e),
          by = between(s.from, now)
        s.from = now
        s.moved += Math.abs(by)
        s.a = clamp(s.a + by, 0, turnOf(s.i))
        if (s.a >= turnOf(s.i) - 3) reached()
      },
      onPointerUp: free,
      onPointerCancel: free,
      onClick() {
        const s = w.current
        if (s.moved > 6) return void (s.moved = 0) // it was turned by hand
        if (s.mode === 'back' && s.a < 6) Object.assign(s, { mode: 'rest', a: 0 })
        start(i)
      },
    }),
  }
}

/** The way to the dial from every page. */
export const DialButton = () => (
  <nav aria-label="Everything this app can do">
    <a className="to-dial" href="#dial" aria-label="Dial anything: everything this app can do">
      <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden>
        <circle cx="20" cy="20" r="18.5" fill="currentColor" />
        {lines.map((l, i) => (
          <circle key={l.digit} cx={20 + 13.4 * Math.cos(rest(i) * RAD)} cy={20 + 13.4 * Math.sin(rest(i) * RAD)} r="2.7" fill="#04110f" />
        ))}
        <circle cx="20" cy="20" r="6" fill="#04110f" />
      </svg>
      <span aria-hidden>Dial anything</span>
    </a>
  </nav>
)
