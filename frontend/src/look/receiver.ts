// One big telephone receiver on a line along the bottom of the window. At rest you lift it to go somewhere.
// Now and then it rings: lift it, or press Answer, to take the call. Push it down, or press Hang up, and it is quiet.
// The front page and the app share it, so it is plain DOM. Whoever makes it calls `draw` once per frame.
import { ac, note } from './sound'
import { clamp, CREAM, HOT, mix, rgba, still, SUN, t, type Colour } from './util'

export interface Ring {
  title: string
  text: string
  colour: Colour
  answer: () => void
  href: string
  aside?: boolean // on a wide window it rings at the right, clear of what is in the middle
  ended?: (missed: boolean) => void // hung up, or nobody answered
}
export interface Rest {
  label: string
  name: string // for screen readers
  href: string
  answer: () => void
}

export const WAIT = 22 // seconds it rings before it gives up
const LAP = 26 // seconds from left to right and back
const PULL = 64 // how far to lift it, in pixels
const HIGH = 300 // of the canvas
const DARK = [4, 17, 15]

/** Where it is on its way along the line: -1 at the left, 1 at the right. It slows down at both ends. */
export const along = (way: number) => -Math.cos(way * Math.PI * 2)
/** Two short rings and a pause, as phones do. */
export const inRing = (s: number) => {
  const c = s % 3.2
  return c < 0.45 || (c > 0.65 && c < 1.1)
}
/** What letting go of it means. */
export const letGo = (dy: number, moved: number): 'lift' | 'down' | 'back' => (dy < -PULL || moved < 7 ? 'lift' : dy > 34 ? 'down' : 'back')

