// The app's one frame loop. Canvases add what they draw; nothing runs a loop of its own.
import { DEEP, makeSilk, type Silk } from './silk'
import { drawTouch } from './touch'
import { tick } from './util'

export const painters = new Set<(dt: number) => void>()

/** What the silk should look like now. The part on screen sets it. */
export const mood: { colours: Silk; heat: number; spots: number[] } = { colours: DEEP, heat: 0, spots: [0.3, 0.4, 0.7, 0.6] }
export let ripple = (_x: number, _y: number) => {}

export function startLoop(canvas: HTMLCanvasElement) {
  const silk = makeSilk(canvas)
  ripple = silk.hit
  let before = performance.now(),
    slow = 0,
    heat = 0
  const began = before
  const frame = (now: number) => {
    const raw = now - before,
      dt = Math.min(0.05, raw / 1000)
    before = now
    tick(now)
    if (slow <= 1 && raw > 34 && raw < 400 && now - began > 2500) {
      slow += 0.02
      if (slow > 1) silk.low()
    }
    drawTouch(dt)
    for (const paint of painters) {
      try {
        paint(dt)
      } catch (error) {
        painters.delete(paint) // one broken drawing must not stop the others
        console.error(error)
      }
    }
    heat += (mood.heat - heat) * (1 - Math.exp(-dt * 3))
    silk.draw(mood.colours, heat, mood.spots)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
