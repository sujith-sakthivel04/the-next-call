import { bent } from '../look/whip'
import { L, N, NAME } from './replies.js'
import { note } from './sound.js'
import { seam, stage } from './stage.js'
import { $, all, clamp, CREAM, HOT, mix, rgba, smooth, still, SUN, t } from './util.js'

/* down the line: scrolling flies you along the 54 phone lines, past what each customer said, to a lit window */
const GAP = 190, // from one reply to the next
  FIRST = 700,
  HOME = FIRST + N * GAP + 1500, // where the window is
  GOLDEN = 2.39996,
  heads = all('#ride h2'),
  heard = $('heard'),
  dive = $('dive')

// the lines bend, so you never see the whole way
const cx = (z) => Math.sin(z * 0.00085) * 230 * smooth((HOME - z) / 2200),
  cy = (z) => Math.sin(z * 0.0006 + 1) * 120 * smooth((HOME - z) / 2200)

const lines = L.map((d, i) => ({ d, i, a: i * GOLDEN, r: 130 + ((i * 47) % 100) * 1.7, z: FIRST + i * GAP, speed: 700 + ((i * 131) % 500) }))
const zs = Array.from({ length: 30 }, (_, i) => 26 * 1.19 ** i) // close together near you, far apart far away

// each reply is drawn once, and then only made bigger
const SIZE = 44,
  WIDE = 560
function plate(text, colour) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    font = `600 ${SIZE}px 'Gabarito Variable','Noto Sans SC',sans-serif`
  g.font = font
  const rows = ['']
  // Chinese has no spaces, so it may break anywhere
  for (const bit of text.match(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+\s*/g) ?? []) {
    if (rows.at(-1) && g.measureText(rows.at(-1) + bit).width > WIDE) rows.push('')
    rows[rows.length - 1] += bit
  }
  c.width = Math.ceil(Math.max(...rows.map((r) => g.measureText(r).width))) + 12
  c.height = rows.length * SIZE * 1.16 + 12
  g.font = font
  g.fillStyle = colour
  g.textBaseline = 'top'
  rows.forEach((r, i) => g.fillText(r, 6, 6 + i * SIZE * 1.16))
  return c
}

let flash = -9, // when the lines were last hit
  told = null,
  since = -9,
  shown = 0,
  zoom = 1
const tell = (l, red) => {
  if (l === told && heard.dataset.red === String(red)) return
  told = l
  since = t
  heard.dataset.red = red
  heard.classList.toggle('on', !!l)
  if (!l) return
  const [who, what] = heard.children
  who.textContent = red && l.d.robbed ? `${NAME[l.d.lang]}. Being robbed` : NAME[l.d.lang]
  what.textContent = l.d.en
}

