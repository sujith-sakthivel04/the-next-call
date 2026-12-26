import { pickup, ringing } from './hero.js'
import { note } from './sound.js'
import { scenes } from './stage.js'
import { $, all, clamp, still, t } from './util.js'

/* the header line: how far you are in coral, and a pulse under the part you are in */
const c = $('wire'),
  g = c.getContext('2d'),
  nav = all('#hd nav a')
let W = 0,
  x = 0,
  v = 0,
  over = null,
  h = 0,
  began = 0
new ResizeObserver(() => {
  const d = Math.min(devicePixelRatio || 1, 2)
  W = c.clientWidth
  c.width = W * d
  c.height = 44 * d
  g.setTransform(d, 0, 0, d, 0, 0)
}).observe(c)
nav.forEach((a) => {
  a.onpointerenter = () => {
    over = a
    note(10, 0.04, 0.5)
  }
  a.onpointerleave = () => (over = null)
})
let sec = -1
const mid = (e) => {
  const r = e.getBoundingClientRect()
  return r.left + r.width / 2
}
scenes.push((dt) => {
  const now = performance.now()
  let cur = 'top'
  for (const s of all('section[id]')) if (s.getBoundingClientRect().top < innerHeight * 0.5) cur = s.id
  const at = nav.find((a) => a.dataset.for.split(' ').includes(cur))
  nav.forEach((a) => a.classList.toggle('at', a === at))
  $('hd').classList.toggle('solid', scrollY > 30)
  $('hd').classList.toggle('calling', ringing)
  const el = over || at,
    shown = nav[0].offsetParent,
    goal = el && shown ? mid(el) : 68
  if (still || !x) x = goal
  else {
    v += ((goal - x) * 130 - v * 15) * dt
    x += v * dt
  }
  h += ((ringing ? 0 : 1) - h) * 0.1
  const p = clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight), 0, 1) * W
  g.clearRect(0, 0, W, 44)
  const buzz = ringing && !still ? (t % 3.2 < 0.45 || (t % 3.2 > 0.65 && t % 3.2 < 1.1) ? 5 : 0.6) : 0,
    y = (q) =>
      22 -
      Math.exp(-(((q - x) / 15) ** 2)) * 13 * h +
      Math.exp(-(((q - x - 26) / 9) ** 2)) * 5 * h +
      buzz * Math.sin(q * 0.05 + t * 40)
  for (const [a, b, col, w] of [
    [0, W, 'rgba(255,244,220,.6)', 2],
    [0, p, '#ff7a59', 3],
  ]) {
    if (b <= a) continue
    g.beginPath()
    for (let q = a; q <= b; q += 4) q === a ? g.moveTo(q, y(q)) : g.lineTo(q, y(q))
    g.strokeStyle = col
    g.lineWidth = w
    g.lineJoin = 'round'
    g.stroke()
  }
  if (ringing) began = 0
  else began ||= now
  const s = began ? Math.floor((now - began) / 1000) : -1
  if (s !== sec) {
    sec = s
    $('time').lastChild.textContent = s < 0 ? 'Ringing' : `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`
    $('time').firstChild.textContent = s < 0 ? '' : 'On the call '
  }
})

/* the menu on small screens */
export const sheet = (o) => {
  $('sheet').classList.toggle('on', o)
  $('menu').setAttribute('aria-expanded', o)
  $('menu').textContent = o ? 'Close' : 'Menu'
}
$('menu').onclick = () => sheet(!$('sheet').classList.contains('on'))
/* links to a part of this page scroll smoothly */
all('#hd a, #sheet a, .more, #ft a')
  .filter((a) => a.getAttribute('href').startsWith('#'))
  .forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault()
        sheet(false)
        pickup()
        document.querySelector(a.getAttribute('href')).scrollIntoView({ behavior: still ? 'auto' : 'smooth' })
      }),
  )
