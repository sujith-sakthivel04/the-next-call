import { pickup, ringing } from './hero.js'
import { scenes } from './stage.js'
import { $, still } from './util.js'

/* a coiled cord down the edge. When you stop, the receiver tugs and says what comes next */
const c = $('cord'),
  g = c.getContext('2d'),
  tip = $('tip'),
  tug = $('tug')
let len = 150,
  v = 0,
  moved = performance.now(),
  lastY = 0
const fit = () => {
  const d = Math.min(devicePixelRatio || 1, 2)
  c.width = 44 * d
  c.height = innerHeight * d
  g.setTransform(d, 0, 0, d, 0, 0)
}
fit()
addEventListener('resize', fit)
const STOPS = [
  ['guess', 'Could you tell?'],
  ['cmp', 'Drag memory across'],
  ['how', 'Three calls become one'],
  ['clues', 'Two clues'],
  ['run', 'Sixteen days, run live'],
  ['dive', 'Ride down the lines'],
  ['city', 'Take a call yourself'],
  ['limits', 'What it gets wrong'],
  ['end', 'One more call'],
  ['ft', ''],
]
const next = () => STOPS.find(([i]) => $(i).getBoundingClientRect().top > innerHeight * 0.45)
tug.onclick = () => {
  pickup()
  const n = next()
  if (
    scrollY >= $('how').offsetTop - 5 &&
    scrollY < $('how').offsetTop + $('how').offsetHeight - innerHeight - 5
  )
    return $('dial').click()
  if (n) $(n[0]).scrollIntoView({ behavior: still ? 'auto' : 'smooth' })
}
tug.onpointerenter = () => {
  moved = -1e9
  v += 160
}
tug.onpointerleave = () => {
  moved = performance.now()
}
scenes.push((dt) => {
  if (innerWidth < 981) return
  const now = performance.now()
  if (Math.abs(scrollY - lastY) > 2) {
    lastY = scrollY
    moved = now
  }
  const idle = now - moved > 2200 && !ringing,
    q = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight),
    n = next()
  let goal = 150 + q * (innerHeight - 222)
  if (idle && !still && q < 0.97) {
    const b = (now / 1000) % 2.6
    if (b < 0.16) goal += 46
  }
  if (still) len = goal
  else {
    v += ((goal - len) * 120 - v * 10) * dt
    len += v * dt
  }
  g.clearRect(0, 0, 44, innerHeight)
  const top = 66,
    Ln = len - top,
    turns = Math.max(5, (goal - top) / 11),
    m = Math.ceil(turns * 14)
  g.strokeStyle = '#fff4dc'
  g.lineWidth = 2
  g.lineJoin = 'round'
  g.beginPath()
  for (let i = 0; i <= m; i++) {
    const u = i / m,
      a = u * turns * 6.2832,
      x = 22 + Math.cos(a) * 7,
      y = top + u * Ln + Math.sin(a) * 4
    i ? g.lineTo(x, y) : g.moveTo(x, y)
  }
  g.stroke()
  g.lineWidth = 7
  g.lineCap = 'round'
  g.strokeStyle = g.fillStyle = '#ff7a59'
  g.beginPath()
  g.moveTo(20, len + 8)
  g.quadraticCurveTo(12, len + 24, 20, len + 40)
  g.stroke()
  g.beginPath()
  g.arc(24, len + 8, 6, 0, 7)
  g.arc(24, len + 40, 6, 0, 7)
  g.fill()
  tug.style.transform = `translateY(${len - 4}px)`
  tip.style.top = Math.min(innerHeight - 52, len + 3) + 'px'
  const inHow = scrollY > $('how').offsetTop - 5 && $('how').getBoundingClientRect().bottom > innerHeight + 5,
    own = [...document.querySelectorAll('.more')].some((m) => {
      const r = m.getBoundingClientRect()
      return r.top > 0 && r.top < innerHeight
    }),
    on = idle && !!n && !!n[1] && (moved < 0 || (!inHow && !own && scrollY > 40))
  tip.classList.toggle('on', on)
  if (on) tip.textContent = `Next: ${n[1]}`
})
