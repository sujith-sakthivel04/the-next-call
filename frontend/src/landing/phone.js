// The app calls: once you have seen what this is about, the receiver rings. Answer, and you are in the app.
import { makeReceiver } from '../look/receiver'
import { JADE } from '../look/util'
import { ringing } from './hero.js'
import { scenes } from './stage.js'
import { $ } from './util.js'

const KEY = 'app-called'
let called = false
try {
  called = !!sessionStorage.getItem(KEY)
} catch {
  // no storage: it rings on each visit
}
const phone = makeReceiver(null)
let waited = 0
scenes.push((dt) => {
  phone.draw(dt)
  if (called || ringing || document.hidden) return
  waited += dt
  // as soon as the first screen is left behind, or after a while on it
  const ready = waited > 14 || $('guess').getBoundingClientRect().top < innerHeight * 0.5
  // not over an open story, and not where the page has its own ringing phone
  if (!ready || document.documentElement.style.overflow === 'hidden' || document.querySelector('#sheet.on')) return
  if ($('end').getBoundingClientRect().top < innerHeight) return
  called = true
  try {
    sessionStorage.setItem(KEY, '1')
  } catch {
    // as above
  }
  phone.show(true)
  phone.call({
    title: 'The app is calling.',
    text: 'Two customers are on the line now, and one of them is being robbed. Pick up and take the bank’s chair, or hang up and keep reading.',
    colour: JADE,
    href: '/app/',
    answer: () => (location.href = '/app/'),
    ended: () => ($('open').lastElementChild.textContent = 'Call the app back'),
  })
})
