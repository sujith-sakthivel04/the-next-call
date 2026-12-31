import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Answer from './Answer'
import { changeDemo, decisionChoices, falseAlarm, firstSource, liveCalls, liveStory, loadDecision, loadLive, mainLesson, matchedIds, openSource, questionsHeadline, switchMemory, walkthrough, type Live } from './api'
import Compare from './Compare'
import Decide from './Decide'
import Decisions from './Decisions'
import Drawer from './Drawer'
import { decision, fakeApi } from './live.fixtures'
import LiveStatus from './LiveStatus'
import Memory from './Memory'
import Questions from './Questions'
import Remember from './Remember'
import Safe from './Safe'
import { initial } from './state'
import { sampleCalls, sampleStory, type Call, type Story } from './story'
import { tourStops } from './tour'

const nothing = () => {}

const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

/** One part of the calls page as text: 1 the calls, 2 the memory, 3 the comparison, 4 the switchboard. */
function screen(story: Story, part: number, calls: { open: Call[]; past: Call[] } = { open: [], past: [] }) {
  return words(
    renderToStaticMarkup(
      [
        <Answer story={story} calls={calls.open} pick={null} onPick={nothing} onTour={nothing} touring={false} />,
        <Remember story={story} past={calls.past} live found onSearch={nothing} onChoose={nothing} onOpen={nothing} />,
        <Compare story={story} onChoose={nothing} onOpen={nothing} play={false} />,
        <Decide story={story} busy={false} changes={[]} onApprove={nothing} onWithdraw={nothing} onToggle={nothing} />,
      ][part - 1],
    ),
  )
}
const every = (story: Story, calls?: { open: Call[]; past: Call[] }) => [1, 2, 3, 4].map((n) => screen(story, n, calls)).join(' ')
const questions = (live: Live) => words(renderToStaticMarkup(<Questions live={live} />))
const memory = (live: Live) => words(renderToStaticMarkup(<Memory story={liveStory(live, null)} past={liveCalls(live).past} live={live} onOpen={nothing} />))
const drawer = (call: Call) => words(renderToStaticMarkup(<Drawer opened={{ call, x: 0, y: 0 }} busy={false} onClose={nothing} onToggle={nothing} />))

/** Words that exist only in the sample data or were written for it. */
const sampleOnly = ['She was told to', 'broken screen', 'se me cayó', 'furniture', 'One of them is being robbed']

afterEach(() => vi.unstubAllGlobals())

describe('the API is down', () => {
  it.each([
    ['no answer', async () => Promise.reject(new TypeError('refused')), 'The API did not answer.'],
    ['an error', async () => new Response('', { status: 500 }), 'The API answered 500 for /cases.'],
    ['a web page', async () => new Response('<!doctype html>'), 'could not be read'],
    ['the wrong shape', async () => new Response('{}'), 'is not a list'],
  ])('%s is reported', async (_, fetch, message) => {
    await expect(loadLive(fetch as typeof globalThis.fetch)).rejects.toThrow(message)
  })

  it('says so on screen and shows no sample text in its place', () => {
    const html = renderToStaticMarkup(<LiveStatus error="The API did not answer." onRetry={nothing} />)
    expect(html).toContain('The recorded run is not available.')
    expect(html).toContain('The API did not answer.')
    for (const text of ['Elena', 'Daniel', ...sampleOnly]) expect(html).not.toContain(text)
  })
})

describe('what the app opens on', () => {
  const answers = (status: number) => (async () => new Response('{"changed":false}', { status })) as typeof fetch

  it('is the recorded live run in the public demo, and the sample data without it', async () => {
    expect(await firstSource(answers(200), true)).toBe('live')
    expect(await firstSource(answers(404), true)).toBe('sample')
  })

  it('is never sample data in place of a published demo that fails', async () => {
    expect(await firstSource(answers(500), true)).toBe('live')
    expect(await firstSource(answers(500), false)).toBe('sample') // on a developer's own screen
  })
})

