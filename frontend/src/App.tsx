import { useState } from 'react'
import CaseDetail from './CaseDetail'
import CaseSummary from './CaseSummary'
import Evidence from './Evidence'
import Learned from './Learned'
import { daniel, elena, lesson, openCases, pastCases, type OpenCase } from './data'
import { compare, lessonState, recommend, supportingCases } from './policy'

export default function App() {
  const [approved, setApproved] = useState(false)
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const [openEvidence, setOpenEvidence] = useState<OpenCase | null>(null)
  const [pointing, setPointing] = useState(false) // hovering or focusing Elena's recommendation

  const decide = (c: OpenCase) => recommend(c, lesson, pastCases, off, approved)
  const flagged = (c: OpenCase) => decide(c) === 'ask_another_question'
  // Approval is only possible while the lesson can be used, so an approved, matching case
  // that is not flagged was flagged before and has been changed back.
  const undone = (c: OpenCase) => {
    const { sameReason, sameOrder } = compare(c, lesson)
    return approved && sameReason && sameOrder && !flagged(c)
  }

  const support = supportingCases(lesson, pastCases, off)
  const state = lessonState(lesson, pastCases, off, approved)

  function toggle(id: string) {
    setOff((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  function reset() {
    setApproved(false)
    setOff(new Set())
  }

  return (
    <div className="mx-auto max-w-[1880px] px-6 pb-4">
      <header className="sticky top-0 z-20 -mx-6 flex h-14 items-center gap-4 border-b border-stone-300 bg-stone-100 px-6">
        <h1 className="text-xl font-semibold">The Next Call</h1>
        <p className="text-stone-600 max-lg:hidden">Fraud review. It recommends only: nothing is blocked, paid or sent.</p>
        <p className="ml-auto rounded border-2 border-stone-900 px-3 py-1 text-sm font-semibold">
          Sample data · not connected to Meko or Gemini
        </p>
        <button type="button" onClick={reset} className="rounded border border-stone-400 bg-white px-3 py-1 text-sm hover:bg-stone-50">
          Reset
        </button>
      </header>

      <main>
        {/* Pinned on wide screens so both recommendations stay in view while using the memories below. */}
        <div className="z-10 grid gap-x-4 bg-stone-100 pt-3 lg:sticky lg:top-14 lg:grid-cols-2">
          {[elena, daniel].map((c) => (
            <CaseSummary
              key={c.id}
              openCase={c}
              flagged={flagged(c)}
              undone={undone(c)}
              switchedOff={state === 'switched_off'}
              onOpenEvidence={() => setOpenEvidence(c)}
              onPoint={c === elena ? setPointing : undefined}
            />
          ))}
        </div>
        <div className="grid gap-x-4 lg:grid-cols-2">
          {[elena, daniel].map((c) => (
            <CaseDetail key={c.id} openCase={c} />
          ))}
        </div>

        <p className="sr-only" aria-live="polite">
          {openCases.map((c) => `${c.name}: ${flagged(c) ? 'ask another question' : 'keep monitoring'}.`).join(' ')}
        </p>

        <Learned
          approved={approved}
          off={off}
          support={support}
          state={state}
          elenaFlagged={flagged(elena)}
          elenaUndone={undone(elena)}
          pointing={pointing}
          onApprove={() => setApproved(true)}
          onToggle={toggle}
        />
      </main>

      {openEvidence && (
        <Evidence openCase={openEvidence} approved={approved} off={off} onClose={() => setOpenEvidence(null)} />
      )}
    </div>
  )
}
