// The 54 real replies from the final test, as phone lines. scripts/19_landing_data.py writes the data.
import data from './data.json'
import { rnd } from './util.js'

export const L = data.replies
  .map((d) => [rnd(), d])
  .sort((a, b) => a[0] - b[0])
  .map(([, d]) => ({
    lang: d[0],
    text: d[1],
    en: d[2] || d[1],
    robbed: d[3],
    by: d.slice(4, 7),
    knot: d[7],
    y: 0,
    amp: 0,
    ph: 0,
    n: 2 + Math.floor(rnd() * 3),
    px: 0.5,
    tie: 0,
    lit: 0,
    sun: 0,
    off: 0,
  }))
export const N = L.length
export const NAME = { en: 'English', es: 'Spanish', fr: 'French', zh: 'Chinese' }
// [robbed, caught by order alone, by reason alone, by both] for each of the 60 calls
export const CLUES = data.clues
