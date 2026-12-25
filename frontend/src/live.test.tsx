import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { liveStory, loadLive, openSource, switchMemory, type Live, type Source } from './api'
import { fakeApi } from './live.fixtures'
import LiveEvidence from './LiveEvidence'
import LiveStatus from './LiveStatus'
import Scene from './Scene'
import { initial } from './state'
import { sampleStory, type Story } from './story'

const nothing = () => {}

function screen(story: Story, step: number, source: Source = 'live') {
  const html = renderToStaticMarkup(
    <Scene step={step} story={story} source={source} dispatch={nothing} onToggle={nothing} busy={false}
      pick={null} onPick={nothing} onChoose={nothing} onStep={nothing} animate={false} replay={0} />,
  )
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}
const every = (story: Story) => [1, 2, 3, 4, 5].map((n) => screen(story, n)).join(' ')
const evidence = (live: Live) => renderToStaticMarkup(<LiveEvidence live={live} busy={false} onToggle={nothing} />)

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

describe('missing data', () => {
  const bare: Live = {
    cases: [{ id: 'C-1' }, { id: 'C-2' }],
    past: [],
    lesson: null,
  }

  it('shows "not recorded" and fills nothing in', () => {
    const story = liveStory(bare, null)
    const text = every(story) + evidence(bare)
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

  it('says the score is not recorded, and shows one if the API starts sending it', async () => {
    const live = await loadLive(fakeApi().fetch)
    expect(screen(liveStory(live, null), 3)).toContain('Score not recorded')
    live.cases[0].comparisons![0].score = 0.8451
    expect(screen(liveStory(live, null), 3)).toContain('Score 0.845')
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
    expect(step4).toContain('Ask Elena and Daniel: “Fake follow-up question?”')
    expect(step4).not.toContain('Keep monitoring')
    expect(step4).not.toContain('She was told to')
    expect(step4).toContain('Approved by A fake approver, 25 Dec 11:32 UTC.')
    expect(step4).not.toContain('Approve lesson')
  })

  it('shows the cases returned for whichever customer is chosen', async () => {
    const story = liveStory(await loadLive(fakeApi().fetch), 'C-2')
    expect(story.chosen).toBe('C-2')
    expect(screen(story, 3)).toContain('Spacing removed. Only the order is compared.')
    expect(story.notes[2]).toContain('returned these for Daniel')
  })
})

describe('Daniel not flagged', () => {
  it('keeps him out of the columns and the headline', async () => {
    const story = liveStory(await loadLive(fakeApi({ danielFlagged: false }).fetch), null)
    expect(story.landed).toEqual(['Elena said yes.', 'Ask another question.'])
    expect(story.open[1]).toMatchObject({ name: 'Daniel', flagged: false, joins: false, result: 'Keep monitoring' })
    const step4 = screen(story, 4)
    expect(step4).toContain('Ask Elena: “Fake follow-up question?”')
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
    expect(screen(story, 5)).toContain('Elena Keep monitoring')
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

describe('sample data', () => {
  it('makes no network call', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(openSource('sample', fetch)).resolves.toBeNull()
    const story = sampleStory({ ...initial, approved: true })
    for (const step of [1, 2, 3, 4, 5]) screen(story, step, 'sample')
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
