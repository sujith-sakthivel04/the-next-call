// The open calls. Pick one up to hear it, message by message, then say which customer you would question again.
import { useEffect, useState } from 'react'
import { Rope } from './canvas'
import { usePlayback } from './hooks'
import { chord, note } from './look/sound'
import { Source } from './parts'
import type { Call, Story } from './story'
import Loud from './Loud'

interface Props {
  story: Story
  calls: Call[]
  pick: string | null
  onPick: (name: string) => void
  onTour: () => void
  touring: boolean
  long?: boolean // the tour goes on through the other pages
}

export default function Answer({ story, calls, pick, onPick, onTour, touring, long }: Props) {
  const [line, setLine] = useState<string | null>(null) // only one call is off the hook at a time
  const [heard, setHeard] = useState<string[]>([])
  useEffect(() => {
    if (touring && calls[0]) setLine(calls[0].item.id)
  }, [touring])
  return (
    <section id="answer" className="part">
      <div className="w">
        <Loud text={story.headlines[0]} />
        <p className="lead">
          {calls.length === 1 ? 'One customer is' : calls.length === 2 ? 'Two customers are' : `${calls.length} customers are`} on
          the line. The bank asked {calls.length === 1 ? 'them' : 'each of them'}: “{story.question}” Pick up and listen.
        </p>
      </div>
      <div className="lines">
        {calls.map((c, i) => (
          <Line
            key={c.item.id}
            call={c}
            index={i}
            open={line === c.item.id}
            heard={heard.includes(c.item.id)}
            onOpen={(on) => setLine(on ? c.item.id : null)}
            onHeard={() => setHeard((h) => (h.includes(c.item.id) ? h : [...h, c.item.id]))}
          />
        ))}
      </div>
      <div className="w guess">
        <p className="ask">{story.prompt}</p>
        <div className="buttons">
          {[...calls.map((c) => c.item.name), 'I can’t tell'].map((name) => (
            <button key={name} type="button" className="btn" aria-pressed={pick === name} onClick={() => (chord([4, 6]), onPick(name))}>
              {name}
            </button>
          ))}
          <p role="status">{pick && `${story.reply} The answer is in earlier calls.`}</p>
        </div>
        {!touring && (
          <button type="button" className="btn go" onClick={onTour}>
            {long ? 'Take the two-minute tour' : 'Show me the whole story'}
          </button>
        )}
      </div>
      <Source>{story.notes[0]}</Source>
    </section>
  )
}

function Line({ call, index, open, heard, onOpen, onHeard }: { call: Call; index: number; open: boolean; heard: boolean; onOpen: (on: boolean) => void; onHeard: () => void }) {
  const { item, chat } = call
  const play = usePlayback(chat)
  useEffect(() => {
    if (open) play.play()
    else play.stop()
  }, [open])
  useEffect(() => {
    if (play.ended) onHeard()
  }, [play.ended])
  const said = open ? chat[play.at] : undefined
  return (
    <div className={`line ${open ? 'open' : ''}`}>
      <div className="w top">
        <Loud as="h2" text={item.name} />
        <p>{item.language}</p>
        <button type="button" className="btn" onClick={() => (note(index ? 9 : 6), onOpen(!open))} disabled={!chat.length}>
          {open ? 'Put down' : heard ? 'Listen again' : `Answer ${item.name}`}
        </button>
      </div>
      <Rope state={open ? (play.playing ? 'speaking' : 'quiet') : heard ? 'quiet' : 'ringing'} tone={said?.from === 'bank' ? 'jade' : open ? 'sun' : 'cream'} />
      <div className="w said" aria-live="polite">
        {said ? (
          <div key={play.at} className="now">
            <p className="who">{said.from === 'bank' ? 'The bank' : item.name}</p>
            <p className="words" lang={said.lang}>{said.text}</p>
            {said.english && <p className="english">{said.english}</p>}
          </div>
        ) : heard ? (
          <div className="now">
            <p className="who">The answer</p>
            <p className="words" lang={item.lang}>“{item.answer.text}”</p>
            {item.answer.english && <p className="english">{item.answer.english}</p>}
          </div>
        ) : (
          <p className="wait">{chat.length ? 'Ringing' : 'Chat not recorded'}</p>
        )}
        {open && (
          <div className="beads" role="group" aria-label={`Messages in ${item.name}’s call`}>
            {chat.map((m, i) => (
              <button
                key={i}
                type="button"
                className={m.from}
                aria-current={i === play.at}
                aria-label={`Message ${i + 1}, ${m.from === 'bank' ? 'the bank' : item.name}`}
                onClick={() => play.goTo(i)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
