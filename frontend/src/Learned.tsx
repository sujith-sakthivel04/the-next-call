// What the bank has learned: past cases on a timeline, and the lesson drawn from them.
import { elena, eventText, languageName, lesson, pastCases, reasonText, type PastCase } from './data'
import { MIN_CASES } from './policy'
import { related, type View } from './view'

interface Props {
  view: View
  pointing: boolean
  onApprove: () => void
  onToggle: (id: string) => void
}

const PAST_SAVED_BY = 'Saved by Conversation and Account agents.'
const outcomeText = { confirmed: 'Confirmed takeover', cleared: 'Cleared, genuine' }

export default function Learned({ view, pointing, onApprove, onToggle }: Props) {
  const { approved, off, support, state, flagged, undone } = view
  const elenaFlagged = flagged(elena)
  const elenaUndone = undone(elena)
  const inLesson = (id: string) => support.some((c) => c.id === id)

  return (
    <section id="learned" aria-labelledby="learned-title" className="page section">
      <h2 id="learned-title" className="title">What the bank learned</h2>
      <p className="mt-3 text-xl">Switch a memory off and every recommendation is worked out again.</p>

      <div className="mt-6 grid gap-x-16 gap-y-12 lg:grid-cols-[1.7fr_1fr]">
        <ol aria-label="Past cases, oldest first">
          {pastCases.map((c) => (
            <Memory
              key={c.id}
              item={c}
              on={!off.has(c.id)}
              used={elenaFlagged && inLesson(c.id)}
              pointed={pointing && inLesson(c.id)}
              supports={related.includes(c)}
              onToggle={() => onToggle(c.id)}
            />
          ))}
        </ol>

        <div className={`self-start border-t-2 pt-5 lg:sticky lg:top-[calc(var(--header)+1rem)] ${elenaFlagged ? 'border-changed' : 'border-ink'}`}>
          <div className="flex items-baseline justify-between gap-4">
            <p className="font-semibold">
              {approved ? 'Lesson' : 'Draft lesson'} <span className="font-normal text-muted">drafted {lesson.drafted}</span>
            </p>
            {approved && <Switch name="the lesson" on={!off.has(lesson.id)} onToggle={() => onToggle(lesson.id)} />}
          </div>
          <p className={`mt-3 font-light text-[length:clamp(1.375rem,min(1.9vw,3.4vh),2.125rem)] leading-[1.25] ${pointing ? 'underline decoration-1 underline-offset-8' : ''}`}>
            “{lesson.check}” can be passed by a takeover when the reason is “{reasonText[lesson.reason].toLowerCase()}”
            and the order is {lesson.order.map((t) => eventText[t].toLowerCase()).join(', ')}.
          </p>
          <p className="mt-4 font-semibold">
            {support.length >= MIN_CASES
              ? `Passed in ${support.length} of ${support.length} earlier confirmed cases.`
              : `${support.length} of ${MIN_CASES} confirmed cases needed.`}
          </p>

          {approved ? (
            <>
              <p>
                Approved by a reviewer, {lesson.approved}.{' '}
                {state === 'in_use' && 'In use.'}
                {state === 'switched_off' && 'Switched off.'}
                {state === 'too_few_cases' && 'Not in use: too few cases.'}
              </p>
              <p className="mt-3 text-muted">
                Saved by Learning agent.{' '}
                <span className={elenaFlagged ? 'font-semibold text-changed' : ''}>
                  Review agent: {elenaFlagged ? 'used' : 'not used'} for Elena.
                </span>{' '}
                Meko id: {lesson.mekoId ?? '—'}
              </p>
              <p className={`mt-5 border-t border-rule pt-4 ${elenaFlagged || elenaUndone ? 'text-changed' : ''}`}>
                Open cases rechecked {lesson.rechecked}.{' '}
                {elenaFlagged && 'Elena changed to “Ask another question”. Nothing new happened on the account. Daniel did not change.'}
                {elenaUndone && 'Checked again after a switch. Elena is back to “Keep monitoring”. Daniel did not change.'}
              </p>
              <a href="#why" className="mt-4 inline-block underline underline-offset-4">See why</a>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onApprove}
                disabled={state !== 'awaiting_approval'}
                className="mt-5 w-full bg-ink py-4 text-xl text-paper hover:bg-black disabled:cursor-not-allowed disabled:bg-rule disabled:text-ink"
              >
                Approve lesson
              </button>
              <p className="mt-3 text-muted">Drafted by Learning agent. Not in shared memory until a reviewer approves it.</p>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

interface MemoryProps {
  item: PastCase
  on: boolean
  used: boolean
  pointed: boolean
  supports: boolean
  onToggle: () => void
}

function Memory({ item, on, used, pointed, supports, onToggle }: MemoryProps) {
  return (
    <li data-memory={item.id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-rule py-2 leading-snug sm:grid-cols-[5.5rem_1fr_auto]">
      <span className="max-sm:flex max-sm:items-baseline max-sm:gap-4">
        <span className={`block text-2xl font-light ${used ? 'text-changed' : ''}`}>{item.date}</span>
        <span className="block whitespace-nowrap text-muted">Meko id {item.mekoId ?? '—'}</span>
      </span>
      <div className={`max-sm:order-last max-sm:col-span-2 ${on ? '' : 'text-muted'}`}>
        <p>
          <span className={`font-semibold ${on ? '' : 'line-through'} ${pointed ? 'underline underline-offset-4' : ''}`}>{item.title}</span>{' '}
          <span className="text-muted">
            · {languageName[item.language]} · {outcomeText[item.outcome]} · {item.id}
          </span>
        </p>
        <p>{on ? (supports ? item.note : `“${item.quote.text}”`) : 'Switched off. Not used.'}</p>
        <p className="text-muted">
          {PAST_SAVED_BY}{' '}
          <span className={used ? 'font-semibold text-changed' : ''}>Review agent: {used ? 'used' : 'not used'} for Elena.</span>
        </p>
      </div>
      <Switch name={`${item.id}, ${item.title}`} on={on} onToggle={onToggle} />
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
      className="flex h-6 shrink-0 items-center gap-2"
    >
      <span className="w-7 text-right">{on ? 'On' : 'Off'}</span>
      <span aria-hidden className={`flex h-4 w-8 rounded-full border border-ink p-px ${on ? 'justify-end' : ''}`}>
        <span className={`size-3 rounded-full ${on ? 'bg-ink' : 'border border-ink'}`} />
      </span>
    </button>
  )
}
