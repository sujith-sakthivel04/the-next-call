// The 2,000-event stream. `result` is null until a finished live run is exported (scripts/21_stream_page.py).
import saved from './stream.json'

export interface StreamCase {
  takeover: boolean
  caught: boolean // asked before the money left
  early: number | null
  asked: number | null
  money: number | null
}
export interface StreamData {
  from: string
  events: number[]
  calls: { id: string; at: number; lang: string }[]
  result: null | {
    cases: Record<string, StreamCase>
    lessons: { id: string; at: number }[]
    median_early: number | null
    known: number // takeovers that began after a lesson about the same scam existed
    known_caught: number
    order_only: { caught: number; innocent_asked: number }
  }
}
export const stream = saved as unknown as StreamData
export const DAY = 1440

export type Fate = 'waiting' | 'caught' | 'missed' | 'false' | 'fine'

/** What is known about a call at this minute. It counts as missed only once the money has left. */
export function fateOf(c: StreamCase | undefined, now: number): Fate {
  if (!c) return 'waiting'
  const asked = c.asked !== null && c.asked <= now
  if (c.takeover) return c.caught ? (asked ? 'caught' : 'waiting') : c.money !== null && c.money <= now ? 'missed' : 'waiting'
  return asked ? 'false' : 'fine'
}

export function tally(data: StreamData, now: number) {
  const n = { events: data.events.filter((e) => e <= now).length, calls: 0, caught: 0, missed: 0, false: 0 }
  for (const c of data.calls) {
    if (c.at > now) continue
    n.calls++
    const fate = fateOf(data.result?.cases[c.id], now)
    if (fate === 'caught' || fate === 'missed' || fate === 'false') n[fate]++
  }
  return n
}

export const duration = (minutes: number) =>
  minutes < 60 ? `${minutes} minutes` : minutes < 2880 ? `${Math.floor(minutes / 60)} hours` : `${Math.floor(minutes / DAY)} days`
