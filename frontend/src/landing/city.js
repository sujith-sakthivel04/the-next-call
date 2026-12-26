// Draws the rainy city of the one-minute story as SVG.
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const R = (x, y, w, h, f, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${o}/>`
const P = (d, f, o = '') => `<path d="${d}" fill="${f}" ${o}/>`
const G = 1000,
  LN = 'stroke="#6f91ad" stroke-width="2.2" pathLength="1" class="dr"'

// little windows, a few of them lit
function panes(x, y, w, h, dx, dy, skip) {
  let s = ''
  for (let a = x + 22; a < x + w - 34; a += dx)
    for (let b = y + 34; b < G - 60; b += dy) {
      if (
        skip &&
        a + 30 > skip[0] - 16 &&
        a < skip[0] + skip[2] + 16 &&
        b + 44 > skip[1] - 40 &&
        b < skip[1] + skip[3] + 36
      )
        continue
      const v = rnd()
      s += R(
        a,
        b,
        24,
        38,
        v > 0.88 ? '#ffb938' : v > 0.8 ? '#8a5a1c' : '#060b12',
        v > 0.8 ? '' : 'stroke="#38506a" stroke-width="1.5"',
      )
    }
  return s
}
function skyline(top, step, fill) {
  let d = `M-2600 ${G}`
  for (let x = -2600; x < 5200;) {
    const w = step * (0.6 + rnd()),
      y = top + rnd() * 170
    d += `L${x} ${y}h${w * 0.45}v${-20 * rnd()}h${w * 0.55}`
    x += w
  }
  return P(d + `L5200 ${G}Z`, fill)
}

// someone at a window, on the phone
function person(c, y, p) {
  const h = p.hair,
    k = p.skin
  const hair = {
    long: `M${c - 39} ${y - 108}C${c - 46} ${y - 176} ${c + 46} ${y - 176} ${c + 39} ${y - 108}C${c + 42} ${y - 70} ${c + 52} ${y - 50} ${c + 44} ${y - 34}H${c - 46}C${c - 54} ${y - 54} ${c - 42} ${y - 76} ${c - 39} ${y - 108}Z`,
    bun: `M${c - 36} ${y - 104}C${c - 46} ${y - 170} ${c + 46} ${y - 170} ${c + 36} ${y - 104}ZM${c - 20} ${y - 160}a20 20 0 1 1 40 0a20 20 0 1 1-40 0Z`,
    short: `M${c - 36} ${y - 100}C${c - 48} ${y - 168} ${c + 44} ${y - 172} ${c + 37} ${y - 104}Z`,
    curl: `M${c - 34} ${y - 98}a20 20 0 0 1-8-34a22 22 0 0 1 20-32a24 24 0 0 1 42 0a22 22 0 0 1 22 32a20 20 0 0 1-8 34Z`,
  }[h[0]]
  return (
    P(hair, h[1]) +
    P(`M${c - 14} ${y - 86}h28v34h-28Z`, p.shade) +
    P(
      `M${c - 78} ${y + 8}C${c - 76} ${y - 44} ${c - 38} ${y - 58} ${c - 16} ${y - 60}C${c - 6} ${y - 46} ${c + 6} ${y - 46} ${c + 16} ${y - 60}C${c + 38} ${y - 58} ${c + 76} ${y - 44} ${c + 78} ${y + 8}Z`,
      p.top,
    ) +
    P(
      `M${c - 31} ${y - 112}C${c - 32} ${y - 152} ${c + 32} ${y - 152} ${c + 31} ${y - 112}C${c + 30} ${y - 82} ${c + 12} ${y - 70} ${c} ${y - 70}C${c - 12} ${y - 70} ${c - 30} ${y - 82} ${c - 31} ${y - 112}Z`,
      k,
    ) +
    P(
      h[0] === 'long'
        ? `M${c - 33} ${y - 110}C${c - 30} ${y - 156} ${c + 34} ${y - 158} ${c + 33} ${y - 110}C${c + 20} ${y - 132} ${c - 8} ${y - 138} ${c - 33} ${y - 110}Z`
        : `M${c - 34} ${y - 116}C${c - 34} ${y - 160} ${c + 34} ${y - 160} ${c + 34} ${y - 116}C${c + 22} ${y - 134} ${c - 18} ${y - 134} ${c - 34} ${y - 116}Z`,
      h[1],
    ) +
    `<path d="M${c - 16} ${y - 104}h9M${c + 7} ${y - 104}h9M${c - 6} ${y - 83}q6 4 12 0" stroke="#3a1a30" stroke-width="3.4" stroke-linecap="round" fill="none"/>` +
    P(`M${c + 30} ${y + 8}L${c + 44} ${y - 84}l22 4L${c + 74} ${y + 8}Z`, p.arm || p.top) +
    R(c + 31, y - 126, 14, 48, '#170b26', `rx="4" transform="rotate(8 ${c + 38} ${y - 102})"`) +
    P(`M${c + 34} ${y - 104}c14-6 28 0 30 10s-2 20-14 20s-20-8-16-30Z`, k)
  )
}
function room(id, x, y, w, h, p, extra = '') {
  return `${R(x - 12, y - 12, w + 24, h + 24, '#03060a', 'stroke="#8fb0c9" stroke-width="2"')}${R(x, y, w, h, '#0d1826')}
 <g id="${id}" class="lit off"><clipPath id="c-${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#c-${id})">${R(x, y, w, h, p.wall)}${P(`M${x + w * 0.72} ${y}l-34 46h68Z`, p.lamp)}${P(`M${x + w * 0.72 - 34} ${y + 46}L${x - 20} ${y + h}H${x + w + 60}L${x + w * 0.72 + 34} ${y + 46}Z`, '#fff', ' opacity=".2"')}${extra}${person(x + w * 0.44, y + h, p)}${P(`M${x} ${y}h26q-2 ${h * 0.6} -26 ${h}Z`, p.cur)}${P(`M${x + w} ${y}h-22q2 ${h * 0.6} 22 ${h}Z`, p.cur)}</g></g>
 ${R(x - 22, y + h + 10, w + 44, 14, '#22364a')}`
}
// the other person on the line: only an outline
function stranger(id, x, y) {
  return (
    R(x - 8, y - 8, 136, 156, '#03060a', 'stroke="#8fb0c9" stroke-width="2"') +
    `<g id="${id}" class="strange off">${R(x, y, 120, 140, '#e4f1ff', 'class="cold"')}${P(`M${x + 4} ${y + 140}C${x + 8} ${y + 92} ${x + 34} ${y + 86} ${x + 46} ${y + 82}C${x + 26} ${y + 62} ${x + 30} ${y + 22} ${x + 60} ${y + 22}S${x + 94} ${y + 62} ${x + 74} ${y + 82}C${x + 88} ${y + 86} ${x + 112} ${y + 92} ${x + 116} ${y + 140}Z`, '#04070c')}${R(x + 84, y + 38, 10, 36, '#04070c', 'rx="3"')}${P(`M${x + 82} ${y + 140}l4-70h16l14 70Z`, '#04070c')}</g>`
  )
}
const block = (x, y, w, f, side, skip, roof = '') =>
  P(`M${x + w} ${y + 10}l26 16V${G}h-26Z`, side, LN) +
  R(x, y, w, G - y, f, LN) +
  roof +
  panes(x, y, w, G - y, 58, 84, skip)

export function drawCity() {
  seed = 7
  const E = [1560, 520, 210, 220],
    D = [2130, 570, 200, 210],
    F = [690, 560, 190, 210],
    Z = [1130, 430, 190, 210],
    B = [150, 680, 210, 170]
  let s = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060a12"/><stop offset=".5" stop-color="#0f1b2b"/><stop offset=".8" stop-color="#2a4056"/><stop offset="1" stop-color="#6b7f8e"/></linearGradient></defs>`
  s += R(-2600, -1500, 7800, 1500, '#060a12') + R(-2600, -2, 7800, G + 4, 'url(#sky)')
  for (let i = 0; i < 70; i++)
    s += `<circle cx="${-1000 + rnd() * 4600}" cy="${-700 + rnd() * 1000}" r="${1 + rnd() * 2.2}" fill="#ffe9d0" opacity="${0.35 + rnd() * 0.6}"/>`
  s +=
    '<g id="moon" class="lit"><circle cx="1010" cy="250" r="96" fill="#eaf1f6"/>' +
    P('M1000 154a96 96 0 1 0 0 192a118 118 0 0 1 0-192Z', '#b4c3d1') +
    '</g>'
  s +=
    P('M300 330q60-46 130-20q50-40 110-4q70-8 90 24Z', '#1a2b3d') +
    P('M1700 210q80-50 160-14q60-34 120 2q60 0 80 22Z', '#1a2b3d')
  s += skyline(600, 120, '#1f3145') + skyline(730, 150, '#121f2f')
  // back buildings with the two strangers
  s += block(930, 400, 170, '#0a121d', '#060b13', [956, 440, 120, 140]) + stranger('s-fr', 956, 450)
  s += block(1380, 300, 150, '#0a121d', '#060b13', [1396, 340, 120, 140]) + stranger('s-zh', 1396, 350)
  // the bank
  s +=
    block(-420, 560, 300, '#0c1622', '#070d16') +
    block(-60, 520, 560, '#101d2c', '#070d16', [-60, 520, 560, 500])
  s +=
    P('M-90 520L220 400L530 520Z', '#16273a', LN) +
    P('M-30 508L220 412L470 508Z', '#0a121d', LN) +
    R(-90, 520, 620, 26, '#1b2e42', LN)
  for (const x of [-30, 60, 404, 484 - 30])
    s +=
      R(x, 546, 40, G - 546, '#1b2e42', LN) +
      R(x + 28, 546, 12, G - 546, '#0f1c2a') +
      R(x - 8, 546, 56, 14, '#2a4157')
  s += `<text x="220" y="488" text-anchor="middle" font-family="Gabarito Variable,sans-serif" font-weight="700" font-size="44" fill="#ffc861">BANK</text>`
  s += room('w-bank', ...B, {
    hair: ['bun', '#20112e'],
    skin: '#c98a62',
    shade: '#a96d4b',
    top: '#f3efe6',
    wall: '#ffb938',
    lamp: '#fff3d0',
    cur: '#c06f12',
  })
  // Paris roof, tower, Elena, Daniel
  s += block(
    640,
    520,
    290,
    '#0e1927',
    '#070d16',
    [...F],
    P('M626 520L664 420H906L944 520Z', '#0a121d', LN) +
      R(700, 380, 34, 60, '#0a121d', LN) +
      R(850, 392, 28, 50, '#0a121d', LN),
  )
  s += room('w-fr', ...F, {
    hair: ['curl', '#5b2a1e'],
    skin: '#e7b28c',
    shade: '#c98f6c',
    top: '#23445f',
    wall: '#ffb938',
    lamp: '#fff3d0',
    cur: '#c06f12',
  })
  s += block(
    1080,
    360,
    300,
    '#101d2c',
    '#070d16',
    [...Z],
    R(1180, 300, 90, 60, '#101d2c', LN) + R(1222, 220, 6, 80, '#22364a'),
  )
  s += room('w-zh', ...Z, {
    hair: ['short', '#171024'],
    skin: '#e9bd95',
    shade: '#c99a74',
    top: '#f4ead8',
    wall: '#ffb938',
    lamp: '#fff3d0',
    cur: '#c06f12',
  })
  s += block(
    1520,
    430,
    420,
    '#0e1927',
    '#070d16',
    [...E],
    R(1506, 414, 448, 22, '#1b2e42', LN) + R(1840, 350, 60, 70, '#0a121d', LN),
  )
  s += room('w-el', ...E, {
    hair: ['long', '#2a1420'],
    skin: '#d99a70',
    shade: '#b97c56',
    top: '#0f2437',
    wall: '#ffb938',
    lamp: '#fff3d0',
    cur: '#c06f12',
  })
  s += P('M1540 754h250v10h-250Z', '#03060a')
  for (let i = 0; i < 13; i++) s += R(1544 + i * 20, 712, 4, 46, '#03060a')
  for (const x of [1562, 1752])
    s +=
      P(`M${x - 14} 742h38l-6 22h-26Z`, '#7a4a22') +
      P(
        `M${x + 5} 742c-34-14-24-44-16-46c2 16 8 24 14 30c-4-26 2-42 10-46c4 18 0 32-4 46c8-14 16-20 24-18c0 18-12 30-28 34Z`,
        '#4f7a78',
      )
  s += block(2060, 470, 380, '#101d2c', '#070d16', [...D], P('M2046 470L2250 380L2454 470Z', '#0a121d', LN))
  s += room('w-da', ...D, {
    hair: ['short', '#8a4a22'],
    skin: '#f0bd98',
    shade: '#cf9672',
    top: '#7d9bb3',
    wall: '#ffb938',
    lamp: '#fff3d0',
    cur: '#c06f12',
  })
  s += block(2560, 560, 340, '#0c1622', '#070d16')
  s +=
    R(-2600, G, 7800, 1400, '#070d15') +
    P(`M-2600 ${G}H5200`, 'none', 'stroke="#8fb0c9" stroke-width="3"') +
    [
      ['bank', B],
      ['fr', F],
      ['zh', Z],
      ['el', E],
      ['da', D],
    ]
      .map(
        ([n, b]) =>
          `<g id="sh-${n}" class="lit off">${[0, 1, 2, 3, 4].map((i) => R(b[0] + i * 8 + (i % 2) * 14, G + 12 + i * 26, b[2] - i * 16, 11, '#ffb938', `opacity="${0.5 - i * 0.09}" rx="5" class="wet" style="animation-delay:${-i * 0.5}s"`)).join('')}</g>`,
      )
      .join('')
  for (const x of [560, 1040, 1480, 2010])
    s +=
      R(x, 800, 8, 200, '#03060a') +
      P(`M${x - 22} 800h52l-10-22h-32Z`, '#03060a') +
      `<circle cx="${x + 4}" cy="806" r="11" fill="#ffdc94"/><path d="M${x + 4} 806L${x - 120} 1000H${x + 128}Z" fill="#ffc861" opacity=".1"/>`
  // telephone wires
  const wire = (id, a, b, c, w = 5) => {
    const m = (a[0] + b[0]) / 2,
      y = Math.max(a[1], b[1]) + Math.abs(a[0] - b[0]) * 0.13,
      d = `M${a}Q${m} ${y} ${b}`
    return `<g id="${id}" class="wire off"><path d="${d}" fill="none" stroke="#03060a" stroke-width="${w + 5}"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/><path class="pulse" d="${d}" fill="none" stroke="#fff" stroke-width="${w + 1}" stroke-linecap="round" stroke-dasharray="26 214"/></g>`
  }
  const bank = [330, 770]
  s +=
    wire('l-fr', [730, 770], bank, '#ffc861') +
    wire('l-zh', [1150, 640], bank, '#ffc861') +
    wire('l-el', [1580, 740], bank, '#ffc861') +
    wire('l-da', [2150, 780], bank, '#ffc861')
  s +=
    wire('r-fr', [870, 640], [975, 560], '#e4f1ff', 6) + wire('r-zh', [1310, 510], [1410, 460], '#e4f1ff', 6)
  return s
}
