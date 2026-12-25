import type { Lang, Message } from './data'

export default function Chat({ messages, language }: { messages: Message[]; language: Lang }) {
  return (
    <ul className="space-y-1">
      {messages.map((m, i) => (
        <li key={i} className={`flex ${m.from === 'bank' ? 'justify-end' : ''}`}>
          <div className={`max-w-[85%] rounded-md px-3 py-1 leading-snug ${m.from === 'bank' ? 'bg-stone-200' : 'border border-stone-300'}`}>
            <span className="sr-only">{m.from === 'bank' ? 'Bank: ' : 'Customer: '}</span>
            <p lang={language}>{m.text}</p>
            {m.english && <p className="text-sm text-stone-600">{m.english}</p>}
          </div>
        </li>
      ))}
    </ul>
  )
}
