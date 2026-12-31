// One customer's events above the earlier calls. Drag the time away, and only the order is left.
import { useEffect, useRef, useState } from 'react'
import { Floor, longest, place, Wave } from './canvas'
import { useSeen } from './hooks'
import { chord, note } from './look/sound'
import { smooth, still } from './look/util'
import { Choice, Quote, Source } from './parts'
import { equalPositions } from './stage'
import type { Item, Story } from './story'
import Loud from './Loud'

interface Props {
  story: Story
  onChoose: (caseId: string) => void
  onOpen: (id: string, e: { clientX: number; clientY: number }) => void
  play: boolean // the guided story is here
}

export default function Compare({ story, onChoose, onOpen, play }: Props) {
  const [gone, setGone] = useState(still ? 1 : 0) // how much of the time has been taken away, 0 to 1
  const part = useRef<HTMLElement>(null)
  const run = useRef(0)
  const chosen = story.open.find((c) => c.id === story.chosen)!
  const rows = [chosen, ...story.considered]
  const span = longest(rows.map((r) => r.marks))
  const matches = story.considered.filter((r) => r.joins && !r.off)
  const done = gone > 0.97

  function sweep() {
    cancelAnimationFrame(run.current)
    if (still) return setGone(1)
    const from = performance.now()
    const step = (now: number) => {
      const v = smooth((now - from - 900) / 3200)
      setGone(v)
      if (v < 1) run.current = requestAnimationFrame(step)
      else chord([2, 4, 7], 0.09)
    }
    setGone(0)
    run.current = requestAnimationFrame(step)
  }
  useSeen(part, sweep)
  useEffect(() => () => cancelAnimationFrame(run.current), [])
  useEffect(() => {
    if (play) sweep()
  }, [play])

  return (
    <section id="compare" ref={part} className="part">
      <Floor colour="#1c070a" lamp={['#8a2f22', '#4d1615']} />
      <div className="w">
        <Loud as="h2" text={done ? story.headlines[2] : gone > 0.05 ? 'Take the time away.' : 'Every call has its own timing.'} />
        {story.choices && (
          <Choice
            label="Customer to compare"
            value={story.chosen}
            onChange={(id) => {
              onChoose(id)
              sweep()
            }}
            options={story.choices.map((c) => [c.id, c.name])}
          />
        )}
      </div>
      <div className={`w rows ${done && matches.length ? 'matched' : ''}`}>
        {rows.map((r) => {
          const now = r === chosen,
            joins = r.joins && !r.off && (now ? matches.length > 0 : true),
            even = equalPositions(r.marks.length)
          return (
            <div key={r.id} className={`row ${now ? 'now' : ''} ${!now && !joins && gone > 0.6 ? 'aside' : ''}`}>
              <Who item={r} now={now} done={gone > 0.6} onOpen={(e) => onOpen(r.id, e)} />
              <Wave
                name={r.heading}
                marks={r.marks}
                at={place(r.marks, span).map((v, i) => v + (even[i] - v) * smooth(gone))}
                tone={joins && gone > 0.85 ? 'hot' : now ? 'sun' : 'cream'}
                limp={!now && !joins ? smooth((gone - 0.55) / 0.3) : 0}
              />
            </div>
          )
        })}
        {!story.considered.length && <p className="nothing">{story.captions[0]}</p>}
      </div>
      <div className="w time">
        <span aria-hidden>Real minutes</span>
        <input
          type="range"
          data-cur="Drag"
          min={0}
          max={100}
          value={Math.round(gone * 100)}
          aria-label="How much of the time between events is taken away"
          onChange={(e) => {
            cancelAnimationFrame(run.current)
            setGone(+e.target.value / 100)
            if (+e.target.value % 7 === 0) note(4 + +e.target.value / 9, 0.05, 0.6)
          }}
        />
        <span aria-hidden>Only the order</span>
        <p role="status">{gone > 0.9 ? story.captions[4] : gone > 0.6 ? story.captions[2] : story.captions[0]}</p>
      </div>
      <Source>{story.notes[2]}</Source>
    </section>
  )
}

function Who({ item, now, done, onOpen }: { item: Item; now: boolean; done: boolean; onOpen: (e: React.MouseEvent) => void }) {
  return (
    <button type="button" className="who" data-cur="Open" onClick={onOpen}>
      <strong>{now ? `${item.name}, on the line now` : item.heading}</strong>
      <Quote words={item.quote} lang={item.lang} />
      {!now && (
        <span className="verdict">
          {item.verdict}. {item.off ? 'Switched off.' : done && item.aside ? `${item.aside.label}.` : (item.detail ?? (done && item.joins ? 'Same reason, same order.' : ''))}
        </span>
      )}
      {now && item.note && done && <span className="verdict">{item.note.text}</span>}
    </button>
  )
}
