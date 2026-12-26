// Small helpers shared by the landing page and the app.
export const still =
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion:reduce)').matches
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const smooth = (v: number) => {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}

export type Colour = number[]
export const CREAM: Colour = [255, 244, 220]
export const HOT: Colour = [255, 122, 89]
export const SUN: Colour = [255, 212, 71]
export const JADE: Colour = [70, 214, 165]
export const mix = (a: Colour, b: Colour, t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
export const rgba = (c: Colour, a: number) => `rgba(${c},${a})`

// Seconds, moved on once per frame by the page's one frame loop.
export let t = 0
export const tick = (now: number) => (t = now / 1000)