describe('missing data', () => {
  const bare: Live = {
    cases: [{ id: 'C-1' }, { id: 'C-2' }],
    past: [],
    lessons: [],
    checks: [],
    explained: {},
  }

  it('shows "not recorded" and fills nothing in', () => {
    const story = liveStory(bare, null)
    const text = every(story, liveCalls(bare)) + memory(bare) + questions(bare)
    for (const part of ['Name not recorded', 'Decision not recorded', 'not recorded', 'Lesson: not recorded']) {
      expect(text).toContain(part)
    }
    for (const word of ['Elena', 'Daniel', 'Keep monitoring', ...sampleOnly]) expect(text).not.toContain(word)
    expect(story.open.every((c) => !c.flagged)).toBe(true)
  })

  it('keeps a retrieved case it was not sent, marked as not recorded', async () => {
    const api = fakeApi()
    const live = await loadLive(api.fetch)
    const story = liveStory({ ...live, past: [] }, null)
    expect(story.considered.map((c) => c.id)).toEqual(['P-1', 'P-2', 'lib-7'])
    expect(story.considered[0].quote.text).toBe('not recorded')
    expect(screen(story, 3)).toContain('Outcome not recorded')
  })

  it('shows a score, reason and order only where they are recorded', async () => {
    const live = await loadLive(fakeApi().fetch)
    const step3 = (l: Live) => screen(liveStory(l, null), 3).replaceAll('\u00a0', ' ')
    expect(step3(live)).toContain('Same reason, same order. Meko score 0.845.')
    Object.assign(live.explained['C-1'].closest![0], { score: null, same_reason: null, order_matches: null })
    expect(step3(live)).toContain('Reason not recorded, order not recorded. Meko score not recorded.')
    expect(step3({ ...live, explained: {} })).not.toContain('0.8')
  })

  it('shows the whole chat as the quote if the chat was not read', async () => {
    const live = await loadLive(fakeApi().fetch)
    expect(liveStory(live, null).open[0].quote.text).toBe('Elena fake story.')
    live.cases[0].reading = null
    expect(liveStory(live, null).open[0].quote.text).toBe('Elena fake story. Elena fake yes.')
  })

  it('shows a library case, which has no date', async () => {
    const live = await loadLive(fakeApi().fetch)
    expect(screen(liveStory(live, null), 3)).toContain('Library case lib-7')
  })
})

describe('Daniel flagged, as in the saved run', () => {
  it('says so in the headline, his result and the columns', async () => {
    const story = liveStory(await loadLive(fakeApi({ danielFlagged: true }).fetch), null)
    expect(story.landed).toEqual(['Both said yes.', 'Both get another question.'])
    expect(story.open.map((c) => [c.name, c.flagged, c.joins])).toEqual([['Elena', true, true], ['Daniel', true, true]])
    const step4 = screen(story, 4)
    expect(step4).toContain('Both said yes.')
    expect(step4).toContain('Ask Elena and Daniel: Fake follow-up question?')
    expect(step4).not.toContain('Keep monitoring')
    expect(step4).not.toContain('She was told to')
    expect(step4).toContain('LESSON-9, approved by A fake approver, 25 Dec 11:32 UTC.')
    expect(step4).not.toContain('Approve lesson')
  })

  it('shows the cases returned for whichever customer is chosen', async () => {
    const story = liveStory(await loadLive(fakeApi().fetch), 'C-2')
    expect(story.chosen).toBe('C-2')
    expect(screen(story, 3)).toContain('Daniel, on the line now')
    expect(story.notes[2]).toContain('returned these for Daniel')
  })
})

describe('why a decision was made', () => {
  it('uses the matched cases the decision records, and its reason only for older decisions', async () => {
    const [{ latest_decision: old }] = (await loadLive(fakeApi().fetch)).cases
    expect(matchedIds(old!)).toEqual(['P-1', 'P-2'])
    expect(matchedIds({ ...old!, evidence: { ...old!.evidence, matched_case_ids: ['P-2'] } })).toEqual(['P-2'])
    expect(matchedIds({ ...old!, evidence: { ...old!.evidence, matched_case_ids: [] } })).toEqual([])
  })

  it('shows how each call was read, how it ended and its whole chat', async () => {
    const { open, past } = liveCalls(await loadLive(fakeApi().fetch))
    for (const text of ['Elena fake reading.', 'Elena fake yes.', 'memory-C-1']) expect(drawer(open[0])).toContain(text)
    for (const text of ['P-1 fake note', 'P-1 fake reading.', 'P-1 fake yes.', 'New phone signed in']) expect(drawer(past[0])).toContain(text)
  })

  it('keeps every finished call, and lets only the ones the run used be switched off', async () => {
    const live = await loadLive(fakeApi().fetch)
    live.past.push({ id: 'lib-8', is_library: true })
    const { past } = liveCalls(live)
    expect(past.map((c) => [c.item.id, c.item.switchable])).toEqual([['P-1', true], ['P-2', true], ['lib-7', true], ['lib-8', false]])
    expect(memory(live)).toContain('4 calls')
    expect(memory(live)).toContain('Fake lesson statement.')
  })

  it('has a page for the decisions', async () => {
    const live = await loadLive(fakeApi().fetch)
    expect(words(renderToStaticMarkup(<Decisions live={live} />))).toContain('Elena Ask another question')
  })

  it('sets a case aside for its order, by what the API says', async () => {
    const live = await loadLive(fakeApi({ danielFlagged: false }).fetch)
    live.cases[1].latest_decision!.evidence!.matched_case_ids = []
    live.explained['C-2'].closest![0].order_matches = false
    const [first] = liveStory(live, 'C-2').considered
    expect(first.aside).toEqual({ pass: 2, label: 'Different order' })
  })

  it('tells the lesson the newest decision used, and says if it is no longer in use', async () => {
    const live = await loadLive(fakeApi().fetch)
    live.lessons.unshift({ id: 'LESSON-1', statement: 'Another lesson.' })
    expect(mainLesson(live)?.id).toBe('LESSON-9')
    Object.assign(live.lessons[1], { status: 'retired', last_change: { status: 'retired', reason: 'Fake doubt.', changed_by: 'B' } })
    const step4 = liveStory(live, null)
    expect(step4.headlines[3]).toBe('The lesson was retired.')
    expect(step4.lesson.status).toContain('Retired by B: Fake doubt.')
  })
})

