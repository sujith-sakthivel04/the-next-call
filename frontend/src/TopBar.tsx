import { steps } from './stage'

interface Props {
  step: number
  onStep: (step: number) => void
  onReset: () => void
}

export default function TopBar({ step, onStep, onReset }: Props) {
  return (
    <header className="sticky top-0 z-10 border-b border-rule bg-paper">
      <div className="page flex min-h-14 flex-wrap items-center gap-x-8 gap-y-1 py-2">
        <h1 className="text-xl font-semibold">The Next Call</h1>
        <nav aria-label="Steps" className="flex gap-x-1 max-md:order-last max-md:w-full max-md:justify-between">
          {steps.map((s, i) => (
            <button
              key={s.name}
              type="button"
              aria-current={step === i + 1 ? 'step' : undefined}
              aria-label={`Step ${i + 1}: ${s.name}`}
              onClick={() => onStep(i + 1)}
              className={`border-b-2 px-3 py-1 transition-colors duration-200 ${step === i + 1 ? 'border-ink font-semibold' : 'border-transparent'}`}
            >
              {i + 1}
              <span className={step === i + 1 ? '' : 'max-md:hidden'}> {s.name}</span>
            </button>
          ))}
        </nav>
        <p className="ml-auto font-bold">Sample data</p>
        <button type="button" onClick={onReset} className="underline underline-offset-4">Reset</button>
      </div>
    </header>
  )
}
