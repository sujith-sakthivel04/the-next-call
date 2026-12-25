// How each question the bank asks has done so far. A question that two separate takeovers got past, with the
// same account events, is wearing out. The API counts and decides that; this page only shows it.
import { useState } from 'react'
import { NOT_RECORDED, questionRecords, questionsHeadline, type Live, type QuestionRecord, type Situation } from './api'
import Line from './Line'
import { equalPositions } from './stage'

export default function Questions({ live }: { live: Live }) {
  const records = questionRecords(live)
  const asked = records.filter((r) => r.asked > 0)
  const waiting = records.filter((r) => r.asked === 0)
  return (
    <section aria-labelledby="questions-title" className="page pt-[min(3vh,2rem)] pb-16">
      <h2 id="questions-title" className="headline">{questionsHeadline(live)}</h2>
      <p className="mt-3 max-w-5xl text-xl">
        A question wears out when separate takeovers get past it with the same account events in the same order.
      </p>
      {asked.map((r) => (
        <Asked key={r.question} record={r} />
      ))}
      {waiting.length > 0 && (
        <div className="mt-14 border-t border-ink pt-3">
          <h3 className="font-semibold">Not asked in any finished case</h3>
          <ul>
            {waiting.map((r) => (
              <li key={r.question} className="mt-3 grid gap-x-10 border-t border-rule pt-3 first:border-t-0 lg:grid-cols-[1fr_20rem]">
                <p className="large text-[length:clamp(1.375rem,min(2vw,3.4vh),2rem)] leading-snug">{r.question}</p>
                {r.suggestedFor && <p className="lg:text-right">Suggested now for {r.suggestedFor}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-10 max-w-4xl text-muted">
        Counts come from finished cases whose memory is switched on, and takeovers are counted once per incident. All
        of it is synthetic data. These are counts, not predictions.
      </p>
    </section>
  )
}

function Asked({ record: r }: { record: QuestionRecord }) {
  const worn = r.situations.some((s) => s.wearingOut)
  return (
    <article className="mt-[min(5vh,3rem)] border-t border-ink pt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-1">
        <h3 className="large text-[length:clamp(1.75rem,min(3vw,5vh),3rem)] leading-tight">“{r.question}”</h3>
        <p className={`text-xl ${worn ? 'font-semibold text-changed' : ''}`}>{r.status}</p>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-6">
        {r.counts.map((c) => (
          <span key={c.text} className={c.strong ? 'font-semibold' : 'text-muted'}>{c.text}</span>
        ))}
      </p>
      {r.lessons && <p className="mt-1">{r.lessons}</p>}
      {r.suggestedFor && <p className="mt-1">Suggested now for {r.suggestedFor}</p>}
      {r.situations.map((s) => (
        <Fooled key={s.events} situation={s} />
      ))}
    </article>
  )
}

/** The takeovers that got past the question with one order of events, under each other so the events line up. */
function Fooled({ situation: s }: { situation: Situation }) {
  const [hot, setHot] = useState<string | null>(null)
  const orders = s.rows[0]?.item.marks ?? []
  return (
    <div className="mt-6">
      <p>
        <span className={s.wearingOut ? 'font-semibold text-changed' : 'font-semibold'}>
          {s.incidents} {s.incidents === 1 ? 'takeover' : 'separate takeovers'}
        </span>{' '}
        with {s.events}
      </p>
      <div className="mt-1">
        {s.rows.map(({ item, answer }, i) => (
          <div key={item.id} className="case-row wide in-columns">
            <div className="border-t border-rule py-1.5 leading-tight [grid-area:who]">
              <p>{item.heading}</p>
              <p className="text-muted">{item.id}</p>
              {item.off && <p className="text-muted">Switched off</p>}
            </div>
            <div className="border-t border-rule py-1.5 leading-tight [grid-area:words]">
              {answer ? (
                <>
                  <p lang={item.lang} className="line-clamp-2 text-xl">“{answer.text}”</p>
                  {answer.english && <p className="line-clamp-2 text-muted">{answer.english}</p>}
                </>
              ) : (
                <p className="text-muted">Passed. Exact words {NOT_RECORDED}.</p>
              )}
            </div>
            <div className="[grid-area:line]">
              <Line
                item={item}
                span={0}
                even={equalPositions(item.marks.length)}
                column={i === 0 ? 'head' : 'body'}
                orange={s.wearingOut}
                dropped={false}
                hot={hot}
                onHot={setHot}
                focusable={(type, id) => i === 0 && orders.some((m) => m.type === type && m.id === id)}
                stagger
              />
            </div>
          </div>
        ))}
      </div>
      {s.more.length > 0 && <p className="mt-2 text-muted">And {s.more.length} more: {s.more.join(', ')}</p>}
    </div>
  )
}
