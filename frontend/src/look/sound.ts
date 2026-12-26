// All sound is made in the browser. There is none until the visitor asks for it.
export let ac: AudioContext | null = null

/** Turns the sound on or off, and says which it is now. */
export function toggleSound() {
  if (ac) {
    ac.close()
    ac = null
    hush()
  } else {
    ac = new AudioContext()
    note(12)
  }
  return !!ac
}

const voices = () => (typeof window === 'undefined' ? undefined : window.speechSynthesis)
voices()?.getVoices()
export const hush = () => voices()?.cancel()

/** Said out loud by whatever voice this computer has for the language, or in English if it has none. */
export function speak(line: { lang?: string; text: string; en?: string }) {
  const s = voices()
  if (!ac || !s) return
  s.cancel()
  const own = s.getVoices().find((v) => line.lang && v.lang.toLowerCase().startsWith(line.lang)),
    said = new SpeechSynthesisUtterance(own ? line.text : line.en || line.text)
  if (own) {
    said.voice = own
    said.lang = own.lang
  } else said.lang = 'en-US'
  said.rate = 0.98
  s.speak(said)
}

/** One plucked note of a five-note scale. */
export function note(k: number, volume = 0.1, length = 1.2) {
  if (!ac) return
  const a = ac.createOscillator(),
    b = ac.createOscillator(),
    g = ac.createGain(),
    now = ac.currentTime,
    f = 110 * 2 ** ((Math.floor(k / 5) * 12 + [0, 3, 5, 7, 10][((k % 5) + 5) % 5]) / 12)
  a.type = 'triangle'
  b.type = 'sine'
  a.frequency.value = f
  b.frequency.value = f * 2.003
  g.gain.setValueAtTime(0.0001, now)
  g.gain.exponentialRampToValueAtTime(volume, now + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, now + length)
  for (const o of [a, b]) {
    o.connect(g)
    o.start(now)
    o.stop(now + length)
  }
  g.connect(ac.destination)
}

/** Several notes, one after the other. */
export const chord = (notes: number[], volume = 0.1, length = 1.8, gap = 70) =>
  notes.forEach((k, i) => setTimeout(() => note(k, volume, length), i * gap))
