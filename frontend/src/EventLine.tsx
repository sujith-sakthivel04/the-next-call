// One case drawn as a line, with a tall mark for each account event.
import { useEffect, useRef, useState } from 'react'
import { eventText, type AccountEvent } from './data'
import { positions } from './timeline'

interface Props {
  events: AccountEvent[]
  span?: number // minutes the full line stands for; its own length if left out
  marked?: boolean // the bank recognized these events
  label: string
}

const move = 'transition-[left,transform,color,background-color] duration-700 ease-in-out motion-reduce:transition-none'

export default function EventLine({ events, span, marked = false, label }: Props) {
  const at = positions(events, span)
  const mark = marked ? 'bg-changed' : 'bg-ink'
  return (
    <div>
      {/* Wide screens: labels hang under their marks. */}
      <div className="relative h-[4.75rem] max-lg:h-9" aria-hidden>
        <span className="absolute inset-x-0 top-4 h-px bg-rule" />
        {events.map((e, i) => (
          <div key={e.id}>
            <span
              data-mark={e.id}
              className={`absolute top-0 h-8 w-0.5 ${mark} ${move}`}
              style={{ left: `calc(${at[i]} * (100% - 2px))` }}
            />
            <span
              data-label
              className={`absolute top-9 whitespace-nowrap leading-tight ${move} ${marked ? 'text-changed' : ''}`}
              style={{ left: `${at[i] * 100}%`, transform: `translateX(${at[i] > 0.75 ? '-100%' : '0'})` }}
            >
              <span className="block max-lg:hidden">{eventText[e.type]}</span>
              <span className="block text-muted max-lg:hidden">{e.time}</span>
            </span>
          </div>
        ))}
      </div>
      {/* Narrower screens and screen readers: the same events as a list. */}
      <ol aria-label={label} className="lg:sr-only">
        {events.map((e) => (
          <li key={e.id} className="flex justify-between gap-3">
            <span className={marked ? 'text-changed' : ''}>{eventText[e.type]}</span>
            <span className="text-muted">{e.time}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** True while the element is on screen, so a change is animated where the viewer can see it. */
export function useOnScreen() {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.intersectionRatio >= 0.35), {
      threshold: [0, 0.35],
    })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [])
  return [ref, seen] as const
}
