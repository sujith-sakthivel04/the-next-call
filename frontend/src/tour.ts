// The guided story: it scrolls through the app by itself, one caption at a time, and stops as soon as you do anything.
import { useEffect, useState } from 'react'
import { speak } from './look/sound'
import type { Story } from './story'

export type Part = 'answer' | 'remember' | 'compare' | 'decide'
export interface Stop {
  part: Part
  search?: boolean
  seconds: number
  say: string
}

/** What is said comes from what is on screen, so it stays true for whatever data is loaded. */
export function tourStops(story: Story, calls: number): Stop[] {
  const who = story.open.find((c) => c.id === story.chosen)!
  const alike = story.considered.filter((c) => c.joins && !c.off)
  const { lesson } = story
  return [
    { part: 'answer', seconds: 14, say: `${who.name} is on the line. The bank asks its question, and ${who.name} says yes.` },
    { part: 'remember', seconds: 7, say: `One yes proves nothing. But ${calls} finished calls are on record, in several languages.` },
    { part: 'remember', search: true, seconds: 8, say: `The bank looks for the calls most like this one. ${story.considered.length} come back.` },
    {
      part: 'compare',
      seconds: 9,
      say: alike.length
        ? `Take the time away and look at the order. ${alike.length} of them match: the same reason, the same steps.`
        : 'Take the time away and look at the order. None of them match.',
    },
    {
      part: 'decide',
      seconds: 11,
      say: lesson.ask
        ? `So the bank recommends one better question: ${lesson.ask.question}${story.falseAlarm ? ` For ${story.falseAlarm.name} that is a false alarm, and we show it.` : ''}`
        : lesson.canApprove
          ? 'Now it is your turn. Hold the button to approve what the bank has learned.'
          : story.needPerson?.length
            ? `The agents could not settle this. A person must look at the case of ${story.needPerson.map((c) => c.name).join(' and ')}.`
            : 'Nobody is asked anything more, because the lesson is not in use.',
    },
  ]
}

export function useTour(stops: Stop[]) {
  const [at, setAt] = useState<number | null>(null)
  const stop = at === null ? undefined : stops[at]
  useEffect(() => {
    if (!stop) return
    document.getElementById(stop.part)?.scrollIntoView({ behavior: 'smooth' })
    // In the first part the call itself is heard instead.
    if (at) speak({ text: stop.say, lang: 'en' })
    const timer = setTimeout(() => setAt(at! < stops.length - 1 ? at! + 1 : null), stop.seconds * 1000)
    const quit = (e: Event) => {
      if (!(e.target as Element | null)?.closest?.('.caption')) setAt(null)
    }
    const kinds = ['wheel', 'touchmove', 'pointerdown', 'keydown']
    kinds.forEach((k) => addEventListener(k, quit, { passive: true }))
    return () => {
      clearTimeout(timer)
      kinds.forEach((k) => removeEventListener(k, quit))
    }
  }, [at])
  return { at, stop, start: () => setAt(0), quit: () => setAt(null) }
}
