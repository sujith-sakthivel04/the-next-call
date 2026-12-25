// Why a case got its recommendation: the open case and past cases, lined up event by event.
import { useEffect, useRef } from 'react'
import Chat from './Chat'
import { eventText, languageName, lesson, pastCases, type Case, type OpenCase, type PastCase } from './data'
import { compare, lessonState, recommend, supportingCases } from './policy'

interface Props {
  openCase: OpenCase
  approved: boolean
  off: ReadonlySet<string>
  onClose: () => void
}

const whyNot = {
  in_use: '',
  awaiting_approval: 'The lesson is still a draft. It is not used until a reviewer approves it.',
  switched_off: 'The lesson is switched off.',
  too_few_cases: 'Fewer than two confirmed cases support the lesson, so it is not used.',
}

export default function Evidence({ openCase, approved, off, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  const support = supportingCases(lesson, pastCases, off)
  const state = lessonState(lesson, pastCases, off, approved)
  const asking = recommend(openCase, lesson, pastCases, off, approved) === 'ask_another_question'
  const own = compare(openCase, lesson)
  const cleared = pastCases.find(
    (c) => !off.has(c.id) && c.outcome === 'cleared' && c.reason === openCase.reason,
  )

  let summary: string
  if (asking) summary = `In ${support.length} of ${support.length} earlier cases with the same reason and order, the customer said yes and it was a takeover.`
  else if (!own.sameReason) summary = `${openCase.name} gave a different reason from the lesson, so it does not apply.`
  else if (!own.sameOrder) summary = `${openCase.name}’s events happened in a different order, so the lesson does not apply.`
  else summary = whyNot[state]

  const steps = Array.from({ length: Math.max(openCase.events.length, ...support.map((c) => c.events.length)) })

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="evidence-title"
      className="m-auto w-[min(72rem,95vw)] rounded-lg bg-white p-0 text-stone-900 backdrop:bg-stone-900/50"
    >
      <div className="p-5">
        <div className="flex items-start gap-4">
          <div>
            <h2 id="evidence-title" className="text-xl font-semibold">
              {openCase.name}: {asking ? 'Ask another question' : 'Keep monitoring'}
            </h2>
            <p className="mt-1">{summary}</p>
          </div>
          <form method="dialog" className="ml-auto">
            <button className="rounded border border-stone-400 px-3 py-1 hover:bg-stone-50">Close</button>
          </form>
        </div>

        {support.length === 0 ? (
          <p className="mt-4 text-stone-600">No confirmed case with this pattern is switched on.</p>
        ) : (
          <table className="mt-4 w-full table-fixed border-collapse text-left">
            <caption className="sr-only">Matching events, step by step</caption>
            <thead>
              <tr className="align-bottom">
                <th scope="col" className="w-28 border-b-2 border-stone-900 p-2 text-sm">Step</th>
                <th scope="col" className="border-b-2 border-stone-900 bg-stone-100 p-2">
                  {openCase.name}, {openCase.lastActivity.split(',')[0]}
                  <span className="block text-sm font-normal text-stone-600">{openCase.id}, open</span>
                </th>
                {support.map((c) => (
                  <th key={c.id} scope="col" className="border-b-2 border-stone-900 p-2">
                    {languageName[c.language]} case, {c.date}
                    <span className="block text-sm font-normal text-stone-600">{c.id}, confirmed takeover</span>
                    <Match openCase={openCase} past={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row
                label="Reason, in their words"
                same={own.sameReason}
                open={<Words item={openCase} />}
                past={support.map((c) => <Words key={c.id} item={c} />)}
              />
              {steps.map((_, i) => (
                <Row
                  key={i}
                  label={`Event ${i + 1}`}
                  same={support.every((c) => c.events[i]?.type === openCase.events[i]?.type)}
                  open={<EventCell item={openCase} index={i} />}
                  past={support.map((c) => <EventCell key={c.id} item={c} index={i} />)}
                />
              ))}
              <Row label="Check" same open="Said yes" past={support.map(() => 'Said yes')} />
            </tbody>
          </table>
        )}

        {support.length > 0 && (
          <details className="mt-4">
            <summary className="w-fit cursor-pointer rounded text-sm font-semibold underline">Show full chats</summary>
            <div className="mt-2 grid gap-4 md:grid-cols-2">
              {support.map((c) => (
                <section key={c.id}>
                  <h3 className="text-sm font-semibold text-stone-600">{languageName[c.language]} case chat</h3>
                  <div className="mt-1"><Chat messages={c.chat} language={c.language} /></div>
                </section>
              ))}
            </div>
          </details>
        )}

        {support.map((c) => (
          <p key={c.id} className="mt-2 text-sm">
            <strong>{languageName[c.language]} case, what happened:</strong> {c.note}
          </p>
        ))}

        {cleared && <Cleared item={cleared} />}
        <p className="mt-3 text-sm text-stone-600">Meko trace: none, this is sample data. The real trace will appear here.</p>
      </div>
    </dialog>
  )
}

function Words({ item }: { item: Case }) {
  return (
    <>
      <span lang={item.language} className="block font-medium">“{item.quote.text}”</span>
      <span className="block text-sm text-stone-600">
        {item.quote.english ? `“${item.quote.english}”` : 'Original is in English'}
      </span>
    </>
  )
}

function Match({ openCase, past }: { openCase: Case; past: Case }) {
  const same = compare(openCase, { id: past.id, reason: past.reason, order: past.events.map((e) => e.type) })
  return (
    <span className="mt-1 flex flex-wrap gap-1 text-xs font-semibold">
      <Tag yes={same.sameReason} label="reason" />
      <Tag yes={same.sameOrder} label="order of events" />
    </span>
  )
}

function Tag({ yes, label }: { yes: boolean; label: string }) {
  return (
    <span className={`rounded px-1.5 py-0.5 ${yes ? 'bg-stone-800 text-white' : 'border border-dashed border-stone-500 text-stone-700'}`}>
      {yes ? 'Same' : 'Different'} {label}
    </span>
  )
}

function Row({ label, same, open, past }: { label: string; same: boolean; open: React.ReactNode; past: React.ReactNode[] }) {
  return (
    <tr className="border-b border-stone-300 align-top">
      <th scope="row" className="p-2 text-sm font-semibold text-stone-600">
        {label}
        <span className="block font-normal">{same ? '= matches' : '≠ differs'}</span>
      </th>
      <td className="bg-stone-100 p-2">{open}</td>
      {past.map((cell, i) => (
        <td key={i} className="p-2">{cell}</td>
      ))}
    </tr>
  )
}

function EventCell({ item, index }: { item: Case; index: number }) {
  const e = item.events[index]
  if (!e) return <span className="text-stone-500">No event</span>
  return (
    <>
      <span className="font-medium">{eventText[e.type]}</span>
      <span className="block text-sm text-stone-600">{e.time} · {e.id}</span>
    </>
  )
}

function Cleared({ item }: { item: PastCase }) {
  return (
    <p className="mt-5 rounded-md border border-dashed border-stone-400 p-3 text-sm">
      <strong>Closest innocent case:</strong> {item.id}, same reason, but the events were{' '}
      {item.events.map((e) => eventText[e.type].toLowerCase()).join(', ')}. {item.note}
    </p>
  )
}
