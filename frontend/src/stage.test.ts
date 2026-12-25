import { describe, expect, it } from 'vitest'
import { daniel, elena, lesson, pastCases } from './data'
import { recommend } from './policy'
import { arrange, equalPositions, fate, isFaded, PHASE_MS, shortName, SNAP_MS, supportSentence, type Phase } from './stage'
import { initial, reducer, type Action, type State } from './state'

const asks = (s: State) => recommend(elena, lesson, pastCases, s.off, s.approved) === 'ask_another_question'
const run = (...actions: Action[]) => actions.reduce(reducer, initial)
const toggle = (id: string): Action => ({ type: 'toggle', id })

const sources = import.meta.glob(['./*.tsx', './*.ts', '!./*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

describe('approval', () => {
  it('happens only on the approve action', () => {
    expect(initial.approved).toBe(false)
    expect(run(toggle('CASE-2968'), toggle('CASE-2968'), { type: 'reset' }).approved).toBe(false)
    expect(run({ type: 'approve' }).approved).toBe(true)
  })

  it('is refused while the lesson lacks two cases', () => {
    expect(run(toggle('CASE-3105'), { type: 'approve' }).approved).toBe(false)
  })

  it('is sent from one place only: the click on the Approve button', () => {
    const senders = Object.entries(sources).flatMap(([file, code]) =>
      [...code.matchAll(/dispatch\(\{ type: 'approve' \}\)/g)].map(() => file),
    )
    expect(senders).toEqual(['./App.tsx'])
    expect(sources['./App.tsx']).toMatch(/onApprove=\{\(\) => \(source === 'sample' \? dispatch/)
    expect(sources['./Scene.tsx'].match(/onApprove\}/g)).toHaveLength(1)
    expect(sources['./Scene.tsx']).toMatch(/onClick=\{onApprove\}[\s\S]{0,300}Approve lesson/)
  })
})

describe('the two filtering passes', () => {
  const faded = (phase: Phase) => pastCases.filter((c) => isFaded(c, lesson, phase)).map((c) => c.id)

  it('fades different reasons first, then the different order', () => {
    expect(faded(0)).toEqual([])
    expect(faded(1)).toEqual(['CASE-2968', 'CASE-3342'])
    expect(faded(2)).toEqual(['CASE-2968', 'CASE-3342', 'CASE-3790'])
  })

  it('leaves the French and Chinese cases, for any number of past cases', () => {
    expect(arrange(pastCases, lesson).compared.map((c) => c.id)).toEqual(['CASE-3105', 'CASE-3587'])
    const many = [...pastCases, ...pastCases.map((c) => ({ ...c, id: `${c.id}-b` }))]
    expect(arrange(many, lesson).compared).toHaveLength(4)
    expect(arrange([], lesson)).toEqual({ compared: [], aside: [] })
  })

  it('never fades Elena, and keeps Daniel apart by reason alone', () => {
    expect(fate(elena, lesson)).toBe('compared')
    expect(fate(daniel, lesson)).toBe('different_reason')
  })
})

describe('equal spacing', () => {
  it('puts the same step of every case at the same place', () => {
    expect(equalPositions(3)).toEqual([0, 0.5, 1])
    for (const c of [elena, ...arrange(pastCases, lesson).compared]) {
      expect(equalPositions(c.events.length), c.id).toEqual([0, 0.5, 1])
    }
    expect(equalPositions(1)).toEqual([0])
  })
})

describe('the three switches', () => {
  it.each(['CASE-3105', 'CASE-3587', 'LESSON-1'])('%s off reverses Elena, and on restores her', (id) => {
    const approved = run({ type: 'approve' })
    expect(asks(approved)).toBe(true)
    const off = reducer(approved, toggle(id))
    expect(asks(off)).toBe(false)
    expect(asks(reducer(off, toggle(id)))).toBe(true)
  })
})

describe('the wording', () => {
  it('counts the supporting cases, and says when there are too few', () => {
    expect(supportSentence(2)).toBe('Two earlier customers also said yes. Both were takeovers.')
    expect(supportSentence(3)).toBe('Three earlier customers also said yes. All were takeovers.')
    expect(supportSentence(1)).toBe('Only 1 of 2 confirmed cases switched on.')
  })

  it('labels events in plain words', () => {
    expect(Object.values(shortName)).toEqual(['SIM changed', 'New phone', 'Password reset', 'New payee', 'Limit raised'])
  })
})

describe('step 3 timing', () => {
  it('takes about six seconds and leaves time to read each caption', () => {
    const gaps = PHASE_MS.map((ms, i) => ms - (PHASE_MS[i - 1] ?? 0))
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1200)
    expect(PHASE_MS.at(-1)! + SNAP_MS).toBeGreaterThanOrEqual(5500)
    expect(PHASE_MS.at(-1)! + SNAP_MS).toBeLessThanOrEqual(6500)
  })
})
