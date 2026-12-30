// What each agent did, read from the steps it recorded itself. Nothing here is guessed: a step that is not understood
// is left out of the map, and still stands in the agent's own record.
import { dateTime, nameOf, NOT_RECORDED, type ApiRun, type Live } from './api'

export type PlaceId = 'signals' | 'finished' | 'lessons' | 'playbook' | 'reports' | 'traces'
export const places: { id: PlaceId; name: string; what: string }[] = [
  { id: 'signals', name: 'Signals', what: 'Memory: what the agents noticed' },
  { id: 'finished', name: 'Finished calls', what: 'Memory: calls and how they ended' },
  { id: 'lessons', name: 'Lessons', what: 'Memory: what a person approved' },
  { id: 'playbook', name: 'Playbook', what: 'Knowledge base: safe questions' },
  { id: 'reports', name: 'Case reports', what: 'Artifacts: one page a lesson' },
  { id: 'traces', name: 'Records', what: 'Conversations: every run, step by step' },
]

export type AgentId = 'account' | 'conversation' | 'learning' | 'review' | 'loader'
export const agents: { id: AgentId; name: string; what: string }[] = [
  { id: 'account', name: 'Account', what: 'Turns account events into signals' },
  { id: 'conversation', name: 'Conversation', what: 'Reads the chat with Gemini' },
  { id: 'learning', name: 'Learning', what: 'Finds a pattern and drafts a lesson' },
  { id: 'review', name: 'Review', what: 'Looks at an open call with what is known' },
]

/** One thing an agent did. Without a place it did not touch Meko. */
export interface Move {
  place?: PlaceId
  read: boolean // out of Meko, or into it
  text: string
  id?: string // the id Meko gave
  rows: string[]
  count: number // how many things it put there
}

export interface Stop {
  key: string
  agent: AgentId | null // null: a person
  who: string
  title: string
  when: string
  moves: Move[]
  conversation: string | null
  steps: string[]
  failure: string | null
  quick: boolean // one of many alike, played faster
  chapter?: string
}

const kinds: Record<string, string> = {
  account_signals: 'Saved the signals',
  chat_finding: 'Saved what the chat says',
  past_case: 'Saved the finished call',
  lesson: 'Saved the approved lesson',
}
const isPlace = (role: string): role is PlaceId => places.some((p) => p.id === role)
const agentOf = (run: ApiRun) => String(run.agent_id).replace(/^nextcall_/, '') as AgentId

