import { note } from './sound.js'
import { all, clamp, still } from './util.js'

/* every button: flood, pull towards the mouse, splash on press */
export function wire(b) {
  const set = (e) => {
    const r = b.getBoundingClientRect(),
      a = e.clientX - r.left,
      c = e.clientY - r.top
    b.style.setProperty('--x', a + 'px')
    b.style.setProperty('--y', c + 'px')
    return [a, c, r]
  }
  b.addEventListener('pointerenter', (e) => {
    set(e)
    note(14, 0.03, 0.4)
  })
  b.addEventListener('pointermove', (e) => {
    if (still || e.pointerType === 'touch') return
    const r = b.getBoundingClientRect()
    b.style.setProperty('--tx', clamp((e.clientX - r.left - r.width / 2) * 0.14, -14, 14) + 'px')
    b.style.setProperty('--ty', clamp((e.clientY - r.top - r.height / 2) * 0.25, -8, 8) + 'px')
  })
  b.addEventListener('pointerleave', (e) => {
    set(e)
    b.style.setProperty('--tx', '0px')
    b.style.setProperty('--ty', '0px')
  })
  b.addEventListener('pointerdown', (e) => {
    if (still) return
    const [a, c] = set(e),
      w = document.createElement('span')
    w.className = 'wave'
    w.style.left = a + 'px'
    w.style.top = c + 'px'
    b.append(w)
    setTimeout(() => w.remove(), 720)
  })
}
all('.btn').forEach(wire)
