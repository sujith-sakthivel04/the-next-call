// Which colours the silk has in each part of the landing page.
import { DEEP, EMBER, makeSilk } from '../look/silk'
import { $, clamp } from './util.js'

const silk = makeSilk($('bg'))
const PARTS = [
  ['how', DEEP],
  ['clues', [0.14, 0.02, 0.05, 0.5, 0.1, 0.1]],
  ['city', DEEP],
  ['limits', DEEP],
  ['end', EMBER],
].map(([id, colours]) => [$(id), colours])

export const light = {
  low: silk.low,
  hit: (x, y) => silk.hit(x, y - scrollY),
  draw(heat, knots) {
    const near = clamp(1 - scrollY / innerHeight, 0, 1),
      how = $('how').getBoundingClientRect(),
      // the three calls turn it red as they become one
      warm =
        clamp((-how.top / (how.height - innerHeight)) * 2.4 - 1.1, 0, 1) *
        clamp(how.bottom / innerHeight - 0.3, 0, 1),
      place = (k) => [k.x / innerWidth, (k.y - scrollY) / innerHeight]
    let want = DEEP
    for (const [e, colours] of PARTS) if (e.getBoundingClientRect().top < innerHeight * 0.55) want = colours
    const spots = warm > 0 ? [0.3, 0.25, 0.8, 0.55] : [...place(knots[1]), ...place(knots[2])]
    silk.draw(want, Math.max(heat * near, warm), spots)
  },
}
