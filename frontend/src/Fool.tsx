// The visitor plays the scammer: an excuse, and the order in which to break into the account.
import { useEffect, useRef, useState } from 'react'
import { eventNames, language } from './api'
import { Floor, Rope, Wave } from './canvas'
import { attempt, excuses, knownOrder, steps, type Why } from './fool'
import { chord, note } from './look/sound'
import { Scams, Source } from './parts'
import { equalPositions } from './stage'
import Loud from './Loud'

const reasons: Record<Why, [string, string]> = {
  caught: ['The bank asks another question.', 'An earlier takeover had the same kind of excuse and the same steps in the same order.'],
  order: [
    'You got through.',
    'The bank knows this excuse from a takeover, but not with these steps in this order. This is its weak spot: a scammer who changes the order slips past.',
  ],
  excuse: [
    'You got through.',
    'The steps look like an earlier takeover, but the excuse does not. Genuine customers do the same steps, so the order alone is not enough.',
  ],
  new: [
    'You got through.',
    'No earlier takeover among the closest calls is like this one. The first victim of a new trick always gets through. The bank remembers it only once it is confirmed.',
  ],
}

const marks = (order: string[]) =>
  order.map((type, i) => ({ id: `${type}${i}`, type, short: eventNames[type][0], long: eventNames[type][1], minute: null, when: `step ${i + 1}` }))

export default function Fool({ act }: { act?: string }) {
  const [picked, setPicked] = useState(excuses[0].id)
  const [order, setOrder] = useState<string[]>([])
  const [made, setMade] = useState<{ n: number; excuse: string; order: string[] } | null>(null)
  const [score, setScore] = useState({ caught: 0, through: 0 })
  const answer = useRef<HTMLDivElement>(null)
  const excuse = excuses.find((e) => e.id === picked)!
  const known = knownOrder(excuse)
  const result =
    made &&
    attempt(
      excuses.find((e) => e.id === made.excuse)!,
      made.order,
    )

  const change = (next: string[]) => {
    setOrder(next)
    setMade(null)
  }
  const press = (type: string) => {
    note(3 + steps.indexOf(type) * 2)
    change(order.includes(type) ? order.filter((x) => x !== type) : [...order, type])
  }
  const call = (order: string[]) => {
    const { caught } = attempt(excuse, order)
    chord(caught ? [0, 3, 5] : [2, 5, 7, 10], 0.1)
    setMade({ n: score.caught + score.through + 1, excuse: picked, order })
    setScore((s) => (caught ? { ...s, caught: s.caught + 1 } : { ...s, through: s.through + 1 }))
    setTimeout(() => answer.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  // The tour makes the call that worked before, and then the same one with two steps swapped.
  useEffect(() => {
    if (!act || !known) return
    const mine = act === 'swap' ? [...known.slice(0, -2), known.at(-1)!, known.at(-2)!] : known
    setOrder(mine)
    call(mine)
  }, [act])

  return (
    <section id="fool" className="part page">
      <Floor top colour="#1a0a08" lamp={['#7a2c1c', '#401510']} />
      <div className="w">
        <Scams at="fool" />
        <Loud text="Try to fool it." />
        <p className="lead">
          You are the scammer now. A customer trusts you and says yes to the bank. Choose the excuse you give them, then the order in which you break into their
          account.
        </p>
        <div className="plan">
          <div>
            <Loud as="h2" className="again" text="Tell them what to say" />
            <div className="excuses" role="group" aria-label="Excuse">
              {excuses.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  aria-pressed={e.id === picked}
                  onClick={() => {
                    note(8)
                    setPicked(e.id)
                    setMade(null)
                  }}
                >
                  <span lang={e.lang}>“{e.text}”</span>
                  {e.english && <span className="english">{e.english}</span>}
                  <small>{language(e.lang)}</small>
                </button>
              ))}
            </div>
          </div>
          <div>
            <Loud as="h2" className="again" text="Break in, step by step" />
            <p className="lead">Press the steps in the order you want. Press one again to take it out.</p>
            <div className="breakin" role="group" aria-label="Steps">
              {steps.map((type) => {
                const n = order.indexOf(type) + 1
                return (
                  <button key={type} type="button" aria-pressed={n > 0} onClick={() => press(type)}>
                    <b>{n || ''}</b> {eventNames[type][1]}
                  </button>
                )
              })}
            </div>
            <div className="buttons">
              <button type="button" className="btn go" disabled={!order.length} onClick={() => call(order)}>
                Make the call
              </button>
              {known && (
                <button type="button" className="btn" onClick={() => (note(6), change(known))}>
                  Use the steps that worked before
                </button>
              )}
              {order.length > 1 && (
                <button type="button" className="btn" onClick={() => (note(4), change([...order.slice(0, -2), order.at(-1)!, order.at(-2)!]))}>
                  Swap the last two
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div ref={answer} className="verdict-of" aria-live="polite">
        {made && result && (
          <div key={made.n}>
            <Rope state={result.caught ? 'speaking' : 'quiet'} tone={result.caught ? 'hot' : 'jade'} />
            <div className="w">
              <p className={`verdict-big ${result.caught ? 'hot' : 'jade'}`}>{reasons[result.why][0]}</p>
              <p className="lead">{reasons[result.why][1]}</p>
              <p className="tally">
                Caught {score.caught}, got through {score.through}
              </p>
              <Loud as="h2" className="again" text="The calls it remembered" />
              <div className="row mine">
                <div className="who">
                  <strong>Your call</strong>
                </div>
                <Wave name="your call" marks={marks(made.order)} at={equalPositions(made.order.length)} tone="sun" />
              </div>
              {result.calls.map((c) => (
                <div key={c.id} className="row">
                  <div className="who">
                    <strong>
                      {c.takeover ? 'A takeover' : 'A genuine customer'}, {language(c.lang)}
                    </strong>
                    <p>
                      {c.same === null ? 'Reason not compared' : c.same ? 'Same reason' : 'Different reason'}, {c.sameOrder ? 'same order' : 'different order'}
                    </p>
                    <p className="small">Gemini, during the test: {c.why}</p>
                  </div>
                  {c.order.length ? (
                    <Wave
                      name={c.id}
                      marks={marks(c.order)}
                      at={equalPositions(c.order.length)}
                      tone={c.takeover && c.same && c.sameOrder ? 'hot' : 'cream'}
                      limp={c.takeover && c.same && c.sameOrder ? 0 : 1}
                    />
                  ) : (
                    <p className="small">No such account events.</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <Source>
        The excuses are real replies from our final test, all synthetic. For each one, the closest calls and Gemini’s answers were saved during the test and are
        not asked again when you change the steps. Only the order is checked now. Here one matching takeover is enough, as in the test. The app itself needs two
        and a person’s approval.
      </Source>
    </section>
  )
}
