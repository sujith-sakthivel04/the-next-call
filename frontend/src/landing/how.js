import { note } from './sound.js'
import { $, all, clamp, CREAM, HOT, mix, rgba, smooth, still, t } from './util.js'

/* three calls: scrolling removes the spacing until their steps line up */
const pin = $('pin'),
  pc = pin.querySelector('canvas'),
  p2 = pc.getContext('2d'),
  heads = all('#pin h2'),
  rows = all('.row')
let PW = 0,
  PH = 0
const sizePin = () => {
  const d = Math.min(devicePixelRatio || 1, 1.75)
  PW = pin.clientWidth
  PH = pin.clientHeight
  pc.width = PW * d
  pc.height = PH * d
  p2.setTransform(d, 0, 0, d, 0, 0)
}
new ResizeObserver(sizePin).observe(pin)
sizePin()
const calls = [
    [0, 14, 36],
    [0, 13, 24],
    [0, 11, 28],
  ],
  steps = ['New phone', 'Password reset', 'New payee']
const dial = $('dial'),
  holes = dial.querySelector('.holes')
for (let i = 0; i < 9; i++) {
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'),
    a = ((-50 - i * 31) * Math.PI) / 180
  c.setAttribute('cx', Math.cos(a) * 38)
  c.setAttribute('cy', Math.sin(a) * 38)
  c.setAttribute('r', 8)
  c.setAttribute('class', 'f')
  holes.append(c)
}
const STEP = [0.16, 0.32, 0.63, 0.84, 1.02],
  SAY = [
    'Keep scrolling. A second call is coming in',
    'Keep scrolling. There is a third',
    'Keep scrolling and watch them line up',
    'Keep scrolling. Three calls become one',
    'Next: the two clues it uses',
  ]
let said = -1
function turn(p) {
  holes.setAttribute('transform', `rotate(${p * 250})`)
  ;[...holes.children].forEach((c, i) => c.classList.toggle('lit', p * 9 >= i + 0.5))
  const i = STEP.findIndex((v) => p < v - 0.02)
  if (i !== said) {
    said = i
    dial.firstChild.textContent = SAY[i < 0 ? 4 : i]
    if (i > 0) note(4 + i * 2, 0.05, 0.8)
  }
}
turn(0)
dial.onclick = () => {
  const e = $('how'),
    s = STEP.find((v) => scrollY < e.offsetTop + (v - 0.02) * (e.offsetHeight - innerHeight) - 4)
  scrollTo({
    top: s && s < 1 ? e.offsetTop + s * (e.offsetHeight - innerHeight) : $('clues').offsetTop,
    behavior: still ? 'auto' : 'smooth',
  })
}
export function drawHow() {
  const r = $('how').getBoundingClientRect()
  if (r.top > innerHeight || r.bottom < 0) return
  const p = clamp(-r.top / (r.height - PH), 0, 1),
    small = PW < 700,
    n = p < 0.14 ? 1 : p < 0.3 ? 2 : 3,
    al = smooth((p - 0.4) / 0.22),
    me = smooth((p - 0.68) / 0.12),
    end = p > 0.8
  heads.forEach((h, i) => h.classList.toggle('on', i === (end ? 3 : n - 1)))
  $('so').classList.toggle('on', end)
  const x0 = PW * (small ? 0.1 : 0.46),
    x1 = PW * (small ? 0.9 : 0.93),
    ys = small ? [0.34, 0.51, 0.68] : [0.37, 0.54, 0.71],
    mid = 0.42
  turn(p)
  rows.forEach((e, i) => {
    e.classList.toggle('on', i < n && me < 0.35)
    e.style.top = (small ? ys[i] * PH - 58 : ys[i] * PH) + 'px'
  })
  p2.clearRect(0, 0, PW, PH)
  calls.forEach((m, i) => {
    if (i === n && n < 3) {
      const y = PH * ys[i],
        x0 = small ? 0 : PW * 0.4
      p2.setLineDash([2, 12])
      p2.lineCap = 'round'
      p2.strokeStyle = rgba(CREAM, 0.45 + 0.35 * Math.sin(t * 3))
      p2.lineWidth = 2.6
      p2.beginPath()
      p2.moveTo(x0, y)
      p2.lineTo(PW, y)
      p2.stroke()
      p2.setLineDash([])
      p2.fillStyle = rgba(HOT, 1)
      p2.beginPath()
      p2.arc(x0 + ((t * 260) % (PW - x0)), y, 5, 0, 7)
      p2.fill()
    }
    const a = still ? +(i < n) : smooth((p - [-0.1, 0.12, 0.28][i]) / 0.1)
    if (a <= 0) return
    const y = PH * (ys[i] + (mid - ys[i]) * me),
      pos = m.map((v, k) => x0 + (x1 - x0) * ((v / 36) * (1 - al) + (k / 2) * al))
    p2.beginPath()
    const from = small ? 0 : PW * 0.4 * (1 - me),
      stop = from + (PW - from) * a
    p2.lineJoin = 'round'
    for (let q = from; q <= stop; q += 2) {
      let v = y + (still ? 0 : Math.sin(q * 0.006 + t * 1.1 + i) * 3 * (1 - me))
      for (const c of pos) {
        const d = (q - c) / (small ? 8 : 13)
        v -= Math.exp(-d * d) * (small ? 34 : PH * 0.085) * (1 + me * 0.35)
      }
      q > from ? p2.lineTo(q, v) : p2.moveTo(q, v)
    }
    const col = mix(CREAM, HOT, al)
    p2.strokeStyle = `rgba(${col},.16)`
    p2.lineWidth = 12
    p2.stroke()
    p2.strokeStyle = `rgb(${col})`
    p2.lineWidth = 2.6 + me * 1.6
    p2.stroke()
    if (a > 0.95 && (me < 0.05 || i === 2)) {
      p2.font = `600 ${small ? 15 : 18}px Gabarito Variable,sans-serif`
      p2.fillStyle = `rgba(${CREAM},${me < 0.05 ? 1 : me})`
      pos.forEach((c, k) => {
        const s = steps[k],
          w = p2.measureText(s).width,
          gap = k ? c - pos[k - 1] : 1e9
        const lx = k === 2 ? Math.min(c - w / 2, PW - w - 8) : k === 0 ? Math.max(8, c - w / 2) : c - w / 2
        p2.fillText(s, lx, y + (small ? 22 : 30) + (gap < (small ? 95 : 135) ? (small ? 18 : 22) : 0))
      })
    }
  })
}
