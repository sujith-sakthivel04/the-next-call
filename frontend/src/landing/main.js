// The landing page. Each part looks after its own section; this file loads them and runs the one frame loop.
import '@fontsource-variable/anybody/wdth.css'
import '@fontsource-variable/gabarito'
import '@fontsource/noto-sans-sc/400.css'
import '@fontsource/noto-sans-sc/600.css'
import { split } from '../look/loud'
import { drawTouch } from '../look/touch'
import '../look/base.css'
import './landing.css'
import './clues.js'
import './compare.js'
import './cord.js'
import './cursor.js'
import { shutStory, shutTen } from './dialogs.js'
import './dive.js'
import './footer.js'
import './guess.js'
import './phone.js'
import './run.js'
import { sheet } from './header.js'
import { coarsen, drawHero, heat, knots } from './hero.js'
import { drawHow } from './how.js'
import { light } from './silk.js'
import { scenes } from './stage.js'
import { all, still, tick } from './util.js'
import './weather.js'

/* headings come in as you reach them */
const io = new IntersectionObserver(
  (es) =>
    es.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('in')
        io.unobserve(e.target)
      }
    }),
  { rootMargin: '0px 0px -12% 0px' },
)
all('.rise').forEach(split)
all('.rise').forEach((h) => (still ? h.classList.add('in') : io.observe(h)))

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  sheet(false)
  shutStory()
  shutTen()
})

const start = performance.now()
let before = start,
  slow = 0
function frame(now) {
  const raw = now - before,
    dt = Math.min(0.05, raw / 1000)
  before = now
  tick(now)
  if (slow <= 1 && raw > 34 && raw < 400 && now - start > 2500) {
    slow += 0.02
    if (slow > 1) {
      coarsen()
      light.low()
    }
  }
  drawHero(now, dt)
  drawTouch(dt)
  drawHow()
  for (const draw of scenes) draw(dt)
  light.draw(heat, knots())
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
