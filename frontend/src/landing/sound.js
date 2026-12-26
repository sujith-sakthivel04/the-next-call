// All sound is made in the browser. There is none until the visitor asks for it.
import { $ } from './util.js'

export let ac = null
export const sound = () => {
  if (ac) {
    ac.close()
    ac = null
    window.speechSynthesis?.cancel()
  } else ac = new (window.AudioContext || window.webkitAudioContext)()
  $('snd').setAttribute('aria-pressed', !!ac)
  $('snd').lastChild.textContent = ac ? 'Sound on' : 'Sound off'
  if (ac) note(12)
}
$('snd').onclick = sound
/* the reply out loud, by whatever voice this computer has for that language */
export function speak(l) {
  const S = window.speechSynthesis
  if (!ac || !S) return
  S.cancel()
  const v = S.getVoices(),
    f = v.find((k) => k.lang.toLowerCase().startsWith(l.lang)),
    u = new SpeechSynthesisUtterance(f ? l.text : l.en)
  if (f) {
    u.voice = f
    u.lang = f.lang
  } else u.lang = 'en-US'
  u.rate = 0.98
  S.speak(u)
}
window.speechSynthesis?.getVoices()
export function note(k, v = 0.1, len = 1.2) {
  if (!ac) return
  const o = ac.createOscillator(),
    o2 = ac.createOscillator(),
    g = ac.createGain(),
    n = ac.currentTime,
    f = 110 * 2 ** ((Math.floor(k / 5) * 12 + [0, 3, 5, 7, 10][((k % 5) + 5) % 5]) / 12)
  o.type = 'triangle'
  o2.type = 'sine'
  o.frequency.value = f
  o2.frequency.value = f * 2.003
  g.gain.setValueAtTime(0.0001, n)
  g.gain.exponentialRampToValueAtTime(v, n + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, n + len)
  o.connect(g)
  o2.connect(g)
  g.connect(ac.destination)
  o.start(n)
  o2.start(n)
  o.stop(n + len)
  o2.stop(n + len)
}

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
