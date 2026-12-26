// Small helpers every part of the landing page uses.
export { clamp, CREAM, HOT, mix, rgba, smooth, still, SUN, t, tick } from '../look/util'

export const $ = (id) => document.getElementById(id)
export const all = (query, root = document) => [...root.querySelectorAll(query)]

// The same "random" layout on every visit.
let seed = 11
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