describe('the questions page', () => {
  it('shows which question is wearing out, and what is suggested instead', async () => {
    const live = await loadLive(fakeApi().fetch)
    const text = questions(live)
    for (const part of ['One question is wearing out.', 'Wearing out', '2 takeovers got past it', '1 finished case with the answer not recorded',
      '2 separate takeovers with New phone, then Password reset, then New payee', 'P-1 fake yes.', 'LESSON-9 covers it: approved.',
      'Suggested now for Elena and Daniel']) expect(text).toContain(part)
  })

  it('follows the switches', async () => {
    const api = fakeApi()
    const text = questions(await switchMemory(api.fetch, await loadLive(api.fetch), 'P-1', false))
    expect(text).toContain('No question is wearing out.')
    expect(text).toContain('Fooled once')
    expect(text).not.toContain('Suggested now')
  })

  it('takes the verdict from the API, never from the counts', async () => {
    const live = await loadLive(fakeApi().fetch)
    live.checks[0].status = 'no recorded failure'
    expect(questionsHeadline(live)).toBe('No question is wearing out.')
  })

  it('does not pass off the reason as the answer', async () => {
    const live = await loadLive(fakeApi().fetch)
    live.past[0].chat = live.past[0].chat!.slice(0, 1)
    expect(questions(live)).toContain('Exact words not recorded')
    expect(questions(live)).not.toContain('P-1 fake chat.')
  })

  it('names the cases that do not fit', async () => {
    const live = await loadLive(fakeApi().fetch)
    live.checks[0].situations[0].case_ids = ['P-1', 'P-2', 'X-3', 'X-4', 'X-5', 'X-6']
    expect(questions(live)).toContain('And 2 more: X-5, X-6')
  })
})

describe('the public demo', () => {
  it('lets a visitor take the approval away, give it, and start again', async () => {
    const api = fakeApi({ demo: true })
    const first = await loadLive(api.fetch)
    expect(first.demo).toEqual({ changed: false })
    expect(screen(liveStory(first, null), 4)).toContain('Take the approval away')

    const without = await changeDemo(api.fetch, first, 'withdraw')
    const story = liveStory(without, null)
    expect(story.headlines[3]).toBe('A person decides.')
    expect(story.lesson.canApprove).toBe(true)
    expect(story.open.map((c) => c.result)).toEqual(['Keep monitoring', 'Keep monitoring'])
    expect(screen(story, 4)).toContain('Approve lesson')

    const again = await changeDemo(api.fetch, without, 'approve')
    expect(liveStory(again, null).open[0].flagged).toBe(true)
    expect((await changeDemo(api.fetch, again, 'restart')).demo).toEqual({ changed: false })
  })

  it('cannot approve while one of the two cases is switched off', async () => {
    const api = fakeApi({ demo: true })
    const without = await changeDemo(api.fetch, await loadLive(api.fetch), 'withdraw')
    expect(liveStory(await switchMemory(api.fetch, without, 'P-1', false), null).lesson.canApprove).toBe(false)
  })

  it('is nowhere else: no button, and nothing is sent', async () => {
    const api = fakeApi()
    const live = await loadLive(api.fetch)
    expect(live.demo).toBeNull()
    expect(every(liveStory(live, null))).not.toMatch(/Approve lesson|Take the approval away/)
    await expect(changeDemo(api.fetch, live, 'approve')).rejects.toThrow('Nothing can be approved here')
    expect(api.calls.every((c) => c.startsWith('GET '))).toBe(true)
  })
})

