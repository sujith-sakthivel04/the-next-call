// What the screen shows, whatever the source. This file builds it from the sample data;
// api.ts builds the same shape from the recorded live run. The two are never combined.
import { daniel, elena, eventText, languageName, lesson, reasonText, openCases, pastCases, type Case, type PastCase } from './data'
import { compare, lessonState, recommend, supportingCases } from './policy'
import { fate, phrase, shortName, steps, supportSentence, type Phase } from './stage'
import type { State } from './state'
import { minutes } from './timeline'

export interface Mark {
  id: string
  type: string
  short: string
  long: string
  minute: number | null // null when the time is not recorded
  when: string
}

export interface Words {
  text: string
  english?: string
}

/** One message of a chat. */
export interface Said extends Words {
  from: 'bank' | 'customer'
  lang?: string
}

/** A whole call: its row, and what the row leaves out. */
export interface Call {
  item: Item
  outcome: 'open' | 'takeover' | 'genuine' | 'unknown'
  line: Words // the one sentence that stands for the call
  note: string // how it ended
  reason: string // as the conversation agent read it
  chat: Said[]
  mekoId: string
}

/** One row: an open case (a customer) or a finished case. */
export interface Item {
  id: string
  kind: 'open' | 'past'
  name: string // the customer, or the label of the memory's switch
  heading: string
  lang?: string
  language: string
  marks: Mark[]
  answer: Words // the customer's reply to the check
  quote: Words // what the customer said
  flagged: boolean // open cases
  result: string // open cases
  note?: { text: string; fromPhase: Phase }
  verdict: string // finished cases
  detail?: string
  aside?: { pass: 1 | 2; label: string } // set aside during step 3
  joins: boolean // can stand in the columns
  snaps?: boolean // lines up beside the columns without joining
  off: boolean
  switchable: boolean
}

/** A recommendation that we know is wrong. The agents did not. */
export interface FalseAlarm {
  name: string
  reasons: { about: string; why: string }[] // as Gemini gave them, one for each earlier case it matched
}

export interface Story {
  open: Item[]
  history: Item[] // step 2
  considered: Item[] // step 3, for the chosen customer
  core: Item[] // the finished cases in steps 4 and 5
  chosen: string // customer id
  choices?: { id: string; name: string }[]
  columnsAllowed: boolean
  orange: boolean
  headlines: string[]
  landed?: [string, string]
  falseAlarm?: FalseAlarm // the live run only
  needPerson?: { name: string; reason: string }[] // cases the rules leave to a person, and why
  question: string
  prompt: string
  reply: string
  removeLine: string
  captions: Record<Phase, string>
  lesson: {
    id: string
    text: string
    off: boolean
    switchable: boolean
    support: string
    canApprove: boolean | null // null: no Approve button
    canWithdraw?: boolean // the public demo: take the approval away, to give it yourself
    status?: string // the recorded approval
    idle?: string // shown in step 4 while no one is flagged
    ask?: { to: string; question: string }
    needsApproval: boolean
  }
  notes: string[]
}

export const sampleCaptions: Record<Phase, string> = {
  0: 'Compare each one with Elena.',
  1: 'Different reason: set aside.',
  2: 'Different order: set aside.',
  3: 'Same reason, same order.',
  4: 'Spacing removed. Only the order is compared.',
}

const sampleNotes = [
  'From the two support chats. Not shown: account activity, or what happened next.',
  'Marks are account events, spaced by real minutes. Words are from each chat. Not shown: names and amounts.',
  'Reasons are written into this sample; agents would extract them. Not compared: language, amounts, time gaps.',
  'Drafted by the Learning agent. A reviewer approves. The system only recommends.',
  'Every recommendation is worked out again from what is switched on. Meko id: —',
]

const inOrder = lesson.order.map((t) => phrase[t])
const lessonEvents = `${inOrder.slice(0, -1).join(', ')} and ${inOrder.at(-1)}`

