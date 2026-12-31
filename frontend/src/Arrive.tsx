// You dialled a number: this finds the thing you asked for on its page, lights it up, and says what to do with it.
import { useEffect } from 'react'
import { nextLine, tried, type Go, type Line } from './dial'
import type { OnGo } from './Dial'
import { still } from './look/util'

export interface Asked {
  n: number // each asking is new, also for the same thing
  line: Line
  go: Go
}

export default function Arrive({ asked, onGo, onClose }: { asked: Asked; onGo: OnGo; onClose: () => void }) {
  const { line, go } = asked
  useEffect(() => {
    if (!go.at) return
    let lit: Element | null = null,
      tries = 0
    // The page may still be opening, or loading its data.
    let timer = setTimeout(function look() {
      lit = document.querySelector(go.at!)
      if (!lit) {
        if (tries++ < 60) timer = setTimeout(look, 150)
        return
      }
      const tall = lit.getBoundingClientRect().height > innerHeight * 0.7
      if (!lit.closest('#hd')) lit.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: tall ? 'start' : 'center' })
      lit.classList.add('here')
      timer = setTimeout(() => lit?.classList.remove('here'), 5000)
    }, 250)
    return () => {
      clearTimeout(timer)
      lit?.classList.remove('here')
    }
  }, [asked.n])
  const next = nextLine(line.digit, tried())
  return (
    <div className="caption arrived" role="status" style={{ '--own': `rgb(${line.colour})` } as React.CSSProperties}>
      <b aria-hidden>{line.digit}</b>
      <p>
        <strong>{go.name}</strong> {go.hint}
      </p>
      <div className="buttons">
        <a className="btn" href="#dial">
          All features
        </a>
        {next && (
          <a className="btn" href={`#${next.go.page}`} title={next.go.name} onClick={() => onGo(next, next.go)}>
            Next: {next.digit}
          </a>
        )}
        <button type="button" className="btn" aria-label="Close this note" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
