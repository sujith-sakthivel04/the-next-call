// The receiver, in the app: lift it for the dial. It rings by itself with a feature that you have not tried yet.
import { useEffect, useRef } from 'react'
import { lines, nextLine, tried } from './dial'
import type { OnGo } from './Dial'
import type { Page } from './Header'
import { painters } from './look/loop'
import { makeReceiver } from './look/receiver'

const AFTER = 25 // seconds on a page before it rings, once a page
const ENOUGH = 2 // after so many calls that were not taken, it stays quiet in this tab
const KEY = 'refused'
const refused = () => {
  try {
    return Number(sessionStorage.getItem(KEY)) || 0
  } catch {
    return 0
  }
}

/** Who calls next: the first number not tried yet that is not on this page. */
export function caller(page: Page, done = tried()) {
  const here = lines.filter((l) => l.go.page === page).map((l) => l.digit)
  return nextLine(here.at(-1) ?? null, [...done, ...here])
}

export default function Phone({ page, away, onGo }: { page: Page; away: boolean; onGo: OnGo }) {
  const phone = useRef<ReturnType<typeof makeReceiver> | null>(null)
  const go = useRef(onGo)
  go.current = onGo
  useEffect(() => {
    const made = (phone.current = makeReceiver({
      label: 'Dial anything',
      name: 'Dial anything: everything this app can do',
      href: '#dial',
      answer: () => (location.hash = 'dial'),
    }))
    painters.add(made.draw)
    return () => {
      painters.delete(made.draw)
      made.remove()
    }
  }, [])
  useEffect(() => phone.current!.show(!away), [away])
  useEffect(() => {
    if (away) return
    let seconds = 0,
      last = scrollY
    const timer = setInterval(() => {
      const moving = Math.abs(scrollY - last) > 2
      last = scrollY
      if (document.hidden) return
      seconds++
      const end = scrollY + innerHeight > document.documentElement.scrollHeight - 60 && seconds > 8
      // not while you scroll, type, or listen to a call
      if ((seconds < AFTER && !end) || moving || document.querySelector('.line.open, #sheet.on, input[type=search]:focus')) return
      clearInterval(timer)
      const line = refused() < ENOUGH && caller(page)
      if (!line) return
      phone.current!.call({
        title: `${line.go.name}${/[?.]$/.test(line.go.name) ? '' : '.'}`,
        text: `Number ${line.digit} is calling. ${line.what}`,
        colour: line.colour,
        href: `#${line.go.page}`,
        answer() {
          go.current(line, line.go)
          location.hash = line.go.page
        },
        ended() {
          try {
            sessionStorage.setItem(KEY, String(refused() + 1))
          } catch {
            // it may ring once more on another page
          }
        },
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [page, away])
  return null
}
