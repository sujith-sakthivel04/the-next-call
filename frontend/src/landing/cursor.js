import { startTouch } from '../look/touch'
import { $, still } from './util.js'

startTouch()

/* the city leans with the mouse */
if (!still)
  addEventListener(
    'pointermove',
    (e) => {
      $('city').style.setProperty('--mx', (0.5 - e.clientX / innerWidth) * 36 + 'px')
      $('city').style.setProperty('--my', (0.5 - e.clientY / innerHeight) * 18 + 'px')
    },
    { passive: true },
  )
