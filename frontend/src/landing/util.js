// Small helpers every part of the landing page uses.

export const $ = (id) => document.getElementById(id)
export const all = (query, root = document) => [...root.querySelectorAll(query)]
export const still = matchMedia('(prefers-reduced-motion:reduce)').matches
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const smooth = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t))

export const CREAM = [255, 244, 220]
export const HOT = [255, 122, 89]
export const SUN = [255, 212, 71]
export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
export const rgba = (c, a) => `rgba(${c},${a})`

// The same "random" layout on every visit.
let seed = 11
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

// Seconds, moved on once per frame by main.js.
export let t = 0
export const tick = (now) => (t = now / 1000)
