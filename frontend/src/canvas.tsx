// Canvases for React: one hook that sizes a canvas to its parent and draws it while it is on screen,
// and the phone lines drawn with it.
import { useEffect, useRef } from 'react'
import { painters } from './look/loop'
import { clamp, CREAM, HOT, JADE, rgba, still, SUN, t, type Colour } from './look/util'
import { bent } from './look/whip'
import type { Mark } from './story'

export interface Pen {
  g: CanvasRenderingContext2D
  W: number
  H: number
  mx: number // the mouse on this canvas; far away while it is elsewhere
  my: number
  dt: number
  ease: (speed: number) => number // how much of the way to go in this frame
}

const mouse = { x: -1e4, y: -1e4 }
if (typeof addEventListener !== 'undefined') {
  const follow = (e: PointerEvent) => Object.assign(mouse, { x: e.clientX, y: e.clientY })
  addEventListener('pointermove', follow, { passive: true })
  addEventListener('pointerdown', follow, { passive: true })
}

export function useCanvas(draw: (pen: Pen) => void) {
  const ref = useRef<HTMLCanvasElement>(null)
  const latest = useRef(draw)
  latest.current = draw
  useEffect(() => {
    const c = ref.current!,
      box = c.parentElement!,
      g = c.getContext('2d')!
    let W = 0,
      H = 0,
      on = false
    const size = new ResizeObserver(() => {
      const d = Math.min(devicePixelRatio || 1, 1.75)
      W = box.clientWidth
      H = box.clientHeight
      c.width = W * d
      c.height = H * d
      g.setTransform(d, 0, 0, d, 0, 0)
    })
    size.observe(box)
    const near = new IntersectionObserver((e) => (on = e[e.length - 1].isIntersecting), { rootMargin: '120px 0px' })
    near.observe(box)
    const paint = (dt: number) => {
      if (!on || !W || !c.isConnected) return // gone from the page, but not tidied up yet
      const r = c.getBoundingClientRect(),
        mx = mouse.x - r.left,
        my = mouse.y - r.top,
        over = mx >= 0 && mx <= W && my >= 0 && my <= H
      g.clearRect(0, 0, W, H)
      latest.current({ g, W, H, mx: over ? mx : -1e4, my: over ? my : -1e4, dt, ease: (k) => (still ? 1 : 1 - Math.exp(-dt * k)) })
    }
    painters.add(paint)
    return () => {
      painters.delete(paint)
      size.disconnect()
      near.disconnect()
    }
  }, [])
  return ref
}

/** The wire each part hangs from: the silk shows above it, the part's own floor starts below it.
 *  At the top of a page there is no wire, because the header has its own. */
export function Floor({ colour, lamp, top = false }: { colour: string; lamp?: [string, string]; top?: boolean }) {
  const pluck = useRef({ a: 0, last: 0 })
  const spot = useRef({ x: 0, y: 0 })
  const ref = useCanvas(({ g, W, H, mx, my, dt, ease }) => {
    const p = pluck.current
    p.a *= Math.exp(-dt * 2.6)
    if (!still && Math.abs(my - 22) < 26 && Math.abs(mx - p.last) > 2 && p.a < 2) p.a = 16
    p.last = mx
    const y = (q: number) =>
      (top ? -60 : 20) + (still ? 0 : Math.sin(q * 0.006 + t) * 5) + Math.sin((Math.PI * q) / W) * Math.sin(q * 0.011) * Math.cos(t * 26) * p.a + bent(q, W)
    g.beginPath()
    g.moveTo(0, H)
    for (let q = 0; q <= W + 16; q += 16) g.lineTo(q, y(q))
    g.lineTo(W + 16, H)
    if (lamp) {
      const s = spot.current,
        away = mx < -1e3
      s.x += ((away ? W * (0.5 + 0.3 * Math.sin(t * 0.4)) : mx) - s.x) * ease(5)
      s.y += ((away ? H * 0.4 : my) - s.y) * ease(5)
      const light = g.createRadialGradient(s.x, s.y, 10, s.x, s.y, Math.max(W, 900) * 0.6)
      light.addColorStop(0, lamp[0])
      light.addColorStop(0.4, lamp[1])
      light.addColorStop(1, colour)
      g.fillStyle = light
    } else g.fillStyle = colour
    g.fill()
    g.beginPath()
    for (let q = 0; q <= W + 16; q += 16) g.lineTo(q, y(q))
    g.strokeStyle = rgba(CREAM, 0.9)
    g.lineWidth = 2
    g.stroke()
  })
  return <canvas ref={ref} className="floor" aria-hidden />
}

/** Each mark as a fraction of a line `span` minutes long. Without times, only the order is shown. */
export function place(marks: Mark[], span: number) {
  const first = marks[0]?.minute
  if (marks.some((m) => m.minute === null) || first == null) {
    return marks.map((_, i) => (marks.length < 2 ? 0 : i / (marks.length - 1)))
  }
  return marks.map((m) => (span === 0 ? 0 : (m.minute! - first) / span))
}

/** The longest time any of these lines has to stand for, in minutes. */
export const longest = (all: Mark[][]) =>
  Math.max(0, ...all.map((m) => (!m.length || m.some((x) => x.minute === null) ? 0 : m.at(-1)!.minute! - m[0].minute!)))

