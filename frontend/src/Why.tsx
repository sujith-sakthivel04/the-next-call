// Why Elena changed. Nothing here is shown until a reviewer has approved the lesson.
import { daniel, elena, eventText, languageName, lesson, pastCases, type Case } from './data'
import EventLine, { useOnScreen } from './EventLine'
import { compare } from './policy'
import { duration } from './timeline'
import { related, sharedSpan, type View } from './view'

export default function Why({ view }: { view: View }) {
  return (
    <section id="why" aria-labelledby="why-title" className="page section !pb-3">
      <div className="flex flex-wrap items-baseline gap-x-12">
        <h2 id="why-title" className="title">Why it changed</h2>
        {view.approved && <Summary view={view} />}
      </div>
      {view.approved ? (
        <Evidence view={view} />
      ) : (
        <p className="mt-3 text-xl">
          Nothing has changed yet. The evidence appears here after a reviewer{' '}
          <a href="#learned" className="underline underline-offset-4">approves the lesson</a>.
        </p>
      )}
    </section>
  )
}

const stopped = {
  in_use: '',
  awaiting_approval: '',
  switched_off: 'The lesson is switched off, so Elena is back to “Keep monitoring”.',
  too_few_cases: 'Fewer than two confirmed cases support the lesson, so Elena is back to “Keep monitoring”.',
}

function Summary({ view }: { view: View }) {
  const { support, state } = view
  return (
    <p className="max-w-xl text-xl leading-snug">
      {view.flagged(elena)
        ? `In ${support.length} of ${support.length} earlier cases with the same reason and order, the customer said yes and it was a takeover.`
        : stopped[state]}
    </p>
  )
}

function Evidence({ view }: { view: View }) {
  const { off } = view
  const [ref, seen] = useOnScreen()
  const flagged = view.flagged(elena)
  const aligned = flagged && seen
  // A switched-off case stays in place, so the viewer sees what was taken away.
  const columns: { item: Case; name: string; result?: string; removed?: boolean }[] = [
    { item: elena, name: `Elena, ${elena.lastActivity.split(',')[0]}` },
    ...related.map((c) => ({
      item: c,
      name: `${languageName[c.language]} case, ${c.date}`,
      result: c.note,
      removed: off.has(c.id),
    })),
  ]
  const cleared = pastCases.find((c) => !off.has(c.id) && c.outcome === 'cleared' && c.reason === elena.reason)
  const danielSame = compare(daniel, lesson)

  return (
    <>
      <h3 className="mt-3 font-semibold">The same reason, in their own words</h3>
      <div className="mt-2 grid gap-x-10 gap-y-6 md:grid-cols-3">
        {columns.map(({ item, name, result, removed }) => {
          const same = compare(item, lesson)
          return (
            <article key={item.id} className={`flex flex-col border-t pt-2 ${removed ? 'border-dashed border-muted text-muted' : 'border-ink'}`}>
              <p>
                {name} <span className="text-muted">· {languageName[item.language]}</span>
              </p>
              <p lang={item.language} className="large my-2 text-balance text-[length:clamp(1.5rem,min(2vw,3.6vh),2.25rem)] leading-[1.2]">
                “{item.quote.text}”
              </p>
              <p className="text-muted">{item.quote.english ?? 'Original is in English'}</p>
              <p className="mt-1">
                {removed && 'Switched off. Not used.'}
                {!removed && result && `${same.sameReason ? 'Same' : 'Different'} reason · ${same.sameOrder ? 'Same' : 'Different'} order of events`}
                {!result && 'Open case. Said yes.'}
              </p>
              {result && !removed && <p className="leading-snug text-muted">Said yes. {result}</p>}
            </article>
          )
        })}
      </div>

      <h3 className="mt-3 font-semibold">
        The same order of events{' '}
        <span className="font-normal text-muted">
          {aligned ? `· minutes after the new phone signed in, one ${sharedSpan}-minute scale` : '· each line on its own scale'}
        </span>
      </h3>
      <div ref={ref} className="mt-2">
        {columns.map(({ item, name, removed }) => (
          <div key={item.id} className={`grid gap-x-6 border-t border-rule pt-2 pb-1 md:grid-cols-[13rem_1fr] ${removed ? 'text-muted' : ''}`}>
            <p>
              {name}
              <span className="block text-muted">{removed ? 'Switched off' : `${duration(item.events)} minutes`}</span>
            </p>
            <EventLine
              label={`${name} events`}
              events={item.events}
              span={aligned && !removed ? sharedSpan : undefined}
              marked={aligned && !removed}
            />
          </div>
        ))}
      </div>

      <details className="border-t border-rule pt-2">
        <summary className="w-fit cursor-pointer underline underline-offset-4">Show full chats</summary>
        <div className="mt-3 grid gap-x-10 gap-y-6 md:grid-cols-2">
          {view.support.map((c) => (
            <div key={c.id}>
              <p className="font-semibold">{languageName[c.language]} case chat</p>
              {c.chat.map((m, i) => (
                <div key={i} className="mt-2">
                  <p><span className="text-muted">{m.from === 'bank' ? 'Bank' : 'Customer'}: </span><span lang={c.language}>{m.text}</span></p>
                  {m.english && <p className="text-muted">{m.english}</p>}
                </div>
              ))}
            </div>
          ))}
        </div>
      </details>

      <div className="mt-3 grid gap-x-16 gap-y-3 lg:grid-cols-2">
        {cleared && (
          <article className="border-t border-ink pt-2 leading-snug">
            <h3 className="font-semibold">Closest innocent case</h3>
            <p>
              {cleared.id}: same reason, different order ({cleared.events.map((e) => eventText[e.type].toLowerCase()).join(', ')}). {cleared.note}
            </p>
          </article>
        )}
        <article className="border-t border-ink pt-2 leading-snug">
          <h3 className="font-semibold">Why Daniel was not flagged</h3>
          <p>
            {danielSame.sameOrder && !danielSame.sameReason && 'Same order of events, but a different reason: '}
            “{daniel.quote.text}”. The lesson needs both to match.
          </p>
        </article>
      </div>

      <p className="mt-2 text-muted">Meko trace: none, this is sample data. The real trace will appear here.</p>
    </>
  )
}
