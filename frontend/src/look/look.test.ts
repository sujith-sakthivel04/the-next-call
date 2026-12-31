import { expect, test } from 'vitest'
import { letters } from './loud'
import { around, roundOf } from './strings'
import { opening } from './turn'

test('the border of a button is one closed line that points outwards', () => {
  const [w, h, r] = [180, 50, 24],
    all = roundOf(w, h, r)
  let [px, py] = around(all, w, h, r)
  for (let u = 0; u < all; u += 1) {
    const [x, y, nx, ny] = around(u, w, h, r)
    expect(Math.hypot(x - px, y - py)).toBeLessThan(1.6)
    expect(Math.hypot(nx, ny)).toBeCloseTo(1)
    expect((x - w / 2) * nx + (y - h / 2) * ny).toBeGreaterThan(0)
    ;[px, py] = [x, y]
  }
})

test('a page change starts as a closed line and ends with the whole window open', () => {
  expect(new Set([0, 0.3, 1].map((p) => opening(p, 0.5, 0.5).length)).size).toBe(1) // or it could not move
  const heights = (p: number) => opening(p, 0.3, 0.6).map((s) => +s.match(/calc\(([-\d.]+)%/)![1])
  expect(new Set(heights(0))).toEqual(new Set([60]))
  const open = heights(1)
  expect(Math.max(...open.slice(0, 25))).toBeLessThan(0)
  expect(Math.min(...open.slice(25))).toBeGreaterThan(100)
})

test('a headline keeps its words', () => {
  const text = 'Go down the line.'
  expect(letters(text).map((w) => w.join('')).join(' ')).toBe(text)
})
