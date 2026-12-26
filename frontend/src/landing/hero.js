// The opening: one ringing line falls open into 54, and shared memory ties the robbed ones together.
import { L, N } from './replies.js'
import { light } from './silk.js'
import { ac, note, sound, speak } from './sound.js'
import { $, all, clamp, CREAM, HOT, mix, smooth, still, SUN, t } from './util.js'

const M = ['What the bank hears', 'AI without memory', 'Keyword search', 'Shared memory']

const cv = $('lines'),
  x = cv.getContext('2d'),
  voice = $('voice')
let W = 0,
  H = 0,
  T0 = 0,
  T1 = 0

export let mode = 0 // whose eyes: 0 the bank, then the three methods in M
export let heat = 0 // how far the scene has turned red
let hold = 0,
  holding = false,
  start = performance.now(),
  step = 9,
  coarse = false
let mouse = { x: -1e4, y: -1e4, in: false, at: -1e9 },
  eye = { y: 0, h: 0, w: 0, open: 0 },
  heard = -1,
  autoAt = 0,
  lastI = -1,
  grab = null,
  lock = { i: 0, until: 0 },
  split = still || location.hash ? 1 : 0,
  sv = 0
export let ringing = split < 1
let rings = []

const pluck = (i, px, a) => {
  const l = L[i]
  l.amp = Math.min(30, l.amp + a)
  l.px = px
  l.ph = 0
  note(Math.round(((N - 1 - i) / N) * 19), 0.07)
}

/* headline, letter by letter */
const h1 = document.querySelector('h1'),
  letters = []
'“Is this your new phone?”'.split(' ').forEach((word, k, a) => {
  const s = document.createElement('span')
  s.setAttribute('aria-hidden', 'true')
  for (const c of word + (k < a.length - 1 ? ' ' : '')) {
    const e = document.createElement('span')
    e.textContent = c
    s.append(e)
    letters.push({ e, y: still ? 0 : 90, v: 0, d: letters.length * 26 })
  }
  h1.append(s)
})

/* the eye: lines part around one voice, so nothing ever crosses the words */
function hear(i) {
  if (i === heard) return
  heard = i
  const l = L[i],
    [o, e, s] = voice.children
  const n = { es: 'Spanish', fr: 'French', zh: 'Chinese' }[l.lang]
  o.textContent = n ? `${n}: ${l.text}` : ''
  o.lang = l.lang
  e.textContent = `“${l.en}”`
  const st = state(l)
  s.textContent = st
    ? {
        c: 'Robbed, and caught.',
        m: 'Robbed, and missed.',
        f: 'Innocent, but questioned.',
        n: 'Innocent, and left alone.',
      }[st]
    : ''
  s.className = 's ' + st
  eye.tw = voice.offsetWidth
  eye.th = voice.offsetHeight
  voice.setAttribute('aria-live', document.activeElement === cv ? 'polite' : 'off')
}
export const state = (l) =>
  mode ? (l.robbed ? (l.by[mode - 1] ? 'c' : 'm') : l.by[mode - 1] ? 'f' : 'n') : ''

function size() {
  const d = Math.min(devicePixelRatio || 1, coarse ? 1 : 1.75),
    r = $('field').getBoundingClientRect(),
    q = $('top').getBoundingClientRect()
  W = q.width
  H = q.height
  cv.width = W * d
  cv.height = H * d
  x.setTransform(d, 0, 0, d, 0, 0)
  T0 = r.top - q.top + 14
  T1 = r.bottom - q.top - 8
  eye.y ||= (T0 + T1) / 2
  eye.tw = voice.offsetWidth
  eye.th = voice.offsetHeight
  pill()
}
new ResizeObserver(size).observe($('top'))
new ResizeObserver(size).observe($('field'))
document.fonts?.ready.then(size)

/* on a slow computer, draw less */
export function coarsen() {
  coarse = true
  step = 18
  size()
}

