import { afterEach, describe, expect, it, vi } from 'vitest'
import { lines } from '../dial'
import { pages } from '../Header'
import { caller } from '../Phone'
import { along, inRing, letGo } from './receiver'

afterEach(() => vi.unstubAllGlobals())

describe('the receiver', () => {
  it('is answered by a press or a lift, and put down by a push', () => {
    expect(letGo(0, 2)).toBe('lift') // a press
    expect(letGo(-90, 90)).toBe('lift')
    expect(letGo(45, 45)).toBe('down')
    expect(letGo(-30, 30)).toBe('back') // not far enough
  })
  it('travels from left to right and back', () => {
    expect(along(0)).toBeCloseTo(-1)
    expect(along(0.25)).toBeCloseTo(0)
    expect(along(0.5)).toBeCloseTo(1)
    expect(along(1)).toBeCloseTo(-1)
  })
  it('rings twice and pauses', () => {
    expect([0.1, 0.55, 0.9, 2, 3.3].map(inRing)).toEqual([true, false, true, false, true])
  })
  it('never calls about the page you are on, and first about what you have not tried', () => {
    for (const [page] of pages) expect(caller(page, [])?.go.page).not.toBe(page)
    expect(caller('stream', [])!.digit).toBe(6)
    expect(caller('stream', [6, 7])!.digit).toBe(8)
    expect(caller('stream', lines.map((l) => l.digit))!.digit).toBe(6) // all tried: it starts again
  })
})
