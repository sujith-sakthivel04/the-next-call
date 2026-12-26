import { wire } from './buttons.js'
import { L, NAME } from './replies.js'
import { note, speak } from './sound.js'
import { seam, stage } from './stage.js'
import { $, clamp, CREAM, HOT, rgba, still, t } from './util.js'

/* can you tell: one line, five callers */
let five = [],
  k = 0,
  score = [0, 0, 0],
  done = false,
  pull = 0,
  pv = 0,
  drag = null,
  col = [...CREAM],
  goal = CREAM,
  buzz = 0,
  side = 0
const talk = $('talk').children,
  truth = $('truth')
const deal = () => {
  const pick = (a, n) => [...a].sort(() => Math.random() - 0.5).slice(0, n),
    r = 2 + Math.floor(Math.random() * 2)
  five = pick(
    [
      ...pick(
        L.filter((l) => l.robbed),
        r,
      ),
      ...pick(
        L.filter((l) => !l.robbed),
        5 - r,
      ),
    ],
    5,
  )
  k = 0
  score = [0, 0, 0]
  $('tally').hidden = true
  G.s.classList.remove('over')
  $('talk').hidden = $('under').hidden = false
  ask()
}
const ask = () => {
  const l = five[k]
  done = false
  goal = CREAM
  buzz = still ? 0 : 1
  side = 0
  talk[0].textContent = l.lang === 'en' ? '' : `${NAME[l.lang]}: ${l.text}`
  talk[0].lang = l.lang
  talk[1].textContent = `“${l.en}”`
  truth.textContent = ''
  $('picks').hidden = false
  $('nextone').hidden = true
  $('marks').textContent = `Caller ${k + 1} of 5`
  if (G.seen && k) speak(l)
}
const choose = (q) => {
  if (done) return
  done = true
  const l = five[k],
    hadFocus = $('picks').contains(document.activeElement)
  score[0] += q === !!l.robbed
  score[1] += !!l.by[0] === !!l.robbed
  score[2] += !!l.by[2] === !!l.robbed
  goal = l.robbed ? HOT : [120, 240, 190]
  pv += q ? 900 : -900
  window.speechSynthesis?.cancel()
  truth.textContent = l.robbed
    ? q
      ? 'Robbed. You caught it.'
      : 'Robbed. You let the thief through.'
    : q
      ? 'Innocent. You questioned an honest customer.'
      : 'Innocent. Good call.'
  truth.style.color = `rgb(${goal})`
  $('picks').hidden = true
  const n = $('nextone')
  n.hidden = false
  n.textContent = k < 4 ? 'Next caller' : 'See the score'
  if (hadFocus) n.focus({ preventScroll: true })
  ;(q === !!l.robbed ? [5, 7, 9] : [3, 1]).forEach((m, j) => setTimeout(() => note(m, 0.1, 1.4), j * 90))
}
$('let').onclick = () => choose(false)
$('askit').onclick = () => choose(true)
$('nextone').onclick = () => {
  if (++k < 5) return (ask(), $('let').focus({ preventScroll: true }))
  goal = CREAM
  $('talk').hidden = $('under').hidden = true
  $('marks').textContent = ''
  const T = $('tally')
  T.hidden = false
  G.s.classList.add('over')
  T.replaceChildren(
    ...[
      ['You', score[0], 'of 5'],
      ['AI without memory', score[1], 'of 5'],
      ['Shared memory', score[2], 'of 5'],
    ].map(([a, b, c]) => {
      const p = document.createElement('p')
      p.className = 't'
      p.append(
        ...[
          ['span', a],
          ['b', b],
          ['span', c],
        ].map(([t, v]) => Object.assign(document.createElement(t), { textContent: v })),
      )
      return p
    }),
  )
  const p = document.createElement('p'),
    b = $('let').cloneNode()
  p.className = 'n'
  p.textContent =
    'You only had their words. Both systems could also see what had just happened in the account.'
  b.removeAttribute('id')
  b.textContent = 'Five more callers'
  b.className = 'btn'
  b.style.pointerEvents = 'auto'
  wire(b)
  b.onclick = deal
  T.append(p, b)
}
const G = stage('guess', (o, dt) => {
  const { g, W, H } = o,
    y0 = H * 0.42 + H * 0.16
  seam(o, dt, '#0a1413')()
  {
    const S = W < 700 ? 30 : 38,
      tx = o.mx > -1e3 ? o.mx : W * (0.5 + 0.38 * Math.sin(t * 0.5)),
      ty = o.mx > -1e3 ? o.my : H * (0.5 + 0.3 * Math.cos(t * 0.37))
    o.tx = (o.tx ?? tx) + (tx - (o.tx ?? tx)) * 0.12
    o.ty = (o.ty ?? ty) + (ty - (o.ty ?? ty)) * 0.12
    for (const lit of [0, 1, 2]) {
      g.beginPath()
      for (let y = S * 1.4; y < H; y += S)
        for (let x = S / 2; x < W; x += S) {
          const dx = o.tx - x,
            dy = o.ty - y,
            d = Math.hypot(dx, dy) || 1,
            z = d < 120 ? 2 : d < 270 ? 1 : 0
          if (z !== lit) continue
          const l = z === 2 ? 11 : 7,
            ux = (dx / d) * l,
            uy = (dy / d) * l
          g.moveTo(x - ux, y - uy)
          g.lineTo(x + ux, y + uy)
        }
      g.strokeStyle =
        lit === 2
          ? rgba(done && five[k]?.robbed ? HOT : [70, 214, 165], 0.85)
          : lit
            ? 'rgba(70,214,165,.4)'
            : 'rgba(170,215,200,.15)'
      g.lineWidth = lit === 2 ? 2.4 : 1.6
      g.lineCap = 'round'
      g.stroke()
    }
    const q = g.createRadialGradient(W / 2, H * 0.52, 40, W / 2, H * 0.52, W * 0.36)
    q.addColorStop(0, 'rgba(10,20,19,.95)')
    q.addColorStop(0.6, 'rgba(10,20,19,.8)')
    q.addColorStop(1, 'rgba(10,20,19,0)')
    g.fillStyle = q
    g.fillRect(0, 28, W, H - 28)
  }
  if (!$('tally').hidden) return
  if (drag) {
    pull += (clamp(drag.y - drag.y0, -90, 90) - pull) * 0.5
  } else {
    pv += (-pull * 260 - pv * 7) * dt
    pull += pv * dt
  }
  pull = clamp(pull, -110, 110)
  buzz *= Math.exp(-dt * 1.6)
  col = col.map((v, i) => v + (goal[i] - v) * (1 - Math.exp(-dt * 6)))
  const px0 = drag ? drag.x : W / 2,
    c = col.map(Math.round)
  g.lineJoin = 'round'
  for (let k = 0; k < 7; k++) {
    g.beginPath()
    for (let q = 0; q <= W + 8; q += 8) {
      const f = q < px0 ? q / px0 : (W - q) / (W - px0),
        near = Math.exp(-(((q - o.mx) / 150) ** 2)) * (Math.abs(o.my - y0) < 90 ? 1 : 0),
        v =
          y0 +
          (k - 3) * (1.5 + near * 5 + (still ? 0 : Math.sin(q * 0.004 + t * 0.8 + k) * 2)) +
          pull * Math.max(0, f) ** 1.4 * (1 - Math.abs(k - 3) * 0.06) +
          Math.sin(q * 0.045 + t * 34 + k) * buzz * 11 * Math.sin((Math.PI * q) / W)
      q ? g.lineTo(q, v) : g.moveTo(0, v)
    }
    g.strokeStyle = rgba(c, k === 3 ? 1 : 0.4)
    g.lineWidth = k === 3 ? 3.4 : 1.2
    g.stroke()
  }
})
G.c.onpointerdown = (e) => {
  if (done || $('talk').hidden) return
  const r = G.c.getBoundingClientRect(),
    y = e.clientY - r.top
  if (Math.abs(y - G.H * 0.58) > 80) return
  drag = { x: clamp(e.clientX - r.left, 40, G.W - 40), y, y0: y }
  $('picks').style.opacity = 0
  G.c.setPointerCapture(e.pointerId)
  $('ring').classList.add('pull')
  note(6, 0.05)
}
G.c.onpointermove = (e) => {
  if (!drag) return
  const r = G.c.getBoundingClientRect()
  drag.y = e.clientY - r.top
  drag.x = clamp(e.clientX - r.left, 40, G.W - 40)
  const d = drag.y - drag.y0
  $('marks').textContent =
    d > 48 ? 'Let go to ask another question' : d < -48 ? 'Let go to let them through' : 'Pull further'
}
G.c.onpointerup = G.c.onpointercancel = (e) => {
  if (!drag) return
  const d = drag.y - drag.y0
  drag = null
  $('picks').style.opacity = 1
  $('marks').textContent = `Caller ${k + 1} of 5`
  $('ring').classList.remove('pull')
  if (e.type === 'pointerup' && Math.abs(d) > 48) choose(d > 0)
}
deal()
