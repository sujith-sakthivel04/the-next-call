import { mode } from './hero.js'
import { seam, stage } from './stage.js'
import { $, still, t } from './util.js'

/* footer: the name is drawn by phone lines that swell where a letter is, and ripple under the mouse */
let mask = null,
  key = ''
const M = document.createElement('canvas'),
  mg = M.getContext('2d', { willReadFrequently: true })
stage('ft', (o, dt) => {
  const { g, W, H } = o,
    w = $('word'),
    y0 = w.offsetTop,
    h = w.offsetHeight,
    k = W + 'x' + h + document.fonts.status
  seam(o, dt, '#04110f')()
  o.moved = false
  const small = W < 700,
    rows = small ? 34 : Math.round(h / 11),
    mw = Math.ceil(W / 4)
  if (k !== key) {
    key = k
    M.width = mw
    M.height = rows
    mg.clearRect(0, 0, mw, rows)
    const T = document.createElement('canvas'),
      q = T.getContext('2d')
    T.width = mw * 2
    T.height = rows * 8
    const fs = mw * 2 * 0.137,
      words = small ? ['The Next', 'Call'] : ['The Next Call']
    q.font = `800 ${fs}px 'Anybody Variable'`
    q.fontStretch = 'expanded'
    q.textAlign = 'center'
    q.textBaseline = 'alphabetic'
    words.forEach((w, k) => {
      const m = q.measureText(w),
        part = T.height / words.length,
        sc = (mw * 2 * (small ? 0.96 : 0.92)) / m.width,
        sx = small && k ? (mw * 2 * 0.96) / q.measureText('The Next').width : sc,
        hh = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * sx,
        vy = Math.min(small ? 3.4 : 1.9, (part * 0.8) / hh)
      q.save()
      q.textAlign = 'left'
      q.translate(small ? mw * 2 * 0.02 : mw * 2 * 0.036, part * (k + 0.9))
      q.scale(sx, sx * vy)
      q.fillText(w, 0, -m.actualBoundingBoxDescent)
      q.restore()
    })
    mg.imageSmoothingEnabled = true
    mg.imageSmoothingQuality = 'high'
    mg.drawImage(T, 0, 0, mw, rows)
    mask = mg.getImageData(0, 0, mw, rows).data
  }
  const Y = (r) => y0 + ((r + 0.5) * h) / rows,
    f = (x, r) => {
      const y = Y(r),
        d = Math.hypot(x - o.mx, y - o.my)
      return (
        y +
        (still ? 0 : Math.sin(x * 0.01 + t * 1.3 + r * 0.5) * 1.4) +
        (d < 190 ? Math.sin(d * 0.07 - t * 9) * 8 * (1 - d / 190) : 0)
      )
    }
  for (let r = 0; r < rows; r++) {
    g.beginPath()
    for (let i = 0; i <= mw; i += 2) {
      const x = i * 4,
        y = f(x, r)
      i ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    g.strokeStyle = 'rgba(120,220,185,.22)'
    g.lineWidth = 1
    g.stroke()
    g.beginPath()
    let on = false
    for (let i = 0; i < mw; i++) {
      const a = mask[(r * mw + i) * 4 + 3] > 110
      if (a) {
        const x = i * 4,
          y = f(x, r)
        if (!on) g.moveTo(x, y)
        g.lineTo(x + 4, y)
        on = true
      } else on = false
    }
    g.strokeStyle = mode === 3 ? '#ff7a59' : '#fff4dc'
    g.lineWidth = (h / rows) * 0.56
    g.lineCap = 'butt'
    g.stroke()
  }
})
