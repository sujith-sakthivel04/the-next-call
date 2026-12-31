// The visitor's own bank, with the rates of the final test and how unsure they are.
import { useState } from 'react'
import { Floor } from './canvas'
import { ASKED, about, CAUGHT, example, impact, type Bank } from './impact'
import { note } from './look/sound'
import { Source } from './parts'
import Loud from './Loud'

const inputs: { id: keyof Bank; ask: string; min: number; max: number; step: number; show: (n: number) => string }[] = [
  { id: 'calls', ask: 'Calls a month about a new phone that pass your check', min: 1000, max: 100_000, step: 1000, show: (n) => n.toLocaleString('en') },
  { id: 'takeovers', ask: 'Takeovers among every 1,000 of those calls', min: 1, max: 50, step: 1, show: String },
  { id: 'known', ask: 'Takeovers that repeat a scam you have already confirmed twice', min: 0, max: 100, step: 5, show: (n) => `${n}%` },
  { id: 'loss', ask: 'Average loss for one takeover', min: 500, max: 50_000, step: 500, show: (n) => `$${n.toLocaleString('en')}` },
]

export default function Impact() {
  const [bank, setBank] = useState(example)
  const r = impact(bank)
  const each = r.caught.value ? r.asked.value / r.caught.value : null
  return (
    <section id="impact" className="part page">
      <Floor top colour="#04101a" lamp={['#12506b', '#0a2b3d']} />
      <div className="w">
        <Loud text="What about your bank?" />
        <p className="lead">Move the lines to match your bank. The numbers you see first are only an example, not a statistic.</p>
        <div className="dials">
          {inputs.map((i) => (
            <label key={i.id}>
              <span>{i.ask}</span>
              <b>{i.show(bank[i.id])}</b>
              <input
                type="range"
                data-cur="Drag"
                min={i.min}
                max={i.max}
                step={i.step}
                value={bank[i.id]}
                aria-valuetext={i.show(bank[i.id])}
                onChange={(e) => {
                  note(2 + Math.round(((+e.target.value - i.min) / (i.max - i.min)) * 12), 0.03, 0.3)
                  setBank({ ...bank, [i.id]: +e.target.value })
                }}
              />
            </label>
          ))}
        </div>
        <Loud as="h2" className="again" text="Every month, that is about" />
        <dl className="outcome">
          <Line n={about(r.caught.value)} what={`takeovers where the bank asks again, out of ${about(r.robbed)}`} range={r.caught} most={r.robbed} tone="hot" />
          <Line n={`$${about(r.money.value)}`} what="the bank gets a second chance to protect" />
          <Line n={about(r.asked.value)} what={`genuine customers asked one more question, out of ${about(r.genuine)}`} range={r.asked} most={r.genuine} tone="sun" />
          <Line n={about(r.missed)} what="takeovers it would not see, because the scam is new to it" />
        </dl>
        {each !== null && (
          <p className="lead">
            {each >= 1
              ? `So for each takeover it catches, about ${about(each)} genuine ${about(each) === '1' ? 'customer is' : 'customers are'} asked one more question. Nobody is blocked.`
              : 'So it asks fewer genuine customers than takeovers it catches. Nobody is blocked.'}
          </p>
        )}
      </div>
      <Source>
        An estimate, not a promise. It uses our final test: {CAUGHT.of} takeovers caught and {ASKED.of} genuine customers asked again. The test
        was small and synthetic, so the lines show the 95% range: 84% to 100% caught, up to 13% asked. In a later test with new chats it asked 3
        of 24. A new scam is never caught before two victims are confirmed, and one that changes the order of its steps gets past.
      </Source>
    </section>
  )
}

function Line({ n, what, range, most, tone }: { n: string; what: string; range?: { value: number; low: number; high: number }; most?: number; tone?: string }) {
  const at = (v: number) => `${most ? (v / most) * 100 : 0}%`
  return (
    <div>
      <dd>{n}</dd>
      <dt>
        {what}
        {range && !!most && (
          <>
            <i className={tone} aria-hidden>
              <s style={{ left: at(range.low), right: `calc(100% - ${at(range.high)})` }} />
              <u style={{ left: at(range.value) }} />
            </i>
            <small>
              Between {about(range.low)} and {about(range.high)}
            </small>
          </>
        )}
      </dt>
    </div>
  )
}
