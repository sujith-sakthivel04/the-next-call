// Small pieces that several parts of the app share.
import type { ReactNode } from 'react'
import { note } from './look/sound'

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
