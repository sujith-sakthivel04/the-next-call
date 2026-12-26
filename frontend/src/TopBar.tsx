import type { Source } from './api'
import { steps } from './stage'

export type Page = 'steps' | 'questions' | 'decisions'

interface Props {
  step: number
  onStep: (step: number) => void
  onReset: () => void
  source: Source
  onSource: (source: Source) => void
  reset: string | null // null: this source cannot be reset from here
  page: Page
  onPage: (page: Page) => void
}

const pages: [Page, string][] = [
  ['questions', 'Questions'],
  ['decisions', 'Decisions'],
]

const sources: [Source, string][] = [
  ['sample', 'Sample data'],
  ['live', 'Recorded live run'],
]

export default function TopBar({ step: current, onStep, onReset, source, onSource, reset, page, onPage }: Props) {
  const step = page === 'steps' ? current : 0 // no step is current on the other pages
  return (
    <header className="sticky top-0 z-10 border-b border-rule bg-paper">
      <div className="page flex min-h-14 flex-wrap items-center gap-x-5 gap-y-1 min-[1400px]:gap-x-8 py-2">
        <h1 className="text-xl font-semibold">
          <a href="/">The Next Call</a>
        </h1>
        <nav aria-label="Steps and pages" className="flex gap-x-1 max-md:order-last max-md:w-full max-md:justify-between">
          {steps.map((s, i) => (
            <button
              key={s.name}
              type="button"
              aria-current={step === i + 1 ? 'step' : undefined}
              aria-label={`Step ${i + 1}: ${s.name}`}
              onClick={() => onStep(i + 1)}
              className={`border-b-2 px-2 py-1 transition-colors duration-200 min-[1400px]:px-3 ${step === i + 1 ? 'border-ink font-semibold' : 'border-transparent'}`}
            >
              {i + 1}
              {/* On a phone the live view has two more pages, so there is no room for a step's name. */}
              <span className={step === i + 1 && source === 'sample' ? '' : 'max-md:hidden'}> {s.name}</span>
            </button>
          ))}
          {/* The sample data has no record of questions or of agents' steps, so there is nothing to show for it. */}
          {source === 'live' &&
            pages.map(([id, label], i) => (
              <button
                key={id}
                type="button"
                aria-current={page === id ? 'page' : undefined}
                onClick={() => onPage(id)}
                className={`border-b-2 px-2 py-1 transition-colors duration-200 min-[1400px]:px-3 ${i === 0 ? 'md:ml-4' : ''} ${page === id ? 'border-ink font-semibold' : 'border-transparent'}`}
              >
                {label}
              </button>
            ))}
        </nav>
        <div role="group" aria-label="Data source" className="ml-auto flex gap-x-4">
          {sources.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={source === id}
              onClick={() => onSource(id)}
              className={`border-b-2 py-1 ${source === id ? 'border-ink font-bold' : 'border-transparent text-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {/* The recorded run has no reset, since the backend's reset would wipe it. The public demo has copies. */}
        {reset && (
          <button type="button" onClick={onReset} className="underline underline-offset-4">{reset}</button>
        )}
      </div>
    </header>
  )
}