describe('one decision, step by step', () => {
  it('lists each time a decision changed, and skips repeats', async () => {
    const live = await loadLive(fakeApi().fetch)
    const c = live.cases[0]
    c.decisions = [decision('C-1', false, 1), decision('C-1', false, 2), decision('C-1', true, 3), decision('C-1', true, 4)]
    expect(decisionChoices(live).filter((d) => d.customer === 'Elena').map((d) => [d.id, d.result])).toEqual([
      [3, 'Ask another question'], [1, 'Keep monitoring'],
    ])
  })

  it('shows searches, scores, what counted and the rule, as saved', async () => {
    const api = fakeApi()
    const live = await loadLive(api.fetch)
    const found = await loadDecision(api.fetch, 1)
    found.trace!.steps = ['memory_search in finished (limit 3): fake query', 'knowledgebase_search: fake ask', 'other']
    const w = walkthrough(live, found)!
    expect(w.searches).toEqual([{ where: 'finished cases', query: 'fake query' }, { where: 'the fraud playbook', query: 'fake ask' }])
    expect(w.closest.map((c) => [c.id, c.score, c.counted])).toEqual([['P-1', 0.8451, true], ['P-2', 0.8, true], ['lib-7', null, false]])
    expect([w.customer, w.passed, w.ask?.question]).toEqual(['Elena', 'and passed.', 'Fake follow-up question?'])
  })

  it('fills nothing in where nothing was saved', async () => {
    const live = await loadLive(fakeApi().fetch)
    const w = walkthrough(live, { decision: { id: 1, case_id: 'C-1', result: 'monitor' } })!
    expect(w).toMatchObject({ rule: 'not recorded', searches: [], closest: [], steps: [], ask: null, conversation: 'not recorded' })
  })
})

describe('Daniel not flagged', () => {
  it('keeps him out of the columns and the headline', async () => {
    const story = liveStory(await loadLive(fakeApi({ danielFlagged: false }).fetch), null)
    expect(story.landed).toEqual(['Elena said yes.', 'Ask another question.'])
    expect(story.open[1]).toMatchObject({ name: 'Daniel', flagged: false, joins: false, result: 'Keep monitoring' })
    const step4 = screen(story, 4)
    expect(step4).toContain('Ask Elena: Fake follow-up question?')
    expect(step4).toContain('Daniel Keep monitoring')
  })
})

describe('a memory switched off and on', () => {
  it('asks the API and shows the decisions it returns', async () => {
    const api = fakeApi()
    const before = await loadLive(api.fetch)

    const off = await switchMemory(api.fetch, before, 'P-1', false)
    expect(api.calls).toContain('PUT /memories/P-1')
    const story = liveStory(off, null)
    expect(story.open.map((c) => c.result)).toEqual(['Keep monitoring', 'Keep monitoring'])
    expect(story.landed).toBeUndefined()
    expect(story.lesson.support).toBe('Only 1 of 2 confirmed cases switched on.')
    expect(screen(story, 4)).toContain('Elena Keep monitoring')
    expect(story.core.find((c) => c.id === 'P-1')).toMatchObject({ off: true, switchable: true })

    const on = liveStory(await switchMemory(api.fetch, off, 'P-1', true), null)
    expect(on.open.map((c) => c.result)).toEqual(['Ask another question', 'Ask another question'])
    expect(on.lesson.support).toBe('Two earlier customers also said yes. Both were takeovers.')
  })

  it('never sends approve, recheck or reset', async () => {
    const api = fakeApi()
    await switchMemory(api.fetch, await loadLive(api.fetch), 'P-2', false)
    expect(api.calls.filter((c) => !c.startsWith('GET '))).toEqual(['PUT /memories/P-2'])
  })
})

describe('the guided story', () => {
  it('says only what the loaded run shows', async () => {
    const api = fakeApi({ demo: true })
    const live = await loadLive(api.fetch)
    const said = (l: Live) => tourStops(liveStory(l, null), l.past.length).map((s) => s.say).join(' ')
    expect(said(live)).toContain('3 finished calls are on record')
    expect(said(live)).toContain('2 of them match')
    expect(said(live)).toContain('one better question: Fake follow-up question?')
    expect(said(await changeDemo(api.fetch, live, 'withdraw'))).toContain('Now it is your turn')
    for (const text of sampleOnly) expect(said(live)).not.toContain(text)
  })
})

