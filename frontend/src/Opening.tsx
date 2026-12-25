// The story in one screen: two customers, what happened on each account, what to do now.
import { languageName, lesson, openCases, type OpenCase } from './data'
import EventLine, { useOnScreen } from './EventLine'
import { unchangedText } from './policy'
import { duration } from './timeline'
import { sharedSpan, type View } from './view'

export default function Opening({ view }: { view: View }) {
  return (
    <section id="opening" aria-labelledby="opening-title" className="page section">
      <h1 id="opening-title" className="text-[length:clamp(3.25rem,min(9vw,12vh),8.5rem)] leading-[1.02]">
        She said yes.
        <br />
        She was told to.
      </h1>
      <p className="mt-3 max-w-4xl text-[length:clamp(1.125rem,min(2.6vh,4.8vw),1.5rem)] leading-snug text-pretty">
        The bank asked if the new phone was hers. A scammer had already told her the answer. Earlier victims gave the
        same excuse.
      </p>
      <div className="mt-[min(3vh,2rem)]">
        {openCases.map((c) => (
          <Row key={c.id} openCase={c} view={view} />
        ))}
      </div>
    </section>
  )
}

function Row({ openCase, view }: { openCase: OpenCase; view: View }) {
  const [ref, seen] = useOnScreen()
  const flagged = view.flagged(openCase)
  const undone = view.undone(openCase)
  const changed = flagged || undone
  const aligned = flagged && seen

  return (
    <article aria-label={openCase.name} className="grid gap-x-12 gap-y-3 border-t border-rule py-[min(2vh,1.25rem)] xl:grid-cols-[1fr_clamp(18rem,25vw,30rem)]">
      <div ref={ref}>
        <p className="mb-2 flex flex-wrap items-baseline gap-x-4">
          <span className="text-2xl">{openCase.name}</span>
          <span className="text-muted">
            {languageName[openCase.language]} · {openCase.id}
          </span>
          <span className="text-muted xl:ml-auto">
            {aligned
              ? `Same ${sharedSpan}-minute scale as the French and Chinese cases`
              : `${duration(openCase.events)} minutes from first to last event`}
          </span>
        </p>
        <EventLine
          label={`${openCase.name}’s account events`}
          events={openCase.events}
          span={aligned ? sharedSpan : undefined}
          marked={aligned}
        />
      </div>

      <div key={`${flagged}-${undone}`} className={`xl:text-right ${changed ? 'just-changed' : ''}`}>
        <p className={`large text-[length:clamp(2.25rem,min(2.7vw,5vh),3.25rem)] leading-[1.05] ${changed ? 'text-changed' : ''}`}>
          {flagged ? 'Ask another question' : 'Keep monitoring'}
        </p>
        {changed && (
          <p className="text-muted">
            Was: <s>{flagged ? 'Keep monitoring' : 'Ask another question'}</s>
          </p>
        )}
        {flagged && (
          <>
            <p className="mt-2 leading-snug">
              Suggested: <strong className="font-semibold">“{lesson.nextQuestion}”</strong>
            </p>
            <p className="mt-2 leading-snug">
              Changed by a lesson approved {lesson.approved.split(',')[0]}. No new account activity since{' '}
              {openCase.lastActivity}.
            </p>
          </>
        )}
        {undone && (
          <p className="mt-2 leading-snug">
            {view.state === 'switched_off'
              ? 'Changed back: the lesson was switched off.'
              : 'Changed back: fewer than two supporting cases are switched on.'}{' '}
            No new account activity since {openCase.lastActivity}.
          </p>
        )}
        {!changed && <p className="mt-2 leading-snug">{unchangedText(openCase, lesson, view.state)}</p>}
      </div>
    </article>
  )
}
