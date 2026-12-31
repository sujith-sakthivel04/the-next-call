// A headline made of loose letters. Screen readers get the plain sentence.
import { useEffect, useRef } from 'react'
import { letters } from './look/loud'

export default function Loud({ text, as: H = 'h1', className = '' }: { text: string; as?: 'h1' | 'h2'; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // the letters rise when you get to them
  useEffect(() => {
    const seen = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return
        ref.current?.classList.add('in')
        seen.disconnect()
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    seen.observe(ref.current!)
    return () => seen.disconnect()
  }, [])
  let i = 0
  return (
    <H ref={ref} className={`loud ${className}`.trim()}>
      <span className="sr">{text}</span>
      {/* new words are new letters, so they rise again */}
      <span aria-hidden key={text}>
        {letters(text).map((word, n) => (
          <span key={n}>
            {n > 0 && ' '}
            <span className="word">
              {word.map((letter) => (
                <span key={i} className="l" style={{ '--i': i++ } as React.CSSProperties}>
                  {letter}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </H>
  )
}
