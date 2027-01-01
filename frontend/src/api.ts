// Every API call and every conversion of an API answer lives here, so a change in the API
// is a change to this file only. Nothing here decides a recommendation: it reports what the
// API returned, and says "not recorded" where the API returned nothing.
import type { Call, FalseAlarm, Item, Mark, Said, Story, Words } from './story'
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

/** What the conversation agent took from a chat: its own words, and the customer's message it points at. */
export interface ApiReading {
  reason?: string | null
  quote?: string | null
}

export interface ApiFollowUp {
  question: string
  passed: boolean
  recorded_by?: string | null
  recorded_at?: string | null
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
  decisions?: ApiDecision[] | null
  follow_ups?: ApiFollowUp[] | null
  reading?: ApiReading | null
}

export interface ApiPast {
  id: string
  language?: string | null
  check_question?: string | null
  passed_check?: boolean | null
  is_library?: boolean
  outcome?: string | null
  decided_on?: string | null
  decided_by?: string | null
  note?: string | null
  enabled?: boolean
  events?: ApiEvent[] | null
  chat?: ApiMessage[] | null
  reading?: ApiReading | null
}

export interface ApiLesson {
  id: string
  check_question?: string | null
  next_question?: string | null
  statement?: string | null
  status?: string | null
  approval?: { approved_by?: string | null; approved_at?: string | null } | null
  last_change?: { status: string; reason?: string | null; changed_by?: string | null; changed_at?: string | null } | null
  incident_count?: number | null
  incidents_needed?: number | null
  supporting_cases?: { case_id: string; incident?: string; enabled?: boolean }[] | null
  report?: { filename: string; content_hash: string; created_at?: string | null } | null
}

/** One of the closest finished cases Meko returned for a decision. Null means it was not recorded. */
export interface ApiClosest {
  case_id: string
  outcome?: string | null
  score?: number | null
  same_reason?: boolean | null
  why?: string | null
  source?: string | null
  order_matches?: boolean | null
  matched?: boolean | null
}

export interface ApiMemory {
  meko_id: string
  role: string
  kind: string
  subject_id: string
}

export interface ApiExplained {
  decision: ApiDecision
  closest?: ApiClosest[] | null
  trace?: { agent_id?: string | null; message_id?: string | null; steps: string[]; failure?: string | null; created_at?: string | null } | null
  memories?: ApiMemory[] | null
}

export interface ApiSituation {
  event_order: string[]
  incidents: number
  case_ids: string[]
  wearing_out: boolean
}

export interface ApiCheck {
  question: string
  status: string
  asked: number
  passed_in_takeovers: number
  stopped_takeovers: number
  passed_by_innocent: number
  failed_by_innocent: number
  answer_unknown: number
  situations: ApiSituation[]
  lesson_ids: string[]
}

export interface ApiLearnings {
  searches: number
  strong: number
  quality_pct: number | null
  bands: { high: number; mid: number; low: number }
  to_do: string[]
  since: string
  read_at: string
}

/** One run of one agent, as the agent itself recorded it. */
export interface ApiRun {
  id: number
  agent_id: string
  case_id: string | null // or a lesson id
  conversation_id: string | null
  message_id: string | null
  steps: string[]
  failure: string | null
  created_at: string
  saved: ApiMemory[]
  used: ApiMemory[] // what a review's decision rests on
}

/** reviewer: the name that changes are recorded under, on a live run (backend/live_server.py). */
export interface Demo {
  changed: boolean
  reviewer?: string
}

export interface Live {
  cases: ApiCase[]
  past: ApiPast[]
  lessons: ApiLesson[]
  checks: ApiCheck[]
  explained: Record<string, ApiExplained> // the latest decision of each open case, by case id
  /** What Meko says about its own playbook searches. Null: not recorded. */
  learnings?: ApiLearnings | null
  /** Every agent run, oldest first. Null: not recorded. */
  runs?: ApiRun[] | null
  /** Where approving is possible: on a visitor's own copy in the public demo, or for real if a reviewer is named. */
  demo?: Demo | null
}

export class ApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

// A server that is just starting again is back within seconds. Only reading is tried again, never a change.
const WAITS = import.meta.env.MODE === 'test' ? [0, 0, 0] : [700, 1500, 3000]
const AWAY = [502, 503, 504]

