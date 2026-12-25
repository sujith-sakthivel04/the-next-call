import { describe, expect, it } from 'vitest'
import { elena, pastCases } from './data'
import { duration, positions } from './timeline'

describe('event lines', () => {
  it('spaces marks by the real time between events', () => {
    expect(duration(elena.events)).toBe(28)
    expect(positions(elena.events)).toEqual([0, 11 / 28, 1])
  })

  it('puts cases on one scale without moving any event to make it match', () => {
    const chinese = pastCases.find((c) => c.id === 'CASE-3587')!
    expect(positions(elena.events, 36)).toEqual([0, 11 / 36, 28 / 36])
    expect(positions(chinese.events, 36)).toEqual([0, 13 / 36, 24 / 36])
  })
})
