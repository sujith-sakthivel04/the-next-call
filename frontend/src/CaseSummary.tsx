// The top of a case: who it is and what the bank should do now.
import { languageName, lesson, type OpenCase } from './data'
import { compare } from './policy'

interface Props {
  openCase: OpenCase
  flagged: boolean
  undone: boolean
  switchedOff: boolean
  onOpenEvidence: () => void
  onPoint?: (pointing: boolean) => void
}

const approvedDay = lesson.approved.split(',')[0]

export default function CaseSummary({ openCase, flagged, undone, switchedOff, onOpenEvidence, onPoint }: Props) {
  const changed = flagged || undone
  const { sameReason, sameOrder } = compare(openCase, lesson)
  const unchangedWhy =
    !sameReason && sameOrder
      ? 'Same order of events as the scam, but a different reason.'
      : 'No lesson in use applies to this case.'
  const box = flagged
    ? 'border-changed bg-changed-soft'
    : undone
      ? 'border-dashed border-changed bg-white'
      : 'border-stone-300 bg-stone-50 hover:border-stone-500'

  return (
    <section aria-labelledby={openCase.id} className="flex flex-col rounded-t-lg border border-stone-300 border-b-stone-200 bg-white px-4 pt-3 pb-2">
      <div className="flex items-baseline gap-3">
        <h2 id={openCase.id} className="text-2xl font-semibold">{openCase.name}</h2>
        <span className="text-sm font-semibold text-stone-600">{languageName[openCase.language]}</span>
        <span className="text-sm text-stone-500">{openCase.id}</span>
        <span className="ml-auto text-sm text-stone-500">No account activity since {openCase.lastActivity}</span>
      </div>

      <button
        type="button"
        onClick={onOpenEvidence}
        onMouseEnter={() => onPoint?.(true)}
        onMouseLeave={() => onPoint?.(false)}
        onFocus={() => onPoint?.(true)}
        onBlur={() => onPoint?.(false)}
        aria-haspopup="dialog"
        className={`mt-2 flex min-h-32 w-full grow flex-col justify-start rounded-md border-2 px-4 py-2 text-left leading-snug ${box}`}
      >
        {/* A new key replays the transition each time the recommendation changes. */}
        <span key={`${flagged}-${undone}`} className={`block ${changed ? 'just-changed' : ''}`}>
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className={`text-xl font-semibold ${changed ? 'text-changed' : ''}`}>
              {flagged ? 'Ask another question' : 'Keep monitoring'}
            </span>
            {changed && (
              <span className="text-sm text-stone-600">
                Was: <span className="line-through">{flagged ? 'Keep monitoring' : 'Ask another question'}</span>
              </span>
            )}
            <span className="ml-auto text-sm text-stone-600 underline">See evidence</span>
          </span>

          {flagged && (
            <>
              <span className="mt-1 block">
                Suggested: <strong>“{lesson.nextQuestion}”</strong>
              </span>
              <span className="block text-sm text-stone-600">No recorded failure of this question in this context.</span>
              <span className="mt-1 block text-sm font-semibold">
                Changed by a lesson approved {approvedDay}. No new account activity since {openCase.lastActivity}.
              </span>
            </>
          )}
          {undone && (
            <>
              <span className="mt-1 block">
                {switchedOff
                  ? 'Changed back: the lesson was switched off.'
                  : 'Changed back: fewer than two supporting cases are switched on.'}
              </span>
              <span className="block text-sm font-semibold">
                No new account activity since {openCase.lastActivity}.
              </span>
            </>
          )}
          {!changed && <span className="mt-1 block text-stone-600">{unchangedWhy}</span>}
        </span>
      </button>
    </section>
  )
}
