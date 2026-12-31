// Going to another page: a phone line snaps open where you clicked, and the next page is behind it.
import { ux, uy } from './touch'
import { clamp, smooth, still } from './util'

const POINTS = 24
/** The opening between two shaking lines, as a shape in per cent and pixels. `more`: a little wider, for the line itself. */
export function opening(p: number, x: number, y: number, more = 0) {
  const wide = p < 0.18 ? smooth(p / 0.18) : 1,
    open = p < 0.14 ? 0 : smooth((p - 0.14) / 0.86) ** 1.25,
    shake = Math.sin(p * 46) * Math.exp(-p * 3.6) * 34,
    left = x * (1 - wide),
    right = x + (1 - x) * wide,
    line = (up: boolean) =>
      Array.from({ length: POINTS + 1 }, (_, i) => {
        const q = left + ((right - left) * i) / POINTS,
          edge = up ? y * (1 - open * 1.08) : y + (1 - y) * open * 1.08,
          bend = Math.sin(Math.PI * q) * (shake * Math.sin(q * 11 + 1) + (up ? -1 : 1) * open * (1 - open) * 170)
        return `${(q * 100).toFixed(2)}% calc(${(edge * 100).toFixed(2)}% + ${(bend + (up ? -more : more)).toFixed(1)}px)`
      })
  return [...line(true), ...line(false).reverse()]
}
const inside = (points: string[]) => `polygon(${points})`
// the old page, with the same opening cut out of it
const outside = (points: string[]) => `polygon(evenodd,0% 0%,100% 0%,100% 100%,0% 100%,0% 0%,${points},${points[0]},0% 0%)`

export function turnPage(swap: () => void) {
  if (still || !document.startViewTransition || document.hidden) return swap()
  const x = clamp(ux, 0.05, 0.95),
    y = clamp(uy, 0.08, 0.92),
    turn = document.startViewTransition(swap),
    steps = Array.from({ length: 41 }, (_, i) => i / 40)
  turn.ready
    .then(() => {
      const play = (part: string, shapes: string[]) =>
        document.documentElement.animate({ clipPath: shapes }, { duration: 820, fill: 'both', pseudoElement: `::view-transition-${part}(root)` })
      play('new', steps.map((p) => inside(opening(p, x, y))))
      play('old', steps.map((p) => outside(opening(p, x, y, 3))))
    })
    .catch(() => {}) // another page was opened before this one was
}
