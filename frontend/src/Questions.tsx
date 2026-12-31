// How each question the bank asks has done so far, as a rope: one strand for every finished call it was asked in.
// A strand is snapped where a takeover got past. The API counts and decides what is wearing out; this only shows it.
import { useMemo, useRef } from 'react'
import { NOT_RECORDED, questionRecords, questionsHeadline, type ApiCheck, type Live, type QuestionRecord } from './api'
import { Floor, useCanvas, Wave } from './canvas'
import { note } from './look/sound'
import { CREAM, HOT, JADE, rgba, still, t } from './look/util'
import { Source } from './parts'
import { equalPositions } from './stage'
import Loud from './Loud'

export default function Questions({ live }: { live: Live }) {
  const records = questionRecords(live)
  const asked = records.filter((r) => r.asked > 0)
  const waiting = records.filter((r) => r.asked === 0)
  return (
    <section id="questions" className="part page">
      <Floor top colour="#1c070a" lamp={['#8a2f22', '#4d1615']} />
      <div className="w">
        <Loud text={questionsHeadline(live)} />
        <p className="lead">
          Each rope is one question. It has a strand for every finished call the question was asked in, and a strand snaps
          when a takeover gets past it.
        </p>
      </div>
      {asked.map((r) => (
        <Asked key={r.question} record={r} check={live.checks.find((c) => c.question === r.question)!} />
      ))}
      {waiting.length > 0 && (
        <div className="w fresh">
          <Loud as="h2" text="Not asked in any finished case" />
          <ul>
            {waiting.map((r) => (
              <li key={r.question}>
                <p>“{r.question}”</p>
                {r.suggestedFor && <span className="verdict">Suggested now for {r.suggestedFor}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Source>
        Counts come from finished cases whose memory is switched on, and takeovers are counted once per incident. All of it
        is synthetic data. These are counts, not predictions.
      </Source>
    </section>
  )
}

function Asked({ record: r, check }: { record: QuestionRecord; check: ApiCheck }) {
  return (
    <article className="asked">
      <div className="w">
        <h2>“{r.question}”</h2>
      </div>
      <Strands check={check} />
      <div className="w">
        <p className={`status ${r.situations.some((s) => s.wearingOut) ? 'hot' : ''}`}>{r.status}</p>
        <p className="counts">
          {r.counts.map((c) => (
            <span key={c.text} className={c.strong ? 'strong' : ''}>
              {c.text}
            </span>
          ))}
        </p>
        {r.lessons && <p className="small">{r.lessons}</p>}
        {r.suggestedFor && <p className="small">Suggested now for {r.suggestedFor}</p>}
        {r.situations.map((s) => (
          <div key={s.events} className="situation">
            <h3 className={s.wearingOut ? 'hot' : ''}>
              {s.incidents} {s.incidents === 1 ? 'takeover' : 'separate takeovers'} with {s.events}
            </h3>
            {s.rows.map(({ item, answer }) => (
              <div key={item.id} className="row">
                <div className="who">
                  <strong>
                    {item.heading} {item.off && '(switched off)'}
                  </strong>
                  {answer ? (
                    <div className="quote">
                      <p lang={item.lang}>“{answer.text}”</p>
                      {answer.english && <p className="english">{answer.english}</p>}
                    </div>
                  ) : (
                    <p>Passed. Exact words {NOT_RECORDED}.</p>
                  )}
                </div>
                <Wave name={item.heading} marks={item.marks} at={equalPositions(item.marks.length)} tone={s.wearingOut ? 'hot' : 'cream'} />
              </div>
            ))}
            {s.more.length > 0 && (
              <p className="small">
                And {s.more.length} more: {s.more.join(', ')}
              </p>
            )}
          </div>
        ))}
      </div>
    </article>
  )
}

type Strand = 'fooled' | 'held' | 'innocent' | 'unknown'

/** The rope. Strands spread apart under the mouse; the snapped ones hang loose in the middle. */
function Strands({ check }: { check: ApiCheck }) {
  const strands = useMemo(() => {
    const of = (n: number, kind: Strand) => Array.from({ length: n }, () => kind)
    const known = [
      ...of(check.passed_in_takeovers, 'fooled'),
      ...of(check.stopped_takeovers, 'held'),
      ...of(check.passed_by_innocent + check.failed_by_innocent, 'innocent'),
    ]
    const all: Strand[] = of(check.answer_unknown, 'unknown')
    // the known ones are spread through the rope
    known.forEach((k, i) => all.splice(Math.round(((i + 0.5) / known.length) * all.length), 0, k))
    return all
  }, [check])
  const last = useRef(-1)
  const open = useRef(0)
  const ref = useCanvas(({ g, W, H, mx, my, ease }) => {
    const n = strands.length,
      over = my > -1e3
    open.current += ((over ? 1 : 0) - open.current) * ease(4)
    const at = over ? Math.floor(mx / 40) : -1
    if (over && at !== last.current) note(4 + (Math.abs(at) % 12), 0.03, 0.5)
    last.current = at
    const drawn = [...strands.keys()].sort((a, b) => +(strands[a] !== 'unknown') - +(strands[b] !== 'unknown'))
    for (const i of drawn) {
      const kind = strands[i],
        k = n < 2 ? 0 : i / (n - 1) - 0.5,
        twist = i * 2.399, // spreads the strands around the rope
        thick = Math.min(26, 6 + n * 0.3),
        y = (q: number) => {
          const u = q / W,
            near = Math.exp(-(((q - mx) / 230) ** 2)) * open.current,
            rope = Math.sin(u * 16 + twist + (still ? 0 : t * 0.35)) * thick * (0.55 + 0.45 * Math.sin(twist * 3))
          return H / 2 + rope * (1 - near) + k * H * 0.82 * near + Math.sin(Math.PI * u) * 8
        }
      g.strokeStyle = kind === 'fooled' ? rgba(HOT, 1) : kind === 'held' ? rgba(JADE, 1) : kind === 'innocent' ? rgba(CREAM, 0.95) : rgba(CREAM, 0.2)
      g.lineWidth = kind === 'fooled' ? 3.4 : kind === 'unknown' ? 1.1 : 2.4
      if (kind !== 'fooled') {
        g.beginPath()
        for (let q = 0; q <= W + 9; q += 9) g.lineTo(q, y(q))
        g.stroke()
        continue
      }
      // snapped: two loose ends that hang and sway
      const cut = W * (0.5 + k * 0.62)
      for (const side of [-1, 1]) {
        const end = cut + side * 34,
          ey = y(end),
          sway = still ? 0 : Math.sin(t * 1.7 + i + side) * 9
        g.beginPath()
        for (let q = side < 0 ? 0 : W; side < 0 ? q < end : q > end; q -= side * 9) g.lineTo(q, y(q))
        g.lineTo(end, ey)
        g.quadraticCurveTo(end - side * 26, ey + 16, end - side * 20 + sway, ey + Math.min(74, H * 0.3))
        g.stroke()
        g.beginPath()
        g.arc(end - side * 20 + sway, ey + Math.min(74, H * 0.3), 4, 0, 7)
        g.fillStyle = rgba(HOT, 1)
        g.fill()
      }
    }
  })
  return (
    <div className="strands">
      <canvas ref={ref} aria-hidden />
      <p className="w key">
        <span className="hot">Snapped: a takeover got past</span>
        {check.stopped_takeovers > 0 && <span className="jade">Green: it stopped a takeover</span>}
        <span>Bright: a genuine customer</span>
        {check.answer_unknown > 0 && <span className="dim">Faint: the answer was not recorded</span>}
      </p>
    </div>
  )
}
