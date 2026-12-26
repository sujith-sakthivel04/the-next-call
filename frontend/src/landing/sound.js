// The landing page's sound button, and the rain behind its story.
import { ac, toggleSound } from '../look/sound'
import { $ } from './util.js'

export { ac, note, speak } from '../look/sound'

export const sound = () => {
  const on = toggleSound()
  $('snd').setAttribute('aria-pressed', on)
  $('snd').lastChild.textContent = on ? 'Sound on' : 'Sound off'
  $('snd').setAttribute('aria-label', $('snd').lastChild.textContent)
}
$('snd').onclick = sound

/* rain behind the one-minute story */
let wet = null
export const rainOn = () => {
  if (!ac) return
  const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate),
    d = n.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const s = ac.createBufferSource(),
    f = ac.createBiquadFilter(),
    g = ac.createGain()
  s.buffer = n
  s.loop = true
  f.type = 'bandpass'
  f.frequency.value = 1500
  f.Q.value = 0.4
  g.gain.setValueAtTime(0, ac.currentTime)
  g.gain.linearRampToValueAtTime(0.035, ac.currentTime + 1.2)
  s.connect(f)
  f.connect(g)
  g.connect(ac.destination)
  s.start()
  wet = s
}
export const rainOff = () => {
  try {
    wet?.stop()
  } catch {}
  wet = null
}
