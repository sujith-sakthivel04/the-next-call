// Where to go next. The calls page lists every other page; each of those leads on to the one after it.
import type { Page } from './Header'

const stops: [Page | '', string, string][] = [
  ['dial', 'All features', 'Everything this app can do, on one telephone dial'],
  ['agents', 'Watch the agents work', 'Everything they put into Meko, step by step'],
  ['stream', '2,000 events', 'Sixteen days at one bank, call by call'],
  ['fool', 'Try to fool it', 'Play the scammer, and see what gives you away'],
  ['poison', 'Poison its memory', 'Change what the agents remember, and see if they notice'],
  ['impact', 'What about your bank?', 'Your numbers, and our test’s results'],
  ['memory', 'Open the memory', 'Search every finished call'],
  ['questions', 'See which question is wearing out', 'One rope for each question'],
  ['decisions', 'Replay a decision', 'Step by step, as the agents saved it'],
  ['', 'Back to the front page', 'And the 54 calls of the test'],
]

export const after = (page: Page) => (page === 'calls' ? stops : [stops[stops.findIndex(([id]) => id === page) + 1]])

export default function Onward({ page }: { page: Page }) {
  return (
    <nav className="part onward" aria-label="Go on">
      {page !== 'calls' && <h3 className="w">Next</h3>}
      {after(page).map(([id, name, what]) => (
        <a key={id} className={`flood ${id || 'front'}`} href={id ? `#${id}` : '/'}>
          {name} <span>{what}</span>
        </a>
      ))}
    </nav>
  )
}
