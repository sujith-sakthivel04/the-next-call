// Stays on screen: where you are, that the data is invented, and both recommendations.
import { useEffect, useRef } from 'react'
import { openCases } from './data'
import type { View } from './view'

const sections = [
  ['opening', 'Opening'],
  ['conversation', 'Conversation'],
  ['learned', 'Learned'],
  ['why', 'Why'],
]

interface Props {
  view: View
  onReset: () => void
  onPoint: (pointing: boolean) => void
}

export default function Header({ view, onReset, onPoint }: Props) {
  const ref = useRef<HTMLElement>(null)
  // Anchor links must stop below the header, whose height depends on the screen width.
  useEffect(() => {
    const watch = new ResizeObserver(() =>
      document.documentElement.style.setProperty('--header', `${ref.current!.offsetHeight}px`),
    )
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [])

  return (
    <header ref={ref} className="sticky top-0 z-10 border-b border-rule bg-paper">
      <div className="page flex flex-wrap items-center gap-x-8 gap-y-1 py-2">
        <a href="#opening" className="text-xl font-semibold">The Next Call</a>
        <nav aria-label="Sections" className="flex flex-wrap gap-x-6 max-md:order-last max-md:w-full max-md:justify-between">
          {sections.map(([id, name]) => (
            <a key={id} href={`#${id}`} className="underline-offset-8 hover:underline">{name}</a>
          ))}
        </nav>
        <p className="ml-auto font-bold">
          Sample data<span className="font-normal max-lg:hidden"> · not connected to Meko or Gemini</span>
        </p>
        <button type="button" onClick={onReset} className="underline underline-offset-4">Reset</button>
      </div>

      <div className="border-t border-rule">
        <div className="page grid grid-cols-2 gap-x-6 py-2">
          {openCases.map((c) => {
            const flagged = view.flagged(c)
            const changed = flagged || view.undone(c)
            const point = c.name === 'Elena' ? onPoint : undefined
            return (
              <a
                key={c.id}
                href="#why"
                data-rec={c.name}
                onMouseEnter={() => point?.(true)}
                onMouseLeave={() => point?.(false)}
                onFocus={() => point?.(true)}
                onBlur={() => point?.(false)}
                className="leading-snug"
              >
                <span key={`${flagged}-${changed}`} className={`flex flex-wrap items-baseline gap-x-3 ${changed ? 'just-changed' : ''}`}>
                  <span className="font-semibold">{c.name}</span>
                  <span className={changed ? 'font-semibold text-changed' : ''}>
                    {flagged ? 'Ask another question' : 'Keep monitoring'}
                  </span>
                  {changed && (
                    <span className="text-muted">
                      Was: <s>{flagged ? 'Keep monitoring' : 'Ask another question'}</s>
                    </span>
                  )}
                </span>
              </a>
            )
          })}
        </div>
      </div>
    </header>
  )
}
