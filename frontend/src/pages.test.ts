import { describe, expect, it } from 'vitest'
import { agentStops, held, movesOf } from './agents'
import type { ApiRun, Live } from './api'
import { attempt, excuses, knownOrder, orderMatches } from './fool'
import { about, example, impact } from './impact'
import poison from './poison.json'
import { told, verdicts } from './Poison'
import { fateOf, stream, tally, type StreamData } from './stream'

const run = (id: number, agent: string, case_id: string, steps: string[], more: Partial<ApiRun> = {}) =>
  ({ id, agent_id: `nextcall_${agent}`, case_id, conversation_id: `conv${id}`, message_id: `msg${id}`, steps, failure: null, created_at: `2026-12-30T20:3${id}:00Z`, saved: [], used: [], ...more }) as unknown as ApiRun

describe('the agents’ steps', () => {
  it('reads what went into Meko and what came out', () => {
    const moves = movesOf(
      run(1, 'review', 'CASE-4821', [
        'memory_search in lessons (limit 10): x',
        'found LESSON-1 (memory abc)',
        'memory_search in finished (limit 3): x',
        'Meko returned CASE-3587 (score 0.840, confirmed)',
        'a step nobody has seen before',
      ]),
    )
    expect(moves.map((m) => [m.place, m.read, m.rows.length])).toEqual([['lessons', true, 1], ['finished', true, 1], ['traces', false, 0]])
  })
  it('counts many library calls as one step, and leaves out a record that was not saved', () => {
    const steps = ['1', '2', '3'].map((i) => `saved memory m${i} to finished: past_case CASE-${i}`)
    const moves = movesOf(run(1, 'loader', 'LIBRARY', steps, { message_id: null }))
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ count: 3, text: 'Saved 3 finished calls' })
  })
  it('puts the approval before the lesson was shared, and names no one if it was given later', () => {
    const live = (at: string) =>
      ({ cases: [], runs: [run(1, 'account', 'CASE-1', []), run(2, 'learning', 'LESSON-1', ['saved memory abc to lessons: lesson LESSON-1'])],
        lessons: [{ id: 'LESSON-1', approval: { approved_by: 'HADES', approved_at: at } }] }) as unknown as Live
    const early = agentStops(live('2026-12-30T20:31:30Z'))
    expect(early.map((s) => s.who)).toEqual(['Account', 'HADES', 'Learning'])
    expect(held(early).lessons).toBe(1)
    expect(agentStops(live('2027-01-02T00:00:00Z'))[1]).toMatchObject({ who: 'A person', when: 'not recorded' })
  })
  it('has nothing to show without runs', () => expect(agentStops({ cases: [], lessons: [], runs: null } as unknown as Live)).toEqual([]))
})

describe('try to fool it', () => {
  it('gives the saved result of the final test for the steps each call really had', () => {
    for (const e of excuses) expect([e.id, attempt(e, e.order).caught]).toEqual([e.id, e.flagged])
  })
  it('is caught with the order that worked before, and not with two steps swapped', () => {
    const e = excuses.find((x) => knownOrder(x))!
    const order = knownOrder(e)!
    expect(attempt(e, order).why).toBe('caught')
    expect(attempt(e, [order[1], order[0], ...order.slice(2)]).why).toBe('order')
  })
  it('needs three steps, and lets others come between', () => {
    expect(orderMatches(['a', 'b'], ['a', 'b'])).toBe(false)
    expect(orderMatches(['a', 'x', 'b', 'c'], ['a', 'b', 'c'])).toBe(true)
  })
})

describe('the stream', () => {
  const late = { takeover: true, caught: false, early: null, asked: null, money: 50 }
  it('calls nothing caught or missed before it happens', () => {
    expect(fateOf({ takeover: true, caught: true, early: 10, asked: 40, money: 50 }, 39)).toBe('waiting')
    expect(fateOf(late, 49)).toBe('waiting')
    expect(fateOf(late, 50)).toBe('missed')
    expect(fateOf(undefined, 50)).toBe('waiting')
  })
  it('counts a question asked after the money left as missed', () => {
    const data = { from: '', events: [1, 2, 60], calls: [{ id: 'A', at: 5, lang: 'en' }], result: { cases: { A: { ...late, asked: 55 } }, lessons: [], median_early: null, known: 0, known_caught: 0, order_only: { caught: 0, innocent_asked: 0 } } } as StreamData
    expect(tally(data, 56)).toEqual({ events: 2, calls: 1, caught: 0, missed: 1, false: 0 })
  })
  it('holds the whole stream', () => expect([stream.events.length, stream.calls.length]).toEqual([2000, 48]))
  it('ends on the score of the live run', () => {
    expect(tally(stream, Infinity)).toEqual({ events: 2000, calls: 48, caught: 11, missed: 5, false: 3 })
    expect([stream.result!.known, stream.result!.known_caught]).toEqual([11, 11])
  })
})

describe('poison its memory', () => {
  it('has words for every attack and outcome', () => {
    expect(poison.attacks.map((a) => a.id).sort()).toEqual(Object.keys(told).sort())
    for (const a of poison.attacks) expect(verdicts[a.result]).toBeTruthy()
  })
})

describe('your own bank', () => {
  it('counts only takeovers that repeat a known scam', () => {
    const r = impact(example)
    expect([r.robbed, r.caught.value, r.missed]).toEqual([50, 25, 25])
    expect(r.caught.low).toBeCloseTo(21)
    expect(impact({ ...example, known: 0 }).money.value).toBe(0)
  })
  it('rounds estimates', () => expect([about(2.46), about(248.75), about(9950), about(0)]).toEqual(['2.5', '250', '10,000', '0']))
})
