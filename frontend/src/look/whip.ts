// Scrolling fast makes the phone lines lag behind the page, and then swing back.
import { clamp, still } from './util'

export let whip = 0 // how far a line hangs behind now: down while you scroll down, up while you scroll up
let speed = 0,
  last: number | null = null

export function moveWhip(dt: number) {
  const y = scrollY,
    gone = last === null ? 0 : y - last
  last = y
  if (still || !dt) return
  // a jump to another part of the page is not a scroll
  const pull = Math.abs(gone) > innerHeight * 0.7 ? 0 : clamp(gone / dt / 70, -34, 34)
  speed += ((pull - whip) * 190 - speed * 13) * dt
  whip = clamp(whip + speed * dt, -14, 36)
}

/** The bend at a place on a line that is held at both ends. */
export const bent = (x: number, width: number) => Math.sin((Math.PI * x) / width) * whip
