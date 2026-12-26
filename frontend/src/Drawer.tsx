// One whole call, opened over the page from the place that was pressed: its chat played back, its events, how it ended.
import { useEffect, useRef } from 'react'
import { longest, place, Wave } from './canvas'
import { usePlayback } from './hooks'
import { Switch } from './parts'
import type { Call } from './story'

export interface Opened {
  call: Call
  x: number
  y: number
  compared?: string // how it stood against the customer it was opened from
}

interface Props {
  opened: Opened
  busy: boolean
  onClose: () => void
  onToggle: (id: string, on: boolean, name: string) => void
}

export default function Drawer({ opened, busy, onClose, onToggle }: Props) {
  const { call, x, y, compared } = opened
  const { item, chat } = call
  const play = usePlayback(chat)
  const close = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    close.current!.focus({ preventScroll: true })
    document.documentElement.style.overflow = 'hidden'
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key !== 'Tab') return
      // keep the keyboard inside the open call
      const all = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')]
      const end = e.shiftKey ? all[0] : all.at(-1)
      if (document.activeElement !== end) return
      e.preventDefault()
      ;(e.shiftKey ? all.at(-1) : all[0])?.focus()
    }
    addEventListener('keydown', key)
    return () => {
      removeEventListener('keydown', key)
      document.documentElement.style.overflow = ''
      back?.focus({ preventScroll: true })
    }
  }, [])
  const name = item.kind === 'open' ? item.name : item.heading
  return (
    <div
      ref={box}
      className={`drawer ${call.outcome}`}
      role="dialog"
      aria-modal="true"
      aria-label={`The call of ${name}`}
      style={{ '--x': `${x}px`, '--y': `${y}px` } as React.CSSProperties}
    >
      <button ref={close} type="button" className="btn shut" onClick={onClose}>
        Close
      </button>
      <div className="w">
        <h2>{name}</h2>
        <p className="lead">
          {item.kind === 'open' ? `On the line now. ${item.result}.` : `${item.verdict}. ${call.note}`}
        </p>
        <div className="two">
          <div>
            <div className="buttons">
              <button type="button" className="btn go" onClick={() => (play.playing ? play.stop() : play.play())} disabled={!chat.length}>
                {play.playing ? 'Pause' : 'Play the call'}
              </button>
            </div>
            <ol className="chat">
              {chat.map((m, i) => (
                <li key={i} className={`${m.from} ${i === play.at ? 'now' : ''}`}>
                  <button type="button" onClick={() => play.goTo(i)}>
                    <span className="who">{m.from === 'bank' ? 'The bank' : item.kind === 'open' ? item.name : 'The customer'}</span>
                    <span lang={m.lang}>{m.text}</span>
                    {m.english && <span className="english">{m.english}</span>}
                  </button>
                </li>
              ))}
              {!chat.length && <li>Chat not recorded.</li>}
            </ol>
          </div>
          <div>
            <h3>What happened on the account</h3>
            <Wave name={name} marks={item.marks} at={place(item.marks, longest([item.marks]))} tone={call.outcome === 'takeover' ? 'hot' : call.outcome === 'genuine' ? 'jade' : 'sun'} />
            <ul className="events">
              {item.marks.map((m) => (
                <li key={m.id}>
                  <strong>{m.long}</strong> {m.when}
                </li>
              ))}
            </ul>
            <dl>
              {compared && (
                <>
                  <dt>Against the customer on the line</dt>
                  <dd>{compared}</dd>
                </>
              )}
              <dt>The reason, as the agent read it</dt>
              <dd>{call.reason}</dd>
              <dt>Case</dt>
              <dd>{item.id}</dd>
              <dt>Meko id</dt>
              <dd>{call.mekoId}</dd>
            </dl>
            {item.kind === 'past' && item.switchable && (
              <p className="keep">
                The bank remembers this call:{' '}
                <Switch name={item.id} on={!item.off} busy={busy} onToggle={() => onToggle(item.id, item.off, `the call of ${item.heading}`)} />
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
