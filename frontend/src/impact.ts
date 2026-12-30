// From the numbers of the final test to a bank's own. Rates and 95% ranges are those in README and docs/final-results.md.
export const CAUGHT = { of: '20 of 20', rate: 1, low: 0.84, high: 1 }
export const ASKED = { of: '1 of 40', rate: 1 / 40, low: 0, high: 0.13 }

export interface Bank {
  calls: number // a month, about a new phone, that pass the bank's check
  takeovers: number // of every 1,000 of them
  known: number // percent of the takeovers that repeat a scam the bank has confirmed twice
  loss: number // dollars, for one takeover
}
export const example: Bank = { calls: 10_000, takeovers: 5, known: 50, loss: 3_000 }

export function impact(b: Bank) {
  const robbed = (b.calls * b.takeovers) / 1000
  const known = (robbed * b.known) / 100
  const genuine = b.calls - robbed
  const span = (n: number, r: { rate: number; low: number; high: number }) => ({ value: n * r.rate, low: n * r.low, high: n * r.high })
  const caught = span(known, CAUGHT)
  return { robbed, genuine, caught, asked: span(genuine, ASKED), money: { value: caught.value * b.loss, low: caught.low * b.loss, high: caught.high * b.loss }, missed: robbed - caught.value }
}

/** Rounded the way a person would say it: these are estimates. */
export function about(n: number) {
  if (n < 10) return String(Math.round(n * 10) / 10)
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1)
  return (Math.round(n / step) * step).toLocaleString('en')
}