describe('sample data', () => {
  it('makes no network call', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(openSource('sample', fetch)).resolves.toBeNull()
    const story = sampleStory({ ...initial, approved: true })
    every(story, sampleCalls(initial))
    expect(fetch).not.toHaveBeenCalled()
  })

  it('reaches the network through one file only', () => {
    const sources = import.meta.glob(['./*.ts', './*.tsx', '!./*.test.*', '!./*.fixtures.ts'], {
      query: '?raw', import: 'default', eager: true,
    }) as Record<string, string>
    const callers = Object.keys(sources).filter((f) => /\bfetch\b/.test(sources[f].replace(/\/\/.*|\/\*[\s\S]*?\*\/|typeof fetch/g, '')))
    expect(callers.sort()).toEqual(['./hooks.ts']) // passes it to api.ts, which only calls it for the recorded run
    expect(sources['./hooks.ts']).toContain('openSource(source, fetch)')
  })
})

describe('odd records on screen', () => {
  it('one open case is called one customer', async () => {
    const live = await loadLive(fakeApi().fetch)
    const html = screen(liveStory(live, null), 1, { open: liveCalls(live).open.slice(0, 1), past: [] })
    expect(html).toContain('One customer is on the line')
  })

  it('a case with no recorded outcome is not coloured as genuine', async () => {
    const live = await loadLive(fakeApi().fetch)
    const unknown = { ...live, past: live.past.map((p) => ({ ...p, outcome: null })) }
    const html = renderToStaticMarkup(<Remember story={liveStory(unknown, null)} past={liveCalls(unknown).past} live found onSearch={nothing} onChoose={nothing} onOpen={nothing} />)
    expect(html).toContain('Outcome not recorded')
    expect(html).not.toContain('class="jade"')
  })
})

/** The fake customers, with Daniel under the id he has in the run. */
async function withDaniel(options: Parameters<typeof fakeApi>[0] = {}) {
  const live = await loadLive(fakeApi(options).fetch)
  const text = JSON.stringify(live).replaceAll('"C-2"', '"CASE-4423"')
  return JSON.parse(text) as Live
}

describe('the false alarm', () => {
  it('is named beside the recommendation, with Gemini’s reason and the test’s number', async () => {
    const live = await withDaniel()
    const story = liveStory(live, null)
    const html = words(screen(story, 4))
    expect(html).toContain('Daniel is a false alarm.')
    expect(html).toContain('1 false alarm among 40 genuine customers')
    const reasons = live.explained['CASE-4423'].closest!.filter((c) => story.falseAlarm!.reasons.some((r) => r.about === c.case_id))
    expect(reasons.length).toBeGreaterThan(0)
    for (const r of reasons) expect(html).toContain(r.why!)
    expect(story.open.find((c) => c.name === 'Daniel')!.result).toBe('Ask another question') // shown as it was
    expect(tourStops(story, 3).at(-1)!.say).toContain('false alarm')
  })

  it('is gone when Daniel is not flagged, and never about Elena or the sample', async () => {
    const calm = await withDaniel({ danielFlagged: false })
    expect(liveStory(calm, null).falseAlarm).toBeUndefined()
    expect(words(screen(liveStory(calm, null), 4))).not.toContain('false alarm')
    expect(falseAlarm(calm, calm.explained['C-1'])).toBeUndefined()
    expect(sampleStory({ ...initial, approved: true }).falseAlarm).toBeUndefined()
  })

  it('says so when the reason was not recorded', async () => {
    const live = await withDaniel()
    live.explained['CASE-4423'].closest = null
    expect(words(screen(liveStory(live, null), 4))).toContain('Gemini’s reason: not recorded.')
  })

  it('is part of the replayed decision', async () => {
    const live = await withDaniel()
    expect(walkthrough(live, live.explained['CASE-4423'])!.falseAlarm!.name).toBe('Daniel')
    expect(walkthrough(live, live.explained['C-1'])!.falseAlarm).toBeUndefined()
  })
})