async function call<T>(f: Fetch, path: string, init?: RequestInit, seconds = 8): Promise<T> {
  const began = Date.now()
  for (const wait of init ? [] : WAITS) {
    try {
      return await callOnce<T>(f, path, init, seconds)
    } catch (error) {
      const away = error instanceof ApiError && (error.status === undefined || AWAY.includes(error.status))
      if (!away || Date.now() - began > 10_000) throw error
      await new Promise((done) => setTimeout(done, wait))
    }
  }
  return callOnce<T>(f, path, init, seconds)
}

async function callOnce<T>(f: Fetch, path: string, init?: RequestInit, seconds = 8): Promise<T> {
  let response: Response
  try {
    response = await f(API + path, { ...init, signal: AbortSignal.timeout(seconds * 1000) })
  } catch {
    throw new ApiError('The API did not answer.')
  }
  if (!response.ok) throw new ApiError(`The API answered ${response.status} for ${path}.`, response.status)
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

/** What depends on the memory switches as well as on the cases: read again after every switch. */
async function derived(f: Fetch, cases: ApiCase[]): Promise<Pick<Live, 'lessons' | 'checks' | 'explained'>> {
  const decided = cases.flatMap((c) => latest(c) ?? [])
  const [lessons, checks, details] = await Promise.all([
    call(f, '/lessons').then((v) => list<ApiLesson>(v, '/lessons')),
    call(f, '/checks').then((v) => list<ApiCheck>(v, '/checks')),
    Promise.all(decided.map((d) => call<ApiExplained>(f, `/decisions/${d.id}`))),
  ])
  return { lessons, checks, explained: Object.fromEntries(decided.map((d, i) => [d.case_id, details[i]])) }
}

/** The lesson the five steps tell: the one the newest decision used, or else an approved one. */
export function mainLesson({ cases, lessons }: Pick<Live, 'cases' | 'lessons'>): ApiLesson | null {
  const newest = cases.flatMap((c) => c.decisions ?? latest(c) ?? []).sort((a, b) => b.id - a.id)
  for (const key of ['applied_lesson_ids', 'lesson_ids']) {
    const used = newest.find((d) => d.evidence?.[key]?.length)?.evidence![key].map(String)
    const found = lessons.find((l) => used?.includes(l.id))
    if (found) return found
  }
  return lessons.find((l) => l.approval) ?? lessons[0] ?? null
}

/** Null where the API does not have this address. */
const optional = <T,>(f: Fetch, path: string) =>
  call<T | null>(f, path).catch((e: ApiError) => {
    if (e.status === 404) return null
    throw e
  })
const demoState = (f: Fetch) => optional<Demo>(f, '/demo')

/**
 * What the app opens on. The public demo opens on the recorded live run, so nobody misses it. If a published copy
 * gets an answer that is neither yes nor no, it opens there too and shows the failure, never sample data instead.
 */
export async function firstSource(f: Fetch, published: boolean): Promise<Source> {
  try {
    return (await demoState(f)) ? 'live' : 'sample'
  } catch {
    return published ? 'live' : 'sample'
  }
}

export async function loadLive(f: Fetch): Promise<Live> {
  // What does not need the cases is asked for at the same time: one after another, each would cost a trip to the server.
  const rest = Promise.all([
    call(f, '/past-cases').then((v) => list<ApiPast>(v, '/past-cases')),
    optional<ApiLearnings>(f, '/learnings'),
    optional<ApiRun[]>(f, '/runs'),
    demoState(f),
  ])
  rest.catch(() => {}) // reported below, unless the cases fail first
  const open = list<ApiCase>(await call(f, '/cases'), '/cases')
  if (!open.length) throw new ApiError('The API has no open cases.')
  const cases = await Promise.all(open.map((c) => call<ApiCase>(f, `/cases/${encodeURIComponent(c.id)}`)))
  const found = await derived(f, cases)
  const [past, learnings, runs, demo] = await rest
  return { cases, past, ...found, learnings, runs, demo }
}

/** The only way the screen reaches the API. Sample data never does. */
export function openSource(source: Source, f: Fetch): Promise<Live | null> {
  return source === 'live' ? loadLive(f) : Promise.resolve(null)
}

/**
 * Turns a memory off or on. The backend recalculates from saved evidence; its decisions are shown as returned.
 * It accepts changes from a signed-in reviewer only. No token is kept here: live/serve_api.py adds one.
 */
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
  return { cases, past, ...(await derived(f, cases)), learnings: live.learnings, runs: live.runs, demo: live.demo && { ...live.demo, changed: !live.demo.reviewer } }
}

