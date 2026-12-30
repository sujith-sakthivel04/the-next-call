// Small pieces that several parts of the app share.
import type { ReactNode } from 'react'
import { note } from './look/sound'
import type { FalseAlarm } from './story'

export function Switch({ name, on, busy, onToggle }: { name: string; on: boolean; busy?: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={on}
      aria-label={`Use memory: ${name}`}
      disabled={busy}
      onClick={() => {
        note(on ? 3 : 9)
        onToggle()
      }}
    >
      <i aria-hidden />
      {on ? 'On' : 'Off'}
    </button>
  )
}

/** One choice out of a few, in the shape of the landing page's method picker. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: [T, ReactNode][]; value: T | null; onChange: (value: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === value}
          onClick={() => {
            note(8, 0.07)
            onChange(id)
          }}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** Where a part's facts come from, and what it leaves out. */
/** The two ways a visitor can attack: the bank, or what it remembers. */
export const Scams = ({ at }: { at: 'fool' | 'poison' }) => (
  <nav className="scams" aria-label="Ways to attack">
    <a href="#fool" aria-current={at === 'fool' ? 'page' : undefined}>
      Fool the agents
    </a>
    <a href="#poison" aria-current={at === 'poison' ? 'page' : undefined}>
      Poison the memory
    </a>
  </nav>
)

export const Source = ({ children }: { children: ReactNode }) => <p className="source">{children}</p>

/** Words in another language, then in English. */
export function Quote({ words, lang, className = '' }: { words: { text: string; english?: string }; lang?: string; className?: string }) {
  return (
    <div className={`quote ${className}`}>
      <p lang={lang}>“{words.text}”</p>
      {words.english && <p className="english">{words.english}</p>}
    </div>
  )
}

/** Says that a recommendation on screen is wrong, why the agents gave it, and how often that happened in the test. */
export function FalseAlarmNote({ of }: { of: FalseAlarm }) {
  return (
    <aside className="false-alarm" aria-label={`${of.name} is a false alarm`}>
      <h3>{of.name} is a false alarm.</h3>
      <p>
        {of.name} really bought a new phone, so asking again is a mistake. We wrote this synthetic case, so we know. The agents did not, and their
        result is shown uncorrected.
      </p>
      {of.reasons.length ? (
        of.reasons.map((r) => (
          <p key={r.about}>
            Gemini’s reason for matching {r.about}: <q>{r.why}</q>
          </p>
        ))
      ) : (
        <p>Gemini’s reason: not recorded.</p>
      )}
      <p className="small">In the final test, this way of comparing raised 1 false alarm among 40 genuine customers.</p>
    </aside>
  )
}
