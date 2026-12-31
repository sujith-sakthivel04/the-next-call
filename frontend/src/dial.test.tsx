import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Dial from './Dial'
import { between, lines, markTried, nextLine, rest, STOP, things, tried, turnOf } from './dial'
import { pages } from './Header'
import { ASKED, CAUGHT } from './impact'
import { attacks, told } from './Poison'
import { stream, tally } from './stream'

const all = lines.flatMap((l) => [l.go, ...l.more])
const page = (first: number | null = null) => renderToStaticMarkup(<Dial onGo={() => {}} back={{ name: 'Stream', href: '#stream', go: () => {} }} first={first} />)
afterEach(() => vi.unstubAllGlobals())

describe('the dial', () => {
  it('has each number once and leads to every page', () => {
    expect(lines.map((l) => l.digit)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 0])
    for (const [id] of pages.filter(([id]) => id !== 'dial')) expect(all.map((g) => g.page)).toContain(id)
    expect(new Set(all.map((g) => g.name)).size).toBe(things)
  })

  it('has every attack on the memory, under the name its page uses', () => {
    const acts = all.filter((g) => g.page === 'poison' && g.act)
    expect(acts.map((g) => g.act).sort()).toEqual(attacks.map((a) => a.id).sort())
    for (const g of acts) expect(g.name).toBe(told[g.act!].title)
  })

  it('says what to do on arrival, wherever the app is still there to say it', () => {
    for (const g of all) if (g.page && g.act !== 'tour') expect(g.hint, g.name).not.toBe('')
  })

  it('quotes the results as they were', () => {
    expect(lines[1].check).toContain(`${CAUGHT.of} coached customers and wrongly flagged ${ASKED.of}`)
    const n = tally(stream, stream.events.at(-1)! + 1e6),
      cases = Object.values(stream.result!.cases),
      robbed = cases.filter((c) => c.takeover).length
    expect(lines[4].check).toContain(`${n.caught} of ${robbed} takeovers`)
    expect(lines[4].check).toContain(`${n.false} of ${cases.length - robbed} genuine`)
    expect(stream.result!.order_only).toMatchObject({ caught: n.caught + 1, innocent_asked: n.false * 5 })
  })

  it('turns each hole to the stop, and further for each next number', () => {
    lines.forEach((_, i) => {
      expect(Math.abs(between(rest(i) + turnOf(i), STOP))).toBeLessThan(1e-9)
      expect(turnOf(i)).toBeGreaterThan(i ? turnOf(i - 1) : 0)
      expect(turnOf(i)).toBeLessThan(360)
    })
    expect(between(179, -179)).toBe(2)
    expect(between(-179, 179)).toBe(-2)
  })

  it('tells what, why and how it was checked, and lists everything below', () => {
    const html = page(7)
    for (const words of ['Poison its memory', lines[6].what, lines[6].why, 'Use it now', 'Dial 8', 'Back to ']) expect(html).toContain(words)
    for (const g of all) expect(page()).toContain(g.name)
  })

  it('remembers what was tried, and offers what was not', () => {
    const kept: Record<string, string> = {}
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => (kept[k] = v) })
    expect(nextLine(null)!.digit).toBe(1)
    markTried(1)
    markTried(3)
    markTried(3)
    expect(tried()).toEqual([1, 3])
    expect(nextLine(2)!.digit).toBe(4)
    lines.forEach((l) => markTried(l.digit))
    expect(nextLine(0)).toBeNull()
    kept.dialled = '{broken'
    expect(tried()).toEqual([])
  })

  it('works where nothing can be stored', () => {
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') } })
    expect(() => markTried(4)).not.toThrow()
    expect(tried()).toEqual([])
  })

})
