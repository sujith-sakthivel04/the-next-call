import { seam, stage } from './stage.js'
import { still, t } from './util.js'

/* the city in the rain, the static behind the limits */
const D = Array.from({ length: 260 }, () => ({
  x: Math.random() * 1.2,
  y: Math.random(),
  z: 0.4 + Math.random() * 0.6,
}))
stage('city', (o, dt) => {
  const { g, W } = o,
    H = o.s.querySelector('img').offsetHeight
  if (still) return
  for (const near of [0, 1]) {
    g.beginPath()
    for (const d of D) {
      const x = d.x * W,
        y = d.y * H,
        n = Math.hypot(x - o.mx, y - o.my) < 190 ? 1 : 0
      if (n !== near) continue
      const l = 14 + d.z * 24
      g.moveTo(x, y)
      g.lineTo(x - l * 0.16, Math.min(H, y + l))
    }
    g.strokeStyle = near ? 'rgba(255,220,150,.8)' : 'rgba(180,208,230,.28)'
    g.lineWidth = near ? 1.7 : 1.1
    g.stroke()
  }
  for (const d of D) {
    d.y += dt * (0.9 + d.z * 1.1)
    d.x -= ((dt * (0.07 + d.z * 0.09) * H) / W) * 1.6
    if (d.y > 1 || d.x < 0) {
      d.y = -0.05
      d.x = Math.random() * 1.2
    }
  }
  if (o.mx > -1e3) {
    const q = g.createRadialGradient(o.mx, o.my, 10, o.mx, o.my, 300)
    q.addColorStop(0, 'rgba(255,205,120,.2)')
    q.addColorStop(1, 'rgba(255,205,120,0)')
    g.fillStyle = q
    g.fillRect(0, 0, W, H)
  }
})
const n = document.createElement('canvas')
n.width = 420
n.height = 210
const nx = n.getContext('2d'),
  im = nx.createImageData(420, 210)
let at0 = 0
stage('limits', (o, dt) => {
  const { g, W, H } = o,
    line = seam(o, dt, '#080b0c')
  if (t - at0 > 0.07 || !at0) {
    at0 = t
    const cx = (o.mx / W) * 420,
      cy = (o.my / H) * 210,
      band = ((t * 24) % 270) - 30
    for (let i = 0; i < 420 * 210; i++) {
      const x = i % 420,
        y = (i / 420) | 0,
        c = Math.hypot(x - cx, (((y - cy) * H) / W) * 2) < 44 ? 0 : 1,
        v = Math.random()
      im.data[i * 4] = 190
      im.data[i * 4 + 1] = 225
      im.data[i * 4 + 2] = 215
      im.data[i * 4 + 3] = v > 0.55 ? c * (Math.abs(y - band) < 14 ? 44 : 20) * v : 0
    }
    nx.putImageData(im, 0, 0)
  }
  g.save()
  g.imageSmoothingEnabled = false
  g.globalCompositeOperation = 'source-atop'
  g.drawImage(n, 0, 0, W, H)
  g.restore()
  line()
  o.moved = false
})
