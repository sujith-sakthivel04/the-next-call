// The decision, as plain functions of the data and which memories are switched on.
import type { Case, EventType, OpenCase, PastCase, Reason } from './data'

export type Recommendation = 'monitor' | 'ask_another_question'

export interface Lesson {
  id: string
  reason: Reason
  order: EventType[]
}

export const MIN_CASES = 2

export function compare(c: Case, lesson: Lesson) {
  const sameReason = c.reason === lesson.reason
  const sameOrder =
    c.events.length === lesson.order.length && c.events.every((e, i) => e.type === lesson.order[i])
  return { sameReason, sameOrder }
}

function matches(c: Case, lesson: Lesson) {
  const { sameReason, sameOrder } = compare(c, lesson)
  return sameReason && sameOrder
}

/** Confirmed, switched-on cases that match the lesson. One incident counts once. */
export function supportingCases(lesson: Lesson, past: PastCase[], off: ReadonlySet<string>) {
  const byIncident = new Map<string, PastCase>()
  for (const c of past) {
    if (off.has(c.id) || c.outcome !== 'confirmed' || !c.passedCheck || !matches(c, lesson)) continue
    if (!byIncident.has(c.incident)) byIncident.set(c.incident, c)
  }
  return [...byIncident.values()]
}

export type LessonState = 'in_use' | 'awaiting_approval' | 'switched_off' | 'too_few_cases'

export function lessonState(
  lesson: Lesson,
  past: PastCase[],
  off: ReadonlySet<string>,
  approved: boolean,
): LessonState {
  if (off.has(lesson.id)) return 'switched_off'
  if (supportingCases(lesson, past, off).length < MIN_CASES) return 'too_few_cases'
  return approved ? 'in_use' : 'awaiting_approval'
}

export function recommend(
  open: OpenCase,
  lesson: Lesson,
  past: PastCase[],
  off: ReadonlySet<string>,
  approved: boolean,
): Recommendation {
  const applies =
    lessonState(lesson, past, off, approved) === 'in_use' && open.passedCheck && matches(open, lesson)
  return applies ? 'ask_another_question' : 'monitor'
}

/** What a case card says when its recommendation has not changed. */
export function unchangedText(open: OpenCase, lesson: Lesson, state: LessonState) {
  const { sameReason, sameOrder } = compare(open, lesson)
  return state === 'in_use' && !sameReason && sameOrder
    ? 'Same order of events as the scam, but a different reason.'
    : 'No lesson in use applies to this case.'
}
