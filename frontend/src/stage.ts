// How the five steps arrange the cases. Nothing here decides a recommendation; policy.ts does.
import type { Case, EventType, PastCase } from './data'
import { compare, type Lesson } from './policy'

export const steps = [
  { name: 'Answers', headline: 'Same question. Same answer.' },
  { name: 'History', headline: 'The bank has seen this before.' },
  { name: 'Compare', headline: 'Same reason. Same order.' },
  { name: 'Decide', headline: 'A person decides.' },
  { name: 'Remove', headline: 'Take a memory away.' },
]

/**
 * Step 3 plays in this order:
 * 0 everything shown, 1 different reasons fade, 2 different orders fade,
 * 3 matching lines move up, 4 spacing removed.
 */
export type Phase = 0 | 1 | 2 | 3 | 4
export const LAST_PHASE: Phase = 4

export type Fate = 'compared' | 'different_reason' | 'different_order'

export function fate(c: Case, lesson: Lesson): Fate {
  const { sameReason, sameOrder } = compare(c, lesson)
  if (!sameReason) return 'different_reason'
  return sameOrder ? 'compared' : 'different_order'
}

export function isFaded(c: Case, lesson: Lesson, phase: Phase) {
  const f = fate(c, lesson)
  return (f === 'different_reason' && phase >= 1) || (f === 'different_order' && phase >= 2)
}

/** The cases in the order they appear, for any number of past cases. */
export function arrange(past: PastCase[], lesson: Lesson) {
  return {
    compared: past.filter((c) => fate(c, lesson) === 'compared'),
    aside: past.filter((c) => fate(c, lesson) !== 'compared'),
  }
}

/** Events spread evenly, so only their order is left. */
export function equalPositions(count: number) {
  return Array.from({ length: count }, (_, i) => (count < 2 ? 0 : i / (count - 1)))
}

/** How each event reads inside the lesson sentence. */
export const phrase: Record<EventType, string> = {
  SIM_CHANGE: 'a SIM change',
  NEW_DEVICE: 'a new phone sign-in',
  PASSWORD_RESET: 'a password reset',
  NEW_PAYEE: 'a new payee',
  LIMIT_RAISED: 'a higher limit',
}

export const shortName: Record<EventType, string> = {
  SIM_CHANGE: 'SIM',
  NEW_DEVICE: 'Phone',
  PASSWORD_RESET: 'Password',
  NEW_PAYEE: 'Payee',
  LIMIT_RAISED: 'Limit',
}
