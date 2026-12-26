// The background: folds of silk that follow the mouse, and turn red where memory ties the lines together.
import { ux, uy } from './touch'
import { clamp, still, t } from './util'

const FRAGMENT = `precision highp float;uniform vec2 r,m;uniform vec3 s;uniform float t,h;uniform vec4 k;uniform vec3 L,H;
float f(vec2 p){float v=0.,a=.55;for(int i=0;i<4;i++){v+=a*sin(p.x)*sin(p.y);p=mat2(1.5,1.1,-1.1,1.5)*p+1.7;a*=.5;}return v;}
void main(){vec2 u=gl_FragCoord.xy/r,A=vec2(r.x/r.y,1.),p=u*A*2.1;vec2 q=vec2(f(p+t*.07),f(p.yx*1.2-t*.05+3.));vec2 d=(u-m)*A;float pull=exp(-dot(d,d)*7.);q+=d*pull*1.6;
vec2 e=(u-s.xy)*A;float l=length(e),z=(l-s.z*1.3)*9.,ri=exp(-z*z)*max(0.,1.-s.z);q+=e/(l+.01)*ri*.35;
float w=f(p+q*2.2+t*.04),fo=pow(.5+.5*sin(w*5.+q.x*3.),2.2);vec3 c=mix(L,H,fo);c+=H*.34*pull*(.4+fo)+vec3(0.,.05,.09)*q.y+(H*.35+.03)*ri;
vec2 a=(u-k.xy)*A,b=(u-k.zw)*A;float n=(exp(-dot(a,a)*9.)+exp(-dot(b,b)*9.))*h;c=mix(c,mix(vec3(.16,.01,.05),vec3(.48,.05,.09),fo),clamp(n*1.1+h*.72,0.,1.));gl_FragColor=vec4(c,1.);}`

/** Two colours, dark and light, as red, green and blue from 0 to 1. */
export type Silk = [number, number, number, number, number, number]
export const DEEP: Silk = [0.004, 0.125, 0.135, 0, 0.31, 0.27]
export const EMBER: Silk = [0.2, 0.03, 0.07, 0.62, 0.17, 0.1]

export interface Light {
  /** heat: how red, 0 to 1. spots: two places in the window that burn first, as x, y, x, y from 0 to 1. */
  draw: (want: Silk, heat: number, spots: number[]) => void
  hit: (x: number, y: number) => void // a ripple, from a place in the window
  low: () => void // draw less, on a slow computer
}

/** Without WebGL nothing is drawn, and the page keeps its plain dark background. */
export function makeSilk(c: HTMLCanvasElement): Light {
  const none: Light = { draw() {}, hit() {}, low() {} }
  const g = c.getContext('webgl', {
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  if (!g) return none
  const shader = (kind: number, source: string) => {
    const o = g.createShader(kind)!
    g.shaderSource(o, source)
    g.compileShader(o)
    return o
  }
  const p = g.createProgram()!
  g.attachShader(p, shader(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'))
  g.attachShader(p, shader(g.FRAGMENT_SHADER, FRAGMENT))
  g.bindAttribLocation(p, 0, 'a')
  g.linkProgram(p)
  if (!g.getProgramParameter(p, g.LINK_STATUS)) return none
  g.useProgram(p)
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW)
  g.enableVertexAttribArray(0)
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
  const at = (name: string) => g.getUniformLocation(p, name)
  const U = { r: at('r'), m: at('m'), s: at('s'), t: at('t'), h: at('h'), k: at('k'), L: at('L'), H: at('H') }
  const now: number[] = [...DEEP]
  let sx = 0.5,
    sy = 0.5,
    coarse = 2.5,
    ripple = [0.5, 0.5, -9]
  const fit = () => {
    c.width = Math.ceil(innerWidth / coarse)
    c.height = Math.ceil(innerHeight / coarse)
    g.viewport(0, 0, c.width, c.height)
  }
  fit()
  addEventListener('resize', fit)
  return {
    draw(want, heat, [a, b, d, e]) {
      sx += (ux - sx) * 0.06
      sy += (uy - sy) * 0.06
      now.forEach((v, i) => (now[i] += (want[i] - v) * 0.05))
      g.uniform3f(U.L, now[0], now[1], now[2])
      g.uniform3f(U.H, now[3], now[4], now[5])
      g.uniform2f(U.r, c.width, c.height)
      g.uniform2f(U.m, sx, 1 - sy)
      g.uniform3f(U.s, ripple[0], ripple[1], still ? 1 : clamp((t - ripple[2]) / 1.4, 0, 1))
      g.uniform1f(U.t, still ? 8 : t)
      g.uniform1f(U.h, heat)
      g.uniform4f(U.k, a, 1 - b, d, 1 - e)
      g.drawArrays(g.TRIANGLES, 0, 3)
    },
    hit(x, y) {
      ripple = [x / innerWidth, 1 - y / innerHeight, t]
    },
    low() {
      coarse = 5
      fit()
    },
  }
}
