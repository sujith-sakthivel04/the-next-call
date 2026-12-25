// The evidence for the recorded live run, shown as the API returns it: decisions, Meko ids,
// traces, saved comparisons, the memories behind them and the full chats.
import { date, dateTime, language, latest, NOT_RECORDED, type ApiCase, type ApiMessage, type ApiPast, type Live } from './api'
import { Switch } from './parts'

const or = (value: string | number | null | undefined) => value ?? NOT_RECORDED

interface Props {
  live: Live
  busy: boolean
  onToggle: (id: string, on: boolean) => void
}

export default function LiveEvidence({ live, busy, onToggle }: Props) {
  const { cases, past, lesson } = live
  const named = new Set([
    ...cases.flatMap((c) => (latest(c)?.evidence?.past_case_ids ?? []).map(String)),
    ...(lesson?.supporting_cases ?? []).map((s) => s.case_id),
  ])
  // The app's own finished cases and any library case the run used. The rest of the library is not listed.
  const memories = past.filter((p) => !p.is_library || named.has(p.id))

  return (
    <section id="evidence" aria-labelledby="evidence-title" className="page border-t border-ink py-12 [overflow-wrap:anywhere]">
      <h2 id="evidence-title" className="large text-4xl">Evidence</h2>

      <h3 className="mt-8 font-semibold">Decisions and traces</h3>
      <div className="mt-2 grid gap-x-16 gap-y-8 lg:grid-cols-2">
        {cases.map((c) => (
          <Decision key={c.id} item={c} />
        ))}
      </div>

      <h3 className="mt-10 font-semibold">Lesson</h3>
      <div className="mt-2 border-t border-rule pt-2">
        {lesson ? (
          <>
            <p>
              {lesson.id} · {or(lesson.status)} · check “{or(lesson.check_question)}” · next question “{or(lesson.next_question)}”
            </p>
            <p className="text-muted">
              Approved by {or(lesson.approval?.approved_by)}, {dateTime(lesson.approval?.approved_at)}. Separate incidents:{' '}
              {or(lesson.incident_count)} of {or(lesson.incidents_needed)} needed. Supporting cases:{' '}
              {lesson.supporting_cases?.map((s) => s.case_id).join(', ') || NOT_RECORDED}. Meko id: {NOT_RECORDED}.
            </p>
          </>
        ) : (
          <p>{NOT_RECORDED}</p>
        )}
      </div>

      <h3 className="mt-10 font-semibold">Memories</h3>
      <ul className="mt-2">
        {memories.map((p) => (
          <Memory key={p.id} item={p} busy={busy} onToggle={onToggle} />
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

function Decision({ item }: { item: ApiCase }) {
  const d = latest(item)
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
          <p className="mt-2">Meko trace (conversation id): {or(d.conversation_id)}</p>
          <p className="text-muted">Trace steps: {NOT_RECORDED} by the API.</p>
          <p className="mt-2">Meko memory ids: {d.memory_ids?.length ? d.memory_ids.join(', ') : NOT_RECORDED}</p>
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
          <p className="mt-2 font-semibold">Saved comparisons</p>
          {(d.evidence?.past_case_ids ?? []).map((id) => {
            const x = item.comparisons?.find((c) => c.past_case_id === id)
            return (
              <p key={id} className="mt-1">
                {id}: same reason {x?.same_reason == null ? NOT_RECORDED : x.same_reason ? 'yes' : 'no'}, score {or(x?.score)}. {or(x?.why)}
                <span className="block text-muted">Source: {or(x?.source)}</span>
              </p>
            )
          })}
          {!d.evidence?.past_case_ids?.length && <p>{NOT_RECORDED}</p>}
        </>
      )}
    </div>
  )
}

function Memory({ item, busy, onToggle }: { item: ApiPast; busy: boolean; onToggle: Props['onToggle'] }) {
  const on = item.enabled !== false
  return (
    <li className="grid gap-x-6 border-t border-rule py-2 md:grid-cols-[1fr_1fr_6rem]">
      <p>
        <span className={on ? 'font-semibold' : 'line-through'}>{item.id}</span>
        <span className="block text-muted">
          {date(item.decided_on) ?? NOT_RECORDED} · {or(item.outcome)} · Meko id {NOT_RECORDED}
        </span>
      </p>
      <p>{or(item.note)}</p>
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