function sampleItem(c: Case) {
  const answer = c.chat.filter((m) => m.from === 'customer').at(-1)!
  return {
    id: c.id,
    lang: c.language,
    language: languageName[c.language],
    marks: c.events.map((e) => ({
      id: e.id,
      type: e.type,
      short: shortName[e.type],
      long: eventText[e.type],
      minute: minutes(e.time),
      when: e.time,
    })),
    answer: { text: answer.text, english: answer.english },
    quote: c.quote,
  }
}

export function sampleStory({ approved, off }: State): Story {
  const open = openCases.map((c): Item => {
    const flagged = recommend(c, lesson, pastCases, off, approved) === 'ask_another_question'
    const sameOrder = compare(c, lesson).sameOrder
    return {
      ...sampleItem(c),
      kind: 'open',
      name: c.name,
      heading: c.name,
      flagged,
      result: flagged ? 'Ask another question' : 'Keep monitoring',
      note: c === daniel && sameOrder ? { text: 'Same order, different reason', fromPhase: 2 } : undefined,
      verdict: '',
      joins: c === elena,
      snaps: c === daniel && sameOrder,
      off: false,
      switchable: false,
    }
  })

  const past = (c: PastCase): Item => {
    const group = fate(c, lesson)
    return {
      ...sampleItem(c),
      kind: 'past',
      name: `${c.id}, ${c.title}`,
      heading: `${c.date} · ${languageName[c.language]}`,
      flagged: false,
      result: '',
      verdict: c.outcome === 'confirmed' ? 'Takeover' : 'Genuine',
      aside:
        group === 'compared'
          ? undefined
          : group === 'different_reason'
            ? { pass: 1, label: 'Different reason' }
            : { pass: 2, label: 'Different order' },
      joins: group === 'compared',
      off: off.has(c.id),
      switchable: group === 'compared',
    }
  }

  const history = pastCases.map(past)
  const flagged = open[0].flagged
  const status = lessonState(lesson, pastCases, off, approved)

  return {
    open,
    history,
    considered: history,
    core: history.filter((c) => c.joins),
    chosen: elena.id,
    columnsAllowed: !off.has(lesson.id) && supportingCases(lesson, pastCases, off).length >= 2,
    orange: flagged,
    headlines: steps.map((s) => s.headline),
    landed: flagged ? ['She said yes.', 'She was told to.'] : undefined,
    question: 'Is this your new phone?',
    prompt: 'One of them is being robbed. Which one?',
    reply: 'The bank could not tell either. Both passed.',
    removeLine: 'Switch one off and watch Elena’s result.',
    captions: sampleCaptions,
    lesson: {
      id: lesson.id,
      text: `After a broken screen, a yes is not enough if ${lessonEvents} follow in that order.`,
      off: off.has(lesson.id),
      switchable: true,
      support: supportSentence(supportingCases(lesson, pastCases, off).length),
      canApprove: approved ? null : status === 'awaiting_approval',
      idle: approved && !flagged ? 'Approved, but not in use. See step 5.' : undefined,
      ask: flagged ? { to: elena.name, question: lesson.nextQuestion } : undefined,
      needsApproval: !approved,
    },
    notes: sampleNotes,
  }
}

export function sampleCalls(state: State): { open: Call[]; past: Call[] } {
  const story = sampleStory(state)
  const call = (c: Case, item: Item) => ({
    item,
    line: c.quote,
    reason: reasonText[c.reason],
    chat: c.chat.map((m) => ({ ...m, lang: c.language })),
    mekoId: 'none, this is sample data',
  })
  return {
    open: openCases.map((c, i) => ({ ...call(c, story.open[i]), outcome: 'open', note: '' })),
    past: pastCases.map((c, i) => ({
      ...call(c, { ...story.history[i], switchable: true }),
      outcome: c.outcome === 'confirmed' ? 'takeover' : 'genuine',
      note: c.note,
    })),
  }
}
