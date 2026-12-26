import { $, still } from './util.js'

/* cursor ring */
const ring = $('ring')
let rx = 0,
  ry = 0,
  gx = 0,
  gy = 0,
  has = false
// where the mouse is in the window, 0 to 1
export let ux = 0.5,
  uy = 0.5
addEventListener(
  'pointermove',
  (e) => {
    ux = e.clientX / innerWidth
    uy = e.clientY / innerHeight
    if (e.pointerType === 'touch') return
    gx = e.clientX
    gy = e.clientY
    if (!has) {
      rx = gx
      ry = gy
      has = true
    }
    ring.classList.add('on')
    ring.classList.toggle('over', !!e.target.closest?.('button,a'))
    if (!still) {
      const c = $('city')
      c.style.setProperty('--mx', (0.5 - ux) * 36 + 'px')
      c.style.setProperty('--my', (0.5 - uy) * 18 + 'px')
    }
  },
  { passive: true },
)
document.documentElement.addEventListener('pointerleave', () => ring.classList.remove('on'))

export function drawCursor() {
  rx += (gx - rx) * 0.28
  ry += (gy - ry) * 0.28
  ring.style.transform = `translate(${rx}px,${ry}px)`
}
