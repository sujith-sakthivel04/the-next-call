// The rest of a case: the support chat and the account timeline.
import Chat from './Chat'
import { eventText, reasonText, type OpenCase } from './data'

export default function CaseDetail({ openCase }: { openCase: OpenCase }) {
  return (
    <section
      aria-label={`${openCase.name}: chat and account activity`}
      className="flex flex-col rounded-b-lg border border-t-0 border-stone-300 bg-white px-4 pb-3"
    >
      <h3 className="mt-2 text-sm font-semibold text-stone-600">
        <span className="lg:hidden">{openCase.name} · </span>Support chat
      </h3>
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
