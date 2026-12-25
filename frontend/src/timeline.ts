// Where each account event sits on a case's line. Positions come only from event times.
import type { AccountEvent } from './data'

/** Sample times are written like "24 Dec 13:52", all in 2026. */
export function minutes(time: string) {
  return Date.parse(time.replace(/^(\d+ \w+)/, '$1 2026')) / 60_000
}

/** Minutes from the first event to the last. */
export function duration(events: AccountEvent[]) {
  return minutes(events[events.length - 1].time) - minutes(events[0].time)
}

/** Each event as a fraction of a line that is `span` minutes long, starting at the first event. */
export function positions(events: AccountEvent[], span = duration(events)) {
  const start = minutes(events[0].time)
  return events.map((e) => (span === 0 ? 0 : (minutes(e.time) - start) / span))
}
