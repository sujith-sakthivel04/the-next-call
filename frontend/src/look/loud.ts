// Headlines made of loose letters: they rise one after the other, and lift under the mouse.
import { clamp, CREAM, mix, rgba, still, SUN, t } from './util'

/** The words of a headline, each as its letters. Words never break in the middle. */
export const letters = (text: string) => text.split(' ').map((word) => [...word])

/** The same thing for a page without React. */
export function split(h: HTMLElement) {
  const text = h.textContent!.trim(),
    said = document.createElement('span'),
    shown = document.createElement('span')
  said.className = 'sr'
  said.textContent = text
  shown.setAttribute('aria-hidden', 'true')
  let i = 0
  letters(text).forEach((word, n) => {
    if (n) shown.append(' ')
    const w = document.createElement('span')
    w.className = 'word'
    for (const letter of word) {
      const l = document.createElement('span')
      l.className = 'l'
      l.style.setProperty('--i', String(i++))
      l.textContent = letter
      w.append(l)
    }
    shown.append(w)
  })
  h.classList.add('loud')
  h.replaceChildren(said, shown)
}

interface Letter {
  e: HTMLElement
  x: number
  y: number
  up: number
  v: number
}
interface Head {
  all: Letter[]
  size: number
  mx: number
  my: number
  hit: number
  hx: number
}
const heads = new Map<HTMLElement, Head>()

function read(h: HTMLElement): Head {
  const had = heads.get(h)
  if (had && had.all[0]?.e.isConnected) return had
  // measured without the lift, so a letter that moves does not chase the mouse
  const box = h.getBoundingClientRect(),
    all = [...h.querySelectorAll<HTMLElement>('.l')].map((e) => {
      const r = e.getBoundingClientRect()
      return { e, x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top, up: 0, v: 0 }
    }),
    head = { all, size: parseFloat(getComputedStyle(h).fontSize), mx: -1e4, my: 0, hit: -9, hx: 0 }
  heads.set(h, head)
  return head
}

export function loudAt(target: Element, x: number, y: number, hit = false) {
  const h = still ? null : target.closest<HTMLElement>('.loud')
  for (const [e, head] of heads) if (e !== h) head.mx = -1e4
  if (!h) return
  const head = read(h),
    box = h.getBoundingClientRect()
  head.mx = x - box.left
  head.my = y - box.top
  if (hit) {
    head.hit = t
    head.hx = head.mx
  }
}

export function drawLoud(dt: number) {
  for (const [h, head] of heads) {
    let busy = head.mx > -1e3 || t - head.hit < 1.6
    const R = head.size * 0.95
    for (const l of head.all) {
      const d = Math.hypot(l.x - head.mx, (l.y - head.my) * 0.8) / R,
        age = t - head.hit,
        wave = Math.exp(-(((Math.abs(l.x - head.hx) - age * 1100) / (R * 0.9)) ** 2)) * Math.exp(-age * 1.6),
        goal = Math.min(1, Math.exp(-d * d) + wave)
      l.v += ((goal - l.up) * 260 - l.v * 17) * dt
      l.up += l.v * dt
      if (Math.abs(l.up) + Math.abs(l.v) > 0.01) busy = true
      const k = clamp(l.up, 0, 1)
      l.e.style.transform = `translateY(${(-l.up * 0.17).toFixed(4)}em) rotate(${(clamp((l.x - head.mx) / R, -1, 1) * l.up * 5).toFixed(2)}deg)`
      l.e.style.color = k > 0.03 ? rgba(mix(CREAM, SUN, k), 1) : ''
    }
    if (busy && h.isConnected) continue
    for (const l of head.all) l.e.style.transform = l.e.style.color = ''
    heads.delete(h)
  }
}