export function movesOf(run: ApiRun): Move[] {
  const moves: Move[] = []
  const add = (m: Partial<Move> & { text: string }) => void moves.push({ read: false, rows: [], count: 0, ...m })
  if (run.used.some((m) => m.role === 'signals')) {
    const found = run.used.filter((m) => m.role === 'signals')
    add({ place: 'signals', read: true, text: 'Read what the other agents noticed', rows: found.map((m) => m.meko_id) })
  }
  for (const s of run.steps) {
    let m: RegExpMatchArray | null
    if ((m = s.match(/^saved memory (\S+) to (\w+): (\w+) \S+$/))) {
      if (!isPlace(m[2])) continue
      const last = moves.at(-1)
      if (last?.place === m[2] && !last.read) {
        last.count++
        last.text = `Saved ${last.count} finished calls`
      } else add({ place: m[2], text: kinds[m[3]] ?? 'Saved a memory', id: m[1], count: 1 })
    } else if ((m = s.match(/^saved (\S+) to lessons as an artifact \((\d+) bytes, (\w+)\)/))) {
      add({ place: 'reports', text: 'Saved the case report, and read it back', id: m[3], count: 1 })
    } else if ((m = s.match(/^memory_search in (\w+) \(limit (\d+)\)/))) {
      if (isPlace(m[1])) add({ place: m[1], read: true, text: m[1] === 'lessons' ? 'Searched for a lesson' : `Searched for the ${m[2]} closest finished calls` })
    } else if ((m = s.match(/^Meko returned (\S+) \(score ([\d.]+), (\w+)\)/))) {
      moves.at(-1)?.rows.push(`${m[1]}, score ${m[2]}, ${m[3] === 'confirmed' ? 'takeover' : 'genuine'}`)
    } else if ((m = s.match(/^found (\S+) \(memory /))) moves.at(-1)?.rows.push(m[1])
    else if (/^(context_search in the playbook|knowledgebase_search): /.test(s)) add({ place: 'playbook', read: true, text: 'Looked up a safe question in the playbook' })
    else if ((m = s.match(/_search returned (\d+) passages with (\d+) questions/))) moves.at(-1)?.rows.push(`${m[1]} passages, ${m[2]} questions`)
    else if ((m = s.match(/^suggested question: (.+?) \(passage /))) add({ text: `Suggested: “${m[1]}”` })
    else if (/^Gemini \(/.test(s) && moves.at(-1)?.text !== GEMINI) add({ text: GEMINI })
    else if ((m = s.match(/^(\S+): (?:Gemini )?same reason (True|False)/))) moves.at(-1)?.rows.push(`${m[1]}: ${m[2] === 'True' ? 'same' : 'different'} reason`)
  }
  if (run.message_id) add({ place: 'traces', text: 'Saved its own steps as a conversation', id: run.conversation_id ?? undefined, count: 1 })
  return moves
}
const GEMINI = 'Asked Gemini'

/** The whole run as stops, with the person's approval where it happened. */
export function agentStops(live: Live): Stop[] {
  const runs = live.runs ?? []
  const loader = runs.findIndex((r) => agentOf(r) === 'loader')
  const callOf = (id: string | null) => {
    const open = live.cases.find((c) => c.id === id)
    if (open) return `${nameOf(open)}’s call`
    return id?.startsWith('LESSON') ? id : id ? `call ${id}` : 'the bank’s library'
  }
  const stops: Stop[] = []
  const seen = new Set<string>()
  const chapter = (name: string) => (seen.has(name) ? undefined : (seen.add(name), name))
  runs.forEach((r, i) => {
    const agent = agentOf(r),
      moves = movesOf(r),
      published = moves.some((m) => m.place === 'lessons' && !m.read)
    const approval = published && live.lessons.find((l) => l.id === r.case_id)?.approval
    if (approval) {
      // In the public demo a visitor may have given the approval again, long after this run.
      const then = approval.approved_at && approval.approved_at <= r.created_at
      stops.push({
        key: 'approval', agent: null, who: (then && approval.approved_by) || 'A person', title: `approves ${r.case_id}`,
        when: then ? dateTime(approval.approved_at) : NOT_RECORDED, conversation: null, steps: [], failure: null, quick: false,
        moves: [{ read: false, rows: [], count: 0, text: 'Until now the lesson was a draft, and Meko did not have it' }],
        chapter: chapter('A person approves'),
      })
    }
    const drafted = agent === 'learning' && moves.some((m) => m.read) && live.lessons.find((l) => l.supporting_cases?.some((c) => c.case_id === r.case_id))
    if (drafted) {
      const from = drafted.supporting_cases!.map((c) => c.case_id).join(' and ')
      moves.splice(-1, 0, { read: false, rows: [], count: 0, text: `Drafted ${drafted.id} from ${from}. It waits for a person` })
    }
    const title =
      agent === 'loader' ? 'copies in the bank’s library of finished calls'
      : agent === 'account' ? `turns the account events of ${callOf(r.case_id)} into signals`
      : agent === 'conversation' ? `reads the chat of ${callOf(r.case_id)}`
      : agent === 'review' ? `picks up ${callOf(r.case_id)}`
      : published ? 'shares the approved lesson'
      : moves.some((m) => m.place === 'reports') ? 'writes the case report'
      : moves.some((m) => m.read) ? `compares ${callOf(r.case_id)} with earlier ones`
      : `shares how ${callOf(r.case_id)} ended`
    stops.push({
      key: String(r.id), agent, who: agents.find((a) => a.id === agent)?.name ?? 'Loader', title, when: dateTime(r.created_at), moves, conversation: r.conversation_id, steps: r.steps, failure: r.failure,
      quick: i < loader,
      chapter:
        i === 0 ? chapter('Start')
        : agent === 'review' ? chapter(callOf(r.case_id))
        : agent === 'learning' && moves.some((m) => m.read) ? chapter('A pattern is found')
        : i === loader + 1 && loader >= 0 ? chapter('New calls') : undefined,
    })
  })
  return stops
}

/** How many things each place holds once these stops are done. */
export function held(stops: Stop[]): Record<PlaceId, number> {
  const n = Object.fromEntries(places.map((p) => [p.id, 0])) as Record<PlaceId, number>
  for (const s of stops) for (const m of s.moves) if (m.place) n[m.place] += m.count
  return n
}