/** How high the line stands at q, for bumps at these places. */
export function bump(q: number, at: number[], width: number, height: number) {
  let v = 0
  for (const x of at) {
    const d = (q - x) / width
    if (d > -3 && d < 3) v = Math.max(v, Math.exp(-d * d))
  }
  return v * height
}

export type Tone = 'cream' | 'hot' | 'sun' | 'jade'
const tones: Record<Tone, Colour> = { cream: CREAM, hot: HOT, sun: SUN, jade: JADE }

interface WaveProps {
  marks: Mark[]
  at: number[] // where each event stands, 0 to 1
  tone?: Tone
  limp?: number // 0 to 1: set aside, so the line goes slack
  labels?: boolean
  name: string
}

/** One call's account events, as bumps on a phone line. Point at a bump to read it. */
export function Wave({ marks, at, tone = 'cream', limp = 0, labels = true, name }: WaveProps) {
  const now = useRef<{ x: number[]; colour: Colour; limp: number }>({ x: [], colour: CREAM, limp: 0 })
  const ref = useCanvas(({ g, W, H, mx, my, ease }) => {
    const s = now.current,
      pad = 14,
      small = W < 520
    s.colour = s.colour.map((v, i) => v + (tones[tone][i] - v) * ease(5))
    s.limp += (limp - s.limp) * ease(4)
    s.x = at.map((v, i) => (s.x[i] ?? v) + (v - (s.x[i] ?? v)) * ease(9))
    const xs = s.x.map((v) => pad + v * (W - 2 * pad)),
      base = H - (labels ? (small ? 40 : 46) : 14),
      high = Math.max(12, base - 12) * (1 - s.limp * 0.55),
      hot = my > -1e3 ? xs.findIndex((x) => Math.abs(x - mx) < 22) : -1,
      line = (q: number) =>
        base -
        bump(q, xs, small ? 8 : 12, high) +
        (still ? 0 : Math.sin(q * 0.008 + t * 1.2 + H) * 2) +
        Math.sin((Math.PI * q) / W) * s.limp * 12
    g.lineJoin = 'round'
    g.beginPath()
    for (let q = 0; q <= W; q += 2) g.lineTo(q, line(q))
    const c = s.colour.map(Math.round),
      a = 1 - s.limp * 0.6
    if (tone !== 'cream') {
      g.strokeStyle = rgba(c, 0.16 * a)
      g.lineWidth = 11
      g.stroke()
    }
    g.strokeStyle = rgba(c, a)
    g.lineWidth = 2.6
    g.stroke()
    if (!labels) return
    g.font = `600 ${small ? 14 : 16}px 'Gabarito Variable',sans-serif`
    const ends: number[] = []
    marks.forEach((m, i) => {
      const lit = i === hot,
        text = lit ? `${m.long}, ${m.when}` : m.short,
        w = g.measureText(text).width,
        left = clamp(xs[i] - w / 2, 0, W - w)
      let row = 0
      if (!lit) {
        while (ends[row] !== undefined && left < ends[row] + 10) row++
        ends[row] = left + w
      }
      if (hot >= 0 && !lit) return
      g.fillStyle = lit ? rgba(SUN, 1) : rgba(CREAM, 0.92 * a)
      g.fillText(text, left, base + 20 + Math.min(row, 1) * 17)
    })
  })
  return (
    <div className="signal">
      <canvas ref={ref} aria-hidden />
      <ul className="sr" aria-label={`Account events, ${name}`}>
        {marks.map((m) => (
          <li key={m.id}>
            {m.long}, {m.when}
          </li>
        ))}
      </ul>
    </div>
  )
}

export type Ringing = 'ringing' | 'speaking' | 'quiet'

/** A customer's phone line: it shakes while it rings, and ripples while someone speaks. */
export function Rope({ state, tone }: { state: Ringing; tone: Tone }) {
  const now = useRef({ a: 0, colour: CREAM })
  const ref = useCanvas(({ g, W, H, mx, my, ease }) => {
    const s = now.current,
      c0 = t % 3.2,
      goal = state === 'speaking' ? 9 : state === 'ringing' && (c0 < 0.45 || (c0 > 0.65 && c0 < 1.1)) ? 15 : 0
    s.a += ((still ? 0 : goal) - s.a) * ease(goal ? 12 : 5)
    s.colour = s.colour.map((v, i) => v + (tones[tone][i] - v) * ease(4))
    const c = s.colour.map(Math.round)
    for (let k = 0; k < 7; k++) {
      g.beginPath()
      for (let q = 0; q <= W + 8; q += 8) {
        const near = Math.exp(-(((q - mx) / 140) ** 2)) * (my > -1e3 ? 1 : 0),
          talk = state === 'speaking' ? Math.sin(q * 0.021 - t * 14 + k * 0.5) * Math.sin(q * 0.0053 + t * 3) : Math.sin(q * 0.045 + t * 34 + k)
        g.lineTo(
          q,
          H / 2 + (k - 3) * (1.6 + near * 4 + (still ? 0 : Math.sin(q * 0.004 + t * 0.8 + k) * 1.6)) + talk * s.a * Math.sin((Math.PI * q) / W) + bent(q, W) * (0.7 + k * 0.12),
        )
      }
      g.strokeStyle = rgba(c, k === 3 ? 1 : 0.4)
      g.lineWidth = k === 3 ? 3.2 : 1.2
      g.stroke()
    }
  })
  return (
    <div className="rope">
      <canvas ref={ref} aria-hidden />
    </div>
  )
}
