import { L, N } from './replies.js'
import { note } from './sound.js'
import { seam, stage } from './stage.js'
import { $, all, clamp, CREAM, HOT, rgba, smooth, still, SUN, t } from './util.js'

/* drag memory across: left is noisy, right is calm and tied */
const inp = document.querySelector('#cmp input'),
  grip = $('grip'),
  sides = all('#sides>div')
let h = 0.98,
  auto = 0
inp.oninput = () => {
  auto = -1
  if (Math.random() < 0.25) note(Math.round((1 - inp.value / 1000) * 14), 0.05, 0.7)
}
stage('cmp', (o, dt) => {
  const { g, W, H } = o
  if (auto >= 0) {
    auto += dt
    inp.value = 1000 * (still ? 0.5 : auto < 0.6 ? 0.98 : 0.98 - 0.5 * smooth((auto - 0.6) / 2))
  }
  h += (inp.value / 1000 - h) * (still ? 1 : 1 - Math.exp(-dt * 12))
  const hx = clamp(h * W, 2, W - 2),
    line = seam(o, dt, '#04201d'),
    top = o.s.children[1].offsetTop + o.s.children[1].offsetHeight + 22,
    bot = $('sides').offsetTop - 20,
    Y = bot - top
  grip.style.left = hx + 'px'
  grip.style.top = top + Y / 2 + 'px'
  sides[0].style.opacity = clamp(h * 4, 0.25, 1)
  sides[1].style.opacity = clamp((1 - h) * 4, 0.25, 1)
  {
    g.save()
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = '#2b0a0c'
    g.fillRect(0, 0, hx, H)
    g.restore()
    line()
  }
  o.moved = false
  L.forEach((l, i) => {
    const y0 = top + ((i + 0.5) / N) * Y,
      rk = l.by[2] && l.knot ? top + Y * (l.knot === 1 ? 0.27 : 0.75) + ((i % 10) - 5) * 1.6 : y0
    const f = (q) => {
      const n = 1 - smooth((q - hx) / 140 + 0.5),
        z = smooth((q - hx) / (W * 0.34))
      let v = y0 + (rk - y0) * z
      if (!still)
        v +=
          n * (Math.sin(q * 0.021 + t * 2.6 + i * 1.7) * 6 + Math.sin(q * 0.053 - t * 3.7 + i * 2.3) * 3.5) +
          Math.sin(q * 0.004 + t * 0.6 + i * 0.06) * 2 * (1 - n)
      return v
    }
    for (const [a, b, s] of [
      [0, hx, l.robbed ? (l.by[0] ? 'c' : 'm') : l.by[0] ? 'f' : 'n'],
      [hx, W, l.robbed ? (l.by[2] ? 'c' : 'm') : l.by[2] ? 'f' : 'n'],
    ]) {
      g.beginPath()
      g.moveTo(a, f(a))
      for (let q = a + 9; q < b; q += 9) g.lineTo(q, f(q))
      g.lineTo(b, f(b))
      g.strokeStyle = rgba(s === 'c' ? HOT : s === 'f' ? SUN : CREAM, s === 'c' ? 0.95 : s === 'f' ? 1 : 0.24)
      g.lineWidth = s === 'f' ? 2.4 : s === 'c' ? 1.7 : 1.1
      g.stroke()
    }
  })
  g.fillStyle = rgba(CREAM, 1)
  g.fillRect(hx - 1.5, top - 8, 3, Y + 16)
})
