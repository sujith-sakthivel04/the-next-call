// The app calls: once you have seen what this is about, the receiver rings. Answer, and you are in the app.
import { makeReceiver } from '../look/receiver'
import { JADE } from '../look/util'
import { scenes } from './stage.js'
import { $ } from './util.js'

let called = false // once each time the page is opened
const phone = makeReceiver(null)
let waited = 0
scenes.push((dt) => {
  phone.draw(dt)
  if (called || document.hidden) return
  waited += dt
  // as soon as the first screen is left behind, or after a while on it, whether or not its own phone was picked up
  const ready = waited > 10 || $('guess').getBoundingClientRect().top < innerHeight * 0.5
  // not over an open story, and not where the page has its own ringing phone
  if (!ready || document.documentElement.style.overflow === 'hidden' || document.querySelector('#sheet.on')) return
  if ($('end').getBoundingClientRect().top < innerHeight) return
  called = true
  phone.show(true)
  phone.call({
    title: 'The app is calling.',
    text: 'Two customers are on the line now, and one of them is being robbed. Pick up and take the bank’s chair, or hang up and keep reading.',
    colour: JADE,
    href: '/app/',
    aside: true,
    answer: () => (location.href = '/app/'),
    ended: () => ($('open').lastElementChild.textContent = 'Call the app back'),
  })
})
