// Small pieces shared by the stage and the evidence section.
export function Switch({ name, on, onToggle }: { name: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Use memory: ${name}`}
      onClick={onToggle}
      className="inline-flex min-h-7 shrink-0 items-center gap-2"
    >
      <span aria-hidden className={`flex h-4 w-8 rounded-full border border-ink p-px ${on ? 'justify-end' : ''}`}>
        <span className={`size-3 rounded-full ${on ? 'bg-ink' : 'border border-ink'}`} />
      </span>
      <span>{on ? 'On' : 'Off'}</span>
    </button>
  )
}