export const knots = () => {
  const h = T1 - T0
  return [
    null,
    { x: W * (W < 700 ? 0.32 : 0.31), y: T0 + h * 0.3 },
    { x: W * (W < 700 ? 0.68 : 0.69), y: T0 + h * 0.72 },
  ]
}
function yAt(l, i, px, K) {
  let y = l.y
  const u = px / W
  if (l.tie > 0.002) {
    const k = K[l.knot],
      d = (px - k.x) / (W * 0.16)
    y += (k.y + (l.y - k.y) * 0.05 - l.y) * Math.exp(-d * d) * l.tie
  }
  if (!still)
    y += Math.sin(u * 5.2 + t * 0.55 + l.y * 0.004) * 4 + Math.sin(u * 11 - t * 0.8 + i * 0.05) * 1.8
  if (l.amp > 0.15)
    y += Math.sin(Math.PI * u) * Math.sin(Math.PI * u * l.n + l.px * 3) * Math.cos(l.ph) * l.amp
  for (const r of rings) {
    const dx = px - r.x,
      dy = l.y - r.y,
      q = Math.hypot(dx, dy),
      z = (q - r.r) / 46
    if (z > -3 && z < 3) y += (dy < 0 ? -1 : 1) * Math.exp(-z * z) * r.a
  }
  if (grab) {
    const w = Math.exp(-(((i - grab.i) / 5) ** 2)),
      b = px < grab.x ? px / grab.x : (W - px) / (W - grab.x)
    y += (grab.y - grab.y0) * w * Math.max(0, b) ** 1.5
  }
  if (eye.open > 0.01) {
    const dx = (px - W / 2) / eye.w,
      v = eye.open * Math.exp(-(dx ** 6) * 0.6),
      fl = (eye.h + l.rank * 1.5) * v - (1 - Math.min(1, v * 1.7)) ** 2 * H * 0.45,
      part = (s) => {
        const d = s * (y - eye.y),
          h = Math.max(0, 24 - Math.abs(d - fl)) / 24
        return eye.y + s * (Math.max(d, fl) + h * h * 6)
      }
    y =
      l.side <= -0.99
        ? part(-1)
        : l.side >= 0.99
          ? part(1)
          : (part(-1) * (1 - l.side)) / 2 + (part(1) * (1 + l.side)) / 2
  }
  return y
}
let seen = true
new IntersectionObserver((e) => (seen = e[0].isIntersecting)).observe($('top'))
export function drawHero(now, dt) {
  const E = (k) => (still ? 1 : 1 - Math.exp(-dt * k))
  if (seen) {
    const idle = now - mouse.at > (mouse.in ? 3200 : 700),
      H0 = T1 - T0,
      K = knots()
    // holding the button ties the knots by hand
    if (holding) {
      hold = Math.min(1, hold + dt / 1.5)
      if (hold >= 1) {
        holding = false
        tied()
      }
    } else if (mode === 0 && hold > 0) hold = Math.max(0, hold - dt * 1.8)
    $('hold').style.setProperty('--p', hold)
    $('hold').classList.toggle('hot', hold > 0.5)
    heat += ((mode === 3 ? 1 : mode === 2 ? 0.5 : mode === 1 ? 0.15 : hold) - heat) * E(4)
    // one voice at a time: the mouse chooses, or a new one speaks every few seconds
    const onKnot =
        mode > 1 &&
        !idle &&
        K.some((k) => k && Math.abs(mouse.x - k.x) < 230 && Math.abs(mouse.y - k.y) < 64),
      busy = grab || holding || (mode > 1 && idle) || onKnot
    const ty = idle ? (T0 + T1) / 2 : clamp(mouse.y, T0 + eye.h * 0.75, T1 - eye.h * 0.75)
    eye.y += (clamp(ty, T0 + eye.h * 0.75, Math.max(T0 + eye.h * 0.75, T1 - eye.h * 0.75)) - eye.y) * E(9)
    const room = (eye.th || 90) / 2 + 16
    eye.h += (room - eye.h) * E(10)
    eye.w += (Math.min(W * 0.62, (eye.tw || 600) / 2 + 90) - eye.w) * E(10)
    const ready = !ringing && (now - start > 1500 || still)
    eye.open += ((busy || !ready ? 0 : 1) - eye.open) * E(busy ? 9 : 5)
    if (!busy && ready) {
      if (idle) {
        if (now - autoAt > 4600) {
          autoAt = now
          hear((heard + 17 + N) % N)
          if (!still) L[heard].amp = 12
        }
      } else if (now < lock.until) hear(lock.i)
      else if (mouse.in) hear(clamp(Math.floor(((mouse.y - T0) / H0) * N), 0, N - 1))
    }
    voice.classList.toggle('on', eye.open > 0.72)
    voice.style.transform = `translate(${(W - (eye.tw || 0)) / 2}px,${eye.y - (eye.th || 0) / 2}px)`
    rings = rings.filter((r) => ((r.r += dt * 900), (r.a *= Math.exp(-dt * 2.2)), r.a > 0.6))
    x.clearRect(0, 0, W, H)
    if (split !== 1) {
      if (!ringing) {
        sv += ((1 - split) * 70 - sv * 9) * dt
        split += sv * dt
        if (Math.abs(1 - split) < 0.002 && Math.abs(sv) < 0.01) split = 1
      } else {
        const c = t % 3.2,
          on = c < 0.45 || (c > 0.65 && c < 1.1)
        L.forEach((l, i) => {
          l.n = 2
          l.px = 0.5
          l.amp = on ? 26 + Math.sin(i) * 5 : l.amp
        })
      }
    }
    const grow = 1
    L.forEach((l, i) => {
      l.y = T0 + ((i + 0.5) / N) * H0
      if (split !== 1) l.y = H / 2 + (l.y - H / 2) * split + (i - N / 2) * 0.16 * (1 - Math.min(1, split))
      l.side = (l.side ?? 0) + ((l.y < eye.y ? -1 : 1) - (l.side ?? 0)) * E(22)
      l.rank = Math.min(16, (Math.abs(l.y - eye.y) / H0) * N)
      const s = state(l),
        knot = l.knot && l.robbed
      l.lit += ((s === 'c' ? 1 : mode === 0 && knot ? hold : 0) - l.lit) * E(4)
      l.sun += ((s === 'f' ? 1 : 0) - l.sun) * E(4)
      l.off += ((s === 'n' || s === 'm' ? 1 : 0) - l.off) * E(4)
      l.tie +=
        ((mode > 1 && l.knot && (s === 'c' || s === 'f') ? 1 : mode === 0 && knot ? smooth(hold) : 0) -
          l.tie) *
        E(mode ? 3.4 : 9)
      l.amp *= Math.exp(-dt * 2.5)
      l.ph += dt * (34 - i * 0.3)
      const on = i === heard && eye.open > 0.5,
        col = mix(mix(CREAM, HOT, l.lit), SUN, l.sun),
        strong = Math.max(l.lit, l.sun),
        end = W * smooth(grow * 1.7 - (i / N) * 0.7) + 2
      x.beginPath()
      for (let px = 0; px <= end + step; px += step) {
        const v = yAt(l, i, Math.min(px, end), K)
        px ? x.lineTo(Math.min(px, end), v) : x.moveTo(0, v)
      }
      if (strong > 0.05) {
        x.strokeStyle = `rgba(${col},${0.15 * strong})`
        x.lineWidth = 8
        x.stroke()
      }
      x.strokeStyle = `rgba(${col},${on ? 1 : 0.46 - l.off * 0.28 + strong * 0.5})`
      x.lineWidth = on ? 2.6 : 1.1 + strong
      x.stroke()
    })
    const vis = clamp(mode > 1 ? heat * 2 - 0.3 : 0, 0, 1)
    knotB.forEach((b, k) => {
      const p = K[k + 1],
        w = b.offsetWidth,
        near = eye.open * (Math.abs(p.y - eye.y) < eye.h + 30 ? 1 : 0),
        o = vis * (1 - near)
      b.style.opacity = o
      b.style.visibility = o > 0.3 ? 'visible' : 'hidden'
      b.style.left = clamp(p.x - w / 2, 10, W - w - 10) + 'px'
      b.style.top = p.y - 22 + 'px'
    })
    // letters lean away from the mouse like keys on a spring
    if (!still && !ringing)
      for (const l of letters) {
        if (now - start < l.d) continue
        l.box ??= ((r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 + scrollY }))(
          l.e.getBoundingClientRect(),
        )
        const d = Math.hypot(mouse.x - l.box.x, mouse.y - l.box.y),
          goal = d < 130 && now - start > 1600 ? -(1 - d / 130) * 20 : 0
        l.v += ((goal - l.y) * 190 - l.v * 13) * dt
        l.y += l.v * dt
        l.e.style.transform = `translateY(${l.y.toFixed(1)}px) rotate(${(l.y * 0.25).toFixed(1)}deg)`
        l.e.style.opacity = clamp(1 - l.y / 70, 0, 1)
      }
  }
}
addEventListener('resize', () => letters.forEach((l) => (l.box = null)))
/* mouse on the lines */
const at = (e) => {
  const r = cv.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top]
}
cv.onpointermove = (e) => {
  const [a, b] = at(e)
  mouse = {
    x: a,
    y: b,
    in: b > T0 - 20 && b < T1 + 20,
    at: mouse.in || (b > T0 && b < T1) ? performance.now() : mouse.at,
  }
  if (grab) {
    grab.x = clamp(a, 40, W - 40)
    grab.y = b
    mouse.at = performance.now()
    return
  }
  if (!mouse.in || ringing) {
    lastI = -1
    return
  }
  const i = clamp(Math.floor(((b - T0) / (T1 - T0)) * N), 0, N - 1)
  if (lastI >= 0 && i !== lastI) {
    const s = Math.sign(i - lastI)
    for (let k = lastI + s, c = 0; k !== i + s && c < 6; k += s, c++) pluck(k, a / W, 11)
  }
  lastI = i
}
cv.onpointerleave = () => {
  mouse.in = false
  lastI = -1
}
cv.onpointerdown = (e) => {
  if (ringing) return pickup()
  const [a, b] = at(e)
  if (b < T0 || b > T1) return
  if (e.pointerType !== 'touch') {
    grab = {
      i: clamp(Math.floor(((b - T0) / (T1 - T0)) * N), 0, N - 1),
      x: clamp(a, 40, W - 40),
      y: b,
      y0: b,
    }
    cv.setPointerCapture(e.pointerId)
    $('ring').classList.add('pull')
  } else {
    mouse = { x: a, y: b, in: true, at: performance.now() }
    boom(a, b, 16)
    const i = clamp(Math.floor(((b - T0) / (T1 - T0)) * N), 0, N - 1)
    lock = { i, until: performance.now() + 5000 }
    speak(L[i])
  }
}
cv.onpointerup = cv.onpointercancel = () => {
  if (!grab) return
  const pull = grab.y - grab.y0,
    g = grab
  grab = null
  $('ring').classList.remove('pull')
  for (let k = -8; k <= 8; k++) {
    const l = L[g.i + k]
    if (l) {
      l.amp = Math.min(60, Math.abs(pull) * 0.5 * Math.exp(-((k / 5) ** 2)) + 5)
      l.px = g.x / W
      l.ph = pull < 0 ? Math.PI : 0
      l.n = 1 + (Math.abs(k) % 3)
    }
  }
  lock = { i: g.i, until: performance.now() + 4500 }
  speak(L[g.i])
  boom(g.x, g.y, 10 + Math.min(26, Math.abs(pull) * 0.2))
  ;[0, 2, 4].forEach((k, j) =>
    setTimeout(() => note(Math.round(((N - 1 - g.i) / N) * 15) + k, 0.1, 1.8), j * 45),
  )
}
cv.onkeydown = (e) => {
  const s = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (!s) return
  e.preventDefault()
  const i = clamp((heard < 0 ? 26 : heard) + s, 0, N - 1)
  mouse = { x: -1e4, y: T0 + ((i + 0.5) / N) * (T1 - T0), in: true, at: performance.now() + 8000 }
  pluck(i, 0.5, 14)
}
function boom(a, b, p) {
  if (!still) rings.push({ x: a, y: b, r: 0, a: p })
  light.hit(a, b)
}

