import { useState } from 'react'
import CaseColumn from './CaseColumn'
import Evidence from './Evidence'
import Learned from './Learned'
import { daniel, elena, lesson, openCases, pastCases, type OpenCase } from './data'
import { recommend } from './policy'

export default function App() {
  const [approved, setApproved] = useState(false)
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const [openEvidence, setOpenEvidence] = useState<OpenCase | null>(null)

  const decide = (c: OpenCase) => recommend(c, lesson, pastCases, off, approved)
  // "Changed" means different from what the bank said before it learned anything.
  const changed = (c: OpenCase) => decide(c) !== recommend(c, lesson, pastCases, new Set(), false)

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
    <div className="mx-auto max-w-[1880px] px-6 pb-8">
      <header className="sticky top-0 z-10 -mx-6 flex items-center gap-4 border-b border-stone-300 bg-stone-100 px-6 py-3">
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
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {[elena, daniel].map((c) => (
            <CaseColumn
              key={c.id}
              openCase={c}
              recommendation={decide(c)}
              changed={changed(c)}
              onOpenEvidence={() => setOpenEvidence(c)}
            />
          ))}
        </div>

        <p className="sr-only" aria-live="polite">
          {openCases
            .map((c) => `${c.name}: ${decide(c) === 'monitor' ? 'keep monitoring' : 'ask another question'}.`)
            .join(' ')}
        </p>

        <Learned
          approved={approved}
          off={off}
          onApprove={() => setApproved(true)}
          onToggle={toggle}
          changedNames={openCases.filter(changed).map((c) => c.name)}
        />
      </main>

      {openEvidence && (
        <Evidence openCase={openEvidence} approved={approved} off={off} onClose={() => setOpenEvidence(null)} />
      )}
    </div>
  )
}