export function makeReceiver(at: Rest | null) {
  let rest = at
  const root = document.createElement('aside')
  root.id = 'desk'
  root.setAttribute('aria-label', 'Telephone')
  root.innerHTML = `<canvas aria-hidden="true"></canvas>
    <div class="incoming" role="status"></div>
    <a class="receiver" draggable="false"><svg viewBox="0 0 250 74" aria-hidden="true"><path d="M26 6Q125-8 224 6Q250 10 250 34V58Q250 72 236 72H196Q184 72 183 60L182 54Q125 42 68 54L67 60Q66 72 54 72H14Q0 72 0 58V34Q0 10 26 6Z"/></svg><span></span></a>`
  const canvas = root.querySelector('canvas')!,
    g = canvas.getContext('2d')!,
    box = root.querySelector<HTMLElement>('.incoming')!,
    phone = root.querySelector('a')!,
    label = phone.querySelector('span')!
  document.body.append(root)

  let W = 0,
    ring: Ring | null = null,
    since = 0,
    shown = false,
    sunk = 0, // hidden below the edge, 0 to 1
    up = 0, // how far the call has come up, 0 to 1
    high = 0,
    colour: Colour = DARK,
    x = 0, // where the receiver is, from its place on the line
    y = 0,
    way = 0.03, // how far it has travelled, in laps
    home = -1e4, // where it hangs on the line
    mouseX = -1e4,
    mouseY = -1e4,
    vx = 0,
    vy = 0,
    grab: { x: number; y: number; moved: number } | null = null,
    gone = 0, // lifted, and on its way
    scrolled = -1e9,
    lastY = scrollY,
    dragged = false,
    rang = false
  const size = new ResizeObserver(() => {
    const d = Math.min(devicePixelRatio || 1, 1.75)
    W = root.clientWidth
    canvas.width = W * d
    canvas.height = HIGH * d
    g.setTransform(d, 0, 0, d, 0, 0)
    high = box.offsetHeight
  })
  size.observe(root)
  size.observe(box)

  function dress() {
    label.textContent = ring ? 'Lift to answer' : (rest?.label ?? '')
    phone.href = ring?.href ?? rest?.href ?? '#'
    if (ring) phone.setAttribute('aria-label', `Lift to answer: ${ring.title}`)
    else phone.setAttribute('aria-label', rest?.name ?? '')
    phone.inert = box.inert = false
    box.inert = !ring
    phone.inert = !shown || !(ring || rest)
    root.classList.toggle('incall', !!ring)
  }
  function call(next: Ring) {
    if (ring) return
    ring = next
    since = t
    box.replaceChildren()
    const words = document.createElement('div'),
      title = document.createElement('h2'),
      text = document.createElement('p'),
      buttons = document.createElement('div')
    title.textContent = next.title
    text.textContent = next.text
    words.append(title, text)
    buttons.className = 'buttons'
    for (const [name, act] of [['Answer', lift], ['Hang up', () => end(false)]] as const) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = `btn ${name === 'Answer' ? 'yes' : 'no'}`
      b.textContent = name
      b.onclick = act
      buttons.append(b)
    }
    box.append(words, buttons)
    dress()
  }
  function end(missed: boolean) {
    const was = ring
    if (!was) return
    const inside = box.contains(document.activeElement)
    ring = null
    vy += still ? 0 : 500
    note(1, 0.09, 0.6)
    dress()
    if (inside && !phone.inert) phone.focus({ preventScroll: true })
    was.ended?.(missed)
  }
  function lift() {
    if (gone) return
    const act = ring?.answer ?? rest?.answer
    if (!act) return
    ;[9, 12, 14].forEach((k, i) => setTimeout(() => note(k, 0.08, 1.4), i * 70))
    gone = t || 1
    // it is off the hook for a moment before the next page opens
    setTimeout(
      () => {
        ring = null
        gone = 0
        dress()
        act()
      },
      still ? 0 : 260,
    )
  }

  const near = (e: PointerEvent) => {
    mouseX = e.pointerType === 'mouse' ? e.clientX : -1e4
    mouseY = e.clientY
  }
  addEventListener('pointermove', near, { passive: true })

  phone.addEventListener('pointerdown', (e) => {
    dragged = false
    if (e.button) return
    grab = { x: e.clientX - x, y: e.clientY - y, moved: 0 }
    phone.setPointerCapture(e.pointerId)
  })
  phone.addEventListener('pointermove', (e) => {
    if (!grab) return
    const nx = e.clientX - grab.x,
      ny = e.clientY - grab.y
    grab.moved = Math.max(grab.moved, Math.hypot(nx, ny))
    x = clamp(nx, -160, 160)
    y = clamp(ny, -170, 60)
  })
  const drop = (e: PointerEvent) => {
    if (!grab) return
    const what = e.type === 'pointercancel' ? 'back' : letGo(y, grab.moved)
    dragged = grab.moved >= 7
    grab = null
    if (!dragged) return // a plain press: the click does it
    if (what === 'lift') lift()
    else if (what === 'down' && ring) end(false)
    else note(3, 0.06, 0.5)
  }
  phone.addEventListener('pointerup', drop)
  phone.addEventListener('pointercancel', drop)
  phone.addEventListener('dragstart', (e) => e.preventDefault())
  phone.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return // in another tab
    e.preventDefault()
    if (!dragged) lift()
    dragged = false
  })

  function draw(dt: number) {
    const ease = (k: number) => (still ? 1 : 1 - Math.exp(-dt * k)),
      now = t
    if (Math.abs(scrollY - lastY) > 2) scrolled = now
    lastY = scrollY
    if (ring && now - since > WAIT && !grab && !gone && !root.contains(document.activeElement)) end(true)
    // it gets out of the way while you scroll, unless it rings
    const away = !shown || (!ring && !rest) ? 1 : !ring && !grab && now - scrolled < 0.5 && document.activeElement !== phone ? 0.72 : !ring && !grab && W < 700 ? 0.22 : 0 // on a phone it lies lower
    sunk += (away - sunk) * ease(away ? 9 : 6)
    up += ((ring && shown ? 1 : 0) - up) * ease(7)
    const hidden = sunk > 0.99 && up < 0.01
    root.style.visibility = hidden ? 'hidden' : ''
    if (hidden || !W) return
    colour = mix(colour, ring ? ring.colour : up < 0.03 ? DARK : colour, ease(9))
    const tall = phone.offsetHeight,
      wide = phone.offsetWidth,
      reach = Math.max(0, W / 2 - wide / 2 - (W < 700 ? 10 : 40)),
      // it waits for you when you come near, and comes to the middle to ring
      waits = !!grab || !!gone || !!ring || root.contains(document.activeElement) || (Math.abs(mouseX - home) < wide * 0.75 && mouseY > innerHeight - 190)
    if (home < -5e3) home = still ? W / 2 : ring?.aside ? W : -wide
    if (!waits && !still) way = (way + dt / LAP) % 1
    if (ring || still || !waits) home += ((ring?.aside && W > 1100 ? W - wide / 2 - 50 : ring || still ? W / 2 : W / 2 + along(way) * reach) - home) * ease(ring ? 6 : 2.4)
    const edge = HIGH - 16 - up * (high - 16) + sunk * (tall + 30),
      rings = !!ring && !still && !gone && inRing(now - since)
    if (rings && !rang && ac) [17, 20, 17, 20].forEach((k, i) => setTimeout(() => note(k, 0.05, 0.3), i * 90))
    rang = rings
    // the receiver is on a spring
    if (gone) {
      y -= 900 * dt
    } else if (!grab) {
      if (still) x = y = vx = vy = 0
      else {
        const goal = phone.matches(':hover, :focus-visible') ? -12 : 0
        vx += (-x * 210 - vx * 15) * dt
        vy += ((goal - y) * 210 - vy * 13) * dt
        x += vx * dt
        y += vy * dt
      }
    }
    const shake = rings ? Math.sin(now * 62) : 0,
      tilt = clamp(x * 0.12, -16, 16) + shake * 3.4 + (gone ? -14 : clamp(y * 0.05, -7, 3)),
      px = home + x + shake * 3,
      py = edge + y - (rings ? 7 : 0)
    phone.style.transform = `translate(${px - wide / 2}px,${py - tall + 3 - HIGH}px) rotate(${tilt}deg)`
    box.style.transform = `translateY(${(1 - up) * (high + 20)}px)`

    g.clearRect(0, 0, W, HIGH)
    const weight = 9 * (1 - clamp(-y / 40, 0, 1)),
      line = (q: number) =>
        edge +
        weight * Math.exp(-(((q - home) / 170) ** 2)) +
        (still ? 0 : Math.sin(q * 0.006 + now) * 1.5) +
        (rings ? Math.sin(q * 0.05 + now * 44) * 4 * Math.sin((Math.PI * q) / W) : 0)
    g.beginPath()
    g.moveTo(0, HIGH)
    for (let q = 0; q <= W + 6; q += 6) g.lineTo(q, line(q))
    g.lineTo(W + 6, HIGH)
    g.fillStyle = rgba(colour.map(Math.round), 1)
    g.fill()
    g.beginPath()
    for (let q = 0; q <= W + 6; q += 6) g.lineTo(q, line(q))
    g.strokeStyle = rgba(CREAM, 1)
    g.lineWidth = 2.6
    g.stroke()
    // light runs along the line, from left to right
    if (!still && up < 0.5) {
      g.strokeStyle = rgba(SUN, 1)
      g.lineWidth = 4
      g.lineCap = 'round'
      for (let k = 0; k < 3; k++) {
        const from = ((now * 0.16 + k / 3) % 1) * (W + 160) - 160
        g.beginPath()
        for (let q = from; q <= from + 110; q += 6) g.lineTo(q, line(q))
        g.stroke()
      }
    }
    // off the hook, it hangs on its coiled cord
    if (y < -16) {
      const ax = home - 60,
        ay = line(ax),
        bx = px - wide * 0.36,
        by = py - 12,
        long = Math.hypot(bx - ax, by - ay),
        turns = 13
      g.beginPath()
      for (let i = 0; i <= turns * 12; i++) {
        const u = i / (turns * 12),
          a = u * turns * 6.283
        g.lineTo(ax + (bx - ax) * u + Math.cos(a) * 7, ay + (by - ay) * u + Math.sin(a) * Math.min(6, long / 12))
      }
      g.strokeStyle = rgba(mix(HOT, CREAM, 0.55), 1)
      g.lineWidth = 2.4
      g.stroke()
    }
  }
  dress()
  return {
    call,
    draw,
    end,
    ringing: () => !!ring,
    show(on: boolean) {
      if (on === shown) return
      shown = on
      if (!on && ring) ring = null
      dress()
    },
    /** What lifting it does from now on. */
    become(next: Rest) {
      rest = next
      dress()
    },
    remove() {
      removeEventListener('pointermove', near)
      size.disconnect()
      root.remove()
    },
  }
}
