// The second timeline: what the bank has learned, oldest first.
import type { ReactNode } from 'react'
import { eventText, lesson, pastCases, reasonText, type PastCase } from './data'
import { lessonState, MIN_CASES, supportingCases } from './policy'

interface Props {
  approved: boolean
  off: ReadonlySet<string>
  changedNames: string[]
  onApprove: () => void
  onToggle: (id: string) => void
}

export default function Learned({ approved, off, changedNames, onApprove, onToggle }: Props) {
  const support = supportingCases(lesson, pastCases, off)
  const state = lessonState(lesson, pastCases, off, approved)

  return (
    <section aria-labelledby="learned" className="mt-4">
      <div className="flex flex-wrap items-baseline gap-x-4">
        <h2 id="learned" className="text-lg font-semibold">What the bank has learned</h2>
        <p className="text-sm text-stone-600">
          Each memory can be switched off. Recommendations are worked out again from what is left.
        </p>
      </div>
      <ol className="mt-2 grid gap-x-3 gap-y-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-7">
        {pastCases.map((c) => (
          <PastMemory key={c.id} item={c} on={!off.has(c.id)} onToggle={() => onToggle(c.id)} />
        ))}

        <Entry
          date={lesson.date}
          strong
          control={approved && <Switch name="the lesson" on={!off.has(lesson.id)} onToggle={() => onToggle(lesson.id)} />}
        >
          <h3 className="font-semibold">{approved ? 'Lesson' : 'Draft lesson'}</h3>
          <p className="mt-1 text-sm">
            “{lesson.check}” can be passed by a takeover when the reason is “{reasonText[lesson.reason].toLowerCase()}”
            and the order is: {lesson.order.map((t) => eventText[t].toLowerCase()).join(', ')}.
          </p>
          <p className="mt-2 text-sm font-medium">
            {support.length >= MIN_CASES
              ? `Passed in ${support.length} of ${support.length} earlier confirmed cases.`
              : `${support.length} of ${MIN_CASES} confirmed cases needed.`}
          </p>
          {approved ? (
            <p className="mt-1 text-sm text-stone-600">
              {state === 'in_use' && 'Approved by a reviewer. In use.'}
              {state === 'switched_off' && 'Approved, but switched off.'}
              {state === 'too_few_cases' && 'Approved, but not in use: too few cases.'}
            </p>
          ) : (
            <button
              type="button"
              onClick={onApprove}
              disabled={state !== 'awaiting_approval'}
              className="mt-2 w-full rounded bg-stone-900 px-3 py-2 font-semibold text-white hover:bg-stone-700 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
            >
              Approve lesson
            </button>
          )}
        </Entry>

        {approved && (
          <Entry date="Now" changed={changedNames.length > 0}>
            <h3 className="font-semibold">Open cases rechecked</h3>
            <p className="mt-1 text-sm">
              {changedNames.length > 0
                ? `${changedNames.join(', ')} changed to “Ask another question”. Nothing new happened on the account.`
                : 'No open case differs from before the lesson.'}
            </p>
          </Entry>
        )}
      </ol>
    </section>
  )
}

function PastMemory({ item, on, onToggle }: { item: PastCase; on: boolean; onToggle: () => void }) {
  return (
    <Entry date={item.date} control={<Switch name={`${item.id}, ${item.title}`} on={on} onToggle={onToggle} />}>
      <h3 className={`font-semibold leading-snug ${on ? '' : 'text-stone-500 line-through'}`}>{item.title}</h3>
      <p className="text-sm text-stone-600">
        {item.id} · {item.outcome === 'confirmed' ? 'Confirmed takeover' : 'Cleared, genuine'}
      </p>
      <p className={`mt-1 text-sm ${on ? '' : 'text-stone-500'}`}>{on ? item.note : 'Switched off. Not used.'}</p>
    </Entry>
  )
}

interface EntryProps {
  date: string
  strong?: boolean
  changed?: boolean
  control?: ReactNode
  children: ReactNode
}

function Entry({ date, strong, changed, control, children }: EntryProps) {
  const box = changed ? 'border-changed bg-changed-soft' : strong ? 'border-stone-900 bg-white' : 'border-stone-300 bg-white'
  return (
    <li className="flex flex-col border-t-2 border-stone-400 pt-2">
      <div className="mb-1 flex min-h-5 items-center justify-between gap-2">
        <p className="text-sm font-semibold text-stone-600">{date}</p>
        {control}
      </div>
      <div className={`grow rounded-md border p-3 ${box}`}>{children}</div>
    </li>
  )
}

function Switch({ name, on, onToggle }: { name: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Use memory: ${name}`}
      onClick={onToggle}
      className="flex shrink-0 items-center gap-1.5 rounded text-xs text-stone-600"
    >
      {on ? 'On' : 'Off'}
      <span aria-hidden className={`flex h-5 w-9 rounded-full p-0.5 ${on ? 'justify-end bg-stone-800' : 'bg-stone-300'}`}>
        <span className="size-4 rounded-full bg-white" />
      </span>
    </button>
  )
}
