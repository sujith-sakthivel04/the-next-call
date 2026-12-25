// The evidence for the recorded live run, shown as the API returns it: decisions, their closest cases,
// the review agent's steps, the lessons, the memories behind them and the full chats.
import {
  API, date, dateTime, language, latest, NOT_RECORDED,
  type ApiCase, type ApiExplained, type ApiLesson, type ApiMemory, type ApiMessage, type ApiPast, type Live,
} from './api'
import { Switch } from './parts'

const or = (value: string | number | null | undefined) => value ?? NOT_RECORDED
const yesNo = (value?: boolean | null) => (value == null ? NOT_RECORDED : value ? 'yes' : 'no')
const kinds: Record<string, string> = {
  account_signals: 'Account events of',
  chat_finding: 'Chat reading of',
  past_case: 'Finished case',
  lesson: 'Lesson',
}

interface Props {
  live: Live
  busy: boolean
  onToggle: (id: string, on: boolean) => void
}

export default function LiveEvidence({ live, busy, onToggle }: Props) {
  const { cases, past, lessons, explained } = live
  const named = new Set([
    ...cases.flatMap((c) => (latest(c)?.evidence?.past_case_ids ?? []).map(String)),
    ...lessons.flatMap((l) => l.supporting_cases ?? []).map((s) => s.case_id),
  ])
  const saved = Object.values(explained).flatMap((e) => e.memories ?? [])
  const mekoId = (subject: string, kind: string) => saved.find((m) => m.subject_id === subject && m.kind === kind)?.meko_id
  // The app's own finished cases and any library case the run used. The rest of the library is not listed.
  const memories = past.filter((p) => !p.is_library || named.has(p.id))

  return (
    <section id="evidence" aria-labelledby="evidence-title" className="page border-t border-ink py-12 [overflow-wrap:anywhere]">
      <h2 id="evidence-title" className="large text-4xl">Evidence</h2>

      <h3 className="mt-8 font-semibold">Decisions and traces</h3>
      <div className="mt-2 grid gap-x-16 gap-y-8 lg:grid-cols-2">
        {cases.map((c) => (
          <Decision key={c.id} item={c} explained={explained[c.id]} />
        ))}
      </div>

      <h3 className="mt-10 font-semibold">Lessons</h3>
      {lessons.map((l) => (
        <Lesson key={l.id} item={l} mekoId={mekoId(l.id, 'lesson')} />
      ))}
      {!lessons.length && <p className="mt-2 border-t border-rule pt-2">{NOT_RECORDED}</p>}

      <h3 className="mt-10 font-semibold">Memories</h3>
      <ul className="mt-2">
        {memories.map((p) => (
          <Memory key={p.id} item={p} mekoId={mekoId(p.id, 'past_case')} busy={busy} onToggle={onToggle} />
        ))}
      </ul>

      <details className="mt-8 border-t border-rule pt-3">
        <summary className="w-fit cursor-pointer underline underline-offset-4">Full chats</summary>
        <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
          {cases.map((c) => (
            <Chat key={c.id} title={`${c.name ?? c.id} · ${language(c.language)}`} chat={c.chat} />
          ))}
          {memories.map((p) => (
            <Chat key={p.id} title={`${p.id} · ${language(p.language)}`} chat={p.chat} />
          ))}
        </div>
      </details>
    </section>
  )
}

function Lesson({ item, mekoId }: { item: ApiLesson; mekoId?: string }) {
  const change = item.last_change
  return (
    <div className="mt-2 border-t border-rule pt-2">
      <p>
        {item.id} · {or(item.status)} · next question “{or(item.next_question)}”
      </p>
      <p>{or(item.statement)}</p>
      <p className="text-muted">
        Approved by {or(item.approval?.approved_by)}, {dateTime(item.approval?.approved_at)}. Separate incidents:{' '}
        {or(item.incident_count)} of {or(item.incidents_needed)} needed. Supporting cases:{' '}
        {item.supporting_cases?.map((s) => s.case_id).join(', ') || NOT_RECORDED}. Meko id: {or(mekoId)}.
      </p>
      <p className="text-muted">
        Case report, saved in Meko as an artifact:{' '}
        {item.report ? (
          <a href={`${API}/lessons/${encodeURIComponent(item.id)}/report`} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            {item.report.filename}
          </a>
        ) : (
          NOT_RECORDED
        )}
      </p>
      {change && (
        <p className="text-muted">
          {change.status.replace('_', ' ')} by {or(change.changed_by)}, {dateTime(change.changed_at)}: {or(change.reason)}
        </p>
      )}
    </div>
  )
}