/* pick up: one ringing line falls open into 54 */
const top_ = $('top')
top_.classList.toggle('ringing', ringing)
export function pickup(loud) {
  if (!ringing) return
  ringing = false
  start = performance.now()
  top_.classList.remove('ringing')
  L.forEach((l) => {
    l.n = 2 + Math.floor(Math.random() * 3)
    l.amp = 22
  })
  if (loud && !ac) sound()
  ;[0, 2, 4, 7, 9].forEach((k, j) => setTimeout(() => note(k + 2, 0.09, 2.4), j * 80))
  boom(W / 2, H / 2, 34)
  letters.forEach((l) => (l.box = null))
}
$('up').onclick = () => pickup(true)
$('hush').onclick = () => pickup()
addEventListener(
  'scroll',
  () => {
    if (scrollY > 40) pickup()
  },
  { passive: true },
)

const knotB = all('.knot')
/* modes */
M.forEach((m, i) => {
  const b = document.createElement('button')
  b.id = 'mode-' + i
  b.textContent = m
  b.onclick = () => show(i)
  $('modes').append(b)
})
function pill() {
  const b = $('mode-' + mode)
  if (!b) return
  const p = $('pill')
  p.style.width = b.offsetWidth + 'px'
  p.style.top = b.offsetTop + 'px'
  p.style.bottom = 'auto'
  p.style.height = b.offsetHeight + 'px'
  p.style.transform = `translateX(${b.offsetLeft}px)`
}
let counting = 0
function show(m) {
  pickup()
  const kn = (k) => L.filter((l) => l.knot === k && l.robbed && m > 1 && l.by[m - 1]).length
  knotB.forEach((b, k) => {
    const n = kn(k + 1)
    if (m > 1)
      b.firstChild.textContent =
        W < 700
          ? `${n} calls: ${['phone too old', 'battery went bad'][k]}`
          : `${n} calls, one story: ${['the old phone was too old', 'the old battery went bad'][k]}`
  })
  if (m === mode && m) {
    boom(W / 2, (T0 + T1) / 2, 18)
    return
  }
  mode = m
  hold = m ? 0 : hold
  if (!m) hold = 0
  M.forEach((_, i) => $('mode-' + i).setAttribute('aria-pressed', i === m))
  pill()
  $('hold').hidden = !!m
  $('score').hidden = !m
  mouse.at = m > 1 ? -1e9 : mouse.at
  const h = heard
  heard = -1
  if (h >= 0) hear(h)
  if (m) {
    const n = ['c', 'm', 'f'].map((s) => L.filter((l) => state(l) === s).length),
      t0 = performance.now(),
      b = all('#score b'),
      id = ++counting
    ;(function up(q) {
      if (id !== counting) return
      const k = still ? 1 : clamp((q - t0) / 900, 0, 1)
      b.forEach((e, i) => (e.textContent = Math.round(n[i] * (1 - (1 - k) ** 3))))
      if (k < 1) requestAnimationFrame(up)
    })(t0)
    boom(W / 2, (T0 + T1) / 2, m === 3 ? 34 : 18)
    ;[0, 3, 5].forEach((k, j) => setTimeout(() => note((m === 3 ? 2 : 7) + k, 0.11, 2.2), j * 70))
  }
}
{
  const r0 = ringing
  ringing = false
  show(0)
  ringing = r0
}
addEventListener('keydown', (e) => {
  if (
    /^[1-4]$/.test(e.key) &&
    scrollY < innerHeight * 0.6 &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !document.querySelector('.on[role=dialog]')
  )
    show(+e.key - 1)
})

