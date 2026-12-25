// One step of the story. The pinned stage keeps a single Scene and changes its step, so rows
// and event lines move rather than being redrawn. Narrow screens show one Scene per step.
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useState, type ReactNode } from 'react'
import type { Source } from './api'
import { useAfter, useMedia, usePhase } from './hooks'
import Line from './Line'
import { Switch } from './parts'
import { equalPositions, type Phase } from './stage'
import type { Item, Story } from './story'

const ease = [0.22, 1, 0.36, 1] as const

/** The longest time any line on screen has to stand for, in minutes. */
function longest(items: Item[]) {
  return Math.max(0, ...items.map((c) => (c.marks.some((m) => m.minute === null) || !c.marks.length ? 0 : c.marks.at(-1)!.minute! - c.marks[0].minute!)))
}

interface Props {
  step: number // 1 to 5
  story: Story
  source: Source
  onApprove: () => void
  onWithdraw: () => void
  onToggle: (id: string, on: boolean) => void // switch a memory, or the lesson
  busy: boolean // a switch is being saved
  pick: string | null
  onPick: (name: string) => void
  onChoose: (caseId: string) => void
  onStep: (step: number) => void
  animate: boolean
  replay: number // goes up each time step 3 is chosen
}

export default function Scene({ step, story, source, onApprove, onWithdraw, onToggle, busy, pick, onPick, onChoose, onStep, animate, replay }: Props) {
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const moves = animate && !reduced
  const phase = usePhase(step, moves, replay)
  const [hot, setHot] = useState<string | null>(null)

  const { open, history, considered, core, lesson } = story
  // The recommendation appears once the columns have finished turning orange.
  const landed = useAfter(open.some((c) => c.flagged), reduced ? 0 : 900)

  const columns = step >= 3 && phase === 4 && story.columnsAllowed
  const orange = step >= 4 && columns && story.orange
  // Once spacing is removed, the events take half the stage.
  const wide = step > 3 || (step === 3 && phase === 4)

  const chosen = open.find((c) => c.id === story.chosen) ?? open[0]
  const others = open.filter((c) => c !== chosen)
  const early = step === 2 || (step === 3 && phase < 3)
  const rows: Item[] =
    step === 1
      ? open
      : early
        ? step === 2
          ? [...open, ...history]
          : [chosen, ...others, ...considered]
        : step === 3
          ? [chosen, ...considered.filter((c) => c.joins), ...others, ...considered.filter((c) => !c.joins)]
          : [open[0], ...core, ...open.slice(1)]
  const span = longest([...open, ...history])
  const inColumns = (c: Item) => columns && c.joins && !c.off
  const head = rows.find(inColumns)

  // One keyboard stop per kind of event, on the first line that has it.
  const firstMark = new Map<string, string>()
  for (const c of rows) for (const e of c.marks) if (!firstMark.has(e.type)) firstMark.set(e.type, e.id)
  const focusable = (type: string, id: string) => firstMark.get(type) === id

  const headline =
    step === 4 && landed && story.landed ? (
      <>
        {story.landed[0]} <br className="md:hidden" />
        {story.landed[1]}
      </>
    ) : (
      story.headlines[step - 1]
    )
  const caption = step === 3 ? story.captions[phase] : ''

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
          {story.choices && (
            <div role="group" aria-label="Customer to compare" className="flex gap-x-3">
              {story.choices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={story.chosen === c.id}
                  onClick={() => onChoose(c.id)}
                  className={`border-b-2 ${story.chosen === c.id ? 'border-ink font-semibold' : 'border-transparent'}`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
          {moves && (
            <button type="button" onClick={() => onStep(3)} className="underline underline-offset-4">
              Replay
            </button>
          )}
        </div>
      )}
      {step === 5 && <p className="mt-2 text-xl">{story.removeLine}</p>}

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
          {step === 1 && <p className="large mt-[min(3vh,2rem)] text-[length:clamp(1.75rem,min(3vw,5vh),3rem)]">“{story.question}”</p>}
          <div className={step === 1 ? 'mt-[min(3vh,2rem)] grid gap-x-10 gap-y-6 md:grid-cols-2' : `mt-[min(2vh,1.25rem)] flex flex-col ${animate ? 'min-h-0 flex-1' : ''}`}>
            {rows.map((c) => {
              const snapped = columns && !!c.snaps && !c.joins
              const setAside = step === 3 && phase >= 3 && !!c.aside
              return (
                <motion.div
                  key={c.id}
                  className={`${snapped ? 'mt-[min(3vh,2rem)]' : ''} ${
                    animate && step > 1 && !setAside ? `flex-[1_1_auto] ${step === 2 ? 'max-h-32' : 'max-h-44'}` : ''
                  }`}
                  layout={moves ? 'position' : false}
                  transition={{ duration: 0.3, ease }}
                >
                  <Row
                    item={c}
                    step={step}
                    phase={phase}
                    flagged={c.flagged && (!c.joins || landed)}
                    inColumns={inColumns(c)}
                    head={c === head}
                    snapped={snapped}
                    wide={wide}
                    orange={orange}
                    span={span}
                    busy={busy}
                    hot={hot}
                    onHot={setHot}
                    focusable={focusable}
                    onToggle={onToggle}
                    live={source === 'live'}
                  />
                </motion.div>
              )
            })}
          </div>

          {step === 1 && (
            <div className="mt-[min(5vh,3.5rem)]">
              <p className="large text-[length:clamp(1.5rem,min(2.6vw,4.4vh),2.5rem)]">{story.prompt}</p>
              <div className="mt-4 flex flex-wrap gap-4">
                {[...open.map((c) => c.name), 'Skip'].map((name) => (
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
                {pick && story.reply}
              </p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {step >= 4 && (
        <div className="mt-auto shrink-0 border-t-2 border-ink pt-3">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
            <p className={`${source === 'live' ? 'max-w-7xl' : 'max-w-4xl'} font-light text-[length:clamp(1.25rem,min(1.8vw,3vh),1.875rem)] leading-snug ${lesson.off ? 'text-muted line-through' : ''}`}>
              {lesson.text}
            </p>
            {step === 5 && lesson.switchable && <Switch name="the lesson" on={!lesson.off} onToggle={() => onToggle(lesson.id, lesson.off)} />}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-8 gap-y-3">
            <p className="font-semibold">{lesson.support}</p>
            {lesson.status && <p>{lesson.status}</p>}
            {step === 4 && lesson.canApprove !== null && (
              <button
                type="button"
                onClick={onApprove}
                disabled={!lesson.canApprove || busy}
                className="bg-ink px-16 py-3 text-2xl text-paper hover:bg-black disabled:cursor-not-allowed disabled:bg-rule disabled:text-ink"
              >
                Approve lesson
              </button>
            )}
            {step === 4 && lesson.canWithdraw && (
              <button type="button" onClick={onWithdraw} disabled={busy} className="underline underline-offset-4">
                Take the approval away and decide yourself
              </button>
            )}
            {step === 4 && !landed && lesson.idle && <p>{lesson.idle}</p>}
            {step === 4 && landed && lesson.ask && (
              <p className="text-xl">
                Ask {lesson.ask.to}: <strong className="text-changed">“{lesson.ask.question}”</strong>
              </p>
            )}
            {step === 5 && lesson.needsApproval && (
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

interface RowProps {
  item: Item
  step: number
  phase: Phase
  flagged: boolean
  inColumns: boolean
  head: boolean // carries the column labels
  snapped: boolean // marks at the column positions, beside the columns
  wide: boolean
  orange: boolean
  span: number
  busy: boolean
  hot: string | null
  onHot: (type: string | null) => void
  focusable: (type: string, event: string) => boolean
  onToggle: (id: string, on: boolean) => void
  live: boolean // real chats and timings are longer and closer than the sample's
}

function Row({ item, step, phase, flagged, inColumns, head, snapped, wide, orange, span, busy, onToggle, live, ...line }: RowProps) {
  const past = item.kind === 'past'
  const faded = step === 3 && !!item.aside && phase >= item.aside.pass
  const setAside = faded && phase >= 3
  const removed = item.off
  // Under the lesson there is less room, and the long real chats are clipped.
  const tight = live && step >= 4

  // Before step 3 an open case shows its answer; after it, the reason in the customer's words.
  const said = !past && step < 3 ? item.answer : item.quote

  if (step === 1 && !past) {
    return (
      <div className="border-t border-ink pt-3">
        <p className="text-2xl">
          {item.name} <span className="text-base text-muted">{item.language}</span>
        </p>
        <p lang={item.lang} className="large answer mt-2">“{item.answer.text}”</p>
        <p className="mt-2 min-h-7 text-xl text-muted">{item.answer.english}</p>
      </div>
    )
  }

  const who: ReactNode = !past ? (
    <>
      <p className="text-2xl leading-tight">{item.name}</p>
      <p className={`leading-tight ${step >= 4 ? 'mt-1 text-[length:clamp(1.375rem,min(3.2vh,1.6vw),1.875rem)] font-light lg:whitespace-nowrap' : ''} ${flagged ? 'text-changed' : ''} ${flagged && step < 4 ? 'font-semibold' : ''}`}>
        {flagged ? item.result : item.flagged ? 'Keep monitoring' : item.result}
      </p>
      {item.note && !tight && step >= 3 && phase >= item.note.fromPhase && (
        <p className="leading-tight text-muted">
          {/* A case id is never broken across lines. */}
          {item.note.text.split(' ').map((word, i) => (
            <Fragment key={i}>
              <span className="whitespace-nowrap">{word}</span>{' '}
            </Fragment>
          ))}
        </p>
      )}
    </>
  ) : (
    <>
      <p className="leading-tight">{item.heading}</p>
      <p className="leading-tight text-muted">{faded ? item.aside!.label : item.verdict}</p>
      {step === 3 && item.detail && !setAside && <p className="leading-tight text-muted">{item.detail}</p>}
      {step === 5 && item.switchable && (
        <div className={`mt-2 ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <Switch name={item.name} on={!removed} onToggle={() => !busy && onToggle(item.id, removed)} />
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
        <p lang={item.lang} className={`quote ease-scene text-balance transition-[font-size] duration-300 ${tight ? 'line-clamp-2' : `${live ? 'line-clamp-3' : ''} ${item.joins && step >= 3 ? 'text-xl' : ''}`}`}>
          “{said.text}”
        </p>
        {said.english && !setAside && <p className={`text-muted ${tight ? 'line-clamp-1' : live ? 'line-clamp-2' : ''}`}>{said.english}</p>}
      </div>
      <div className={`[grid-area:line] ${setAside ? 'hidden' : ''}`}>
        <Line
          item={item}
          span={span}
          even={inColumns || snapped ? equalPositions(item.marks.length) : null}
          column={inColumns ? (head ? 'head' : 'body') : null}
          orange={orange && inColumns}
          dropped={removed}
          hot={line.hot}
          onHot={line.onHot}
          focusable={line.focusable}
          stagger={live}
        />
      </div>
    </div>
  )
}
