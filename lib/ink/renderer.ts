/*
 * WebGL renderer for the ink: the body of each burst, and the flood that ends the page.
 *
 * A burst is two spherical skins of ink, one inside the other, seen from below against the sky. One number, `t`,
 * is the moment being drawn:
 *   0.10  a black ring with a window of sky at its heart
 *   0.20  a solid disc, the rim breaking into hairs
 *   0.30  the outer skin tears off as a crust of membranes
 *   0.40  the core curdles into lace
 *   0.55  strands bead up under surface tension
 *   0.70  separate drops
 *   1.00  a grey trace, then nothing
 * The skins can be turned to any angle in space (`turn`), and the ink on them is carried round like the land on a globe.
 * Nothing is stored between frames, so a burst can hang at any moment, or be scrubbed back and forth by scrolling.
 */

export type RGB = [number, number, number];
export type BurstDraw = { x: number; y: number; r: number; t: number; turn: Float32Array; seed: RGB; color: RGB }; // turn: 3x3 rotation, row by row
export type FloodDraw = { edge: number; color: RGB; seed: number };
export type KeepBox = { l: number; t: number; r: number; b: number };

const MAX_KEEP = 4;
export const QUAD = 1.3; // the quad is a little larger than the burst's reach, for stragglers

const NOISE = /* glsl */ `
precision highp float;
vec3 h33(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2. - 1.; }
float gn(vec3 p){
  vec3 i = floor(p), f = p - i, u = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(dot(h33(i),f), dot(h33(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),
                 mix(dot(h33(i+vec3(0,1,0)),f-vec3(0,1,0)), dot(h33(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
             mix(mix(dot(h33(i+vec3(0,0,1)),f-vec3(0,0,1)), dot(h33(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),
                 mix(dot(h33(i+vec3(0,1,1)),f-vec3(0,1,1)), dot(h33(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);
}`;

const BURST_VERT = /* glsl */ `
attribute vec2 a;
uniform vec2 uView, uAt; uniform float uReach;
varying vec2 v, vPx;
void main(){ v = a*${QUAD.toFixed(2)}; vPx = uAt + v*uReach; vec2 c = vPx/uView*2.-1.; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;

const BURST_FRAG = NOISE + /* glsl */ `
varying vec2 v, vPx;
uniform float uT, uReach, uDpr;
uniform vec3 uSeed, uInk;
uniform mat3 uTurn;        // from the screen back to the unturned burst, where the ink is looked up
uniform vec4 uKeep[${MAX_KEEP}];

const float FAR = .55;     // the far side of a skin is fainter than the near side, so the turn reads as depth

float fbm(vec3 p, float bead){ return gn(p)*(.62+.30*bead) + gn(p*2.13+7.1)*(.3-.02*bead) + gn(p*4.4+3.7)*.16*(1.-bead); }

// One side of a skin. th: how far it has torn open (-.4 whole, +.4 gone). w: width of the membranes still strung
// across the holes. z: how edge-on the skin is here, which darkens the rim. bead: surface tension.
float skin(vec3 n, float fq, float th, float w, float z, float soft, float curdle, float bead){
  vec3 q = n*fq + uSeed;
  q += curdle*vec3(gn(q*1.6+11.), gn(q*1.6+23.), gn(q*1.6+37.));
  float ez = 1.-z, g = fbm(q, bead) - bead*.34*ez*ez;
  float ink = smoothstep(th-soft, th+soft, g);
  if (w > 0.) { float m = gn(q*1.5+51.); ink = max(ink, (1.-smoothstep(w*.4, w, abs(m)))*.8); }
  return 1.-exp(-ink*max(2.1+g*3.6,.45)/max(z,.3)); // uneven thickness, so even whole ink shows that it is turning
}
float ramp(float t, vec4 at, vec4 val){
  return t < at.x ? val.x : t < at.y ? mix(val.x,val.y,(t-at.x)/(at.y-at.x)) : t < at.z ? mix(val.y,val.z,(t-at.y)/(at.z-at.y)) : mix(val.z,val.w,clamp((t-at.z)/(at.w-at.z),0.,1.));
}