describe('a live run on this computer', () => {
  it('names the reviewer, and offers neither taking the approval back nor starting again', async () => {
    const api = fakeApi({ demo: true })
    const live = { ...(await loadLive(api.fetch)), demo: { changed: false, reviewer: 'Asha' } }
    const story = liveStory(live, null)
    expect(story.lesson.canWithdraw).toBe(false)
    expect(story.notes.join(' ')).toContain('recorded under the name Asha')
    expect((await switchMemory(api.fetch, live, 'P-1', false)).demo).toEqual({ changed: false, reviewer: 'Asha' })
  })
})

describe('Meko’s view of its own searches', () => {
  const learnings = { searches: 4, strong: 3, quality_pct: 75, bands: { high: 3, mid: 1, low: 0 }, to_do: ['Fake advice'], since: '2026-12-14', read_at: '2026-12-28T06:00:00Z' }
  it('is shown as saved, or as not recorded', async () => {
    const live = await loadLive(fakeApi().fetch)
    expect(live.learnings).toBeNull()
    expect(memory(live)).toContain('Meko’s view of its own searches: not recorded in this run.')
    expect(memory({ ...live, learnings })).toContain('Meko counted 4 playbook searches. 3 found a strong match.')
    expect(memory({ ...live, learnings })).toContain('Fake advice')
    expect(memory({ ...live, learnings: { ...learnings, searches: 0 } })).toContain('had not counted any')
  })

  it('counts one playbook question once, whichever search answered it', async () => {
    const live = await loadLive(fakeApi().fetch)
    const found = live.explained['C-1']
    found.trace!.steps = ['context_search in the playbook: fake ask', 'context_search found 0 questions, match quality low', 'knowledgebase_search: fake ask']
    expect(walkthrough(live, found)!.searches).toEqual([{ where: 'the fraud playbook', query: 'fake ask' }])
  })
})

describe('a case that is left to a person', () => {
  const review = (live: Live, ids: string[]): Live => ({
    ...live,
    cases: live.cases.map((c) => (ids.includes(c.id) ? { ...c, latest_decision: { ...c.latest_decision!, result: 'human_review', reason: 'Fake failure.' } } : c)),
  })

  it('is said on the Calls page, with why, and nothing says that all is calm', async () => {
    const story = liveStory(review(await loadLive(fakeApi().fetch), ['C-1', 'C-2']), null)
    const html = words(screen(story, 4))
    for (const name of ['Elena', 'Daniel']) expect(html).toContain(`A person must look at ${name}’s case.`)
    expect(html).toContain('Why: Fake failure.')
    expect(html).not.toMatch(/Nobody is asked|No one is asked|false alarm/)
    expect(tourStops(story, 3).at(-1)!.say).toContain('A person must look at the case of Elena and Daniel.')
  })

  it('stands beside another customer’s question', async () => {
    const html = words(screen(liveStory(review(await loadLive(fakeApi().fetch), ['C-2']), null), 4))
    expect(html).toContain('Ask Elena')
    expect(html).toContain('A person must look at Daniel’s case.')
  })

  it('is not mentioned otherwise', async () => {
    expect(words(screen(liveStory(await loadLive(fakeApi().fetch), null), 4))).not.toContain('A person must look')
  })
})

describe('when the server is away for a moment', () => {
  const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })
  it('reads again until it is back, and gives up in the end', async () => {
    const f = vi.fn().mockRejectedValueOnce(new Error('away')).mockResolvedValueOnce(answer(503)).mockResolvedValueOnce(answer(200, { id: 7 }))
    expect(await loadDecision(f as unknown as typeof fetch, 7)).toEqual({ id: 7 })
    const gone = vi.fn().mockImplementation(async () => answer(503))
    await expect(loadDecision(gone as unknown as typeof fetch, 7)).rejects.toThrow('503')
    expect(gone).toHaveBeenCalledTimes(4)
  })
  it('does not ask again after a clear answer, and never repeats a change', async () => {
    const f = vi.fn().mockImplementation(async () => answer(404))
    await expect(loadDecision(f as unknown as typeof fetch, 7)).rejects.toThrow('404')
    expect(f).toHaveBeenCalledTimes(1)
    const down = vi.fn().mockRejectedValue(new Error('away'))
    await expect(switchMemory(down as unknown as typeof fetch, {} as Live, 'CASE-1', false)).rejects.toThrow('did not answer')
    expect(down).toHaveBeenCalledTimes(1)
  })
})

it('says so when a page breaks, instead of going blank', () => {
  const broken = new Safe({ children: 'fine' })
  expect(broken.render()).toBe('fine')
  broken.state = Safe.getDerivedStateFromError()
  expect(renderToStaticMarkup(broken.render() as ReactElement)).toContain('This page stopped working')
})
