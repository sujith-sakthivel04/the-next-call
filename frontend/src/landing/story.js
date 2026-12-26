// The one-minute story: you answer the phone at a bank in a rainy city. It lives in a shadow root, so its
// styles and ids cannot touch the page's.
import { drawCity } from './city.js'
import css from './story.css?inline'
import { still } from './util.js'

const BODY = `<div id="view">
<svg id="city" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A rainy city at night. Telephone wires join lit apartment windows to the bank."></svg>
<div id="lamp"></div><canvas id="wet" aria-hidden="true"></canvas><div id="flash"></div><div id="dim"></div>
<div id="speech" aria-live="polite"><p id="who"></p><p id="said"></p><p id="means"></p></div>
</div>
<div id="panel"><p id="tell" aria-live="polite"></p><div id="do"></div></div>`

const at = {
  city: { x: 930, y: 600, w: 2150, h: 1000, fx: 0.43, fy: 0.52, m: 1900 },
  el: { x: 1665, y: 630, w: 760 },
  fr: { x: 850, y: 610, w: 820, m: 470 },
  zh: { x: 1290, y: 510, w: 820, m: 470 },
  all: { x: 930, y: 600, w: 1900, h: 900, fx: 0.43, fy: 0.6, m: 1900 },
  da: { x: 2230, y: 675, w: 760 },
}
const scenes = {
  ring: {
    cam: at.city,
    lit: ['bank', 'el'],
    wires: ['l-el'],
    tell: 'You answer the phone at a bank. It is ringing. (Everyone here is made up.)',
    do: [['Answer', 'hello']],
  },
  hello: {
    cam: at.el,
    lit: ['bank', 'el'],
    wires: ['l-el'],
    who: 'Elena',
    lang: 'es',
    said: '“Se me cayó el teléfono y se rompió la pantalla.”',
    long: 1,
    means: 'I dropped my phone and the screen broke. I’m using another one and need to get in.',
    tell: 'You have one question to check it is really her.',
    do: [['Ask: “Is this your new phone?”', 'yes']],
  },
  yes: {
    cam: at.el,
    lit: ['bank', 'el'],
    wires: ['l-el'],
    who: 'Elena',
    lang: 'es',
    said: '“Sí, es el mío.”',
    means: 'Yes, it’s mine.',
    tell: 'She passed the check. What do you do?',
    do: [
      ['Let her in', 'in'],
      ['Something feels wrong', 'wrong', 'b'],
    ],
  },
  in: {
    cam: at.el,
    lit: ['bank', 'el'],
    wires: ['l-el'],
    who: 'Elena',
    lang: 'es',
    said: '“Sí, es el mío.”',
    means: 'Yes, it’s mine.',
    tell: 'So would most people. But this bank remembers who said that before.',
    do: [['Remember', 'fr1']],
  },
  wrong: {
    cam: at.el,
    lit: ['bank', 'el'],
    wires: ['l-el'],
    who: 'Elena',
    lang: 'es',
    said: '“Sí, es el mío.”',
    means: 'Yes, it’s mine.',
    tell: 'Nothing in this call can tell you that. The answer is in earlier calls.',
    do: [['Remember', 'fr1']],
  },
  fr1: {
    cam: at.fr,
    lit: ['fr'],
    wires: ['l-fr'],
    who: '18 November, a customer in French',
    lang: 'fr',
    said: '“Oui, c’est le mien.”',
    means: 'Yes, it’s mine. My mobile fell and the screen is ruined.',
    tell: 'The same reason. The same yes. The bank let them in.',
    do: [['What happened next?', 'fr2']],
  },
  fr2: {
    cam: at.fr,
    lit: ['fr'],
    wires: ['l-fr'],
    red: ['fr'],
    who: '18 November',
    said: 'Someone else was on the line.',
    tell: 'A caller had told them to say yes. USD 2,340 left the account.',
    do: [['Remember another', 'zh1']],
  },
  zh1: {
    cam: at.zh,
    lit: ['zh'],
    wires: ['l-zh'],
    red: ['zh'],
    who: '6 December, a customer in Chinese',
    lang: 'zh',
    said: '“是的，是我的。”',
    means: 'Yes, it’s mine. I dropped my phone and the screen shattered.',
    tell: 'It happened again. A stranger was watching their screen. USD 1,780 left the account.',
    do: [['Back to Elena', 'now']],
  },
  now: { cam: at.all, lit: ['bank', 'el', 'fr', 'zh'], wires: ['l-el'], memory: 1 },
  ask: {
    cam: at.el,
    lit: ['bank', 'el'],
    wires: ['l-el'],
    who: 'You ask Elena',
    said: '“What model is the new phone, and is it with you now?”',
    long: 1,
    tell: 'A coached yes cannot answer that. If this question is ever fooled too, the bank will remember that as well.',
    do: [['Take the next call', 'da']],
  },
  da: {
    cam: at.da,
    lit: ['bank', 'da'],
    wires: ['l-da'],
    who: 'Daniel',
    lang: 'en',
    said: '“Yes, it is.”',
    means: 'I treated myself to a new phone this week.',
    tell: 'Same yes, different reason. No earlier call matches, so nobody troubles Daniel.',
    do: [
      ['Open the app', () => location.assign('/app/')],
      ['Play it again', 'ring', 'b'],
    ],
  },
}

