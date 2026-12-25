// One case's account events as marks on a line.
import { eventText, type Case, type EventType } from './data'
import { shortName } from './stage'
import { positions } from './timeline'

interface Props {
  item: Case
  span: number // minutes the line stands for, while spacing shows time
  even: number[] | null // equal spacing, once time is removed
  column: 'head' | 'body' | null // part of the three straight columns
  orange: boolean
  dropped: boolean
  hot: EventType | null
  onHot: (type: EventType | null) => void
  focusable: (type: EventType, event: string) => boolean
}

export default function Line({ item, span, even, column, orange, dropped, hot, onHot, focusable }: Props) {
  const at = even ?? positions(item.events, span)
  /** Where a label sits against its mark: after it, centred on it, or before it. */
  const anchor = (x: number) => (x > 0.75 ? 'right' : even && x > 0 ? 'center' : 'left')
  return (
    <div
      className={`relative h-full min-h-[calc(var(--mark)+var(--label))] ${dropped ? 'translate-y-3 opacity-0' : ''} ease-scene transition-[opacity,translate] duration-300`}
      inert={dropped}
    >
      <span
        aria-hidden
        className={`absolute inset-x-0 top-[calc(var(--mark)/2+0.25rem)] h-px bg-rule transition-opacity duration-300 ${column ? 'opacity-0' : ''}`}
      />
      {item.events.map((e, i) => {
        const x = at[i] ?? 0
        const lit = hot === e.type
        const label = !column || column === 'head'
        return (
          <span key={e.id}>
            <button
              type="button"
              data-mark={e.id}
              tabIndex={focusable(e.type, e.id) ? 0 : -1}
              aria-label={`${eventText[e.type]}, ${item.id}, ${e.time}`}
              onMouseEnter={() => onHot(e.type)}
              onMouseLeave={() => onHot(null)}
              onFocus={() => onHot(e.type)}
              onBlur={() => onHot(null)}
              className="ease-snap absolute flex w-4 -translate-x-1/2 cursor-default justify-center transition-[left,top,height] duration-[800ms] motion-reduce:transition-none"
              style={{
                left: `calc(0.5rem + ${x} * (100% - 1rem))`,
                top: column === 'head' ? 'var(--label)' : column === 'body' ? 0 : '0.25rem',
                height: column === 'head' ? 'calc(100% - var(--label))' : column === 'body' ? '100%' : 'var(--mark)',
              }}
            >
              <span
                className={`h-full transition-[background-color,width] duration-[400ms] motion-reduce:transition-none ${lit || orange ? 'w-1.5' : 'w-0.5'} ${orange ? 'bg-changed' : 'bg-ink'}`}
                style={{ transitionDelay: orange ? `${i * 250}ms` : '0ms' }}
              />
            </button>
            <span
              aria-hidden
              data-label={label ? '' : undefined}
              className={`ease-snap pointer-events-none absolute whitespace-nowrap max-[80rem]:w-min max-[80rem]:whitespace-normal leading-tight transition-[left,top,opacity,translate] duration-[800ms] motion-reduce:transition-none ${label ? '' : 'opacity-0'} ${lit ? 'font-bold' : ''}`}
              style={{
                left: `calc(0.5rem + ${x} * (100% - 1rem))`,
                top: column === 'head' ? '0.25rem' : 'calc(var(--mark) + 0.4rem)',
                textAlign: anchor(x),
                translate: { left: '0 0', center: '-50% 0', right: '-100% 0' }[anchor(x)],
              }}
            >
              {shortName[e.type]}
            </span>
          </span>
        )
      })}
    </div>
  )
}