export type DemoAction = 'approve' | 'withdraw' | 'restart'

/** On a live run, approving saves the lesson to Meko and reviews every open case with Gemini, so it takes a while. */
const LIVE_APPROVAL = 240 // seconds

/** What a visitor does to their own copy, or a reviewer to a live run. Everything is then read again. */
export async function changeDemo(f: Fetch, live: Live, action: DemoAction): Promise<Live> {
  if (!live.demo) throw new ApiError('Nothing can be approved here.')
  const lesson = mainLesson(live)
  const path = action === 'approve' ? `/lessons/${encodeURIComponent(lesson?.id ?? '')}/approve` : `/demo/${action}`
  await call(f, path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, live.demo.reviewer ? LIVE_APPROVAL : undefined)
  return loadLive(f)
}

export const loadDecision = (f: Fetch, id: number) => call<ApiExplained>(f, `/decisions/${id}`)

// ---- conversions ----

export const latest = (c: ApiCase) => c.latest_decision ?? c.decisions?.at(-1) ?? null

const languages: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', zh: 'Chinese' }
export const language = (code?: string | null) => (code ? (languages[code] ?? code) : `Language ${NOT_RECORDED}`)

export const eventNames: Record<string, [string, string]> = {
  sim_change: ['SIM changed', 'SIM changed'],
  device_registered: ['New phone', 'New phone signed in'],
  password_reset: ['Password reset', 'Password reset'],
  payee_added: ['New payee', 'New payee added'],
  limit_increase: ['Limit raised', 'Daily limit raised'],
  transfer_attempt: ['Transfer tried', 'Transfer attempted'],
  login: ['Signed in', 'Signed in'],
  login_failed: ['Sign-in failed', 'Sign-in failed'],
  remote_session: ['Remote session', 'Remote session started'],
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

/** The customer's message that gives the reason, as the conversation agent pointed it out.
 *  If the chat was not read, everything the customer wrote. */
function said(chat: ApiMessage[], lang?: string | null, reading?: ApiReading | null): Words {
  const given = reading?.quote ? chat.find((m) => m.sender === 'customer' && m.text === reading.quote) : undefined
  if (given) {
    return { text: given.text, english: lang === 'en' ? undefined : (given.english ?? `Translation ${NOT_RECORDED}`) }
  }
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

/** The finished cases the decision matched. Decisions saved before that was recorded name them in the reason. */
export function matchedIds(decision: ApiDecision | null): string[] {
  const recorded = decision?.evidence?.matched_case_ids
  if (recorded) return recorded.map(String)
  const reason = decision?.reason ?? ''
  const found = reason.match(/same reason and event order as (.+?):/) ?? reason.match(/^(.+?) matches, but is not/)
  return found ? found[1].split(', ') : []
}

const results: Record<string, string> = {
  ask_another_question: 'Ask another question',
  monitor: 'Keep monitoring',
  human_review: 'Human review',
}

export const nameOf = (c: ApiCase) => c.name ?? `Name ${NOT_RECORDED}`

const joinNames = (names: string[]) =>
  names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

const outcomeName = (p?: ApiPast) =>
  p?.outcome === 'confirmed' ? 'Takeover' : p?.outcome === 'cleared' ? 'Genuine' : `Outcome ${NOT_RECORDED}`

/** A finished case as a row. An id the API sent no case for stays, marked as not recorded. */
function pastItem(id: string, p?: ApiPast): Item {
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
    quote: said(p?.chat ?? [], p?.language, p?.reading),
    flagged: false,
    result: '',
    verdict: outcomeName(p),
    joins: false,
    off: p?.enabled === false,
    switchable: false,
  }
}

function lessonStatus(lesson: ApiLesson | null) {
  if (!lesson) return { headline: 'No lesson is recorded.', line: `Approval: ${NOT_RECORDED}.` }
  const { approval, last_change: change, status } = lesson
  const draft = status === 'draft'
  const line = draft
    ? `${lesson.id} is a draft. It needs a person’s approval.`
    : approval
    ? `${lesson.id}, approved by ${approval.approved_by ?? NOT_RECORDED}, ${dateTime(approval.approved_at)}.`
    : `${lesson.id}. Approval: ${NOT_RECORDED}.`
  const later = change
    ? ` ${change.status[0].toUpperCase()}${change.status.slice(1).replace('_', ' ')} by ${change.changed_by ?? NOT_RECORDED}: ${change.reason ?? NOT_RECORDED}`
    : ''
  const headline =
    status === 'retired' || status === 'rejected'
      ? `The lesson was ${status}.`
      : status === 'approved, needs review'
        ? 'The lesson needs another look.'
        : approval
          ? 'The lesson is approved.'
          : draft
            ? 'A person decides.'
            : 'No approval is recorded.'
  return { headline, line: line + later }
}

/** Daniel, who really bought a new phone. We wrote this case, so we know. The agents are never told. */
const GENUINE = 'CASE-4423'

/** For a decision that wrongly flags Daniel: what the screen says about it, with the reasons Gemini gave. */
export function falseAlarm(live: Pick<Live, 'cases' | 'past'>, explained?: ApiExplained): FalseAlarm | undefined {
  const d = explained?.decision
  if (d?.case_id !== GENUINE || d.result !== 'ask_another_question') return undefined
  const counted = matchedIds(d)
  const customer = live.cases.find((c) => c.id === GENUINE)
  return {
    name: customer ? nameOf(customer) : GENUINE,
    reasons: (explained!.closest ?? [])
      .filter((x) => x.matched ?? counted.includes(x.case_id))
      .map((x) => ({ about: x.case_id, why: x.why ?? NOT_RECORDED })),
  }
}

export function liveStory(live: Live, chosenId: string | null): Story {
  const { cases, past, explained } = live
  const lesson = mainLesson(live)
  const chosen = cases.find((c) => c.id === chosenId) ?? cases[0]
  const flaggedCases = cases.filter((c) => latest(c)?.result === 'ask_another_question')
  const enabled = (id: string) => past.find((p) => p.id === id)?.enabled !== false
  const matched = new Set(flaggedCases.flatMap((c) => matchedIds(latest(c))).filter(enabled))
  const supports = new Set((lesson?.supporting_cases ?? []).map((s) => s.case_id))
  const retrievedBy = (c: ApiCase) => (latest(c)?.evidence?.past_case_ids ?? []).map(String)
  const needPerson = cases.flatMap((c) => {
    const d = latest(c)
    return d?.result === 'human_review' ? [{ name: nameOf(c), reason: d.reason ?? NOT_RECORDED }] : []
  })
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
      quote: said(c.chat ?? [], c.language, c.reading),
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
    return { ...pastItem(id, p), joins: matched.has(id), switchable: !!p && supports.has(id) }
  }

  // Step 3: the cases Meko returned for the chosen customer, in the order it returned them.
  const chosenMatches = new Set(matchedIds(latest(chosen)))
  const considered = retrievedBy(chosen).map((id): Item => {
    const item = finished(id)
    const found = explained[chosen.id]?.closest?.find((x) => x.case_id === id)
    const same = found?.same_reason
    const order = found?.order_matches
    const aside: Item['aside'] =
      same === false
        ? { pass: 1, label: 'Different reason' }
        : chosenMatches.has(id) && !item.off
          ? undefined
          : item.off
            ? { pass: 2, label: 'Switched off' }
            : item.verdict === 'Genuine'
              ? { pass: 2, label: order === false ? 'Genuine, different order' : 'Genuine: not counted' }
              : order === false
                ? { pass: 2, label: 'Different order' }
                : chosenMatches.size
                ? { pass: 2, label: 'Not matched' }
                : undefined
    const reason = same == null ? `Reason ${NOT_RECORDED}` : same ? 'Same reason' : 'Different reason'
    const inOrder = order == null ? `order ${NOT_RECORDED}` : order ? 'same order' : 'different order'
    const score = `Meko score ${found?.score?.toFixed(3) ?? NOT_RECORDED}`.replaceAll(' ', '\u00a0') // kept on one line
    return { ...item, aside, joins: chosenMatches.has(id) && !item.off, detail: `${reason}, ${inOrder}. ${score}.` }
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
  const status = lessonStatus(lesson)
  const count = lesson?.incident_count
  const needed = lesson?.incidents_needed
  const chosenHasMatch = chosenMatches.size > 0
  const draft = lesson?.status === 'draft'
  const nothing = considered.length
    ? 'No match is named in this decision.'
    : draft
      ? 'No lesson is approved, so nothing was searched for or compared.'
      : 'No closest cases are recorded for this decision.'
  const captions: Record<Phase, string> = {
    0: considered.length ? `Compare each one with ${nameOf(chosen)}.` : nothing,
    1: considered.length ? 'Different reason: set aside.' : nothing,
    2: considered.length ? 'Not counted by the decision: set aside.' : nothing,
    3: chosenHasMatch ? 'Same reason, same order.' : nothing,
    4: chosenHasMatch ? 'Spacing removed. Only the order is compared.' : nothing,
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
      chosenHasMatch ? 'Same reason. Same order.' : considered.length ? 'The closest earlier cases.' : 'Nothing was compared.',
      status.headline,
      'Take a memory away.',
    ],
    landed,
    falseAlarm: flaggedCases.map((c) => falseAlarm(live, explained[c.id])).find((x) => x),
    needPerson,
    question: chosen.check_question ?? `Question ${NOT_RECORDED}`,
    prompt: 'Which one should the bank question again?',
    reply: allPassed ? `${both} passed the check.` : `Not every check result is a pass.`,
    removeLine: 'Switch one off and watch the results.',
    captions,
    lesson: {
      id: lesson?.id ?? '',
      text: lesson?.statement ?? `Lesson: ${NOT_RECORDED}.`,
      off: false,
      switchable: false,
      support:
        count == null || needed == null
          ? `Supporting cases: ${NOT_RECORDED}.`
          : count >= needed
            ? supportSentence(count)
            : `Only ${count} of ${needed} confirmed cases switched on.`,
      canApprove: live.demo && draft ? count != null && needed != null && count >= needed : null,
      canWithdraw: !!live.demo && !live.demo.reviewer && !!lesson?.approval,
      status: status.line,
      idle: flaggedCases.length || draft || needPerson.length ? undefined : 'No one is asked another question now.',
      ask: flaggedCases.length
        ? { to: joinNames(flaggedNames), question: questions.length === 1 ? questions[0] : NOT_RECORDED }
        : undefined,
      needsApproval: false,
    },
    notes: [
      'Open cases and chats as the API returns them. All of it is synthetic data.',
      `${past.length} finished cases are on record. Shown: those Meko returned, and those the lesson rests on.`,
      !considered.length
        ? 'The review agent looks for earlier cases only when an approved lesson could apply.'
        : `Meko returned these for ${nameOf(chosen)}. Scores and reasons were saved during the run. Code checks the order.`,
      live.demo?.reviewer
        ? `Approving here is real, and is recorded under the name ${live.demo.reviewer}. The lesson goes to Meko, and the open cases are reviewed again.`
        : live.demo
        ? 'Your approval counts in your copy only. The recommendation is worked out from evidence saved in the run.'
        : 'The approval and the question are as saved. The system only recommends.',
      'Each switch asks the API to recalculate from saved evidence. Meko and Gemini are not called.',
    ],
  }
}

// ---- how each bank question has done ----

export interface Situation {
  wearingOut: boolean
  events: string // the order, in words
  incidents: number
  rows: { item: Item; answer: Words | null }[] // null: this question's answer is not in the chat
  more: string[] // ids of cases beyond the rows
}

export interface QuestionRecord {
  question: string
  status: string
  asked: number
  counts: { text: string; strong: boolean }[]
  situations: Situation[]
  lessons: string
  suggestedFor: string // customers whose latest decision suggests it
}

const statuses: Record<string, string> = {
  'wearing out': 'Wearing out',
  'fooled once': 'Fooled once',
  'fooled in different situations': 'Fooled, each time differently',
  'no recorded failure': 'No recorded failure',
  'never asked': 'Not asked yet',
}

/** Rows per situation. The rest are named below them. */
const ROWS = 4

/** Whether the chat holds an answer: the customer wrote again after the bank did. Some chats stop at the reason. */
function answered({ chat }: ApiPast) {
  const bank = chat?.findIndex((m) => m.sender === 'bank') ?? -1
  return bank >= 0 && chat!.slice(bank).some((m) => m.sender === 'customer')
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function questionRecords({ cases, past, checks, lessons }: Live): QuestionRecord[] {
  return checks.map((c) => ({
    question: c.question,
    status: statuses[c.status] ?? c.status,
    asked: c.asked,
    counts: [
      { text: `${plural(c.passed_in_takeovers, 'takeover', 'takeovers')} got past it`, strong: true },
      { text: `${c.stopped_takeovers} stopped by it`, strong: true },
      { text: `${plural(c.passed_by_innocent, 'genuine customer', 'genuine customers')} passed`, strong: false },
      { text: `${plural(c.failed_by_innocent, 'genuine customer', 'genuine customers')} failed`, strong: false },
      ...(c.answer_unknown
        ? [{ text: `${plural(c.answer_unknown, 'finished case', 'finished cases')} with the answer ${NOT_RECORDED}`, strong: false }]
        : []),
    ],
    situations: c.situations.map((s) => ({
      wearingOut: s.wearing_out,
      events: s.event_order.map((t) => eventNames[t]?.[0] ?? t).join(', then '),
      incidents: s.incidents,
      rows: s.case_ids.slice(0, ROWS).map((id) => {
        const p = past.find((x) => x.id === id)
        const item = pastItem(id, p)
        // Only the events the order is made of, so the columns line up.
        const marks = item.marks.filter((m) => s.event_order.includes(m.type))
        return { item: { ...item, marks }, answer: p?.check_question === c.question && answered(p) ? item.answer : null }
      }),
      more: s.case_ids.slice(ROWS),
    })),
    lessons: c.lesson_ids
      .map((id) => {
        const lesson = lessons.find((l) => l.id === id)
        return `${id} covers it: ${lesson?.status ?? `status ${NOT_RECORDED}`}.`
      })
      .join(' '),
    suggestedFor: joinNames(cases.filter((x) => latest(x)?.playbook?.question === c.question).map(nameOf)),
  }))
}

/** The page's headline, from the statuses the API returned. */
export function questionsHeadline({ checks }: Live) {
  const worn = checks.filter((c) => c.status === 'wearing out').length
  if (!checks.length) return `Questions: ${NOT_RECORDED}.`
  if (!worn) return 'No question is wearing out.'
  return worn === 1 ? 'One question is wearing out.' : `${['Two', 'Three', 'Four', 'Five'][worn - 2] ?? worn} questions are wearing out.`
}

// ---- every call on record ----

const talk = (chat: ApiMessage[] | null | undefined, lang?: string | null): Said[] =>
  (chat ?? []).map((m) => ({
    from: m.sender === 'bank' ? 'bank' : 'customer',
    lang: lang ?? undefined,
    text: m.text,
    english: m.english ?? undefined,
  }))

/** The open calls and all finished ones, each with its chat and its events. */
export function liveCalls(live: Live): { open: Call[]; past: Call[] } {
  const memories = Object.values(live.explained).flatMap((e) => e.memories ?? [])
  const mekoId = (id: string) => memories.find((m) => m.subject_id === id && m.kind !== 'account_signals')?.meko_id ?? NOT_RECORDED
  // A library case can be switched off only if the run used it, as before: the rest change nothing here.
  const used = new Set([
    ...live.cases.flatMap((c) => (latest(c)?.evidence?.past_case_ids ?? []).map(String)),
    ...live.lessons.flatMap((l) => l.supporting_cases ?? []).map((s) => s.case_id),
  ])
  const customers = liveStory(live, null).open
  return {
    open: live.cases.map((c, i) => ({
      item: customers[i],
      outcome: 'open',
      line: customers[i].quote,
      note: '',
      reason: c.reading?.reason ?? NOT_RECORDED,
      chat: talk(c.chat, c.language),
      mekoId: mekoId(c.id),
    })),
    past: live.past.map((p) => {
      const item = { ...pastItem(p.id, p), switchable: !p.is_library || used.has(p.id) }
      return {
        item,
        outcome: p.outcome === 'confirmed' ? 'takeover' : p.outcome === 'cleared' ? 'genuine' : 'unknown',
        line: p.reading?.quote ? item.quote : item.answer,
        note: p.note ?? NOT_RECORDED,
        reason: p.reading?.reason ?? NOT_RECORDED,
        chat: talk(p.chat, p.language),
        mekoId: mekoId(p.id),
      }
    }),
  }
}

// ---- one decision, step by step ----

export interface DecisionChoice {
  id: number
  customer: string
  result: string
  when: string
}

/** The decisions worth opening: for each customer, every time the answer or its reason changed, newest first. */
export function decisionChoices({ cases }: Live, most = 4): DecisionChoice[] {
  return cases.flatMap((c) => {
    const all = [...(c.decisions ?? [])].sort((a, b) => a.id - b.id)
    const changed = all.filter((d, i) => i === 0 || d.result !== all[i - 1].result || d.reason !== all[i - 1].reason)
    return changed.reverse().slice(0, most).map((d) => ({
      id: d.id, customer: nameOf(c), result: results[d.result] ?? d.result, when: dateTime(d.created_at),
    }))
  })
}

export interface Walkthrough {
  customer: string
  result: string
  flagged: boolean
  item: Item // the open case, for its events
  question: string
  passed: string
  searches: { where: string; query: string }[]
  closest: { id: string; title: string; outcome: string; score: number | null; reason: string; order: string; why: string; counted: boolean | null }[]
  rule: string
  trigger: string
  ask: { question: string; source: string } | null
  steps: string[]
  conversation: string
  failure: string | null
  falseAlarm?: FalseAlarm
}

const places: Record<string, string> = { lessons: 'approved lessons', finished: 'finished cases' }

export function walkthrough(live: Live, explained: ApiExplained): Walkthrough | null {
  const { decision: d, trace } = explained
  const c = live.cases.find((x) => x.id === d.case_id)
  const item = liveStory(live, d.case_id).open.find((x) => x.id === d.case_id)
  if (!c || !item) return null
  const steps = trace?.steps ?? []
  const said = (value: boolean | null | undefined, yes: string, no: string, unknown = NOT_RECORDED) =>
    value == null ? unknown : value ? yes : no
  const matched = matchedIds(d)
  return {
    customer: nameOf(c),
    result: results[d.result] ?? d.result,
    flagged: d.result === 'ask_another_question',
    item,
    question: c.check_question ?? `Question ${NOT_RECORDED}`,
    passed: said(c.passed_check, 'and passed.', 'and did not pass.', `Whether they passed is ${NOT_RECORDED}.`),
    searches: steps.flatMap((s, i) => {
      const memory = s.match(/^memory_search in (\w+) \(limit \d+\): (.+)$/s)
      if (memory) return { where: places[memory[1]] ?? memory[1], query: memory[2] }
      const book = s.match(/^(?:context_search in the playbook|knowledgebase_search): (.+)$/s)
      const again = book && steps.slice(0, i).some((x) => x === `context_search in the playbook: ${book[1]}`) // the same question, asked a second way
      return book && !again ? { where: 'the fraud playbook', query: book[1] } : []
    }),
    closest: (explained.closest ?? []).map((x) => {
      const p = live.past.find((y) => y.id === x.case_id)
      return {
        id: x.case_id,
        title: pastItem(x.case_id, p).heading,
        outcome: x.outcome === 'confirmed' ? 'Takeover' : x.outcome === 'cleared' ? 'Genuine' : outcomeName(p),
        score: x.score ?? null,
        reason: said(x.same_reason, 'Same reason', 'Different reason', `Reason ${NOT_RECORDED}`),
        order: said(x.order_matches, 'same order', 'different order', `order ${NOT_RECORDED}`),
        why: x.why ?? NOT_RECORDED,
        counted: x.matched ?? (d.evidence?.matched_case_ids || matched.length ? matched.includes(x.case_id) : null),
      }
    }),
    rule: d.reason ?? NOT_RECORDED,
    trigger: `${d.trigger ?? NOT_RECORDED}, ${dateTime(d.created_at)}`,
    ask: d.playbook?.question
      ? { question: d.playbook.question, source: `passage ${d.playbook.chunk_id ?? NOT_RECORDED} of the playbook in Meko` }
      : null,
    steps,
    conversation: d.conversation_id ?? NOT_RECORDED,
    failure: trace?.failure ?? null,
    falseAlarm: falseAlarm(live, explained),
  }
}
