// The rule of the final test, for the page where a visitor plays the scammer. The excuses, the calls Meko found closest
// and Gemini's answers are saved ones (scripts/20_fool_data.py). Only the order of events is worked out here.
import saved from './fool.json'

export interface Excuse {
  id: string
  lang: string
  text: string
  english: string
  order: string[] // the events this call really had
  flagged: boolean // what the final test said about it
  closest: { id: string; lang: string; takeover: boolean; order: string[]; same: boolean | null; why: string }[]
}
export const excuses = saved as Excuse[]
export const steps = ['sim_change', 'device_registered', 'password_reset', 'limit_increase', 'payee_added']

/** As in src/nextcall/order.py: all of the earlier call's events, in the same sequence. Others may come between. */
export function orderMatches(open: string[], past: string[]) {
  if (past.length < 3) return false
  let i = 0
  for (const e of open) if (e === past[i]) i++
  return i === past.length
}

export type Why = 'caught' | 'order' | 'excuse' | 'new'

export function attempt(excuse: Excuse, order: string[]) {
  const calls = excuse.closest.map((c) => ({ ...c, sameOrder: orderMatches(order, c.order) }))
  const takeovers = calls.filter((c) => c.takeover)
  const why: Why = takeovers.some((c) => c.same && c.sameOrder)
    ? 'caught'
    : takeovers.some((c) => c.same)
      ? 'order'
      : takeovers.some((c) => c.sameOrder)
        ? 'excuse'
        : 'new'
  return { caught: why === 'caught', why, calls }
}

/** The order of an earlier takeover with this excuse, if one was found. */
export const knownOrder = (e: Excuse) => e.closest.find((c) => c.takeover && c.same && c.order.length >= 3)?.order
