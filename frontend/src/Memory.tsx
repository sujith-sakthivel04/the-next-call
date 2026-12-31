// Everything on record: the lessons, and every finished call, to search, filter and open.
import { useMemo, useState } from 'react'
import { API, dateTime, NOT_RECORDED, type ApiLearnings, type Live } from './api'
import { bump, Floor, longest, place } from './canvas'
import { Choice, Source } from './parts'
import type { Show } from './Remember'
import type { Call, Item, Story } from './story'
import Loud from './Loud'

interface Props {
  story: Story
  past: Call[]
  live: Live | null
  onOpen: (call: Call, e: { clientX: number; clientY: number }) => void
}

const FEW = 10 // so that what was learned from them is not a long way down

export default function Memory({ story, past, live, onOpen }: Props) {
  const [text, setText] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [all, setAll] = useState(false)
  const [language, setLanguage] = useState('all')
  const languages = useMemo(() => [...new Set(past.map((c) => c.item.language))], [past])
  const wanted = text.trim().toLowerCase()
  const found = past.filter(
    (c) =>
      (show === 'all' || c.outcome === show) &&
      (language === 'all' || c.item.language === language) &&
      [c.item.id, c.item.heading, c.note, c.reason, ...c.item.marks.map((m) => m.long), ...c.chat.flatMap((m) => [m.text, m.english ?? ''])]
        .join(' ')
        .toLowerCase()
        .includes(wanted),
  )
  return (
    <section id="memory" className="part page">
      <Floor top colour="#04110f" />
      <div className="w">
        <Loud text="Everything the bank remembers." />
        <p className="lead">{past.length} finished calls. Search them by word, event, case or language, then press one to open it.</p>
        <div className="finder">
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Try “screen” or “password”" aria-label="Search the finished calls" />
          <Choice label="Outcome" value={show} onChange={setShow} options={[['all', 'All'], ['takeover', 'Takeovers'], ['genuine', 'Genuine']]} />
          <Choice label="Language" value={language} onChange={setLanguage} options={[['all', 'Any language'], ...languages.map((l): [string, string] => [l, l])]} />
        </div>
        <p role="status" className="count">
          <b>{found.length}</b> {found.length === 1 ? 'call' : 'calls'}
        </p>
        <ul className="calls">
          {(all ? found : found.slice(0, FEW)).map((c) => (
            <li key={c.item.id} className={`${c.outcome} ${c.item.off ? 'off' : ''}`}>
              <button type="button" data-cur="Open" onClick={(e) => onOpen(c, e)}>
                <span className="when">
                  <strong>{c.item.heading}</strong>
                  <span className="verdict">
                    {c.item.verdict}
                    {c.item.off && ', switched off'}
                  </span>
                </span>
                <span className="words">
                  <span lang={c.item.lang}>“{c.line.text}”</span>
                  {c.line.english && <span className="english">{c.line.english}</span>}
                </span>
                <Trace item={c.item} />
              </button>
            </li>
          ))}
        </ul>
        {!all && found.length > FEW && (
          <button type="button" className="btn" onClick={() => setAll(true)}>
            Show {found.length - FEW} more
          </button>
        )}
        {!found.length && <p className="nothing">No call on record fits that.</p>}
        <Loud as="h2" className="again" text="What it learned from them" />
        {live ? live.lessons.map((l) => <Lesson key={l.id} live={live} id={l.id} />) : <p className="lesson">{story.lesson.text}</p>}
        {live && !live.lessons.length && <p>Lessons: {NOT_RECORDED}.</p>}
        {live && <Learnings of={live.learnings ?? null} />}
      </div>
      <Source>All of it is synthetic data. Events are drawn by their real minutes, each call on its own scale.</Source>
    </section>
  )
}

/** Meko's own measure of its searches. Its advice is shown to people, and no agent reads it. */
function Learnings({ of }: { of: ApiLearnings | null }) {
  return (
    <>
      <Loud as="h2" className="again" text="How well its search works" />
      {of ? (
        <article className="lesson learnings">
          <p>
            {of.searches
              ? `Meko counted ${of.searches} playbook ${of.searches === 1 ? 'search' : 'searches'}. ${of.strong} found a strong match.`
              : 'Meko had not counted any playbook searches yet.'}
          </p>
          <dl>
            <dt>Match</dt>
            <dd>
              {of.bands.high} strong, {of.bands.mid} middling, {of.bands.low} weak
            </dd>
            <dt>Meko suggests</dt>
            <dd>{of.to_do.join('. ') || 'Nothing to improve'}</dd>
            <dt>Asked</dt>
            <dd>{dateTime(of.read_at)}</dd>
          </dl>
        </article>
      ) : (
        <p>Meko’s view of its own searches: {NOT_RECORDED} in this run.</p>
      )}
    </>
  )
}

/** A call's events, small and still: up to 85 of these are on the page at once. */
export function Trace({ item }: { item: Item }) {
  const at = place(item.marks, longest([item.marks])).map((v) => 8 + v * 264)
  let d = 'M0 34'
  for (let q = 2; q <= 280; q += 2) d += `L${q} ${(34 - bump(q, at, 5, 26)).toFixed(1)}`
  return (
    <svg className="trace" viewBox="0 0 280 40" preserveAspectRatio="none" role="img" aria-label={item.marks.map((m) => m.short).join(', then ')}>
      <path d={d} pathLength={1} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Lesson({ live, id }: { live: Live; id: string }) {
  const l = live.lessons.find((x) => x.id === id)!
  const saved = Object.values(live.explained).flatMap((e) => e.memories ?? []).find((m) => m.subject_id === id && m.kind === 'lesson')
  return (
    <article className="lesson">
      <p>{l.statement ?? NOT_RECORDED}</p>
      <dl>
        <dt>{l.id}</dt>
        <dd>{l.status ?? NOT_RECORDED}</dd>
        <dt>Approved by</dt>
        <dd>
          {l.approval?.approved_by ?? NOT_RECORDED}, {dateTime(l.approval?.approved_at)}
        </dd>
        <dt>Learned from</dt>
        <dd>
          {l.supporting_cases?.map((s) => s.case_id).join(', ') || NOT_RECORDED}. {l.incident_count ?? NOT_RECORDED} of {l.incidents_needed ?? NOT_RECORDED} separate incidents needed.
        </dd>
        <dt>Asks instead</dt>
        <dd>“{l.next_question ?? NOT_RECORDED}”</dd>
        <dt>Meko id</dt>
        <dd>{saved?.meko_id ?? NOT_RECORDED}</dd>
        <dt>Case report</dt>
        <dd>
          {l.report ? (
            <a href={`${API}/lessons/${encodeURIComponent(l.id)}/report`} target="_blank" rel="noreferrer">
              {l.report.filename}
            </a>
          ) : (
            NOT_RECORDED
          )}
        </dd>
        {l.last_change && (
          <>
            <dt>Last change</dt>
            <dd>
              {l.last_change.status.replace('_', ' ')} by {l.last_change.changed_by ?? NOT_RECORDED}, {dateTime(l.last_change.changed_at)}: {l.last_change.reason ?? NOT_RECORDED}
            </dd>
          </>
        )}
      </dl>
    </article>
  )
}
