// One step of the story. The pinned stage keeps a single Scene and changes its step, so rows
// and event lines move rather than being redrawn. Narrow screens show one Scene per step.
import { AnimatePresence, motion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { daniel, elena, languageName, lesson, openCases, pastCases, type Case, type EventType, type OpenCase, type PastCase } from './data'
import { useAfter, useMedia, usePhase } from './hooks'
import Line from './Line'
import { Switch } from './parts'
import { compare, lessonState, recommend, supportingCases } from './policy'
import { arrange, equalPositions, fate, isFaded, phrase, steps, supportSentence, type Phase } from './stage'
import type { Action, State } from './state'
import { duration } from './timeline'

const ease = [0.22, 1, 0.36, 1] as const
const span = Math.max(...[...openCases, ...pastCases].map((c) => duration(c.events)))
const { compared, aside } = arrange(pastCases, lesson)
const inOrder = lesson.order.map((t) => phrase[t])
const lessonEvents = `${inOrder.slice(0, -1).join(', ')} and ${inOrder.at(-1)}`

interface Props {
  step: number // 1 to 5
  state: State
  dispatch: (action: Action) => void
  pick: string | null
  onPick: (name: string) => void
  onStep: (step: number) => void
  animate: boolean
  replay: number // goes up each time step 3 is chosen
}

export default function Scene({ step, state, dispatch, pick, onPick, onStep, animate, replay }: Props) {
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const moves = animate && !reduced
  const phase = usePhase(step, moves, replay)
  const [hot, setHot] = useState<EventType | null>(null)

  const { approved, off } = state
  const flagged = (c: OpenCase) => recommend(c, lesson, pastCases, off, approved) === 'ask_another_question'
  const support = supportingCases(lesson, pastCases, off)
  const status = lessonState(lesson, pastCases, off, approved)
  // The recommendation appears once the columns have finished turning orange.
  const landed = useAfter(flagged(elena), reduced ? 0 : 900)

  const columns = step >= 3 && phase === 4 && !off.has(lesson.id) && support.length >= 2
  const orange = step >= 4 && columns && flagged(elena)

  // Daniel has the same order, so his marks line up too. He never joins the columns.
  const snapped = columns && compare(daniel, lesson).sameOrder
  // Once spacing is removed, the events take half the stage.
  const wide = step > 3 || (step === 3 && phase === 4)

  const past = step === 1 ? [] : step === 2 || (step === 3 && phase < 3) ? pastCases : null
  const rows: Case[] = past
    ? [elena, daniel, ...past]
    : step === 1
      ? [elena, daniel]
      : [elena, ...compared, daniel, ...(step === 3 ? aside : [])]

  // One keyboard stop per kind of event, on the first line that has it.
  const firstMark = new Map<EventType, string>()
  for (const c of rows) for (const e of c.events) if (!firstMark.has(e.type)) firstMark.set(e.type, e.id)
  const focusable = (type: EventType, id: string) => firstMark.get(type) === id

  const headline =
    step === 4 && landed ? (
      <>
        She said yes. <br className="md:hidden" />
        She was told to.
      </>
    ) : (
      steps[step - 1].headline
    )
  const caption = step === 3 ? captions[phase] : ''

  return (
    <div data-scene={step} className="flex h-full flex-col">
      <div className="relative">
        {step === 1 && (
          <p className="absolute bottom-full left-0 leading-none text-muted">Shared fraud memory for bank support teams.</p>
        )}
        <h2 className="headline">{headline}</h2>
      </div>
      {step === 3 && (
        <div className="mt-3 flex min-h-7 flex-wrap items-baseline gap-x-6">
          <p className="text-xl">{caption}</p>
          {moves && (
            <button type="button" onClick={() => onStep(3)} className="underline underline-offset-4">
              Replay
            </button>
          )}
        </div>
      )}
      {step === 5 && <p className="mt-2 text-xl">Switch one off and watch Elena’s result.</p>}

      {/* The large answers fade out before the rows come in, so nothing crosses the stage. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step === 1 ? 'answers' : 'rows'}
          className={`flex flex-col ${animate && step > 1 ? 'min-h-0 flex-1' : ''}`}
          initial={{ opacity: 0, y: step === 1 ? 0 : 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: moves ? 0.25 : 0, ease }}
        >
          {step === 1 && <p className="large mt-[min(3vh,2rem)] text-[length:clamp(1.75rem,min(3vw,5vh),3rem)]">“Is this your new phone?”</p>}
          <div className={step === 1 ? 'mt-[min(3vh,2rem)] grid gap-x-10 gap-y-6 md:grid-cols-2' : `mt-[min(2vh,1.25rem)] flex flex-col ${animate ? 'min-h-0 flex-1' : ''}`}>
            {rows.map((c) => (
              <motion.div
                key={c.id}
                className={`${snapped && c === daniel ? 'mt-[min(3vh,2rem)]' : ''} ${
                  animate && step > 1 && !(phase >= 3 && step === 3 && aside.includes(c as PastCase))
                    ? `flex-[1_1_auto] ${step === 2 ? 'max-h-32' : 'max-h-44'}`
                    : ''
                }`}
                layout={moves ? 'position' : false}
                transition={{ duration: 0.3, ease }}
              >
                <Row
                  item={c}
                  step={step}
                  phase={phase}
                  flagged={c === elena ? landed : flagged(daniel) && c === daniel}
                  off={off}
                  columns={columns}
                  snapped={snapped && c === daniel}
                  wide={wide}
                  orange={orange}
                  hot={hot}
                  onHot={setHot}
                  focusable={focusable}
                  dispatch={dispatch}
                />
              </motion.div>
            ))}
          </div>

          {step === 1 && (
            <div className="mt-[min(5vh,3.5rem)]">
              <p className="large text-[length:clamp(1.5rem,min(2.6vw,4.4vh),2.5rem)]">One of them is being robbed. Which one?</p>
              <div className="mt-4 flex flex-wrap gap-4">
                {[elena.name, daniel.name, 'Skip'].map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={pick === name}
                    onClick={() => onPick(name)}
                    className={`border border-ink px-8 py-2 text-xl transition-colors duration-200 ${pick === name ? 'bg-ink text-paper' : 'hover:bg-rule'}`}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <p role="status" className="mt-4 min-h-8 text-2xl font-semibold">
                {pick && 'The bank could not tell either. Both passed.'}
              </p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {step >= 4 && (
        <div className="mt-auto shrink-0 border-t-2 border-ink pt-3">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
            <p className={`max-w-4xl font-light text-[length:clamp(1.25rem,min(1.8vw,3vh),1.875rem)] leading-snug ${off.has(lesson.id) ? 'text-muted line-through' : ''}`}>
              After a broken screen, a yes is not enough if {lessonEvents} follow in that order.
            </p>
            {step === 5 && <Switch name="the lesson" on={!off.has(lesson.id)} onToggle={() => dispatch({ type: 'toggle', id: lesson.id })} />}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-8 gap-y-3">
            <p className="font-semibold">
              {supportSentence(support.length)}
            </p>
            {step === 4 && !approved && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'approve' })}
                disabled={status !== 'awaiting_approval'}
                className="bg-ink px-16 py-3 text-2xl text-paper hover:bg-black disabled:cursor-not-allowed disabled:bg-rule disabled:text-ink"
              >
                Approve lesson
              </button>
            )}
            {step === 4 && approved && !landed && !flagged(elena) && <p>Approved, but not in use. See step 5.</p>}
            {step === 4 && landed && (
              <p className="text-xl">
                Ask Elena: <strong className="text-changed">“{lesson.nextQuestion}”</strong>
              </p>
            )}
            {step === 5 && !approved && (
              <p>
                The lesson is not approved yet.{' '}
                <button type="button" onClick={() => onStep(4)} className="underline underline-offset-4">
                  Approve it in step 4
                </button>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const captions: Record<Phase, string> = {
  0: 'Compare each one with Elena.',
  1: 'Different reason: set aside.',
  2: 'Different order: set aside.',
  3: 'Same reason, same order.',
  4: 'Spacing removed. Only the order is compared.',
}

interface RowProps {
  item: Case
  step: number
  phase: Phase
  flagged: boolean
  off: ReadonlySet<string>
  columns: boolean
  snapped: boolean // Daniel's marks at the column positions
  wide: boolean
  orange: boolean
  hot: EventType | null
  onHot: (type: EventType | null) => void
  focusable: (type: EventType, event: string) => boolean
  dispatch: (action: Action) => void
}

const isPast = (c: Case): c is PastCase => 'outcome' in c

function Row({ item, step, phase, flagged, off, columns, snapped, wide, orange, ...line }: RowProps) {
  const open = isPast(item) ? null : (item as OpenCase)
  const past = isPast(item) ? item : null
  const group = fate(item, lesson)
  const faded = !!past && isFaded(past, lesson, phase) && step === 3
  const setAside = faded && phase >= 3
  const removed = !!past && off.has(past.id)
  const matching = open === elena || (!!past && group === 'compared')
  const inColumns = columns && matching && !removed

  // Before step 3 an open case shows its answer; after it, the reason in the customer's words.
  const answer = item.chat.filter((m) => m.from === 'customer').at(-1)!
  const said = open && step < 3 ? answer : item.quote

  if (step === 1 && open) {
    return (
      <div className="border-t border-ink pt-3">
        <p className="text-2xl">
          {open.name} <span className="text-base text-muted">{languageName[open.language]}</span>
        </p>
        <p lang={open.language} className="large answer mt-2">“{answer.text}”</p>
        <p className="mt-2 min-h-7 text-xl text-muted">{answer.english}</p>
      </div>
    )
  }

  const who: ReactNode = open ? (
    <>
      <p className="text-2xl leading-tight">{open.name}</p>
      <p className={`leading-tight ${step >= 4 ? 'mt-1 text-[length:clamp(1.375rem,min(3.2vh,1.6vw),1.875rem)] font-light lg:whitespace-nowrap' : ''} ${flagged ? 'text-changed' : ''} ${flagged && step < 4 ? 'font-semibold' : ''}`}>
        {flagged ? 'Ask another question' : 'Keep monitoring'}
      </p>
      {open === daniel && step >= 3 && phase >= 2 && compare(daniel, lesson).sameOrder && (
        <p className="leading-tight text-muted lg:whitespace-nowrap">Same order, different reason</p>
      )}
    </>
  ) : (
    <>
      <p className="leading-tight">
        {past!.date} · {languageName[past!.language]}
      </p>
      <p className="leading-tight text-muted">
        {faded
          ? group === 'different_reason' ? 'Different reason' : 'Different order'
          : past!.outcome === 'confirmed' ? 'Takeover' : 'Genuine'}
      </p>
      {step === 5 && group === 'compared' && (
        <div className="mt-2">
          <Switch name={`${past!.id}, ${past!.title}`} on={!removed} onToggle={() => line.dispatch({ type: 'toggle', id: past!.id })} />
        </div>
      )}
      {step !== 5 && removed && <p className="leading-tight text-muted">Switched off</p>}
    </>
  )

  return (
    <div
      data-row={item.id}
      className={`case-row ease-scene h-full transition-opacity duration-300 ${inColumns ? 'in-columns' : 'border-t border-rule'} ${snapped ? 'beside' : ''} ${wide ? 'wide' : ''} ${faded ? 'opacity-45' : ''}`}
    >
      <div className={`[grid-area:who] ${inColumns ? 'border-t border-rule' : ''} py-1.5`}>{who}</div>
      <div className={`[grid-area:words] ${inColumns ? 'border-t border-rule' : ''} py-1.5 leading-tight ${removed ? 'text-muted' : ''}`}>
        <p lang={item.language} className={`quote ease-scene text-balance transition-[font-size] duration-300 ${matching && step >= 3 ? 'text-xl' : ''}`}>
          “{said.text}”
        </p>
        {said.english && !setAside && <p className="text-muted">{said.english}</p>}
      </div>
      <div className={`[grid-area:line] ${setAside ? 'hidden' : ''}`}>
        <Line
          item={item}
          span={span}
          even={inColumns || snapped ? equalPositions(item.events.length) : null}
          column={inColumns ? (open === elena ? 'head' : 'body') : null}
          orange={orange && inColumns}
          dropped={removed}
          hot={line.hot}
          onHot={line.onHot}
          focusable={line.focusable}
        />
      </div>
    </div>
  )
}
