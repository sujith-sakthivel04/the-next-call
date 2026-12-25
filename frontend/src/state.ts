// The only things a viewer can change. Scrolling and stepping are not among them.
import { lesson, pastCases } from './data'
import { lessonState } from './policy'

export interface State {
  approved: boolean
  off: ReadonlySet<string>
}

export type Action = { type: 'approve' } | { type: 'toggle'; id: string } | { type: 'reset' }

export const initial: State = { approved: false, off: new Set() }

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'approve':
      return lessonState(lesson, pastCases, state.off, state.approved) === 'awaiting_approval'
        ? { ...state, approved: true }
        : state
    case 'toggle': {
      const off = new Set(state.off)
      if (!off.delete(action.id)) off.add(action.id)
      return { ...state, off }
    }
    case 'reset':
      return initial
  }
}
