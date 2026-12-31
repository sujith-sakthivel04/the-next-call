// Everything the app can do, on ten phone lines. Dial.tsx shows it, and App.tsx takes you there.
// Numbers here are those of README and docs/final-results.md; dial.test.tsx checks the ones that can be checked.
import type { Page } from './Header'
import type { Colour } from './look/util'

/** One thing to do: where it is, what happens there by itself, and what the visitor does then. */
export interface Go {
  name: string
  page: Page | '' // '': the front page
  act?: string // what the page does by itself on arrival
  at?: string // what to scroll to and light up
  hint: string
}
export interface Line {
  digit: number
  colour: Colour
  what: string
  why: string
  check: string
  go: Go
  more: Go[] // the things hidden inside
}

const attack = (name: string, act: string): Go => ({ name, page: 'poison', act, hint: 'This is what the agent did about it. Choose another attack further up.' })

export const lines: Line[] = [
  {
    digit: 1,
    colour: [255, 212, 71],
    what: 'Two customers say yes to the same question. One of them is being robbed, and you listen to both.',
    why: 'A scammer tells the customer what to answer, so one such call looks like any other.',
    check: 'Both calls are from one live run, shown as it came out. It even has a mistake in it, and we left it there.',
    go: { name: 'Hear the calls', page: 'calls', at: '.lines', hint: 'Answer one of them and listen, then say who you would question again.' },
    more: [
      { name: 'One whole call, with what happened on the account', page: 'calls', act: 'whole', hint: 'Press Play the call, or press any message to hear it.' },
      { name: 'Hear them out loud, each in its own language', page: 'calls', at: '#snd', hint: 'Turn the sound on up here, then answer a call.' },
      { name: 'The two-minute tour', page: 'calls', act: 'tour', hint: '' },
      { name: 'The same screen with made-up sample data', page: 'calls', act: 'sample', at: '.lines', hint: 'This is the sample data. Recorded live run in the header or menu takes you back.' },
    ],
  },
  {
    digit: 2,
    colour: [70, 214, 165],
    what: 'It searches every finished call for the ones most like this one, in any language, and lines up what happened.',
    why: 'The words are always different. The reason and the order of the steps are what a scam repeats.',
    check: 'In our final test it caught 20 of 20 coached customers and wrongly flagged 1 of 40 genuine ones. It is a small test on synthetic calls.',
    go: { name: 'Find calls like this one', page: 'calls', act: 'search', at: '#remember .field', hint: 'These are the closest calls. Press one to open it, or scroll down to compare them.' },
    more: [
      { name: 'Take the time away, and see the same order', page: 'calls', at: '#compare', hint: 'Drag the handle at the bottom between the real minutes and only the order.' },
      { name: 'Search the whole memory by word or language', page: 'memory', at: '.finder', hint: 'Type a word, such as screen or password.' },
      { name: 'What it learned, and who approved it', page: 'memory', at: '.lesson', hint: 'Each lesson says which cases it rests on, and who approved it.' },
      { name: 'How well Meko thinks its search works', page: 'memory', at: '.learnings', hint: 'Meko measured these searches itself.' },
    ],
  },
  {
    digit: 3,
    colour: [255, 122, 89],
    what: 'You are the bank. Approve what it learned, take that back, or pull a memory out, and the answer changes at once.',
    why: 'A machine should not teach itself who to suspect. It needs two confirmed takeovers and one person.',
    check: 'Every change you make is worked out again by the same rules, from the saved evidence. Your changes stay in your own copy.',
    go: { name: 'Decide what it may learn', page: 'calls', at: '.board', hint: 'Pull a cord out of a memory, and watch what the bank does about the customers.' },
    more: [
      { name: 'Take the approval away', page: 'calls', at: '.middle', hint: 'Take it away here, then hold the button to approve it yourself.' },
      { name: 'Make the bank forget one call', page: 'calls', at: '.side', hint: 'Turn one of these off. One takeover alone is not enough for the lesson.' },
      { name: 'Its mistake: the false alarm about Daniel', page: 'calls', at: '.false-alarm', hint: 'He is innocent, and the app asked again. We show it instead of hiding it.' },
    ],
  },
  {
    digit: 4,
    colour: [127, 224, 208],
    what: 'Four agents pass their work to each other through one shared memory, and you watch each thing go in and come out.',
    why: 'The agents never talk to each other directly. All they share is what they put into Meko.',
    check: 'Every cord on that page is a step that an agent saved during the live run.',
    go: { name: 'Watch the agents work', page: 'agents', act: 'play', at: '.exchange', hint: 'It is playing. Press a chapter to jump to that part of the run.' },
    more: [
      { name: 'An agent’s own record, step by step', page: 'agents', at: '.did', hint: 'Open the agent’s own record at the bottom of this list.' },
      { name: 'Every part of Meko that it used', page: 'agents', at: '.proof', hint: 'Each row has something real from the run.' },
      { name: 'The case report that an agent wrote', page: 'agents', at: '.proof a', hint: 'Press the link to open the report.' },
    ],
  },
  {
    digit: 5,
    colour: [255, 176, 66],
    what: 'Sixteen days at one bank, with 2,000 account events and every call to support, played back while the memory grows.',
    why: 'Two calls can be luck. This shows what the memory is worth over time, with its misses.',
    check: 'One live run: 11 of 16 takeovers caught before the money left, and 3 of 32 genuine customers asked once more. We wrote the stream ourselves.',
    go: { name: 'Play 2,000 events', page: 'stream', at: '.chapters', hint: 'Press Play the 16 days, or drag the handle under the lines.' },
    more: [
      { name: 'With shared memory, and without it', page: 'stream', at: '.ways', hint: 'The order of events alone catches one more, but bothers five times as many genuine customers.' },
      { name: 'The 54 calls of the final test', page: '', hint: '' },
    ],
  },
  {
    digit: 6,
    colour: [255, 150, 104],
    what: 'You are the scammer. Choose the excuse, choose the order in which you break in, and make the call.',
    why: 'Anyone can say that their system is hard to fool. This one lets you try, and it has a weak spot.',
    check: 'The excuses are real replies from the final test, and Gemini’s answers to them were saved during it. Change the order of the steps, and you get past.',
    go: { name: 'Try to fool it', page: 'fool', at: '.plan', hint: 'Choose an excuse and some steps, then press Make the call.' },
    more: [
      { name: 'Use a trick that it knows', page: 'fool', act: 'known', hint: 'It caught this one. Go up and change something.' },
      { name: 'Get past it: swap two steps', page: 'fool', act: 'swap', hint: 'This is its weak spot. Go up and try another excuse.' },
    ],
  },
  {
    digit: 7,
    colour: [198, 222, 84],
    what: 'You have broken into the shared memory itself. Rewrite it, delete from it or hide orders in it, and see if the agents notice.',
    why: 'Agents that trust one memory can all be fooled by changing that memory once.',
    check: 'The app’s own review agent answered each attack, on a copy. Building this page showed us a real hole, and we closed it.',
    go: { name: 'Poison its memory', page: 'poison', at: '.excuses', hint: 'Choose an attack, then press Change the memory.' },
    more: [
      attack('Delete the evidence', 'delete'),
      attack('Rewrite history', 'clear'),
      attack('Crowd it out', 'crowd'),
      attack('Bend the lesson', 'lesson'),
      attack('Change the clues', 'signals'),
      attack('Give the AI orders', 'orders'),
    ],
  },
  {
    digit: 8,
    colour: [108, 199, 238],
    what: 'Put in your own bank’s calls and losses, and see what this would catch, and how many genuine customers it would bother.',
    why: 'A score from a test says little to a bank. The number of customers it bothers every month does.',
    check: 'It uses our final test and shows the whole 95% range, because the test was small. It is an estimate, not a promise.',
    go: { name: 'What about your bank?', page: 'impact', at: '.dials', hint: 'Drag the lines until they fit your bank.' },
    more: [{ name: 'What it gives, and what it costs', page: 'impact', at: '.outcome', hint: 'The bars show how unsure each number is.' }],
  },
  {
    digit: 9,
    colour: [244, 104, 84],
    what: 'Each question the bank asks is a rope, and a strand snaps when a takeover gets past it.',
    why: 'Scammers learn the answers. A question that worked last month can be worn out today.',
    check: 'The strands are counted from the finished calls on record. They are counts, not predictions.',
    go: { name: 'See which question wears out', page: 'questions', at: '.asked', hint: 'Move along the rope to spread its strands.' },
    more: [{ name: 'Questions that nobody has answered yet', page: 'questions', at: '.fresh', hint: 'The bank has not asked these in any finished case.' }],
  },
  {
    digit: 0,
    colour: [169, 199, 230],
    what: 'Play one decision back: what the agent searched for, what came back, what counted and which rule decided.',
    why: 'If a bank asks a customer again, someone must be able to say why.',
    check: 'All of it was saved while the agent worked. Nothing is worked out again for this page.',
    go: { name: 'Ask why it decided that', page: 'decisions', at: '.tapes', hint: 'Choose a decision, then press Play.' },
    more: [{ name: 'Go through one, stop by stop', page: 'decisions', at: '.player', hint: 'Press a stop on the wire.' }],
  },
]
export const things = lines.reduce((n, l) => n + 1 + l.more.length, 0)

/** The dial itself, in degrees clockwise from the right: where a number's hole rests, and how far it turns to the stop. */
export const STOP = 20
const STEP = 28
export const rest = (i: number) => -45 - i * STEP
export const turnOf = (i: number) => STOP - rest(i)
/** The shortest way from one angle to another. */
export const between = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180

const KEY = 'dialled'
/** The numbers tried in this tab. */
export function tried(): number[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? lines.map((l) => l.digit).filter((d) => saved.includes(d)) : []
  } catch {
    return []
  }
}
export function markTried(digit: number) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...new Set([...tried(), digit])]))
  } catch {
    // no storage: nothing is marked
  }
}
/** The next number to try after this one: the first not tried yet, going round. */
export function nextLine(digit: number | null, done = tried()) {
  const at = lines.findIndex((l) => l.digit === digit)
  const round = [...lines.slice(at + 1), ...lines.slice(0, at + 1)].filter((l) => l.digit !== digit)
  return round.find((l) => !done.includes(l.digit)) ?? null
}
