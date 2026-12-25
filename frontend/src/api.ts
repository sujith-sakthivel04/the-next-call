// Every API call and every conversion of an API answer lives here, so a change in the API
// is a change to this file only. Nothing here decides a recommendation: it reports what the
// API returned, and says "not recorded" where the API returned nothing.
import type { Item, Mark, Story, Words } from './story'
import { supportSentence, type Phase } from './stage'

export const API = '/api' // Vite forwards this to the backend (vite.config.ts)
export const NOT_RECORDED = 'not recorded'

export type Source = 'sample' | 'live'
type Fetch = typeof fetch

export interface ApiDecision {
  id: number
  case_id: string
  result: string
  reason?: string | null
  evidence?: Record<string, (string | number)[]> | null
  trigger?: string | null
  created_at?: string | null
  conversation_id?: string | null
  memory_ids?: string[] | null
  playbook?: Record<string, string> | null
}

export interface ApiEvent {
  id: string
  type: string
  occurred_at?: string | null
  minutes_before_chat?: number | null
  detail?: string | null
}

export interface ApiMessage {
  sender: string
  text: string
  english?: string | null
}

export interface ApiComparison {
  past_case_id: string
  status?: string
  same_reason?: boolean | null
  why?: string | null
  source?: string | null
  score?: number | null // not sent today
}

export interface ApiCase {
  id: string
  name?: string | null
  language?: string | null
  check_question?: string | null
  passed_check?: boolean | null
  latest_decision?: ApiDecision | null
  events?: ApiEvent[] | null
  chat?: ApiMessage[] | null
  comparisons?: ApiComparison[] | null
  decisions?: ApiDecision[] | null
}

export interface ApiPast {
  id: string
  language?: string | null
  passed_check?: boolean | null
  is_library?: boolean
  outcome?: string | null
  decided_on?: string | null
  note?: string | null
  enabled?: boolean
  events?: ApiEvent[] | null
  chat?: ApiMessage[] | null
}

export interface ApiLesson {
  id: string
  check_question?: string | null
  next_question?: string | null
  status?: string | null
  approval?: { approved_by?: string | null; approved_at?: string | null } | null
  incident_count?: number | null
  incidents_needed?: number | null
  supporting_cases?: { case_id: string; incident?: string; enabled?: boolean }[] | null
}

export interface Live {
  cases: ApiCase[]
  past: ApiPast[]
  lesson: ApiLesson | null
}

export class ApiError extends Error {}

async function call<T>(f: Fetch, path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await f(API + path, { ...init, signal: AbortSignal.timeout(8000) })
  } catch {
    throw new ApiError('The API did not answer.')
  }
  if (!response.ok) throw new ApiError(`The API answered ${response.status} for ${path}.`)
  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError(`The API’s answer for ${path} could not be read.`)
  }
}

function list<T>(value: unknown, path: string): T[] {
  if (!Array.isArray(value)) throw new ApiError(`The API’s answer for ${path} is not a list.`)
  return value as T[]
}

/** The lesson has no listing endpoint: its id is in the decisions that used it. */
function lessonId(cases: ApiCase[]) {
  const decisions = cases.flatMap((c) => [...(c.decisions ?? []), ...(c.latest_decision ? [c.latest_decision] : [])])
  const found = decisions.reverse().find((d) => d.evidence?.lesson_ids?.length)
  return found ? String(found.evidence!.lesson_ids[0]) : null
}

const getLesson = (f: Fetch, id: string | null) =>
  id ? call<ApiLesson>(f, `/lessons/${encodeURIComponent(id)}`) : Promise.resolve(null)

export async function loadLive(f: Fetch): Promise<Live> {
  const open = list<ApiCase>(await call(f, '/cases'), '/cases')
  if (!open.length) throw new ApiError('The API has no open cases.')
  const cases = await Promise.all(open.map((c) => call<ApiCase>(f, `/cases/${encodeURIComponent(c.id)}`)))
  const past = list<ApiPast>(await call(f, '/past-cases'), '/past-cases')
  return { cases, past, lesson: await getLesson(f, lessonId(cases)) }
}

