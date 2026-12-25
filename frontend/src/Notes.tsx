// One quiet line under the stage: where each step's facts come from, and what it leaves out.
const notes = [
  'From the two support chats. Not shown: account activity, or what happened next.',
  'Marks are account events, spaced by real minutes. Words are from each chat. Not shown: names and amounts.',
  'Reasons are written into this sample; agents would extract them. Not compared: language, amounts, time gaps.',
  'Drafted by the Learning agent. A reviewer approves. The system only recommends.',
  'Every recommendation is worked out again from what is switched on. Meko id: —',
]

export default function Notes({ step }: { step: number }) {
  return (
    <aside aria-label="Notes" className="leading-snug text-muted">
      {notes[step - 1]}
    </aside>
  )
}
