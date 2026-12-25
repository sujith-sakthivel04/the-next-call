import Chat from './Chat'
import { eventText, lesson, reasonText, type OpenCase } from './data'
import type { Recommendation } from './policy'

interface Props {
  openCase: OpenCase
  recommendation: Recommendation
  changed: boolean
  onOpenEvidence: () => void
}

export default function CaseColumn({ openCase, recommendation, changed, onOpenEvidence }: Props) {
  const asking = recommendation === 'ask_another_question'
  return (
    <section aria-labelledby={openCase.id} className="flex flex-col rounded-lg border border-stone-300 bg-white p-4">
      <div className="flex items-baseline gap-3">
        <h2 id={openCase.id} className="text-2xl font-semibold">{openCase.name}</h2>
        <span className="text-sm text-stone-500">{openCase.id}</span>
        <span className="ml-auto text-sm text-stone-500">No account activity since {openCase.lastActivity}</span>
      </div>

      <button
        type="button"
        onClick={onOpenEvidence}
        aria-haspopup="dialog"
        className={`mt-2 min-h-26 w-full rounded-md border-2 px-4 py-3 text-left ${
          changed ? 'border-changed bg-changed-soft' : 'border-stone-300 bg-stone-50 hover:border-stone-500'
        }`}
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className={`text-xl font-semibold ${changed ? 'text-changed' : ''}`}>
            {asking ? 'Ask another question' : 'Keep monitoring'}
          </span>
          <span className="text-sm text-stone-600 underline">See evidence</span>
        </span>
        <span className="mt-1 block">
          {asking ? (
            <>
              Suggested: <strong>“{lesson.nextQuestion}”</strong>
              <span className="block text-sm text-stone-600">No recorded failure of this question in this context.</span>
            </>
          ) : (
            <span className="text-stone-600">No lesson in use applies to this case.</span>
          )}
        </span>
      </button>

      <h3 className="mt-2 text-sm font-semibold text-stone-600">Support chat</h3>
      <div className="mt-1 grow">
        <Chat messages={openCase.chat} language={openCase.language} />
      </div>

      <h3 className="mt-3 text-sm font-semibold text-stone-600">
        Account activity <span className="font-normal">· reason given: {reasonText[openCase.reason].toLowerCase()}</span>
      </h3>
      <ol className="mt-2 grid grid-cols-3">
        {openCase.events.map((e) => (
          <li key={e.id} className="relative border-t-2 border-stone-400 pt-2 pr-3">
            <span aria-hidden className="absolute -top-[7px] left-0 size-3 rounded-full bg-stone-700" />
            <p className="font-medium">{eventText[e.type]}</p>
            <p className="text-sm text-stone-600">{e.time}</p>
            <p className="text-sm text-stone-600">{e.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
