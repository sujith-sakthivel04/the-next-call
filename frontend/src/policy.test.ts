import { describe, expect, it } from 'vitest'
import { daniel, elena, lesson, openCases, pastCases } from './data'
import { lessonState, recommend, supportingCases, unchangedText } from './policy'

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

// Sample dates are written like "24 Dec, 14:20", all in 2026.
const at = (text: string) => Date.parse(text.replace(',', '').replace(/^(\d+ \w+)/, '$1 2026'))

describe('sample data', () => {
  it('drafts, approves and rechecks in order, after everything it is based on', () => {
    const lastBefore = Math.max(
      ...openCases.map((c) => at(c.lastActivity)),
      ...pastCases.map((c) => at(c.date)),
    )
    expect(at(lesson.drafted)).toBeGreaterThan(lastBefore)
    expect(at(lesson.approved)).toBeGreaterThan(at(lesson.drafted))
    expect(at(lesson.rechecked)).toBeGreaterThan(at(lesson.approved))
    expect(lesson.approved.startsWith('25 Dec')).toBe(true)
  })

  it('closes every past case after its last event', () => {
    for (const c of pastCases) {
      const lastEvent = Math.max(...c.events.map((e) => at(e.time)))
      expect(at(`${c.date}, 23:59`), c.id).toBeGreaterThanOrEqual(lastEvent)
    }
  })

  it('takes every quote word for word from that customer’s chat', () => {
    for (const c of [...openCases, ...pastCases]) {
      const said = c.chat.filter((m) => m.from === 'customer')
      expect(said.some((m) => m.text.includes(c.quote.text)), c.id).toBe(true)
    }
  })
})

describe('Daniel’s card', () => {
  const card = (off = none, approved = true) =>
    unchangedText(daniel, lesson, lessonState(lesson, pastCases, off, approved))

  it('mentions the shared order of events while the lesson is in use', () => {
    expect(card()).toBe('Same order of events as the scam, but a different reason.')
  })

  it('says no lesson applies before approval or when the lesson is not in use', () => {
    const noLesson = 'No lesson in use applies to this case.'
    expect(card(none, false)).toBe(noLesson)
    expect(card(without('LESSON-1'))).toBe(noLesson)
    expect(card(without('CASE-3105'))).toBe(noLesson)
  })
})