function Decision({ item, explained }: { item: ApiCase; explained?: ApiExplained }) {
  const d = latest(item)
  const trace = explained?.trace
  const closest = explained?.closest ?? []
  return (
    <div data-decision={item.id} className="border-t border-ink pt-2">
      <p className="text-xl">
        {item.name ?? NOT_RECORDED} <span className="text-base text-muted">{item.id}</span>
      </p>
      {!d ? (
        <p>Decision: {NOT_RECORDED}</p>
      ) : (
        <>
          <p>
            <strong>{d.result}</strong>. {or(d.reason)}
          </p>
          <p className="text-muted">
            Trigger: {or(d.trigger)} · {dateTime(d.created_at)}
          </p>
          <p className="mt-2">
            The conversation agent read the reason as: {item.reading?.reason ? `“${item.reading.reason}”` : NOT_RECORDED}
          </p>
          {item.follow_ups?.map((f, i) => (
            <p key={i} className="mt-2">
              Follow-up “{f.question}”: {f.passed ? 'passed' : 'failed'}, recorded by {or(f.recorded_by)}, {dateTime(f.recorded_at)}.
            </p>
          ))}
          {d.playbook ? (
            <>
              <p className="mt-2">Suggested question: “{or(d.playbook.question)}”</p>
              <p className="text-muted">
                Meko knowledge base passage {or(d.playbook.chunk_id)}, document {or(d.playbook.document_id)}.
              </p>
            </>
          ) : (
            <p className="mt-2 text-muted">Suggested question: none for this decision.</p>
          )}
          <p className="mt-4 font-semibold">Closest finished cases in Meko</p>
          {closest.map((x) => (
            <p key={x.case_id} className="mt-1">
              {x.case_id}: score {or(x.score?.toFixed(3))}, same reason {yesNo(x.same_reason)}, same event order {yesNo(x.order_matches)}. {or(x.why)}
              <span className="block text-muted">Compared by: {or(x.source)}. The order is checked by code.</span>
            </p>
          ))}
          {!closest.length && <p>{NOT_RECORDED}</p>}
          <details className="mt-4">
            <summary className="w-fit cursor-pointer underline underline-offset-4">
              {trace ? `What the review agent did, in ${trace.steps.length} steps` : `Review agent’s steps: ${NOT_RECORDED}`}
            </summary>
            {trace && (
              <>
                <p className="mt-2 text-muted">
                  As the agent saved them, {dateTime(trace.created_at)}. Meko conversation {or(d.conversation_id)}, message {or(trace.message_id)}.
                </p>
                {trace.failure && <p className="mt-1 font-semibold">Failed: {trace.failure}</p>}
                <ol className="mt-2 list-decimal space-y-1 pl-8">
                  {trace.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </>
            )}
          </details>
          <Memories ids={d.memory_ids ?? []} found={explained?.memories ?? []} />
        </>
      )}
    </div>
  )
}

/** The Meko memories a decision used, each with what it holds. */
function Memories({ ids, found }: { ids: string[]; found: ApiMemory[] }) {
  if (!ids.length) return <p className="mt-2">Meko memories: {NOT_RECORDED}</p>
  return (
    <details className="mt-2">
      <summary className="w-fit cursor-pointer underline underline-offset-4">Meko memories used: {ids.length}</summary>
      <ul className="mt-2 space-y-1">
        {ids.map((id) => {
          const m = found.find((x) => x.meko_id === id)
          return (
            <li key={id}>
              {m ? `${kinds[m.kind] ?? m.kind} ${m.subject_id}, in datapack “${m.role}”` : `Contents ${NOT_RECORDED}`}
              <span className="block text-muted">{id}</span>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

function Memory({ item, mekoId, busy, onToggle }: { item: ApiPast; mekoId?: string; busy: boolean; onToggle: Props['onToggle'] }) {
  const on = item.enabled !== false
  return (
    <li className="grid gap-x-6 border-t border-rule py-2 md:grid-cols-[1fr_1fr_6rem]">
      <p>
        <span className={on ? 'font-semibold' : 'line-through'}>{item.id}</span>
        <span className="block text-muted">
          {date(item.decided_on) ?? NOT_RECORDED} · {or(item.outcome)}
          {item.decided_by && ` · decided by ${item.decided_by}`} · Meko id {or(mekoId)}
        </span>
      </p>
      <p>
        {or(item.note)}
        <span className="block text-muted">
          Reason, as the conversation agent read it: {item.reading?.reason ? `“${item.reading.reason}”` : NOT_RECORDED}
        </span>
      </p>
      <div className={busy ? 'pointer-events-none opacity-50' : ''}>
        <Switch name={item.id} on={on} onToggle={() => !busy && onToggle(item.id, !on)} />
      </div>
    </li>
  )
}

function Chat({ title, chat }: { title: string; chat?: ApiMessage[] | null }) {
  return (
    <div className="border-t border-rule pt-2">
      <p className="font-semibold">{title}</p>
      {chat?.length ? (
        chat.map((m, i) => (
          <div key={i} className="mt-2">
            <p>
              <span className="text-muted">{m.sender === 'bank' ? 'Bank' : 'Customer'}: </span>
              {m.text}
            </p>
            {m.english && <p className="text-muted">{m.english}</p>}
          </div>
        ))
      ) : (
        <p>{NOT_RECORDED}</p>
      )}
    </div>
  )
}
