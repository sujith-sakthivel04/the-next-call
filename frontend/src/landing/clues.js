import { CLUES } from './replies.js'
import { note } from './sound.js'
import { seam, stage } from './stage.js'
import { $, all, clamp, CREAM, HOT, rgba, rnd, still, SUN, t } from './util.js'

/* two clues: sixty receivers hanging off the hook, the questioned ones drop */
const sw = all('.sw button'),
  out = all('#feet b'),
  B = CLUES.map(([r, o, m, d]) => ({ r, o, m, d, len: 0, a: 0, v: 0, k: 0 })).sort(
    (a, b) => b.r - a.r || rnd() - 0.5,
  )
let on = [1, 0],
  vis = [20, 14]
const hit = (b) => (on[0] && on[1] ? b.d : on[0] ? b.o : on[1] ? b.m : 0)
sw.forEach(
  (b, i) =>
    (b.onclick = () => {
      on[i] = 1 - on[i]
      b.setAttribute('aria-checked', !!on[i])
      note(on[i] ? 9 : 3, 0.1)
      B.forEach((p) => (p.v += (Math.random() - 0.5) * 2.4))
    }),
)
stage('clues', (o, dt) => {
  const { g, W, H } = o,
    top = o.s.children[1].offsetTop + o.s.children[1].offsetHeight + 18,
    bot = $('feet').offsetTop - 26,
    Y = bot - top,
    pad = Math.max(W * 0.034, 18),
    gap = W < 700 ? 14 : W * 0.05,
    step = (W - 2 * pad - gap) / 60,
    sz = clamp(step * 0.36, 2, 8)
  const lx = (o.lx =
      (o.lx ?? W * 0.5) +
      ((o.mx > -1e3 ? o.mx : W * (0.5 + 0.3 * Math.sin(t * 0.4))) - (o.lx ?? W * 0.5)) * 0.1),
    ly = (o.ly = (o.ly ?? H * 0.3) + ((o.mx > -1e3 ? o.my : H * 0.42) - (o.ly ?? H * 0.3)) * 0.1),
    lamp = g.createRadialGradient(lx, ly, 10, lx, ly, Math.max(W, H) * 0.62)
  lamp.addColorStop(0, '#8a2f22')
  lamp.addColorStop(0.35, '#4d1615')
  lamp.addColorStop(1, '#1c070a')
  seam(o, dt, lamp)()
  const want = [1, 0].map((r) => B.filter((b) => b.r === r && hit(b)).length)
  want.forEach((n, i) => {
    vis[i] += (n - vis[i]) * (still ? 1 : 1 - Math.exp(-dt * 7))
    out[i].textContent = Math.round(vis[i])
  })
  B.forEach((b, i) => {
    const x = pad + step * (i + 0.5) + (b.r ? 0 : gap),
      f = hit(b),
      L0 = Y * (f ? 0.86 : 0.34) + ((i * 37) % 11) * Y * 0.006
    b.len ||= L0
    b.k += ((L0 - b.len) * 60 - b.k * 9) * dt
    b.len += b.k * dt
    if (
      o.moved &&
      Math.abs(o.mx - x) < Math.max(16, Math.abs(o.vx)) &&
      o.my > top &&
      o.my < top + b.len + 20
    ) {
      b.v += clamp(o.vx * 0.05, -2.2, 2.2)
      if (Math.abs(o.vx) > 3 && rnd() < 0.2) note(i % 16, 0.03, 0.6)
    }
    if (!still) {
      b.v += (-b.a * 26 - b.v * 1.1 + Math.sin(t * 1.1 + i * 0.4) * 0.12) * dt
      b.a = clamp(b.a + b.v * dt, -0.9, 0.9)
    }
    const ex = x + Math.sin(b.a) * b.len,
      ey = top + Math.cos(b.a) * b.len,
      hx = (ex - lx) * 0.16,
      hy = (ey - ly) * 0.12 + 14
    g.strokeStyle = 'rgba(8,0,2,.38)'
    g.lineWidth = 2.4
    g.beginPath()
    g.moveTo(x, top)
    g.quadraticCurveTo(x + hx * 0.4, top + b.len * 0.6 + hy * 0.5, ex + hx, ey + hy)
    g.stroke()
    g.lineWidth = sz * 1.7
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(ex + hx, ey + hy)
    g.lineTo(ex + hx, ey + hy + sz * 3.6)
    g.stroke()
    const c = f ? (b.r ? HOT : SUN) : CREAM,
      al = f ? 1 : 0.42
    g.strokeStyle = rgba(c, al * 0.8)
    g.lineWidth = 1.3
    g.beginPath()
    g.moveTo(x, top)
    g.quadraticCurveTo(x, top + b.len * 0.6, ex, ey)
    g.stroke()
    g.save()
    g.translate(ex, ey)
    g.rotate(-b.a * 1.3)
    g.strokeStyle = rgba(c, f ? 1 : 0.6)
    g.fillStyle = rgba(c, f ? 1 : 0.6)
    g.lineWidth = sz * 0.75
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(-sz * 1.1, sz * 1.9, 0, sz * 3.8)
    g.stroke()
    g.beginPath()
    g.arc(sz * 0.35, 0, sz * 0.62, 0, 7)
    g.arc(sz * 0.35, sz * 3.8, sz * 0.62, 0, 7)
    g.fill()
    g.restore()
  })
  g.strokeStyle = rgba(CREAM, 0.9)
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(0, top)
  g.lineTo(W, top)
  g.stroke()
  o.moved = false
})
