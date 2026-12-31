import { DAY, fateOf, stream, tally } from '../stream'
import { note } from './sound.js'
import { seam, stage } from './stage.js'
import { $, all, clamp, CREAM, HOT, rgba, still, SUN, t } from './util.js'

/* the live run: sixteen days as sixteen lines. A sweep of time crosses them once, and each call shows how it ended */
const end = Math.max(...stream.events, ...Object.values(stream.result.cases).map((c) => c.money ?? 0)) + 1,
  days = Math.ceil(end / DAY),
  byDay = Array.from({ length: days }, () => []),
  out = all('#sum b i'),
  SWEEP = 7 // seconds
stream.events.forEach((e) => byDay[Math.floor(e / DAY)].push((e % DAY) / DAY))
let now = still ? end : 0,
  caught = 0
stage('run', (o, dt) => {
  const { g, W, H, s } = o,
    top = s.children[1].offsetTop + s.children[1].offsetHeight + 26,
    gap = ($('sum').offsetTop - 22 - top) / days,
    x0 = Math.max(W * 0.034, 18),
    L = W - 2 * x0,
    away = o.mx < -1e3
  o.lx = (o.lx ?? W * 0.5) + ((away ? W * (0.5 + 0.3 * Math.sin(t * 0.4)) : o.mx) - (o.lx ?? W * 0.5)) * 0.1
  o.ly = (o.ly ?? H * 0.5) + ((away ? H * 0.5 : o.my) - (o.ly ?? H * 0.5)) * 0.1
  const lamp = g.createRadialGradient(o.lx, o.ly, 10, o.lx, o.ly, Math.max(W, H) * 0.62)
  lamp.addColorStop(0, '#5a4210')
  lamp.addColorStop(0.4, '#2c2009')
  lamp.addColorStop(1, '#120d04')
  seam(o, dt, lamp)()
  // it starts once the lines are really in view
  if (s.getBoundingClientRect().top < innerHeight * 0.45) now = Math.min(end, now + (dt * end) / SWEEP)
  const n = tally(stream, now)
  if (n.caught > caught) note(5 + (n.caught % 8), 0.05)
  caught = n.caught
  ;[n.caught, n.false].forEach((v, i) => (out[i].textContent = v))
  // the lines part a little around the mouse
  const bend = (y) => (away ? 0 : clamp((y - o.my) / gap, -1, 1) * Math.exp(-(((y - o.my) / (gap * 2.4)) ** 2)) * gap * 0.6)
  byDay.forEach((marks, d) => {
    const y = top + gap * (d + 0.75),
      far = clamp(now / DAY - d, 0, 1),
      at = (q) => y + bend(y) * Math.exp(-(((q - o.mx) / 190) ** 2))
    if (!far) return
    g.beginPath()
    g.moveTo(x0, at(x0))
    let q = x0
    for (const m of marks) {
      if (m > far) break
      const x = x0 + m * L
      for (; q < x - 4; q += 14) g.lineTo(q, at(q))
      g.lineTo(x - 3, at(x))
      g.lineTo(x, at(x) - gap * 0.42)
      g.lineTo(x + 3, at(x))
      q = x + 4
    }
    for (; q < x0 + far * L; q += 14) g.lineTo(q, at(q))
    g.lineTo(x0 + far * L, at(x0 + far * L))
    g.strokeStyle = rgba(CREAM, 0.42)
    g.lineWidth = 1.2
    g.stroke()
  })
  for (const c of stream.calls) {
    if (c.at > now) continue
    const d = Math.floor(c.at / DAY),
      x = x0 + ((c.at % DAY) / DAY) * L,
      y0 = top + gap * (d + 0.75),
      y = y0 + bend(y0) * Math.exp(-(((x - o.mx) / 190) ** 2)),
      fate = fateOf(stream.result.cases[c.id], now),
      r = clamp(gap * 0.27, 4, 8)
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fillStyle = fate === 'caught' ? rgba(HOT, 1) : fate === 'false' ? rgba(SUN, 1) : '#120d04'
    g.fill()
    g.lineWidth = 2
    g.strokeStyle = rgba(fate === 'caught' || fate === 'missed' ? HOT : fate === 'false' ? SUN : CREAM, fate === 'fine' || fate === 'waiting' ? 0.6 : 1)
    g.stroke()
    if (fate === 'missed') {
      g.beginPath()
      g.moveTo(x - r * 0.45, y - r * 0.45)
      g.lineTo(x + r * 0.45, y + r * 0.45)
      g.moveTo(x + r * 0.45, y - r * 0.45)
      g.lineTo(x - r * 0.45, y + r * 0.45)
      g.stroke()
    }
  }
})