/** The only way the screen reaches the API. Sample data never does. */
export function openSource(source: Source, f: Fetch): Promise<Live | null> {
  return source === 'live' ? loadLive(f) : Promise.resolve(null)
}

/** Turns a memory off or on. The backend recalculates from saved evidence; its decisions are shown as returned. */
export async function switchMemory(f: Fetch, live: Live, id: string, enabled: boolean): Promise<Live> {
  const result = await call<{ decisions?: ApiDecision[] }>(f, `/memories/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  })
  const made = list<ApiDecision>(result.decisions, `/memories/${id}`)
  const cases = live.cases.map((c) => {
    const decision = made.find((d) => d.case_id === c.id)
    return decision ? { ...c, latest_decision: decision, decisions: [...(c.decisions ?? []), decision] } : c
  })
  const past = live.past.map((p) => (p.id === id ? { ...p, enabled } : p))
  return { cases, past, lesson: await getLesson(f, live.lesson?.id ?? lessonId(cases)) }
}

// ---- conversions ----

export const latest = (c: ApiCase) => c.latest_decision ?? c.decisions?.at(-1) ?? null

const languages: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', zh: 'Chinese' }
export const language = (code?: string | null) => (code ? (languages[code] ?? code) : `Language ${NOT_RECORDED}`)

const eventNames: Record<string, [string, string]> = {
  sim_change: ['SIM changed', 'SIM changed'],
  device_registered: ['New phone', 'New phone signed in'],
  password_reset: ['Password reset', 'Password reset'],
  payee_added: ['New payee', 'New payee added'],
  limit_increase: ['Limit raised', 'Daily limit raised'],
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function date(value?: string | null) {
  const d = value ? new Date(value) : null
  return d && !Number.isNaN(+d) ? `${d.getUTCDate()} ${months[d.getUTCMonth()]}` : null
}

export function dateTime(value?: string | null) {
  const day = date(value)
  return day ? `${day} ${new Date(value!).toISOString().slice(11, 16)} UTC` : NOT_RECORDED
}

function mark(e: ApiEvent): Mark {
  const [short, long] = eventNames[e.type] ?? [e.type, e.type]
  const before = e.minutes_before_chat
  const stamp = e.occurred_at ? Date.parse(e.occurred_at) / 60_000 : NaN
  const minute = before != null ? -before : Number.isNaN(stamp) ? null : stamp
  const when = before != null ? `${before} minutes before the chat` : dateTime(e.occurred_at)
  return { id: e.id, type: e.type, short, long, minute, when }
}

const words = (m: ApiMessage | undefined): Words =>
  m ? { text: m.text, english: m.english ?? undefined } : { text: NOT_RECORDED }

/** Everything the customer wrote. The API does not mark which words give the reason. */
function said(chat: ApiMessage[], lang?: string | null): Words {
  const own = chat.filter((m) => m.sender === 'customer')
  if (!own.length) return { text: NOT_RECORDED }
  const space = lang === 'zh' ? '' : ' '
  const english =
    lang === 'en'
      ? undefined
      : own.every((m) => m.english)
        ? own.map((m) => m.english).join(' ')
        : `Translation ${NOT_RECORDED}`
  return { text: own.map((m) => m.text).join(space), english }
}

/** The finished cases the decision's own reason names as matching. */
export function matchedIds(decision: ApiDecision | null): string[] {
  const reason = decision?.reason ?? ''
  const found = reason.match(/same reason and event order as (.+?):/) ?? reason.match(/^(.+?) matches, but is not/)
  return found ? found[1].split(', ') : []
}

const results: Record<string, string> = {
  ask_another_question: 'Ask another question',
  monitor: 'Keep monitoring',
  human_review: 'Human review',
}

const nameOf = (c: ApiCase) => c.name ?? `Name ${NOT_RECORDED}`

const joinNames = (names: string[]) =>
  names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

export function liveStory(live: Live, chosenId: string | null): Story {
  const { cases, past, lesson } = live
  const chosen = cases.find((c) => c.id === chosenId) ?? cases[0]
  const flaggedCases = cases.filter((c) => latest(c)?.result === 'ask_another_question')
  const enabled = (id: string) => past.find((p) => p.id === id)?.enabled !== false
  const matched = new Set(flaggedCases.flatMap((c) => matchedIds(latest(c))).filter(enabled))
  const supports = new Set((lesson?.supporting_cases ?? []).map((s) => s.case_id))
  const retrievedBy = (c: ApiCase) => (latest(c)?.evidence?.past_case_ids ?? []).map(String)
  const hasColumns = flaggedCases.length > 0 && matched.size > 0

  const open = cases.map((c): Item => {
    const decision = latest(c)
    const flagged = decision?.result === 'ask_another_question'
    const matches = matchedIds(decision)
    return {
      id: c.id,
      kind: 'open',
      name: nameOf(c),
      heading: nameOf(c),
      lang: c.language ?? undefined,
      language: language(c.language),
      marks: (c.events ?? []).map(mark),
      answer: words(c.chat?.filter((m) => m.sender === 'customer').at(-1)),
      quote: said(c.chat ?? [], c.language),
      flagged,
      result: decision ? (results[decision.result] ?? decision.result) : `Decision ${NOT_RECORDED}`,
      note: matches.length ? { text: `Matches ${matches.join(', ')}`, fromPhase: 2 } : undefined,
      verdict: '',
      joins: flagged && hasColumns,
      off: false,
      switchable: false,
    }
  })

  const finished = (id: string): Item => {
    const p = past.find((x) => x.id === id)
    const day = date(p?.decided_on) ?? (p?.is_library ? `Library case ${id}` : `Date ${NOT_RECORDED}`)
    return {
      id,
      kind: 'past',
      name: id,
      heading: `${day} · ${language(p?.language)}`,
      lang: p?.language ?? undefined,
      language: language(p?.language),
      marks: (p?.events ?? []).map(mark),
      answer: words(p?.chat?.filter((m) => m.sender === 'customer').at(-1)),
      quote: said(p?.chat ?? [], p?.language),
      flagged: false,
      result: '',
      verdict: p?.outcome === 'confirmed' ? 'Takeover' : p?.outcome === 'cleared' ? 'Genuine' : `Outcome ${NOT_RECORDED}`,
      joins: matched.has(id),
      off: p ? p.enabled === false : false,
      switchable: !!p && supports.has(id),
    }
  }

  // Step 3: the cases Meko returned for the chosen customer, in the order the API lists them.
  const chosenMatches = new Set(matchedIds(latest(chosen)))
  const considered = retrievedBy(chosen).map((id): Item => {
    const item = finished(id)
    const comparison = chosen.comparisons?.find((x) => x.past_case_id === id)
    const same = comparison?.same_reason
    const aside: Item['aside'] =
      same === false
        ? { pass: 1, label: 'Different reason' }
        : chosenMatches.has(id) && !item.off
          ? undefined
          : item.off
            ? { pass: 2, label: 'Switched off' }
            : item.verdict === 'Genuine'
              ? { pass: 2, label: 'Genuine: not counted' }
              : chosenMatches.size
                ? { pass: 2, label: 'Not matched' }
                : undefined
    const reason = same === true ? 'Same reason' : same === false ? null : `Reason ${NOT_RECORDED}`
    const score = comparison?.score != null ? `Score ${comparison.score.toFixed(3)}` : `Score ${NOT_RECORDED}`
    return { ...item, aside, joins: chosenMatches.has(id) && !item.off, detail: [reason, score].filter(Boolean).join(' · ') }
  })

  const shownIds = [...new Set([...cases.flatMap(retrievedBy), ...supports])]
  const byDate = (id: string) => past.find((p) => p.id === id)?.decided_on ?? '9999'
  shownIds.sort((a, b) => byDate(a).localeCompare(byDate(b)))

  const allPassed = cases.every((c) => c.passed_check === true)
  const both = cases.length === 2 ? 'Both' : 'All'
  const flaggedNames = flaggedCases.map(nameOf)
  const landed: Story['landed'] = !flaggedCases.length
    ? undefined
    : flaggedCases.length > 1
      ? [allPassed ? `${both} said yes.` : `${joinNames(flaggedNames)}:`, `${flaggedCases.length === cases.length ? both : 'They'} get another question.`]
      : [flaggedCases[0].passed_check ? `${flaggedNames[0]} said yes.` : `${flaggedNames[0]}:`, 'Ask another question.']

  const questions = [...new Set(flaggedCases.map((c) => latest(c)?.playbook?.question ?? NOT_RECORDED))]
  const approval = lesson?.approval
  const count = lesson?.incident_count
  const needed = lesson?.incidents_needed
  const chosenHasMatch = chosenMatches.size > 0
  const captions: Record<Phase, string> = {
    0: `Compare each one with ${nameOf(chosen)}.`,
    1: 'Different reason: set aside.',
    2: 'Not counted by the decision: set aside.',
    3: chosenHasMatch ? 'Same reason, same order.' : 'No match is named in this decision.',
    4: chosenHasMatch ? 'Spacing removed. Only the order is compared.' : 'No match is named in this decision.',
  }

  return {
    open,
    history: shownIds.map(finished),
    considered,
    core: shownIds.filter((id) => supports.has(id) || matched.has(id)).map(finished),
    chosen: chosen.id,
    choices: cases.map((c) => ({ id: c.id, name: nameOf(c) })),
    columnsAllowed: hasColumns,
    orange: hasColumns,
    headlines: [
      allPassed ? 'Same question. Same answer.' : 'Same question.',
      shownIds.length ? 'The bank has seen this before.' : `Earlier cases: ${NOT_RECORDED}.`,
      chosenHasMatch ? 'Same reason. Same order.' : 'The closest earlier cases.',
      approval ? 'The lesson is approved.' : 'No approval is recorded.',
      'Take a memory away.',
    ],
    landed,
    question: chosen.check_question ?? `Question ${NOT_RECORDED}`,
    prompt: 'Which one should the bank question again?',
    reply: allPassed ? `${both} passed the check.` : `Not every check result is a pass.`,
    removeLine: 'Switch one off and watch the results.',
    captions,
    lesson: {
      id: lesson?.id ?? '',
      text: lesson
        ? `${lesson.id}, on “${lesson.check_question ?? NOT_RECORDED}”. Lesson wording: ${NOT_RECORDED}.`
        : `Lesson: ${NOT_RECORDED}.`,
      off: false,
      switchable: false,
      support:
        count == null || needed == null
          ? `Supporting cases: ${NOT_RECORDED}.`
          : count >= needed
            ? supportSentence(count)
            : `Only ${count} of ${needed} confirmed cases switched on.`,
      canApprove: null,
      status: approval
        ? `Approved by ${approval.approved_by ?? NOT_RECORDED}, ${dateTime(approval.approved_at)}.`
        : `Approval: ${NOT_RECORDED}.`,
      idle: flaggedCases.length ? undefined : 'No one is asked another question now.',
      ask: flaggedCases.length
        ? { to: joinNames(flaggedNames), question: questions.length === 1 ? questions[0] : NOT_RECORDED }
        : undefined,
      needsApproval: false,
    },
    notes: [
      'Open cases and chats as the API returns them. All of it is synthetic data.',
      `${past.length} finished cases are on record. Shown: those Meko returned, and those the lesson rests on.`,
      `Meko returned these for ${nameOf(chosen)}. Reason matches were saved during the run; matches on order are those the decision names.`,
      'The approval and the question are as saved. The system only recommends.',
      'Each switch asks the API to recalculate from saved evidence. Meko and Gemini are not called.',
    ],
  }
}