/* hold to remember. A plain click by keyboard also works */
const hb = $('hold')
function tied() {
  hold = 0
  show(3)
}
hb.onpointerdown = (e) => {
  e.preventDefault()
  hb.focus({ preventScroll: true })
  hb.setPointerCapture(e.pointerId)
  if (still) return tied()
  holding = true
  note(4, 0.08, 1.6)
}
hb.onpointerup = hb.onpointercancel = () => {
  holding = false
}
hb.oncontextmenu = (e) => e.preventDefault()
hb.onkeydown = (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
    e.preventDefault()
    tied()
  }
}
hb.onclick = (e) => {
  if (e.detail === 0) tied()
}

/* hang up: every line falls back into one, and the phone rings again */
$('hang').onclick = () => {
  ;[9, 7, 4, 2, 0].forEach((k, j) => setTimeout(() => note(k, 0.1, 1.6), j * 70))
  scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' })
  let n = 0
  const wait = setInterval(() => {
    if (scrollY > 4 && n++ < 60) return
    clearInterval(wait)
    if (scrollY > 4) return
    show(0)
    if (still) return
    split = 0
    sv = 0
    ringing = true
    heard = -1
    lock.until = 0
    top_.classList.add('ringing')
    letters.forEach((l) => {
      l.y = 90
      l.v = 0
      l.e.style.opacity = 0
    })
    $('up').focus({ preventScroll: true })
  }, 80)
}
