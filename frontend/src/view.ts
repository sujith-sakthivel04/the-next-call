// What the screen needs to know, worked out from the two things a reviewer can change.
import { elena, lesson, pastCases, type OpenCase } from './data'
import { compare, lessonState, recommend, supportingCases } from './policy'
import { duration } from './timeline'

export function view(approved: boolean, off: ReadonlySet<string>) {
  const flagged = (c: OpenCase) => recommend(c, lesson, pastCases, off, approved) === 'ask_another_question'
  // Approval is only possible while the lesson can be used, so an approved, matching case
  // that is not flagged was flagged before and has been changed back.
  const undone = (c: OpenCase) => {
    const { sameReason, sameOrder } = compare(c, lesson)
    return approved && sameReason && sameOrder && !flagged(c)
  }
  return {
    approved,
    off,
    flagged,
    undone,
    support: supportingCases(lesson, pastCases, off),
    state: lessonState(lesson, pastCases, off, approved),
  }
}

export type View = ReturnType<typeof view>

/** Cases that could support the lesson, whether or not they are switched on. */
export const related = supportingCases(lesson, pastCases, new Set())

/** One scale for Elena's line and the cases compared with it. */
export const sharedSpan = Math.max(...[elena, ...related].map((c) => duration(c.events)))
