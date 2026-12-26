// What the mouse does everywhere: the ring that follows it, and buttons that flood, lean and splash.
// Listeners sit on the document, so buttons that appear later work too.
import { note } from './sound'
import { clamp, still } from './util'

let ring: HTMLElement | null = null
let rx = 0,
  ry = 0,
  gx = 0,
  gy = 0,
  has = false
// where the mouse is in the window, 0 to 1
export let ux = 0.5,
  uy = 0.5

const button = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>('.btn') ?? null
const leaves = (e: PointerEvent, b: HTMLElement) => !b.contains(e.relatedTarget as Node | null)

function enterAt(b: HTMLElement, e: PointerEvent) {
  const r = b.getBoundingClientRect()
  b.style.setProperty('--x', e.clientX - r.left + 'px')
  b.style.setProperty('--y', e.clientY - r.top + 'px')
}

export function startTouch() {
  ring = document.getElementById('ring')
  addEventListener('pointermove', move, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => ring?.classList.remove('on'))
  document.addEventListener('pointerover', (e) => {
    const b = button(e)
    if (!b || !leaves(e, b)) return
    enterAt(b, e)
    note(14, 0.03, 0.4)
  })
  document.addEventListener('pointerout', (e) => {
    const b = button(e)
    if (!b || !leaves(e, b)) return
    enterAt(b, e)
    b.style.setProperty('--tx', '0px')
    b.style.setProperty('--ty', '0px')
  })
  document.addEventListener('pointerdown', (e) => {
    const b = button(e)
    if (!b || still) return
    enterAt(b, e)
    const wave = document.createElement('span')
    wave.className = 'wave'
    wave.style.left = b.style.getPropertyValue('--x')
    wave.style.top = b.style.getPropertyValue('--y')
    b.append(wave)
    setTimeout(() => wave.remove(), 720)
  })
}

function move(e: PointerEvent) {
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
  ring?.classList.add('on')
  ring?.classList.toggle('over', !!(e.target as Element).closest?.('button,a,summary'))
  const b = button(e)
  if (!b || still) return
  const r = b.getBoundingClientRect()
  b.style.setProperty('--tx', clamp((e.clientX - r.left - r.width / 2) * 0.14, -14, 14) + 'px')
  b.style.setProperty('--ty', clamp((e.clientY - r.top - r.height / 2) * 0.25, -8, 8) + 'px')
}

export function drawRing() {
  rx += (gx - rx) * 0.28
  ry += (gy - ry) * 0.28
  if (ring) ring.style.transform = `translate(${rx}px,${ry}px)`
}
