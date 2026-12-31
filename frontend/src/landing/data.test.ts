import { expect, test } from 'vitest'
import page from '../../index.html?raw'
import { after } from '../Onward'
import { pages } from '../Header'
import { stream, tally } from '../stream'
import data from './data.json'

type Row = (string | number)[]
const total = (rows: Row[], robbed: number, column: number) =>
  [1, 0].map((r) => rows.filter((row) => row[robbed] === r && row[column] === 1).length)

test('the 54 lines add up to the final test: caught, then innocent customers questioned', () => {
  expect(data.replies).toHaveLength(54)
  expect(total(data.replies, 3, 4)).toEqual([18, 18]) // AI without memory
  expect(total(data.replies, 3, 5)).toEqual([11, 0]) // keyword search
  expect(total(data.replies, 3, 6)).toEqual([20, 1]) // shared memory
})

test('one clue alone questions many innocent customers, both together question one', () => {
  expect(data.clues).toHaveLength(60)
  expect(total(data.clues, 0, 1)).toEqual([20, 14])
  expect(total(data.clues, 0, 2)).toEqual([20, 11])
  expect(total(data.clues, 0, 3)).toEqual([20, 1])
})

test('every reply that is not in English has a translation', () => {
  for (const [language, , english] of data.replies) expect(english === '').toBe(language === 'en')
})

test('the page keeps its limits, its link to the app, and no inline script', () => {
  expect(page).toContain('It missed all six calls where the scam was new or had changed its steps')
  expect(page).toContain('Every customer, call and bank here is made up')
  expect(page).toContain('href="/app/"')
  expect(page).not.toMatch(/<script(?![^>]*src=)/) // the public demo's security rules refuse one
})

test('the live run on the page is the saved one', () => {
  const { result, calls, events } = stream
  const n = tally(stream, Infinity)
  const robbed = Object.values(result!.cases).filter((c) => c.takeover).length
  expect([events.length, calls.length, robbed]).toEqual([2000, 48, 16])
  expect(page).toContain(`<i>${n.caught}</i> of ${robbed}`)
  expect(page).toContain(`<i>${n.false}</i> of ${calls.length - robbed}`)
  // every miss came before the lesson
  expect(result!.known_caught).toBe(result!.known)
  expect(page).toContain(`The ${robbed - n.caught} it missed came before it had a lesson`)
  expect(robbed - result!.known).toBe(robbed - n.caught)
})

test('every page of the app leads on to another one', () => {
  for (const [id] of pages) for (const stop of after(id)) expect(stop).toBeDefined()
  expect(after('calls').map(([id]) => id)).toEqual([...pages.map(([id]) => id).filter((id) => id !== 'calls'), ''])
})
