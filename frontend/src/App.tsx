import { useState } from 'react'
import Conversation from './Conversation'
import Header from './Header'
import Learned from './Learned'
import Opening from './Opening'
import Why from './Why'
import { openCases } from './data'
import { view } from './view'

export default function App() {
  const [approved, setApproved] = useState(false)
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const [pointing, setPointing] = useState(false) // hovering or focusing Elena's recommendation
  const now = view(approved, off)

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
    <>
      <Header view={now} onReset={reset} onPoint={setPointing} />
      <main>
        <Opening view={now} />
        <Conversation />
        <Learned view={now} pointing={pointing} onApprove={() => setApproved(true)} onToggle={toggle} />
        <Why view={now} />
      </main>
      <p className="sr-only" aria-live="polite">
        {openCases.map((c) => `${c.name}: ${now.flagged(c) ? 'ask another question' : 'keep monitoring'}.`).join(' ')}
      </p>
    </>
  )
}
