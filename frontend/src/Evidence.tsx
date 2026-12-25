// The quiet section under the scene: the source material, not a second telling of it.
import { daniel, elena, languageName, lesson, openCases, pastCases, type Case } from './data'
import { Switch } from './parts'
import { recommend, supportingCases } from './policy'
import type { Action, State } from './state'

export default function Evidence({ state, dispatch }: { state: State; dispatch: (a: Action) => void }) {
  const { approved, off } = state
  const flagged = recommend(elena, lesson, pastCases, off, approved) === 'ask_another_question'
  const support = supportingCases(lesson, pastCases, off)
  const used = (id: string) => flagged && (id === lesson.id || support.some((c) => c.id === id))
  const cleared = pastCases.find((c) => !off.has(c.id) && c.outcome === 'cleared' && c.reason === elena.reason)
  const chats: [string, Case][] = [
    ...openCases.map((c): [string, Case] => [c.name, c]),
    ...pastCases.map((c): [string, Case] => [`${c.date} · ${c.title}`, c]),
  ]

  return (
    <section id="evidence" aria-labelledby="evidence-title" className="page border-t border-ink py-12">
      <h2 id="evidence-title" className="large text-4xl">Evidence</h2>

      <h3 className="mt-8 font-semibold">Memories</h3>
      <ul className="mt-2">
        {pastCases.map((c) => (
          <li key={c.id} className="grid gap-x-6 border-t border-rule py-2 md:grid-cols-[1fr_1fr_6rem]">
            <p>
              <span className={off.has(c.id) ? 'line-through' : 'font-semibold'}>{c.title}</span>
              <span className="block text-muted">
                {c.date} · {c.id} · {c.outcome === 'confirmed' ? 'Confirmed takeover' : 'Cleared'} · Meko id {c.mekoId ?? '—'}
              </span>
            </p>
            <p>
              {c.note}
              <span className="block text-muted">
                Saved by Conversation and Account agents.{' '}
                <span className={used(c.id) ? 'font-semibold text-changed' : ''}>
                  {used(c.id) ? 'Used' : 'Not used'} by Review agent for Elena.
                </span>
              </span>
            </p>
            <Switch name={`${c.id}, ${c.title}`} on={!off.has(c.id)} onToggle={() => dispatch({ type: 'toggle', id: c.id })} />
          </li>
        ))}
      </ul>
      <p className="border-t border-rule pt-2 text-muted">
        Lesson: {approved ? 'saved by Learning agent' : 'drafted by Learning agent, not saved until approved'}.{' '}
        <span className={used(lesson.id) ? 'font-semibold text-changed' : ''}>
          {used(lesson.id) ? 'Used' : 'Not used'} by Review agent for Elena.
        </span>{' '}
        Meko id {lesson.mekoId ?? '—'}
      </p>

      <div className="mt-8 grid gap-x-16 gap-y-6 md:grid-cols-2">
        {cleared && (
          <div className="border-t border-ink pt-2">
            <h3 className="font-semibold">Closest innocent case</h3>
            <p>{cleared.id}: the same reason, but no password reset. {cleared.note}</p>
          </div>
        )}
        <div className="border-t border-ink pt-2">
          <h3 className="font-semibold">Why Daniel was not flagged</h3>
          <p>His events are in the same order, but he bought a new phone. The lesson needs both reason and order, and {daniel.name} matches only one.</p>
        </div>
      </div>

      <details className="mt-8 border-t border-rule pt-3">
        <summary className="w-fit cursor-pointer underline underline-offset-4">Full chats</summary>
        <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
          {chats.map(([title, c]) => (
            <div key={c.id} className="border-t border-rule pt-2">
              <p className="font-semibold">
                {title} <span className="font-normal text-muted">· {languageName[c.language]}</span>
              </p>
              {c.chat.map((m, i) => (
                <div key={i} className="mt-2">
                  <p>
                    <span className="text-muted">{m.from === 'bank' ? 'Bank' : 'Customer'}: </span>
                    <span lang={c.language}>{m.text}</span>
                  </p>
                  {m.english && <p className="text-muted">{m.english}</p>}
                </div>
              ))}
            </div>
          ))}
        </div>
      </details>

      <p className="mt-6 text-muted">Meko trace: none, this is sample data. The real trace will appear here.</p>
    </section>
  )
}
