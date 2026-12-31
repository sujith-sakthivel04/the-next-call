// What the mouse does everywhere: the ring that follows it, and buttons that flood, lean and splash.
// Listeners sit on the document, so buttons that appear later work too.
import { drawLoud, loudAt } from './loud'
import { note } from './sound'
import { drawStrings, hover, pluck } from './strings'
import { clamp, still } from './util'
import { moveWhip } from './whip'

let ring: HTMLElement | null = null
let word: HTMLElement | null = null,
  doing = '',
  quiet = 0
let rx = 0,
  ry = 0,
  gx = 0,
  gy = 0,
  has = false
// where the mouse is in the window, 0 to 1
export let ux = 0.5,
  uy = 0.5

const button = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>('.btn') ?? null
// anything that floods with colour from the mouse
const flood = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>('.btn,.flood') ?? null
const leaves = (e: PointerEvent, b: HTMLElement) => !b.contains(e.relatedTarget as Node | null)

function enterAt(b: HTMLElement, e: PointerEvent) {
  const r = b.getBoundingClientRect()
  b.style.setProperty('--x', e.clientX - r.left + 'px')
  b.style.setProperty('--y', e.clientY - r.top + 'px')
}

export function startTouch() {
  // when the browser skips the opening between the front page and the app, the next page just appears
  for (const change of ['pageswap', 'pagereveal'])
    addEventListener(change, (e) => {
      const turn = (e as Event & { viewTransition?: ViewTransition | null }).viewTransition
      turn?.ready.catch(() => {})
      turn?.finished.catch(() => {})
    })
  ring = document.getElementById('ring')
  word = document.createElement('b')
  ring?.append(word)
  addEventListener('pointermove', move, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => ring?.classList.remove('on'))
  document.addEventListener('pointerover', (e) => {
    const b = flood(e)
    if (!b || !leaves(e, b)) return
    enterAt(b, e)
    note(14, 0.03, 0.4)
    if (!b.matches('.btn')) return
    pluck(b, e.clientX, e.clientY, 9)
    hover(b, true, e.clientX, e.clientY)
  })
  document.addEventListener('pointerout', (e) => {
    const b = flood(e)
    if (!b || !leaves(e, b)) return
    enterAt(b, e)
    if (!b.matches('.btn')) return
    pluck(b, e.clientX, e.clientY, 7)
    hover(b, false)
    b.style.setProperty('--tx', '0px')
    b.style.setProperty('--ty', '0px')
  })
  document.addEventListener('pointerdown', (e) => {
    loudAt(e.target as Element, e.clientX, e.clientY, true)
    const b = button(e)
    if (!b || still) return
    enterAt(b, e)
    pluck(b, e.clientX, e.clientY, 13, true)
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
  const el = e.target as Element
  ring?.classList.toggle('over', !!el.closest?.('button,a,summary'))
  // what you can do here, in a word
  const say = el.closest?.<HTMLElement>('[data-cur]')?.dataset.cur ?? ''
  if (word && say !== doing) {
    doing = say
    if (say) word.textContent = say
    word.classList.toggle('on', !!say)
    clearTimeout(quiet)
    quiet = window.setTimeout(() => word?.classList.remove('on'), 1800) // once is enough
  }
  loudAt(el, e.clientX, e.clientY)
  const b = button(e)
  if (!b || still) return
  hover(b, true, e.clientX, e.clientY)
  const r = b.getBoundingClientRect()
  b.style.setProperty('--tx', clamp((e.clientX - r.left - r.width / 2) * 0.14, -14, 14) + 'px')
  b.style.setProperty('--ty', clamp((e.clientY - r.top - r.height / 2) * 0.25, -8, 8) + 'px')
}

/** Everything that follows the mouse or the scrolling, once per frame. */
export function drawTouch(dt: number) {
  moveWhip(dt)
  drawStrings(dt)
  drawLoud(dt)
  rx += (gx - rx) * 0.28
  ry += (gy - ry) * 0.28
  if (ring) ring.style.transform = `translate(${rx}px,${ry}px)`
}
