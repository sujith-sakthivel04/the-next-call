// The two things that open over the page: the calls inside a knot, and the one-minute story.
import { pickup, state } from './hero.js'
import { L, NAME } from './replies.js'
import { ac, note, rainOff, rainOn, speak } from './sound.js'
import { mountStory } from './story.js'
import { $, all } from './util.js'

/* while one is open, the keyboard and screen readers stay in it */
const only = (d) => all('body > *').forEach((e) => (e.inert = !!d && e !== d))

/* a knot opens into the calls it holds */
let back = null
const spot = (d, b) => {
  const r = b.getBoundingClientRect()
  d.style.setProperty('--x', r.left + r.width / 2 + 'px')
  d.style.setProperty('--y', r.top + r.height / 2 + 'px')
}
all('.knot').forEach(
  (b, k) =>
    (b.onclick = () => {
      const g = L.filter((l) => l.knot === k + 1 && state(l) === 'c'),
        d = $('ten'),
        ol = d.querySelector('ol')
      back = b
      spot(d, b)
      d.querySelector('h2').textContent = ['“My old phone was too old.”', '“My old battery went bad.”'][k]
      d.querySelector('p').textContent =
        `${g.length} robbed customers, ${new Set(g.map((l) => l.lang)).size} languages, one story. ${ac ? 'Press one to hear it.' : 'Turn the sound on to hear them.'}`
      ol.replaceChildren(
        ...g.map((l, i) => {
          const li = document.createElement('li'),
            q = document.createElement('button'),
            p = document.createElement('p'),
            s = document.createElement('strong')
          li.style.setProperty('--i', i)
          p.textContent = l.lang === 'en' ? 'English' : `${NAME[l.lang]}: ${l.text}`
          p.lang = l.lang
          s.textContent = l.en
          q.append(p, s)
          q.onclick = () => {
            note(i + 4)
            speak(l)
          }
          li.append(q)
          return li
        }),
      )
      d.scrollTop = 0
      d.classList.add('on')
      only(d)
      document.documentElement.style.overflow = 'hidden'
      d.querySelector('.btn').focus({ preventScroll: true })
      ;[0, 2, 4].forEach((n, j) => setTimeout(() => note(n, 0.1, 2), j * 70))
    }),
)
export const shutTen = () => {
  const d = $('ten')
  if (!d.classList.contains('on')) return
  d.classList.remove('on')
  only(null)
  document.documentElement.style.overflow = ''
  window.speechSynthesis?.cancel()
  back?.focus({ preventScroll: true })
}

/* the story opens from the button that was pressed */
let from = null,
  unmount = null,
  closing = 0
all('.play').forEach(
  (b) =>
    (b.onclick = () => {
      const r = b.getBoundingClientRect(),
        d = $('play')
      from = b
      d.style.setProperty('--x', r.left + r.width / 2 + 'px')
      d.style.setProperty('--y', r.top + r.height / 2 + 'px')
      clearTimeout(closing) // reopened while it was still closing
      unmount?.()
      unmount = mountStory($('story'))
      d.classList.add('on')
      only(d)
      pickup()
      rainOn()
      document.documentElement.style.overflow = 'hidden'
      $('shut').focus()
    }),
)
export const shutStory = () => {
  const d = $('play')
  if (!d.classList.contains('on')) return
  rainOff()
  window.speechSynthesis?.cancel()
  d.classList.remove('on')
  only(null)
  document.documentElement.style.overflow = ''
  closing = setTimeout(unmount, 800) // once the circle has closed over it
  from?.focus({ preventScroll: true })
}
$('shut').onclick = shutStory
