// A fake API for the tests: the shapes the backend returns, trimmed, with made-up content.
// Text is deliberately unlike the sample data, so a test can tell the two apart.
import type { ApiCase, ApiDecision, ApiLesson, ApiPast } from './api'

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
    comparisons: [
      { past_case_id: 'P-1', status: 'compared', same_reason: true, why: 'fake why', source: 'fake model' },
      { past_case_id: 'P-2', status: 'compared', same_reason: true, why: 'fake why', source: 'fake model' },
      { past_case_id: 'lib-7', status: 'compared', same_reason: false, why: 'fake why', source: 'fake model' },
    ],
    decisions: [decision(id, flagged)],
  }
}

const past = (id: string): ApiPast => ({
  id,
  language: 'en',
  passed_check: true,
  is_library: false,
  outcome: 'confirmed',
  decided_on: '2026-11-18',
  note: `${id} fake note`,
  enabled: true,
  events: events(`${id}-e`),
  chat: [{ sender: 'customer', text: `${id} fake chat.`, english: null }],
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
  status: 'approved',
  approval: { approved_by: 'A fake approver', approved_at: '2026-12-25T11:32:00Z' },
  incident_count: 2,
  incidents_needed: 2,
  supporting_cases: [{ case_id: 'P-1' }, { case_id: 'P-2' }],
}

/** Behaves like the backend for reads and switches. Switching P-1 or P-2 off unflags everyone. */
export function fakeApi({ danielFlagged = true } = {}) {
  const calls: string[] = []
  const off = new Set<string>()
  const customers = () => [
    openCase('C-1', 'Elena', !off.size),
    openCase('C-2', 'Daniel', danielFlagged && !off.size),
  ]
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace(/^\/api/, '')
    const method = init?.method ?? 'GET'
    calls.push(`${method} ${path}`)
    let body: unknown
    if (method === 'PUT' && path.startsWith('/memories/')) {
      const id = path.split('/')[2]
      if (JSON.parse(String(init!.body)).enabled) off.delete(id)
      else off.add(id)
      body = { past_case_id: id, enabled: !off.has(id), decisions: customers().map((c) => ({ ...c.latest_decision!, id: calls.length })) }
    } else if (method !== 'GET') throw new Error(`The screen must not send ${method} ${path}`)
    else if (path === '/cases') body = customers()
    else if (path.startsWith('/cases/')) body = customers().find((c) => path.endsWith(c.id))
    else if (path === '/past-cases') body = [past('P-1'), past('P-2'), libraryCase].map((p) => ({ ...p, enabled: !off.has(p.id) }))
    else if (path === '/lessons/LESSON-9') body = { ...lesson, incident_count: 2 - off.size }
    else return new Response('{}', { status: 404 })
    return new Response(JSON.stringify(body))
  }
  return { fetch: fetch as typeof globalThis.fetch, calls }
}
