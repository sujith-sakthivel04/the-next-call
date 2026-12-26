import { ux, uy } from './cursor.js'
import { $, clamp, still, t } from './util.js'

// Filled in below when the browser can draw it. Without WebGL the page keeps its plain dark background.
export const light = { draw() {}, hit() {}, low() {} }

/* background: folds of silk that follow the mouse and burn where memory ties the lines */
const c = $('bg'),
  g = c.getContext('webgl', {
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
if (g) {
  const sh = (k, s) => {
      const o = g.createShader(k)
      g.shaderSource(o, s)
      g.compileShader(o)
      return o
    },
    p = g.createProgram()
  g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'))
  g.attachShader(
    p,
    sh(
      g.FRAGMENT_SHADER,
      `precision highp float;uniform vec2 r,m;uniform vec3 s;uniform float t,h;uniform vec4 k;uniform vec3 L,H;
float f(vec2 p){float v=0.,a=.55;for(int i=0;i<4;i++){v+=a*sin(p.x)*sin(p.y);p=mat2(1.5,1.1,-1.1,1.5)*p+1.7;a*=.5;}return v;}
void main(){vec2 u=gl_FragCoord.xy/r,A=vec2(r.x/r.y,1.),p=u*A*2.1;vec2 q=vec2(f(p+t*.07),f(p.yx*1.2-t*.05+3.));vec2 d=(u-m)*A;float pull=exp(-dot(d,d)*7.);q+=d*pull*1.6;
vec2 e=(u-s.xy)*A;float l=length(e),z=(l-s.z*1.3)*9.,ri=exp(-z*z)*max(0.,1.-s.z);q+=e/(l+.01)*ri*.35;
float w=f(p+q*2.2+t*.04),fo=pow(.5+.5*sin(w*5.+q.x*3.),2.2);vec3 c=mix(L,H,fo);c+=H*.34*pull*(.4+fo)+vec3(0.,.05,.09)*q.y+(H*.35+.03)*ri;
vec2 a=(u-k.xy)*A,b=(u-k.zw)*A;float n=(exp(-dot(a,a)*9.)+exp(-dot(b,b)*9.))*h;c=mix(c,mix(vec3(.16,.01,.05),vec3(.48,.05,.09),fo),clamp(n*1.1+h*.72,0.,1.));gl_FragColor=vec4(c,1.);}`,
    ),
  )
  g.bindAttribLocation(p, 0, 'a')
  g.linkProgram(p)
  if (g.getProgramParameter(p, g.LINK_STATUS)) {
    g.useProgram(p)
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW)
    g.enableVertexAttribArray(0)
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
    const U = Object.fromEntries('rmsthkLH'.split('').map((n) => [n, g.getUniformLocation(p, n)]))
    const jade = [0.004, 0.125, 0.135, 0, 0.31, 0.27],
      PAL = [
        ['how', jade],
        ['clues', [0.14, 0.02, 0.05, 0.5, 0.1, 0.1]],
        ['city', jade],
        ['limits', jade],
        ['end', [0.2, 0.03, 0.07, 0.62, 0.17, 0.1]],
      ].map(([i, c]) => [$(i), c]),
      now6 = [...jade]
    let sx = 0.5,
      sy = 0.5,
      q = 2.5,
      hit = [0.5, 0.5, -9]
    const fit = () => {
      c.width = Math.ceil(innerWidth / q)
      c.height = Math.ceil(innerHeight / q)
      g.viewport(0, 0, c.width, c.height)
    }
    fit()
    addEventListener('resize', fit)
    light.draw = (heat, knots) => {
      sx += (ux - sx) * 0.06
      sy += (uy - sy) * 0.06
      const K = knots,
        o = (k) => [k.x / innerWidth, 1 - (k.y - scrollY) / innerHeight],
        near = clamp(1 - scrollY / innerHeight, 0, 1),
        pr = $('how').getBoundingClientRect(),
        warm =
          clamp((-pr.top / (pr.height - innerHeight)) * 2.4 - 1.1, 0, 1) *
          clamp(pr.bottom / innerHeight - 0.3, 0, 1)
      let want = jade
      for (const [e, k] of PAL) if (e.getBoundingClientRect().top < innerHeight * 0.55) want = k
      now6.forEach((v, i) => (now6[i] += (want[i] - v) * 0.05))
      g.uniform3f(U.L, ...now6.slice(0, 3))
      g.uniform3f(U.H, ...now6.slice(3))
      g.uniform2f(U.r, c.width, c.height)
      g.uniform2f(U.m, sx, 1 - sy)
      g.uniform3f(U.s, hit[0], hit[1], still ? 1 : clamp((t - hit[2]) / 1.4, 0, 1))
      g.uniform1f(U.t, still ? 8 : t)
      g.uniform1f(U.h, Math.max(heat * near, warm))
      warm > 0 ? g.uniform4f(U.k, 0.3, 0.75, 0.8, 0.45) : g.uniform4f(U.k, ...o(K[1]), ...o(K[2]))
      g.drawArrays(g.TRIANGLES, 0, 3)
    }
    light.hit = (a, b) => {
      hit = [a / innerWidth, 1 - (b - scrollY) / innerHeight, t]
    }
    light.low = () => {
      q = 5
      fit()
    }
  }
}
