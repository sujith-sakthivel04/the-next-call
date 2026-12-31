import { bent } from '../look/whip'
import { note } from './sound.js'
import { $, CREAM, rgba, still, t } from './util.js'

/* a canvas that only works while it is on screen */
export const scenes = []
export function stage(id, draw) {
  const s = $(id),
    c = s.querySelector('canvas'),
    g = c.getContext('2d'),
    o = { s, c, g, W: 0, H: 0, mx: -1e4, my: -1e4, vx: 0 }
  let on = false
  new ResizeObserver(() => {
    const d = Math.min(devicePixelRatio || 1, 1.75)
    o.W = s.clientWidth
    o.H = s.clientHeight
    c.width = o.W * d
    c.height = o.H * d
    g.setTransform(d, 0, 0, d, 0, 0)
  }).observe(s)
  new IntersectionObserver(
    (e) => {
      on = e[e.length - 1].isIntersecting
      if (on && !o.seen) {
        o.seen = true
      }
    },
    { rootMargin: '160px 0px' },
  ).observe(s)
  s.addEventListener('pointermove', (e) => {
    const r = s.getBoundingClientRect(),
      a = e.clientX - r.left
    o.vx = o.mx > -1e3 ? a - o.mx : 0
    o.mx = a
    o.my = e.clientY - r.top
    o.moved = true
  })
  s.addEventListener('pointerleave', () => {
    o.mx = -1e4
  })
  scenes.push((dt) => {
    if (on && o.W) {
      g.clearRect(0, 0, o.W, o.H)
      draw(o, dt)
    }
  })
  return o
}

/* each scene has its own floor. It hangs from a wire, and the silk only shows through the seam above it */
export function seam(o, dt, fill) {
  const { g, W, H } = o
  o.pa = (o.pa || 0) * Math.exp(-dt * 2.6)
  if (!still && o.moved && o.my < 60 && Math.abs(o.my - 22) < 26 && o.pa < 2) {
    o.pa = 16
    o.px = o.mx
    note(8, 0.05)
  }
  g.beginPath()
  g.moveTo(0, H)
  for (let q = 0; q <= W + 16; q += 16)
    g.lineTo(
      q,
      20 +
        (still ? 0 : Math.sin(q * 0.006 + t) * 5) +
        Math.sin((Math.PI * q) / W) * Math.sin(q * 0.011) * Math.cos(t * 26) * o.pa +
        bent(q, W),
    )
  g.lineTo(W + 16, H)
  g.closePath()
  g.fillStyle = fill
  g.fill()
  return () => {
    g.strokeStyle = rgba(CREAM, 0.9)
    g.lineWidth = 2
    g.beginPath()
    for (let q = 0; q <= W + 16; q += 16) {
      const y =
        20 +
        (still ? 0 : Math.sin(q * 0.006 + t) * 5) +
        Math.sin((Math.PI * q) / W) * Math.sin(q * 0.011) * Math.cos(t * 26) * o.pa +
        bent(q, W)
      q ? g.lineTo(q, y) : g.moveTo(q, y)
    }
    g.stroke()
  }
}
