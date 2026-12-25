// Both support chats, set as transcripts. Turns line up across the two on wide screens.
import { languageName, openCases } from './data'

export default function Conversation() {
  return (
    <section id="conversation" aria-labelledby="conversation-title" className="page section">
      <h2 id="conversation-title" className="title">The conversation</h2>
      <p className="mt-3 text-xl">Both customers passed the same check.</p>

      <div className="mt-10 grid gap-x-16 gap-y-12 md:grid-cols-2 md:grid-rows-[repeat(5,auto)] md:gap-y-0">
        {openCases.map((c) => (
          <article key={c.id} className="md:row-span-5 md:grid md:grid-rows-subgrid">
            <h3 className="pb-3 text-2xl">
              {c.name} <span className="text-base text-muted">{languageName[c.language]}</span>
            </h3>
            <ol className="contents">
              {c.chat.map((m, i) => (
                <li key={i} className="grid grid-cols-[4.5rem_1fr] gap-x-4 border-t border-rule py-5">
                  <span className={m.from === 'bank' ? 'pt-1 text-muted' : 'pt-1 font-semibold'}>
                    {m.from === 'bank' ? 'Bank' : c.name}
                  </span>
                  <div>
                    <p lang={c.language} className="text-2xl leading-snug">{m.text}</p>
                    {m.english && <p className="mt-1 text-muted">{m.english}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </section>
  )
}
