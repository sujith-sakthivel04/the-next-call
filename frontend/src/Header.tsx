// The same header as the landing page: its lower edge is a live phone line, with a pulse under where you are.
import { useEffect, useRef, useState } from 'react'
import type { Source } from './api'
import { useCanvas } from './canvas'
import { ac, note, toggleSound } from './look/sound'
import { clamp, still, t } from './look/util'
import { Choice } from './parts'

export type Page = 'dial' | 'calls' | 'agents' | 'stream' | 'fool' | 'poison' | 'impact' | 'memory' | 'questions' | 'decisions'
export const pages: [Page, string][] = [
  ['dial', 'Dial anything'],
  ['calls', 'Calls'],
  ['agents', 'Agents'],
  ['stream', 'Stream'],
  ['fool', 'Fool it'],
  ['poison', 'Poison it'],
  ['impact', 'Impact'],
  ['memory', 'Memory'],
  ['questions', 'Questions'],
  ['decisions', 'Decisions'],
]

interface Props {
  page: Page
  source: Source
  onSource: (source: Source) => void
  reset: string | null // null: nothing to reset
  onReset: () => void
}

const sources: [Source, string][] = [
  ['live', 'Recorded live run'],
  ['sample', 'Sample data'],
]

export default function Header({ page, source, onSource, reset, onReset }: Props) {
  const [menu, setMenu] = useState(false)
  const [sound, setSound] = useState(!!ac)
  const [solid, setSolid] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const over = useRef<HTMLElement | null>(null)
  const pulse = useRef({ x: 0, v: 0 })
  useEffect(() => {
    const scroll = () => setSolid(scrollY > 30)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    scroll()
    addEventListener('scroll', scroll, { passive: true })
    addEventListener('keydown', key)
    return () => {
      removeEventListener('scroll', scroll)
      removeEventListener('keydown', key)
    }
  }, [])
  const wire = useCanvas(({ g, W, H, dt }) => {
    const p = pulse.current,
      at = over.current ?? nav.current!.querySelector<HTMLElement>('.at'),
      r = nav.current!.offsetParent && at?.getBoundingClientRect(),
      goal = r ? r.left + r.width / 2 : 68
    if (still || !p.x) p.x = goal
    else {
      p.v += ((goal - p.x) * 130 - p.v * 15) * dt
      p.x += p.v * dt
    }
    const done = clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight), 0, 1) * W,
      y = (q: number) => H / 2 - Math.exp(-(((q - p.x) / 15) ** 2)) * 13 + Math.exp(-(((q - p.x - 26) / 9) ** 2)) * 5 + (still ? 0 : Math.sin(q * 0.02 + t * 2) * 0.6)
    for (const [to, colour, width] of [
      [W, 'rgba(255,244,220,.6)', 2],
      [done, '#ff7a59', 3],
    ] as const) {
      if (to <= 0) continue
      g.beginPath()
      for (let q = 0; q <= to; q += 4) g.lineTo(q, y(q))
      g.strokeStyle = colour
      g.lineWidth = width
      g.lineJoin = 'round'
      g.stroke()
    }
  })
  return (
    <>
      <header id="hd" className={solid ? 'solid' : ''}>
        <div id="wire">
          <canvas ref={wire} aria-hidden />
        </div>
        <a id="brand" className="w" href="/" title="Back to the front page">
          <svg className="hand" viewBox="0 0 26 26" width="26" height="26" aria-hidden>
            <path d="M7 5C1 11 1 15 7 21" transform="rotate(-38 13 13) translate(5 0)" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
            <g transform="rotate(-38 13 13) translate(5 0)" fill="currentColor">
              <circle cx="8.6" cy="5" r="4" />
              <circle cx="8.6" cy="21" r="4" />
            </g>
          </svg>
          The Next Call
        </a>
        <nav ref={nav} aria-label="Pages">
          {pages.filter(([id]) => id !== 'poison' && id !== 'dial').map(([id, name]) => (
            <a
              key={id}
              href={`#${id}`}
              className={page === id || (page === 'poison' && id === 'fool') ? 'at' : ''}
              aria-current={page === id ? 'page' : undefined}
              onPointerEnter={(e) => {
                over.current = e.currentTarget
                note(10, 0.04, 0.5)
              }}
              onPointerLeave={() => (over.current = null)}
            >
              {name}
            </a>
          ))}
        </nav>
        <div className="from">
          <Choice label="Where the data comes from" value={source} onChange={onSource} options={sources} />
        </div>
        {reset && (
          <button type="button" className="link reset" onClick={onReset}>
            {reset}
          </button>
        )}
        <button type="button" className="where" onClick={() => setMenu(!menu)} aria-label={`Data: ${sources.find(([id]) => id === source)![1]}. Change it in the menu.`}>
          {sources.find(([id]) => id === source)![1]}
        </button>
        <button id="snd" type="button" aria-pressed={sound} aria-label="Sound" onClick={() => setSound(toggleSound())}>
          <i aria-hidden>
            <s />
            <s />
            <s />
            <s />
          </i>
        </button>
        <button id="menu" type="button" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {menu ? 'Close' : 'Menu'}
        </button>
      </header>
      <div id="sheet" className={menu ? 'on' : ''}>
        {pages.map(([id, name]) => (
          <a key={id} href={`#${id}`} onClick={() => setMenu(false)}>
            {name}
          </a>
        ))}
        <a href="/">Front page</a>
        <Choice label="Where the data comes from, in the menu" value={source} onChange={(s) => (onSource(s), setMenu(false))} options={sources} />
        {reset && (
          <button type="button" className="btn" onClick={() => (onReset(), setMenu(false))}>
            {reset}
          </button>
        )}
      </div>
    </>
  )
}
