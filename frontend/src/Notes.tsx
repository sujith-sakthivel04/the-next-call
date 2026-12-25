// One quiet line under the stage: where each step's facts come from, and what it leaves out.
export default function Notes({ text }: { text: string }) {
  return (
    <aside aria-label="Notes" className="leading-snug text-muted">
      {text}
    </aside>
  )
}
