// The second timeline: what the bank has learned, oldest first.
// Cases that could support the lesson get full cards; the others are kept small.
import type { ReactNode } from 'react'
import { eventText, languageName, lesson, pastCases, reasonText, type PastCase } from './data'
import { MIN_CASES, supportingCases, type LessonState } from './policy'

interface Props {
  approved: boolean
  off: ReadonlySet<string>
  support: PastCase[]
  state: LessonState
  elenaFlagged: boolean
  elenaUndone: boolean
  pointing: boolean
  onApprove: () => void
  onToggle: (id: string) => void
}

// Decided from all cases, so that switching one off does not move the cards around.
const related = supportingCases(lesson, pastCases, new Set())
const unrelated = pastCases.filter((c) => !related.includes(c))

const PAST_SAVED_BY = 'Saved by Conversation and Account agents.'
const outcomeText = { confirmed: 'Confirmed takeover', cleared: 'Cleared, genuine' }

export default function Learned(props: Props) {
  const { approved, off, support, state, elenaFlagged, elenaUndone, pointing, onApprove, onToggle } = props

  const inLesson = (id: string) => id === lesson.id || support.some((c) => c.id === id)
  // The Review agent used a memory for Elena only while she is flagged.
  const used = (id: string) => elenaFlagged && inLesson(id)
  const look = (id: string) => ({
    accent: used(id),
    ring: pointing && inLesson(id) ? (elenaFlagged ? 'ring-4 ring-changed' : 'ring-4 ring-stone-900') : '',
  })

  return (
    <section aria-labelledby="learned" className="mt-4">
      <div className="flex flex-wrap items-baseline gap-x-4">
        <h2 id="learned" className="text-lg font-semibold">What the bank has learned</h2>
        <p className="text-sm text-stone-600">
          Each memory can be switched off. Recommendations are worked out again from what is left.
        </p>
      </div>

      <ol className="mt-2 grid gap-3 md:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1.6fr_0.9fr]">
        <Column label="Other memories">
          <ul className="flex grow flex-col gap-1.5">
            {unrelated.map((c) => (
              <li key={c.id} className="grow rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs leading-snug">
                <div className="flex items-start justify-between gap-2">
                  <h3 className={`font-semibold ${off.has(c.id) ? 'text-stone-500 line-through' : ''}`}>{c.title}</h3>
                  <Switch name={`${c.id}, ${c.title}`} on={!off.has(c.id)} onToggle={() => onToggle(c.id)} />
                </div>
                <p className="text-stone-600">
                  {c.date} · {c.id} · {languageName[c.language]} · {outcomeText[c.outcome]}
                </p>
                <p className="text-stone-600">
                  {PAST_SAVED_BY} Review agent: not used for Elena. Meko id: {c.mekoId ?? '—'}
                </p>
              </li>
            ))}
          </ul>
        </Column>

        {related.map((c) => (
          <Column
            key={c.id}
            label={c.date}
            control={<Switch name={`${c.id}, ${c.title}`} on={!off.has(c.id)} onToggle={() => onToggle(c.id)} />}
          >
            <Card {...look(c.id)}>
              <p className="text-sm font-semibold text-stone-600">{languageName[c.language]}</p>
              <h3 className={`font-semibold leading-snug ${off.has(c.id) ? 'text-stone-500 line-through' : ''}`}>
                {c.title}
              </h3>
              <p className="text-sm text-stone-600">
                {c.id} · {outcomeText[c.outcome]}
              </p>
              <p className="mt-1 text-sm">{off.has(c.id) ? 'Switched off. Not used.' : c.note}</p>
              <Memory savedBy={PAST_SAVED_BY} used={used(c.id)} mekoId={c.mekoId} />
            </Card>
          </Column>
        ))}

        <Column
          label={lesson.drafted}
          control={approved && <Switch name="the lesson" on={!off.has(lesson.id)} onToggle={() => onToggle(lesson.id)} />}
        >
          <Card {...look(lesson.id)} strong>
            <h3 className="text-lg font-semibold">{approved ? 'Lesson' : 'Draft lesson'}</h3>
            <p className="mt-1 leading-snug">
              “{lesson.check}” can be passed by a takeover when the reason is “{reasonText[lesson.reason].toLowerCase()}”
              and the order is: {lesson.order.map((t) => eventText[t].toLowerCase()).join(', ')}.
            </p>
            <p className="mt-1 text-sm font-semibold">
              {support.length >= MIN_CASES
                ? `Passed in ${support.length} of ${support.length} earlier confirmed cases.`
                : `${support.length} of ${MIN_CASES} confirmed cases needed.`}
            </p>
            {approved ? (
              <>
                <p className="text-sm">
                  Approved by a reviewer, {lesson.approved}.{' '}
                  {state === 'in_use' && 'In use.'}
                  {state === 'switched_off' && 'Switched off.'}
                  {state === 'too_few_cases' && 'Not in use: too few cases.'}
                </p>
                <Memory savedBy="Saved by Learning agent." used={used(lesson.id)} mekoId={lesson.mekoId} />
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onApprove}
                  disabled={state !== 'awaiting_approval'}
                  className="mt-2 w-full rounded bg-stone-900 px-3 py-2 font-semibold text-white hover:bg-stone-700 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
                >
                  Approve lesson
                </button>
                <p className="mt-2 text-xs text-stone-600">
                  Drafted by Learning agent. Not in shared memory until a reviewer approves it.
                </p>
              </>
            )}
          </Card>
        </Column>

        <Column label={approved ? lesson.rechecked : 'After approval'}>
          <Card accent={elenaFlagged || elenaUndone} dashed={!approved || elenaUndone}>
            <h3 className="font-semibold">{approved ? 'Open cases rechecked' : 'Recheck of open cases'}</h3>
            <p className="mt-1 text-sm">
              {!approved && 'Runs when the lesson is approved.'}
              {elenaFlagged && 'Elena changed to “Ask another question”. Nothing new happened on the account. Daniel did not change.'}
              {elenaUndone && 'Checked again after a switch. Elena is back to “Keep monitoring”. Daniel did not change.'}
            </p>
          </Card>
        </Column>
      </ol>
    </section>
  )
}

function Column({ label, control, children }: { label: string; control?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-col border-t-2 border-stone-400 pt-1.5">
      <div className="mb-1 flex min-h-5 items-center justify-between gap-2">
        <p className="text-sm font-semibold text-stone-600">{label}</p>
        {control}
      </div>
      {children}
    </li>
  )
}

interface CardProps {
  accent?: boolean
  strong?: boolean
  dashed?: boolean
  ring?: string
  children: ReactNode
}

function Card({ accent, strong, dashed, ring = '', children }: CardProps) {
  const box = accent
    ? 'border-2 border-changed bg-changed-soft'
    : strong
      ? 'border-2 border-stone-900 bg-white'
      : 'border border-stone-300 bg-white'
  return <div className={`flex grow flex-col rounded-md p-3 ${box} ${dashed ? 'border-dashed' : ''} ${ring}`}>{children}</div>
}

/** Who put this in shared memory, and whether the Review agent used it for Elena. */
function Memory({ savedBy, used, mekoId }: { savedBy: string; used: boolean; mekoId?: string }) {
  return (
    <p className="mt-auto pt-2 text-xs text-stone-600">
      {savedBy}{' '}
      <strong className={used ? 'text-changed' : 'font-normal'}>Review agent: {used ? 'used' : 'not used'} for Elena.</strong>{' '}
      Meko id: {mekoId ?? '—'}
    </p>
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
