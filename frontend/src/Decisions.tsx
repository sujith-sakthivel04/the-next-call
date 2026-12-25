// How one decision was made, step by step, from what the agents saved at the time.
import { useState, type ReactNode } from 'react'
import { decisionChoices, NOT_RECORDED, walkthrough, type Live, type Walkthrough } from './api'
import { useDecision } from './hooks'
import Line from './Line'

export default function Decisions({ live }: { live: Live }) {
  const choices = decisionChoices(live)
  const [picked, setPicked] = useState<number | null>(null)
  // After a switch or a restart the picked one may be gone; the newest takes its place.
  const chosen = choices.find((c) => c.id === picked) ?? choices[0]
  const { found, error } = useDecision(chosen?.id)
  const shown = found && walkthrough(live, found)
  const customers = [...new Set(choices.map((c) => c.customer))]
  return (
    <section aria-labelledby="decisions-title" className="page pt-[min(3vh,2rem)] pb-16">
      <h2 id="decisions-title" className="headline">How a decision was made.</h2>
      {!choices.length && <p className="mt-3 text-xl">Decisions: {NOT_RECORDED}.</p>}
      <div className="mt-4 grid gap-x-16 gap-y-4 md:grid-cols-2">
        {customers.map((name) => (
          <div key={name} role="group" aria-label={`Decisions about ${name}`} className="border-t border-ink pt-2">
            <p className="text-xl">{name}</p>
            {choices.filter((c) => c.customer === name).map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={c.id === chosen.id}
                onClick={() => setPicked(c.id)}
                className={`flex w-full flex-wrap justify-between gap-x-4 border-b py-1 text-left ${c.id === chosen.id ? 'border-ink font-semibold' : 'border-rule hover:border-ink'}`}
              >
                <span>{c.result}</span>
                <span className="font-normal text-muted">{c.when}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      {error && <p role="alert" className="mt-8 text-xl text-changed">This decision could not be opened. {error}</p>}
      {shown ? <Steps key={chosen.id} w={shown} /> : !error && chosen && <p role="status" className="mt-8 text-xl">Opening the decision…</p>}
    </section>
  )
}

function Steps({ w }: { w: Walkthrough }) {
  const [hot, setHot] = useState<string | null>(null)
  const marks = w.item.marks
  const timed = marks.length && marks.every((m) => m.minute !== null)
  const parts: [string, ReactNode][] = [
    [
      'What the bank knew',
      <>
        <p className="large text-2xl leading-snug">{w.customer} was asked “{w.question}” {w.passed}</p>
        <p lang={w.item.lang} className="mt-2 text-xl">“{w.item.quote.text}”</p>
        {w.item.quote.english && <p className="text-muted">{w.item.quote.english}</p>}
        <div className="mt-4 h-20 [--label:3rem] [--mark:1.75rem]">
          <Line item={w.item} span={timed ? marks.at(-1)!.minute! - marks[0].minute! : 0} even={null} column={null} orange={false} dropped={false}
            hot={hot} onHot={setHot} focusable={() => true} stagger />
        </div>
      </>,
    ],
    [
      'What it searched for in Meko',
      w.searches.length ? (
        w.searches.map((s, i) => (
          <p key={i} className="mt-2 first:mt-0">
            <span className="font-semibold">In {s.where}: </span>
            {s.query}
          </p>
        ))
      ) : (
        <p>Nothing. {w.steps.length ? 'No search is recorded for this decision.' : 'Code decided from the bank’s own records.'}</p>
      ),
    ],
    [
      'What came back, and how close it was',
      w.closest.length ? (
        w.closest.map((c) => (
          <div key={c.id} className="mt-4 first:mt-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6">
              <p>
                <span className="font-semibold">{c.id}</span> · {c.title} · {c.outcome}
              </p>
              <p>Meko score {c.score?.toFixed(3) ?? NOT_RECORDED}</p>
            </div>
            <div aria-hidden className="mt-1 h-1 bg-rule">
              <div className={`h-full ${c.counted && w.flagged ? 'bg-changed' : 'bg-ink'}`} style={{ width: `${Math.min(1, Math.max(0, c.score ?? 0)) * 100}%` }} />
            </div>
            <p className="mt-1">
              {c.reason}, {c.order}.{' '}
              <span className={c.counted && w.flagged ? 'font-semibold text-changed' : 'text-muted'}>
                {c.counted === null ? `Whether it counted: ${NOT_RECORDED}.` : c.counted ? 'It counted.' : 'It did not count.'}
              </span>
            </p>
            <p className="text-muted">Gemini on the reason: {c.why}</p>
          </div>
        ))
      ) : (
        <p>No finished cases were compared.</p>
      ),
    ],
    [
      'What the rule said',
      <>
        <p className={`large text-3xl ${w.flagged ? 'text-changed' : ''}`}>{w.result}</p>
        <p className="mt-2">{w.rule}</p>
        <p className="mt-1 text-muted">Code checks the order of events and applies this rule. No language model decides. Made after: {w.trigger}.</p>
      </>,
    ],
    ...(w.ask
      ? ([['What to ask next', <><p className="large text-2xl leading-snug">“{w.ask.question}”</p><p className="mt-1 text-muted [overflow-wrap:anywhere]">From {w.ask.source}. The system only recommends.</p></>]] as [string, ReactNode][])
      : []),
  ]
  return (
    <>
      <ol className="mt-12 border-t border-ink">
        {parts.map(([title, body], i) => (
          <li key={title} className="grid gap-x-10 gap-y-2 border-b border-rule py-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <h3 className="flex gap-3 text-xl leading-tight">
              <span className="text-muted">{i + 1}</span>
              {title}
            </h3>
            <div className="max-w-4xl">
              {body}
            </div>
          </li>
        ))}
      </ol>
      <details className="mt-6">
        <summary className="w-fit cursor-pointer underline underline-offset-4">
          {w.steps.length ? `The agent’s own record, ${w.steps.length} steps` : `The agent’s own record: ${NOT_RECORDED}`}
        </summary>
        {w.failure && <p className="mt-2 font-semibold">Failed: {w.failure}</p>}
        {w.steps.length > 0 && (
          <>
            <p className="mt-2 text-muted [overflow-wrap:anywhere]">Meko conversation {w.conversation}</p>
            <ol className="mt-2 max-w-5xl list-decimal space-y-1 pl-8 [overflow-wrap:anywhere]">
              {w.steps.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
          </>
        )}
      </details>
    </>
  )
}