void main(){
  float t = uT, k = 1.-clamp(t/.6,0.,1.);
  float dl = length(v); vec3 dir = vec3(v/max(dl,1e-4),0.), rim = uTurn*dir, eye = uTurn[2];
  float Ro = 1.-pow(k,1.6), Ri = .60*(1.-pow(1.-clamp(t/.5,0.,1.),1.7));
  if (dl > Ro*1.25+.02) discard;

  // ink never crosses the text: it tears apart as it comes near
  float clear = 1., fray = (gn(vec3(vPx/uDpr*.045, uSeed.x))*34. + gn(vec3(vPx/uDpr*.13, uSeed.y))*16.)*uDpr;
  for (int i=0;i<${MAX_KEEP};i++){ vec4 b = uKeep[i]; vec2 e = max(max(b.xy-vPx, vPx-b.zw), 0.); float m = length(e); clear = min(clear, m <= 0. ? 0. : smoothstep(6.*uDpr, 70.*uDpr, m + fray)*smoothstep(0., 10.*uDpr, m)); }
  if (clear <= 0.) discard;
  float near = (1.-clear)*.8;

  // the rim is never a clean circle: hairs at first, then the skin buckles and lets go
  float loose = smoothstep(.22,.65,t), bead = smoothstep(.40,.66,t), px = 2.2/uReach;
  // (hairs are too fine to carry round the edge without flickering, so they only drift as it turns)
  float hair = gn(dir*17.+uSeed+eye*3.)*.05 + gn(dir*41.+uSeed+eye*3.)*.035;
  float buckle = gn(rim*2.3+uSeed*1.3)*.10 + gn(rim*6.+uSeed)*.10;
  hair *= smoothstep(.06,.2,t)*(1.-bead)*smoothstep(.74,1.,dl/max(Ro,.02));
  vec2 p = v*(1. + hair + buckle*(.35+loose)*(1.-.6*bead)*smoothstep(.12,.3,t));
  vec3 on = uTurn*vec3(v, sqrt(max(Ro*Ro-dl*dl,0.)))*5.;
  p += loose*(1.-bead*.7)*.10*vec2(gn(on+uSeed), gn(on+uSeed.zxy+9.));
  float d = length(p), a = 0.;

  if (d < Ro) {
    float z = sqrt(Ro*Ro-d*d)/Ro, soft = .014+px/Ro*1.4; vec2 q = p/Ro;
    float th = ramp(t, vec4(.16,.30,.46,.95), vec4(-.42,.045,.16,.42)) + near;
    float w = .05*smoothstep(.2,.27,t)*(1.-smoothstep(.34,.46,t))*clear, fq = 3.4+3.4*bead, cu = .5*(1.-.6*bead);
    vec3 n = uTurn*vec3(q,0.), e = eye*z;
    float f = skin(n+e, fq, th, w, z, soft, cu, bead), b = skin(n-e, fq, th, w, z, soft, cu, bead)*FAR;
    a = (1.-(1.-f)*(1.-b))*(1.-smoothstep(.55,1.05,t)*.75);
    a *= smoothstep(0., px*1.5, (Ro-d)/Ro);
  }
  if (d < Ri && a < .995) {
    float z = sqrt(Ri*Ri-d*d)/Ri, soft = .018+px/Ri*1.2; vec2 q = p/Ri;
    float th = ramp(t, vec4(.22,.40,.62,1.1), vec4(-.36,.0,.15,.44)) + near;
    float w = .06*smoothstep(.26,.34,t)*(1.-smoothstep(.42,.6,t))*clear, fq = 2.1+2.5*bead, cu = .7*(1.-.55*bead);
    vec3 n = uTurn*vec3(q,0.)+5., e = eye*z;
    float f = skin(n+e, fq, th, w, z, soft, cu, bead), b = skin(n-e, fq, th, w, z, soft, cu, bead)*FAR;
    a = 1.-(1.-a)*(1.-(1.-(1.-f)*(1.-b))*(1.-smoothstep(.75,1.15,t)*.75));
  }
  // the window of sky at the heart of the shell as it opens
  if (t < .32) {
    vec2 c = v/max(Ro,.02);
    float wn = length(c-vec2(.06,-.05)) + gn(uTurn*vec3(c*4.,0.)+uSeed)*.28;
    a *= 1.-.85*(1.-smoothstep(.08,.26,wn))*(1.-smoothstep(.16,.32,t));
  }
  a *= smoothstep(0.,.12,clear);
  gl_FragColor = vec4(uInk*a, a);
}`;

const FLOOD_VERT = /* glsl */ `
attribute vec2 a;
uniform vec2 uView; uniform float uTop;
varying vec2 vPx;
void main(){ vPx = vec2((a.x*.5+.5)*uView.x, mix(uTop, uView.y, a.y*.5+.5)); vec2 c = vPx/uView*2.-1.; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;

// The ground filling with ink: a slow swell, a curdled lip, and drops thrown up ahead of it.
const FLOOD_FRAG = NOISE + /* glsl */ `
varying vec2 vPx;
uniform float uEdge, uDpr, uSeedF; uniform vec3 uInk;
void main(){
  vec2 p = vPx/uDpr;
  float swell = 26.*sin(p.x*.0061+uSeedF) + 15.*sin(p.x*.0173+uSeedF*2.);
  float lip = gn(vec3(p*.011, uSeedF))*46. + gn(vec3(p*.030, uSeedF+4.))*24. + gn(vec3(p*.075, uSeedF+9.))*5.;
  float d = p.y - uEdge/uDpr - swell - lip;           // > 0 is under the surface
  float a = smoothstep(-.8, .8, d);
  if (d < 0.) {
    float up = clamp(-d/150., 0., 1.);
    float g = gn(vec3(p*.045, uSeedF+2.))*.8 + gn(vec3(p*.11, uSeedF+6.))*.35;
    float th = mix(.10, .52, sqrt(up));
    a = max(a, smoothstep(th, th+.035, g)*(1.-smoothstep(.8,1.,up)));
  }
  gl_FragColor = vec4(uInk*a, a);
}`;

export type InkRenderer = {
  resize(cssW: number, cssH: number, scale: number): void;
  draw(bursts: BurstDraw[], flood: FloodDraw | null, keep: KeepBox[]): void;
  dispose(): void;
};

/** Returns null where WebGL isn't available; the page then runs with the 2D drops only. */
export function createInkRenderer(canvas: HTMLCanvasElement): InkRenderer | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
  let burst: Prog | null = null, flood: Prog | null = null, quad: WebGLBuffer | null = null;

  function program(vs: string, fs: string, names: string[]): Prog | null {
    const p = gl!.createProgram(); if (!p) return null;
    for (const [type, src] of [[gl!.VERTEX_SHADER, vs], [gl!.FRAGMENT_SHADER, fs]] as const) {
      const s = gl!.createShader(type); if (!s) return null;
      gl!.shaderSource(s, src); gl!.compileShader(s);
      if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS) && !gl!.isContextLost()) console.error('Ink shader:', gl!.getShaderInfoLog(s));
      gl!.attachShader(p, s); gl!.deleteShader(s);
    }
    gl!.bindAttribLocation(p, 0, 'a');
    gl!.linkProgram(p);
    if (!gl!.getProgramParameter(p, gl!.LINK_STATUS)) return null;
    return { p, u: Object.fromEntries(names.map(n => [n, gl!.getUniformLocation(p, n)])) };
  }

  function init() {
    burst = program(BURST_VERT, BURST_FRAG, ['uView', 'uAt', 'uTurn', 'uReach', 'uT', 'uDpr', 'uSeed', 'uInk', 'uKeep']);
    flood = program(FLOOD_VERT, FLOOD_FRAG, ['uView', 'uTop', 'uEdge', 'uDpr', 'uSeedF', 'uInk']);
    quad = gl!.createBuffer();
    gl!.bindBuffer(gl!.ARRAY_BUFFER, quad);
    gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl!.STATIC_DRAW);
    gl!.enableVertexAttribArray(0);
    gl!.vertexAttribPointer(0, 2, gl!.FLOAT, false, 0, 0);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA);
    gl!.clearColor(0, 0, 0, 0);
  }
  init();
  if (!burst || !flood) return null;

  const onLost = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', init);

  let s = 1;
  const boxes = new Float32Array(MAX_KEEP * 4);

  return {
    resize(cssW, cssH, scale) {
      s = scale;
      canvas.width = Math.max(1, Math.round(cssW * s)); canvas.height = Math.max(1, Math.round(cssH * s));
    },
    draw(bursts, fl, keep) {
      if (gl.isContextLost() || !burst || !flood) return;
      const W = canvas.width, H = canvas.height;
      gl.viewport(0, 0, W, H);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (fl) {
        gl.useProgram(flood.p);
        gl.uniform2f(flood.u.uView, W, H);
        gl.uniform1f(flood.u.uTop, Math.max(0, (fl.edge - 230) * s));
        gl.uniform1f(flood.u.uEdge, fl.edge * s);
        gl.uniform1f(flood.u.uDpr, s);
        gl.uniform1f(flood.u.uSeedF, fl.seed);
        gl.uniform3fv(flood.u.uInk, fl.color);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (!bursts.length) return;
      boxes.fill(-1e6);
      keep.slice(0, MAX_KEEP).forEach((b, i) => boxes.set([b.l * s, b.t * s, b.r * s, b.b * s], i * 4));
      gl.useProgram(burst.p);
      gl.uniform2f(burst.u.uView, W, H);
      gl.uniform1f(burst.u.uDpr, s);
      gl.uniform4fv(burst.u.uKeep, boxes);
      for (const b of bursts) {
        gl.uniform2f(burst.u.uAt, b.x * s, b.y * s);
        gl.uniformMatrix3fv(burst.u.uTurn, false, b.turn); // rows read as columns: the inverse, which is what the shader wants
        gl.uniform1f(burst.u.uReach, b.r * s);
        gl.uniform1f(burst.u.uT, b.t);
        gl.uniform3fv(burst.u.uSeed, b.seed);
        gl.uniform3fv(burst.u.uInk, b.color);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', init);
      if (burst) gl.deleteProgram(burst.p);
      if (flood) gl.deleteProgram(flood.p);
      if (quad) gl.deleteBuffer(quad);
    },
  };
}
