import { describe, expect, it } from 'vitest'
import { daniel, elena, lesson, pastCases } from './data'
import { recommend, supportingCases } from './policy'

const none = new Set<string>()
const without = (...ids: string[]) => new Set(ids)
const ask = (off = none, approved = true, past = pastCases) =>
  recommend(elena, lesson, past, off, approved)

describe('policy', () => {
  it('keeps monitoring until a person approves the lesson', () => {
    expect(ask(none, false)).toBe('monitor')
    expect(ask(none, true)).toBe('ask_another_question')
  })

  it('leaves Daniel unchanged: same order of events, different reason', () => {
    expect(recommend(daniel, lesson, pastCases, none, true)).toBe('monitor')
  })

  it('is supported by the French and Chinese cases only', () => {
    expect(supportingCases(lesson, pastCases, none).map((c) => c.id)).toEqual(['CASE-3105', 'CASE-3587'])
  })
})

describe('two-case rule and duplicates', () => {
  it('counts two reports of one incident once', () => {
    const first = pastCases.find((c) => c.id === 'CASE-3105')!
    const past = [first, { ...first, id: 'CASE-9999' }]
    expect(supportingCases(lesson, past, none)).toHaveLength(1)
    expect(ask(none, true, past)).toBe('monitor')
  })
})

describe('memory removal', () => {
  it.each(['CASE-3105', 'CASE-3587', 'LESSON-1'])('turning off %s returns Elena to monitoring', (id) => {
    expect(ask(without(id))).toBe('monitor')
  })

  it.each(['CASE-2968', 'CASE-3342', 'CASE-3790'])('turning off unrelated %s changes nothing', (id) => {
    expect(ask(without(id))).toBe('ask_another_question')
  })

  it('comes back when the memory is switched on again', () => {
    expect(ask(without('CASE-3105'))).toBe('monitor')
    expect(ask()).toBe('ask_another_question')
  })
})
