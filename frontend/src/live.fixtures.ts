// A fake API for the tests: the shapes the backend returns, trimmed, with made-up content.
// Text is deliberately unlike the sample data, so a test can tell the two apart.
import type { ApiCase, ApiCheck, ApiDecision, ApiExplained, ApiLesson, ApiPast } from './api'

const event = (id: string, type: string, time: string) => ({ id, type, occurred_at: `2026-12-24T${time}:00Z`, detail: '' })
const events = (prefix: string) => [
  event(`${prefix}1`, 'device_registered', '10:00'),
  event(`${prefix}2`, 'password_reset', '10:10'),
  event(`${prefix}3`, 'payee_added', '10:30'),
]

export function decision(caseId: string, flagged: boolean, id = 1): ApiDecision {
  return {
    id,
    case_id: caseId,
    result: flagged ? 'ask_another_question' : 'monitor',
    reason: flagged
      ? 'Passed the check, with the same reason and event order as P-1, P-2: 2 of 2 confirmed cases behind LESSON-9.'
      : 'No approved lesson has two separate confirmed incidents.',
    evidence: { lesson_ids: flagged ? ['LESSON-9'] : [], past_case_ids: ['P-1', 'P-2', 'lib-7'], event_ids: [] },
    trigger: 'review agent',
    created_at: '2026-12-25T11:33:00Z',
    conversation_id: `trace-${caseId}`,
    memory_ids: [`memory-${caseId}`],
    playbook: flagged ? { question: 'Fake follow-up question?', chunk_id: 'chunk-1', document_id: 'doc-1' } : null,
  }
}

export function openCase(id: string, name: string, flagged: boolean): ApiCase {
  return {
    id,
    name,
    language: 'en',
    check_question: 'Fake check question?',
    passed_check: true,
    latest_decision: decision(id, flagged),
    events: events(`${id}-e`),
    chat: [
      { sender: 'customer', text: `${name} fake story.`, english: null },
      { sender: 'customer', text: `${name} fake yes.`, english: null },
    ],
    reading: { reason: `${name} fake reading.`, quote: `${name} fake story.` },
    follow_ups: [],
    decisions: [decision(id, flagged)],
  }
}

export function explained(d: ApiDecision): ApiExplained {
  const close = { outcome: 'confirmed', same_reason: true, order_matches: true, why: 'fake why', source: 'fake model', matched: null }
  return {
    decision: d,
    closest: [
      { ...close, case_id: 'P-1', score: 0.8451 },
      { ...close, case_id: 'P-2', score: 0.8 },
      { ...close, case_id: 'lib-7', score: null, same_reason: false, order_matches: false },
    ],
    trace: { agent_id: 'fake agent', message_id: 'fake message', steps: ['fake first step', 'fake second step'], failure: null, created_at: '2026-12-25T11:33:00Z' },
    memories: [{ meko_id: `memory-${d.case_id}`, role: 'signals', kind: 'chat_finding', subject_id: d.case_id }],
  }
}

const past = (id: string): ApiPast => ({
  id,
  language: 'en',
  check_question: 'Fake check question?',
  passed_check: true,
  is_library: false,
  outcome: 'confirmed',
  decided_on: '2026-11-18',
  note: `${id} fake note`,
  enabled: true,
  events: events(`${id}-e`),
  chat: [
    { sender: 'customer', text: `${id} fake chat.`, english: null },
    { sender: 'bank', text: 'Fake check question?', english: null },
    { sender: 'customer', text: `${id} fake yes.`, english: null },
  ],
  reading: { reason: `${id} fake reading.`, quote: `${id} fake chat.` },
})

export const libraryCase: ApiPast = {
  ...past('lib-7'),
  is_library: true,
  decided_on: null,
  events: [{ id: 'ev-1', type: 'sim_change', occurred_at: null, minutes_before_chat: 40 }],
}

export const lesson: ApiLesson = {
  id: 'LESSON-9',
  check_question: 'Fake check question?',
  next_question: 'Fake follow-up question?',
  statement: 'Fake lesson statement.',
  status: 'approved',
  approval: { approved_by: 'A fake approver', approved_at: '2026-12-25T11:32:00Z' },
  incident_count: 2,
  incidents_needed: 2,
  supporting_cases: [{ case_id: 'P-1' }, { case_id: 'P-2' }],
}

const never: ApiCheck = {
  question: 'Fake follow-up question?', status: 'never asked', asked: 0, passed_in_takeovers: 0, stopped_takeovers: 0,
  passed_by_innocent: 0, failed_by_innocent: 0, answer_unknown: 0, situations: [], lesson_ids: [],
}

export function checks(cases: string[]): ApiCheck[] {
  const worn = cases.length > 1
  return [
    {
      ...never,
      question: 'Fake check question?',
      status: worn ? 'wearing out' : 'fooled once',
      asked: cases.length + 1,
      passed_in_takeovers: cases.length,
      answer_unknown: 1,
      situations: [{ event_order: ['device_registered', 'password_reset', 'payee_added'], incidents: cases.length, case_ids: cases, wearing_out: worn }],
      lesson_ids: ['LESSON-9'],
    },
    never,
  ]
}

/** Behaves like the backend for reads and switches. Switching P-1 or P-2 off unflags everyone. */
export function fakeApi({ danielFlagged = true, demo = false } = {}) {
  const calls: string[] = []
  const off = new Set<string>()
  let draft = false
  let changed = false
  const decided = new Map<string, ApiDecision>()
  const customers = (first = 1) => {
    const cases = [openCase('C-1', 'Elena', !off.size && !draft), openCase('C-2', 'Daniel', danielFlagged && !off.size && !draft)]
    cases.forEach((c, i) => {
      c.latest_decision = { ...c.latest_decision!, id: first + i }
      c.decisions = [c.latest_decision]
      decided.set(String(first + i), c.latest_decision)
    })
    return cases
  }
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace(/^\/api/, '')
    const method = init?.method ?? 'GET'
    calls.push(`${method} ${path}`)
    let body: unknown
    if (method === 'PUT' && path.startsWith('/memories/')) {
      const id = path.split('/')[2]
      if (JSON.parse(String(init!.body)).enabled) off.delete(id)
      else off.add(id)
      body = { past_case_id: id, enabled: !off.has(id), decisions: customers(calls.length * 10).map((c) => c.latest_decision) }
    } else if (demo && method === 'POST' && /^\/(demo\/(withdraw|restart)|lessons\/LESSON-9\/approve)$/.test(path)) {
      draft = path.endsWith('withdraw')
      changed = !path.endsWith('restart')
      if (!changed) off.clear()
      body = {}
    } else if (method !== 'GET') throw new Error(`The screen must not send ${method} ${path}`)
    else if (path === '/cases') body = customers()
    else if (path.startsWith('/cases/')) body = customers().find((c) => path.endsWith(c.id))
    else if (path === '/past-cases') body = [past('P-1'), past('P-2'), libraryCase].map((p) => ({ ...p, enabled: !off.has(p.id) }))
    else if (demo && path === '/demo') body = { changed }
    else if (path === '/lessons') body = [{ ...lesson, incident_count: 2 - off.size, ...(draft && { status: 'draft', approval: null }) }]
    else if (path === '/checks') body = checks(['P-1', 'P-2'].filter((id) => !off.has(id)))
    else if (path.startsWith('/decisions/')) body = explained(decided.get(path.split('/')[2])!)
    else return new Response('{}', { status: 404 })
    return new Response(JSON.stringify(body))
  }
  return { fetch: fetch as typeof globalThis.fetch, calls }
}