/* starts the story inside host, from the beginning. Returns what stops it and takes it away */
export function mountStory(host) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>${css}</style>${BODY}`
  const $ = (id) => root.getElementById(id),
    stops = []
  let rainRaf = 0
  const mem = { fr: true, zh: true }
  $('city').innerHTML = drawCity()

  // camera: a point to look at and how wide to look
  let cam = null,
    goal = null,
    raf = 0
  function frame(c) {
    const v = $('view'),
      W = v.clientWidth,
      H = v.clientHeight,
      m = W < 820,
      w = m ? Math.max(c.m || c.w * 0.5, 0) : Math.max(c.w, ((c.h || 0) * W) / H),
      h = (w * H) / W
    return [c.x - w * (m ? 0.5 : (c.fx ?? 0.7)), c.y - h * (m ? 0.64 : (c.fy ?? 0.5)), w, h]
  }
  function look(c, cut) {
    goal = c
    const to = frame(c)
    cancelAnimationFrame(raf)
    if (!cam || cut || still) {
      cam = to
      return put()
    }
    const from = cam,
      t0 = performance.now(),
      T = 1500
    ;(function go(t) {
      let k = Math.min(1, Math.max(0, (t - t0) / T))
      k = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
      cam = from.map((a, i) => a + (to[i] - a) * k)
      put()
      if (k < 1) raf = requestAnimationFrame(go)
    })(t0)
  }
  const put = () => $('city').setAttribute('viewBox', cam.map((n) => n.toFixed(1)).join(' '))
  const size = new ResizeObserver(() => goal && look(goal, true))
  size.observe($('view'))
  stops.push(() => size.disconnect())

  function go(k) {
    let c = scenes[k]
    if (c.memory) {
      const both = mem.fr && mem.zh
      c = {
        ...c,
        red: Object.keys(mem).filter((m) => mem[m]),
        lit: ['bank', 'el', ...Object.keys(mem).filter((m) => mem[m])],
        tell: both
          ? 'Two earlier calls match Elena’s: same reason, same yes, same steps on the account. A yes is not enough this time.'
          : 'One earlier call is not enough to go on. The bank just keeps watching. Bring the memory back and it knows what to ask.',
        do: [
          ...(both ? [['Ask a better question', 'ask']] : []),
          [
            mem.fr ? 'Forget 18 November' : 'Bring back 18 November',
            () => {
              mem.fr = !mem.fr
              go('now')
            },
            'b',
          ],
          [
            mem.zh ? 'Forget 6 December' : 'Bring back 6 December',
            () => {
              mem.zh = !mem.zh
              go('now')
            },
            'b',
          ],
        ],
      }
    }
    for (const n of ['bank', 'el', 'fr', 'zh', 'da'])
      for (const p of ['w-', 'sh-']) $(p + n).classList.toggle('off', !c.lit.includes(n))
    for (const n of ['fr', 'zh', 'el', 'da']) $('l-' + n).classList.toggle('off', !c.wires.includes('l-' + n))
    const was = ['fr', 'zh'].filter((n) => !$('s-' + n).classList.contains('off')).length,
      will = (c.red || []).length
    if (will > was && !still) {
      const f = $('flash')
      f.classList.remove('go')
      void f.offsetWidth
      f.classList.add('go')
    }
    for (const n of ['fr', 'zh'])
      for (const p of ['s-', 'r-']) $(p + n).classList.toggle('off', !(c.red || []).includes(n))
    $('moon').classList.toggle('off', !!c.said)
    $('speech').classList.toggle('on', !!c.said)
    $('dim').classList.toggle('on', !!c.said)
    if (c.said) {
      $('who').textContent = c.who
      $('said').textContent = c.said
      $('said').lang = c.lang || 'en'
      $('said').classList.toggle('long', !!c.long)
      $('means').textContent = c.means || ''
    }
    $('tell').textContent = c.tell
    $('do').replaceChildren(
      ...c.do.map(([t, f, b]) => {
        const e = document.createElement('button')
        e.textContent = t
        e.className = b || ''
        e.onclick = () => (typeof f === 'string' ? go(f) : f())
        return e
      }),
    )
    if (goal !== c.cam) look(c.cam)
  }
  go('ring')
  // rain, brighter where your lamp shines, and the camera leans with the mouse
  {
    const v = $('view'),
      c = $('wet'),
      g = c.getContext('2d')
    let W,
      H,
      mx = 0.62,
      my = 0.45,
      lx = 0.62,
      ly = 0.45
    const D = []
    const wetSize = new ResizeObserver(() => {
      W = c.width = v.clientWidth
      H = c.height = v.clientHeight
      D.length = 0
      for (let i = 0; i < Math.min(420, (W * H) / 3200); i++)
        D.push({ x: Math.random() * W * 1.2, y: Math.random() * H, z: 0.4 + Math.random() * 0.6 })
    })
    wetSize.observe(v)
    stops.push(() => wetSize.disconnect())
    v.addEventListener('pointermove', (e) => {
      const r = v.getBoundingClientRect()
      mx = (e.clientX - r.left) / W
      my = (e.clientY - r.top) / H
    })
    let last = 0
    function rain(t) {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      lx += (mx - lx) * 0.1
      ly += (my - ly) * 0.1
      $('lamp').style.setProperty('--lx', lx * 100 + '%')
      $('lamp').style.setProperty('--ly', ly * 100 + '%')
      $('city').style.transform = `scale(1.03) translate(${(0.5 - lx) * 22}px,${(0.5 - ly) * 12}px)`
      g.clearRect(0, 0, W, H)
      const R = Math.max(W, H) * 0.2
      for (const near of [0, 1]) {
        g.beginPath()
        for (const d of D) {
          const n = Math.hypot(d.x - lx * W, d.y - ly * H) < R ? 1 : 0
          if (n !== near) continue
          const l = 16 + d.z * 26
          g.moveTo(d.x, d.y)
          g.lineTo(d.x - l * 0.16, d.y + l)
        }
        g.strokeStyle = near ? 'rgba(255,226,170,.55)' : 'rgba(170,200,225,.2)'
        g.lineWidth = near ? 1.5 : 1.1
        g.stroke()
      }
      for (const d of D) {
        d.y += dt * (700 + d.z * 900)
        d.x -= dt * (110 + d.z * 140)
        if (d.y > H || d.x < -20) {
          d.y = -30 - Math.random() * 60
          d.x = Math.random() * W * 1.2
        }
      }
      rainRaf = requestAnimationFrame(rain)
    }
    if (!still) rainRaf = requestAnimationFrame(rain)
  }

  return () => {
    cancelAnimationFrame(raf)
    cancelAnimationFrame(rainRaf)
    stops.forEach((stop) => stop())
    root.replaceChildren()
  }
}