const o = stage('ride', (o, dt) => {
  const { g, W, H } = o,
    box = dive.getBoundingClientRect(),
    p = still ? 0.12 : clamp(-box.top / (box.height - H), 0, 1),
    go = smooth(p / 0.9) * 0.35 + clamp(p / 0.9, 0, 1) * 0.65, // slow to start, slow to arrive
    fill = Math.max((W * 1.1) / 300, (H * 1.15) / 330), // how big the window gets: a little more than the screen
    cam = go * (HOME - Math.max(W * 0.5, H * 0.72) / fill),
    red = still ? 0 : smooth((p - 0.5) / 0.1),
    away = o.mx < -1e3,
    small = W < 700
  o.sx = (o.sx ?? 0) + ((away ? Math.sin(t * 0.4) * 0.25 : o.mx / W - 0.5) - (o.sx ?? 0)) * (1 - Math.exp(-dt * 4))
  o.sy = (o.sy ?? 0) + ((away ? Math.cos(t * 0.33) * 0.2 : o.my / H - 0.5) - (o.sy ?? 0)) * (1 - Math.exp(-dt * 4))
  const rush = Math.abs(cam - (o.cam ?? cam)) / Math.max(dt, 0.008)
  o.cam = cam
  // going fast widens the view
  zoom += (1 - clamp(rush / 26000, 0, 0.32) - zoom) * (1 - Math.exp(-dt * 6))
  const F = Math.max(W * 0.5, H * 0.72) * zoom,
    steer = 1 - smooth((p - 0.78) / 0.12),
    ex = o.sx * 210 * steer,
    ey = o.sy * 150 * steer,
    X0 = cx(cam),
    Y0 = cy(cam),
    lean = (cx(cam + 500) - X0) * 0.0005 + o.sx * 0.16 * steer,
    co = Math.cos(lean),
    si = Math.sin(lean),
    at = (x, y, z) => {
      const s = F / Math.max(1, z - cam),
        a = (x - X0 - ex) * s,
        b = (y - Y0 - ey) * s
      return [W / 2 + a * co - b * si, H * 0.52 + a * si + b * co, s]
    },
    hit = t - flash,
    place = (l, z) => {
      const near = smooth((HOME - z) / 1500),
        ring = 0.1 + 0.9 * near,
        a = l.a + z * 0.00016,
        shake = hit < 2.4 ? Math.sin(z * 0.03 - hit * 40) * Math.exp(-(((z - cam - hit * 1900) / 420) ** 2)) * 26 : 0,
        r = l.r * ring + Math.sin(z * 0.006 + l.i) * 9 * near + shake
      return at(cx(z) + Math.cos(a) * r, cy(z) + Math.sin(a) * r * 0.74 + bent(z % 900, 900) * 0.8 * near, z)
    }

  const night = g.createRadialGradient(W / 2, H * 0.52, 10, W / 2, H * 0.52, Math.max(W, H) * 0.7),
    glow = clamp(1 - (HOME - cam) / 5200, 0, 1)
  night.addColorStop(0, `rgb(${mix(mix([10, 52, 66], [92, 18, 22], red), [120, 78, 20], glow)})`)
  night.addColorStop(0.45, `rgb(${mix([5, 24, 34], [42, 8, 14], red)})`)
  night.addColorStop(1, `rgb(${mix([3, 9, 15], [14, 4, 8], red)})`)
  const wire = seam(o, dt, night)

  // the window at the end
  const [wx, wy, ws] = at(cx(HOME), cy(HOME), HOME),
    ww = 300 * ws,
    wh = 330 * ws
  const drawWindow = () => {
    const light = g.createRadialGradient(wx, wy, 0, wx, wy, ww * 1.6)
    light.addColorStop(0, 'rgba(255,190,70,.5)')
    light.addColorStop(1, 'rgba(255,190,70,0)')
    g.fillStyle = light
    g.fillRect(wx - ww * 1.6, wy - ww * 1.6, ww * 3.2, ww * 3.2)
    g.save()
    g.translate(wx, wy)
    g.rotate(lean)
    g.fillStyle = '#ffb938'
    g.fillRect(-ww / 2, -wh / 2, ww, wh)
    g.beginPath()
    g.rect(-ww / 2, -wh / 2, ww, wh)
    g.clip()
    // someone on the phone, only an outline
    const u = ws * 0.62
    g.translate(0, 48 * ws)
    g.fillStyle = g.strokeStyle = '#1c0d06'
    g.lineCap = g.lineJoin = 'round'
    g.beginPath()
    g.ellipse(-2 * u, -38 * u, 26 * u, 33 * u, -0.08, 0, 7)
    g.fill()
    g.beginPath()
    g.moveTo(-84 * u, 150 * u)
    g.bezierCurveTo(-82 * u, 34 * u, -44 * u, 22 * u, -14 * u, 14 * u)
    g.lineTo(-12 * u, -10 * u)
    g.lineTo(9 * u, -10 * u)
    g.lineTo(12 * u, 14 * u)
    g.bezierCurveTo(46 * u, 22 * u, 78 * u, 34 * u, 82 * u, 150 * u)
    g.lineTo(82 * u, 260 * u)
    g.lineTo(-84 * u, 260 * u)
    g.fill()
    // the arm, bent up to the ear
    g.lineWidth = 20 * u
    g.beginPath()
    g.moveTo(64 * u, 104 * u)
    g.lineTo(76 * u, 66 * u)
    g.lineTo(31 * u, -14 * u)
    g.stroke()
    g.lineWidth = 10 * u
    g.beginPath()
    g.moveTo(25 * u, -52 * u)
    g.lineTo(29 * u, -12 * u)
    g.stroke()
    // and the one line that is still open, from the phone to you
    const ring = still ? 0 : Math.sin(t * 34) * Math.max(0, Math.sin(t * 2.2)) * 5
    g.strokeStyle = '#ff5a36'
    g.lineWidth = 3.4 * u
    g.beginPath()
    for (let q = 0; q <= 1.001; q += 0.04) {
      const w = Math.sin(Math.PI * q) * (Math.sin(q * 16) * ring + 26)
      g.lineTo((34 + q * 280) * u, (-12 - q * 60 + w) * u)
    }
    g.stroke()
    g.restore()
    g.save()
    g.translate(wx, wy)
    g.rotate(lean)
    g.strokeStyle = '#0a0f16'
    g.lineWidth = 12 * ws
    g.strokeRect(-ww / 2, -wh / 2, ww, wh)
    g.restore()
  }

  const trace = (l, from, to) => {
    let pen = false
    for (const d of zs) {
      if (d < from || d > to || cam + d > HOME) continue
      const [x, y] = place(l, cam + d)
      pen ? g.lineTo(x, y) : g.moveTo(x, y)
      pen = true
    }
    if (pen && cam + to > HOME) g.lineTo(...place(l, HOME).slice(0, 2))
  }
  // far away they fade into the dark
  const fade = (colour, a) => {
    const f = g.createRadialGradient(W / 2, H * 0.52, 0, W / 2, H * 0.52, Math.max(W, H) * 0.6)
    f.addColorStop(0, rgba(colour, 0.05 * a + 0.4 * glow * a))
    f.addColorStop(0.3, rgba(colour, 0.45 * a))
    f.addColorStop(1, rgba(colour, a))
    return f
  }
  g.lineJoin = 'round'
  for (const robbed of [0, 1]) {
    const tone = robbed ? mix(CREAM, HOT, red) : CREAM,
      a = robbed ? 0.55 + red * 0.45 : 0.55 - red * 0.33
    g.strokeStyle = fade(tone, a)
    for (const [from, to, w] of [
      [160, 6000, 1.3 + robbed * red],
      [20, 240, 2.6 + robbed * red * 2],
    ]) {
      g.beginPath()
      for (const l of lines) if (l.d.robbed === robbed) trace(l, from, to)
      g.lineWidth = w
      g.stroke()
    }
  }
  // calls run along the lines, towards you
  g.lineCap = 'round'
  for (const l of still ? [] : lines) {
    if (l.i % 2) continue
    const z = 3600 - ((t * l.speed + l.i * 677) % 3600)
    if (z < 60 || cam + z + 90 > HOME) continue
    const a = place(l, cam + z),
      b = place(l, cam + z + 60 + clamp(rush * 0.03, 0, 260))
    g.beginPath()
    g.moveTo(a[0], a[1])
    g.lineTo(b[0], b[1])
    g.strokeStyle = rgba(l.d.robbed && red > 0.5 ? SUN : [255, 255, 255], smooth((3600 - z) / 1400) * 0.9)
    g.lineWidth = clamp(a[2] * 2.2, 1, 7)
    g.stroke()
  }

  drawWindow()

  // what they said, the farthest first. Nothing is written over anything nearer
  const taken = [],
    head = heads[shown]
  if (head && p < 0.86) taken.push([0, 0, head.offsetLeft + W * (small ? 1 : 0.92), head.offsetTop + head.offsetHeight])
  if (told) taken.push([0, heard.offsetTop - 6, small ? W : W * 0.74, H])
  for (const l of lines) {
    const d = l.z - cam
    l.free = false
    if (d < 40 || d > 2500) continue
    const [x, y, s] = place(l, l.z),
      k = s * (small ? 0.34 : 0.42),
      w = (l.cream ||= plate(l.d.text, '#fff4dc')).width * k * 0.5 + 5,
      h = l.cream.height * k * 0.5 + 5,
      me = [x - w, y - h, x + w, y + h]
    if (taken.some((r) => me[0] < r[2] && me[2] > r[0] && me[1] < r[3] && me[3] > r[1])) continue
    l.free = true
    taken.push(me)
  }
  let best = null,
    most = 0,
    under = null
  for (let i = N - 1; i >= 0; i--) {
    const l = lines[i],
      d = l.z - cam
    if (d < 40 || d > 2500) continue
    const [x, y, s] = place(l, l.z),
      k = s * (small ? 0.34 : 0.42),
      a = smooth((2500 - d) / 1300) * smooth((d - 40) / 190) * (l.vis = (l.vis ?? 0) + (+l.free - (l.vis ?? 0)) * (still ? 1 : 1 - Math.exp(-dt * 9)))
    if (a < 0.02) continue
    const hot = l.d.robbed && red > 0.5
    if (hot) l.hot ||= plate(l.d.text, '#ff8d6f')
    const pic = hot ? l.hot : l.cream,
      w = pic.width * k,
      h = pic.height * k,
      over = !away && Math.abs(o.mx - x) < w / 2 + 8 && Math.abs(o.my - y) < h / 2 + 8,
      seen = x > w * 0.25 && x < W - w * 0.25 && y > h / 2 && y < H - h / 2
    if (over && a > 0.3) under = l
    if (seen && a * Math.min(w, W * 0.4) > most) {
      most = a * Math.min(w, W * 0.4)
      best = l
    }
    g.globalAlpha = a * (red > 0.5 && !hot ? 0.45 : 1)
    g.drawImage(pic, x - w / 2, y - h / 2, w, h)
    if (over || l === told) {
      g.fillStyle = hot ? '#ff7a59' : '#ffd447'
      g.fillRect(x - w / 2 + 6 * k, y + h / 2, (w - 12 * k) * (still ? 1 : smooth((t - since) / 0.35)), clamp(4 * k, 2, 5))
    }
    g.globalAlpha = 1
    // it passes your ear
    if (d < 260 && !l.past) note(4 + (i % 9), 0.04, 0.9)
    l.past = d < 260
  }
  wire()

  if (under) tell(under, red > 0.5)
  else if (p > 0.86 || (!best && t - since > 0.5)) tell(null, false)
  else if (best && t - since > 1.3) tell(best, red > 0.5)
  const say = p < 0.24 ? 0 : p < 0.5 ? 1 : p < 0.8 ? 2 : p > 0.9 ? 3 : -1
  if (say === shown) return
  shown = say
  heads.forEach((h, i) => h.classList.toggle('on', i === say))
  $('ride').classList.toggle('home', say === 3)
  if (say > 0) note(3 + say * 3, 0.06, 1)
})
o.s.addEventListener('pointerdown', () => {
  if (still) return
  flash = t
  note(2, 0.12, 1.6)
  note(7, 0.08, 1.6)
})
