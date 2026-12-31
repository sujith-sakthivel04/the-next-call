// The border of a button is a string: it swells towards the mouse, and shakes when it is plucked.
// It is drawn on a small canvas over the button, which is there only while the string moves.
import { clamp, still, t } from './util'

const PAD = 18
interface Str {
  b: HTMLElement
  c: HTMLCanvasElement
  g: CanvasRenderingContext2D
  colour: string
  r: number
  at: number // where it was plucked, along the border
  near: number // where the mouse is, along the border
  a: number
  since: number
  pressed: number
  over: boolean
  swell: number
}
const strings = new Map<HTMLElement, Str>()

/** A place on a rounded box, `u` along its border, with the direction that points out of it. */
export function around(u: number, w: number, h: number, r: number): [number, number, number, number] {
  const arc = (Math.PI * r) / 2,
    sides = [w - 2 * r, h - 2 * r, w - 2 * r, h - 2 * r],
    round = 2 * (w + h - 4 * r) + 4 * arc
  let q = ((u % round) + round) % round
  const from = [
      [r, 0],
      [w, r],
      [w - r, h],
      [0, h - r],
    ],
    middle = [
      [w - r, r],
      [w - r, h - r],
      [r, h - r],
      [r, r],
    ]
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      dx = Math.round(Math.cos(a)),
      dy = Math.round(Math.sin(a))
    if (q <= sides[i]) return [from[i][0] + dx * q, from[i][1] + dy * q, dy, -dx]
    q -= sides[i]
    if (q <= arc) {
      const b = a - Math.PI / 2 + q / r
      return [middle[i][0] + Math.cos(b) * r, middle[i][1] + Math.sin(b) * r, Math.cos(b), Math.sin(b)]
    }
    q -= arc
  }
  return [r, 0, 0, -1]
}
export const roundOf = (w: number, h: number, r: number) => 2 * (w + h - 4 * r) + 2 * Math.PI * r

function nearest(x: number, y: number, w: number, h: number, r: number) {
  const all = roundOf(w, h, r)
  let best = 0,
    least = Infinity
  for (let u = 0; u < all; u += 6) {
    const [a, b] = around(u, w, h, r),
      d = (a - x) ** 2 + (b - y) ** 2
    if (d < least) {
      least = d
      best = u
    }
  }
  return best
}

function string(b: HTMLElement) {
  const had = strings.get(b)
  if (had) return had
  const css = getComputedStyle(b),
    c = document.createElement('canvas'),
    d = Math.min(devicePixelRatio || 1, 2)
  c.className = 'string'
  c.setAttribute('aria-hidden', 'true')
  c.width = (b.offsetWidth + 2 * PAD) * d
  c.height = (b.offsetHeight + 2 * PAD) * d
  c.style.width = c.width / d + 'px'
  c.style.height = c.height / d + 'px'
  const g = c.getContext('2d')!
  g.scale(d, d)
  const s: Str = { b, c, g, colour: css.borderTopColor, r: parseFloat(css.borderTopLeftRadius) || 0, at: 0, near: 0, a: 0, since: t, pressed: -9, over: false, swell: 0 }
  strings.set(b, s)
  b.dataset.strung = ''
  document.body.append(c)
  return s
}

const local = (s: Str, x: number, y: number) => {
  const q = s.b.getBoundingClientRect()
  return nearest(x - q.left, y - q.top, q.width, q.height, Math.min(s.r, q.height / 2, q.width / 2))
}

/** x and y: a place in the window. */
export function pluck(b: HTMLElement, x: number, y: number, power: number, press = false) {
  if (still || (b as HTMLButtonElement).disabled) return
  const s = string(b)
  s.at = s.near = local(s, x, y)
  s.a = power
  s.since = t
  if (press) s.pressed = t
}
export function hover(b: HTMLElement, over: boolean, x = 0, y = 0) {
  const s = strings.get(b)
  if (!s) return
  s.over = over
  if (over) s.near = local(s, x, y)
}

export function drawStrings(dt: number) {
  for (const s of strings.values()) {
    const { b, c, g } = s,
      q = b.getBoundingClientRect(),
      age = t - s.since
    s.swell += (+s.over - s.swell) * (1 - Math.exp(-dt * 10))
    if (!b.isConnected || !q.width || q.width > c.width || (!s.over && age > 1.3 && t - s.pressed > 1.3 && s.swell < 0.05)) {
      c.remove()
      delete b.dataset.strung
      strings.delete(b)
      continue
    }
    const w = q.width - 2,
      h = q.height - 2,
      r = clamp(s.r - 1, 0, Math.min(w, h) / 2),
      all = roundOf(w, h, r),
      far = (u: number, v: number) => {
        const d = Math.abs(u - v) % all
        return Math.min(d, all - d)
      },
      a = s.a * Math.exp(-age * 3.4),
      ran = age * 620, // the shake runs both ways round and meets itself
      out = (u: number) => {
        const d = far(u, s.at)
        return (
          a * Math.sin(age * 46 + 1.5) * Math.exp(-((d / 46) ** 2)) +
          a * 0.8 * Math.sin(d * 0.16 - age * 60) * Math.exp(-(((d - Math.min(ran, all / 2)) / 60) ** 2)) +
          s.swell * (3.5 * Math.exp(-((far(u, s.near) / 34) ** 2)) + Math.sin(u * 0.07 + t * 9) * 0.5)
        )
      }
    c.style.transform = `translate(${q.left - PAD}px,${q.top - PAD}px)`
    g.clearRect(0, 0, c.width, c.height)
    const draw = (from: number, to: number) => {
      g.beginPath()
      for (let u = from; u <= to; u += 3) {
        const [x, y, nx, ny] = around(u, w, h, r),
          v = out(u)
        g.lineTo(PAD + 1 + x + nx * v, PAD + 1 + y + ny * v)
      }
    }
    draw(0, all)
    g.closePath()
    g.strokeStyle = s.colour
    g.lineWidth = 2
    g.lineJoin = 'round'
    g.stroke()
    // a press sends a call round the border
    const p = (t - s.pressed) / 0.75
    if (p < 1) {
      g.strokeStyle = '#ffd447'
      g.lineWidth = 4
      g.lineCap = 'round'
      const lead = (p * all) / 2,
        tail = Math.max(0, lead - 70 * (1 - p) - 10)
      draw(s.at + tail, s.at + lead)
      g.stroke()
      draw(s.at - lead, s.at - tail)
      g.stroke()
    }
  }
}
