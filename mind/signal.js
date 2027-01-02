// SIGNAL: the playable opening. Zach's implant is switched on and he flies through
// his own neural pathways. Cursor only, nothing can be failed.
// Everything is GPU animated: geometry is a static grid which slides along the path
// in whole steps, and the vertex shaders bend it into shape.
import * as THREE from 'three';

// ---------------------------------------------------------------- timeline (s)
const T_LINE1 = 1.4, T_LINE2 = 5.0, T_LIGHT = 8.8, T_FLY = 12.2;
const SYN_T = [16.0, 19.0, 22.0, 24.7, 27.4, 30.0, 32.6, 35.2, 37.7, 40.2];
const T_CRYSTAL = 36.5, T_STILL = 41.8, T_NO = 47.4, T_RING = 49.7, T_END = 51.4;
const SPEED = [[0, 0.8], [T_LIGHT, 0.9], [T_FLY, 2.4], [16, 15], [24, 21], [37, 27], [41.5, 25],
  [45.5, 11], [T_NO, 9], [T_RING, 78], [70, 80]];
// Synapse offsets from the middle of the tunnel: the first is left, the second right.
const SYN_O = [[-4.2, 0.4], [4.2, -0.3], [-2.6, 2.9], [3.3, 2.5], [0.4, -3.3], [-4.3, -1.5],
  [3.9, 1.3], [-1.3, 3.5], [3.1, -2.8], [-3.3, 0.6]];
const NSYN = SYN_T.length;
const LIGHT_DIST = 12;      // the cursor light flies this far ahead of the camera
const WINDOW = 190, BACK = 12;
const TRAIL = 18;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// Tunnel centre line. Must match path() in GLSL below.
const pathX = s => smooth(30, 170, s) * (15 * Math.sin(s * 0.0165) + 5.5 * Math.sin(s * 0.043 + 1));
const pathY = s => smooth(30, 170, s) * (9 * Math.sin(s * 0.021 + 2) + 3.5 * Math.sin(s * 0.047));

function speedAt(t) {
  for (let i = 1; i < SPEED.length; i++) {
    if (t < SPEED[i][0]) {
      const a = SPEED[i - 1], b = SPEED[i];
      return a[1] + (b[1] - a[1]) * smooth(a[0], b[0], t);
    }
  }
  return SPEED[SPEED.length - 1][1];
}

// ---------------------------------------------------------------- shaders
const COMMON = /* glsl */`
precision highp float;
uniform float uTime, uBase, uStep, uLit, uFront, uDark, uRed, uEnergy, uLightOn, uSpeed, uSurge;
uniform vec3 uLight;
uniform float uPul[4];
uniform float uPulA[4];
vec2 path(float s){
  return smoothstep(30., 170., s) * vec2(15.*sin(s*.0165) + 5.5*sin(s*.043 + 1.), 9.*sin(s*.021 + 2.) + 3.5*sin(s*.047));
}
// how awake the tunnel is at s: switched on by uLit, put out again behind uDark
float awake(float s){
  return (1. - smoothstep(uLit - 30., uLit, s)) * mix(.05, 1., smoothstep(uDark - 12., uDark + 18., s));
}
float racing(float s){
  float r = 0.;
  for(int i = 0; i < 4; i++){ float d = s - uPul[i]; r += uPulA[i] * exp(-d*d*(d > 0. ? .12 : .006)); }
  return r;
}
float fade(float d){ return exp(-d*.021) * smoothstep(.6, 6., d); }
// view-space ribbon; w.x = half width, returns the brightness factor when widened to stay visible
vec4 ribbon(vec3 p, vec3 q, float side, float w, out float thin, out float dist){
  vec4 a = viewMatrix * vec4(p, 1.);
  vec3 t = (viewMatrix * vec4(q - p, 0.)).xyz + vec3(0., 0., 1e-5);
  vec3 n = cross(normalize(t), normalize(a.xyz));
  float l = length(n);
  n = l > 1e-4 ? n / l : vec3(1., 0., 0.);
  dist = length(a.xyz);
  float ww = max(w, dist * .0032);
  thin = w / ww;
  a.xyz += n * side * ww;
  return projectionMatrix * a;
}
`;

const FIBRE_V = COMMON + /* glsl */`
attribute vec2 aGrid;   // segment, side
attribute vec4 aA;      // angle, radius, phase, hue
attribute vec3 aB;      // width, pulse length, pulse speed
varying float vSide, vI; varying vec3 vCol;
vec3 at(float s){
  float a = aA.x + .38*sin(s*.021 + aA.z) + .16*sin(s*.071 + aA.z*3.);
  float r = aA.y + 1.2*sin(s*.047 + aA.z*2.) + .45*sin(s*.13 + aA.z*5.);
  return vec3(path(s) + r*vec2(cos(a), sin(a)), -s);
}
void main(){
  float s = uBase + aGrid.x*uStep;
  vec3 p = at(s);
  float thin, d;
  gl_Position = ribbon(p, at(s + .6), aGrid.y, aB.x, thin, d);
  float aw = awake(s);
  float x = fract(s/aB.y - uTime*aB.z + aA.z);
  float pulse = pow(x, 16.) * (1. - smoothstep(.985, 1., x));
  float fd = (s - uLit)/7., front = exp(-fd*fd) * uFront;
  vec3 dl = p - uLight;
  float near = exp(-dot(dl, dl)*.022) * uLightOn;
  float race = racing(s);
  vI = aw*(.2 + .45*uEnergy + pulse*(2.2 + 3.*uEnergy) + uSurge*2.) + race*(3.5*aw + .4) + front*3. + near*.75;
  vI *= fade(d) * thin;
  vec3 c = mix(vec3(.04, .5, 1.), vec3(.95, .07, .72), aA.w);
  c = mix(c, vec3(.45, .92, 1.1), clamp(pulse*.6 + race*.5 + uSurge*.5, 0., .85));
  vCol = mix(c, vec3(1., .06, .05), uRed * (1. - smoothstep(uDark - 5., uDark + 35., s)));
  vSide = aGrid.y;
}`;
const FIBRE_F = /* glsl */`
precision highp float;
varying float vSide, vI; varying vec3 vCol;
void main(){
  float v = vSide*vSide;
  float k = exp(-v*34.) + .16*(1. - v)*(1. - v);
  gl_FragColor = vec4(min(vCol*vI*k, vec3(14.)), 1.);
}`;

// Faint membrane behind the fibres, gives the tunnel a body.
const WALL_V = COMMON + /* glsl */`
attribute vec2 aGrid;   // segment, angle
varying vec3 vN; varying float vI; varying float vR;
void main(){
  float s = uBase + aGrid.x*uStep, a = aGrid.y;
  vec2 c = vec2(cos(a), sin(a));
  float r = 14.5 + 1.3*sin(a*3. + s*.06) + .8*sin(a*5. - s*.11);
  vec3 p = vec3(path(s) + c*r, -s);
  vec4 v = viewMatrix*vec4(p, 1.);
  gl_Position = projectionMatrix*v;
  vec3 dl = p - uLight;
  vI = (awake(s)*(.35 + .65*uEnergy + uSurge) + racing(s)*1.3 + exp(-dot(dl, dl)*.012)*uLightOn*.5) * fade(length(v.xyz));
  vR = uRed*(1. - smoothstep(uDark - 5., uDark + 35., s));
  vN = vec3(c*3.2, s*.13);
}`;
const WALL_F = /* glsl */`
precision highp float;
varying vec3 vN; varying float vI; varying float vR;
float h(vec3 p){ p = fract(p*.3183 + .1); p *= 17.; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
float n3(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*(3. - 2.*f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  if(vI < .003) discard;
  float a = n3(vN);
#ifdef FINE
  a = a*.65 + n3(vN*2.7 + 9.)*.35;
#endif
  float vein = pow(max(1. - abs(a*2. - 1.), 0.), 9.);
  vec3 c = mix(vec3(.006, .035, .11), vec3(.07, .01, .1), smoothstep(.45, .8, a))*a*1.5 + vec3(.02, .16, .32)*vein*.55;
  c = mix(c, vec3(.22, .008, .01)*(a*.5 + vein), vR);
  gl_FragColor = vec4(c*vI, 1.);
}`;

const DUST_V = COMMON + /* glsl */`
attribute vec2 aCorner; // along, side
attribute vec4 aP;      // angle, radius, s, random
uniform float uCamS;
varying vec2 vC; varying float vI; varying float vH;
void main(){
  float s = uCamS - 4. + mod(aP.z - uCamS, 90.);
  float a = aP.x + .1*sin(uTime*.3 + aP.w*40.);
  vec2 o = aP.y*vec2(cos(a), sin(a));
  float len = .03 + uSpeed*.022;
  vec3 p = vec3(path(s) + o, -s), q = vec3(path(s + len) + o, -s - len);
  float thin, d;
  vec3 c = mix(p, q, aCorner.x);
  gl_Position = ribbon(c, c + (q - p), aCorner.y, .018 + .022*aP.w, thin, d);
  vec3 dl = p - uLight;
  vI = (awake(s)*(.5 + .5*uEnergy) + exp(-dot(dl, dl)*.05)*uLightOn*1.3 + .03)
     * exp(-d*.035)*smoothstep(1.2, 5., d)*thin*(.5 + aP.w)*(1. - smoothstep(75., 86., s - uCamS));
  vC = vec2(aCorner.x*2. - 1., aCorner.y); vH = aP.w;
}`;
const DUST_F = /* glsl */`
precision highp float;
varying vec2 vC; varying float vI; varying float vH;
void main(){
  float k = (1. - vC.x*vC.x)*(1. - vC.y*vC.y);
  gl_FragColor = vec4(mix(vec3(.35, .75, 1.), vec3(1., .5, .9), step(.8, vH))*k*vI*1.6, 1.);
}`;

const SYN_UNI = /* glsl */`
uniform float uConn[${NSYN}];  // seconds since connected, -1 = not yet
uniform float uNext;
`;
const SYN_V = COMMON + SYN_UNI + /* glsl */`
attribute vec3 iPos; attribute float iIdx;
varying vec2 vUv; varying float vT, vI, vN2;
void main(){
  vec4 v = viewMatrix*vec4(iPos, 1.);
  float d = length(v.xyz);
  v.xy += position.xy*6.;
  gl_Position = projectionMatrix*v;
  vUv = position.xy;
  vT = uConn[int(iIdx + .5)];
  vN2 = 1. - step(.5, abs(iIdx - uNext));
  float s = -iPos.z;
  vI = (1. - smoothstep(uLit - 12., uLit, s)) * exp(-d*.013) * smoothstep(1.5, 8., d);
}`;
const SYN_F = /* glsl */`
precision highp float;
uniform float uTime;
varying vec2 vUv; varying float vT, vI, vN2;
void main(){
  float r = length(vUv);
  if(r > 1. || vI < .002) discard;
  float edge = (1. - r)*(1. - r);
  float on = step(0., vT), beat = .5 + .5*sin(uTime*5.);
  float flash = on*exp(-max(vT, 0.)*2.6);
  float core = exp(-r*r*900.)*7. + exp(-r*r*120.)*1.5;
  float halo = .022/(r + .05)*edge;
  // slow rays so the glow is not a plain disc
  float a = atan(vUv.y, vUv.x);
  float ray = pow(.5 + .5*sin(a*5. + uTime*.7)*sin(a*3. - uTime*.5), 3.)*exp(-r*7.)*.8;
  vec3 c = mix(vec3(.08, .65, 1.), vec3(.5, .95, 1.1), on*.6);
  vec3 col = c*(core + halo*3. + ray)*(.55 + .25*beat*vN2 + on*.5 + flash*4.) + vec3(.8, .06, .6)*halo*(1.1 + flash*3.);
  // closing circle on the next one: "here"
  float rd = (r - .3 - .09*beat)*46., ring = exp(-rd*rd);
  col += vec3(.1, .7, 1.)*ring*vN2*(1. - on)*.8;
  // shock ring when connected
  float sd = (r - .92*(1. - exp(-max(vT, 0.)*2.4)))*22.;
  col += vec3(.3, .9, 1.2)*on*exp(-sd*sd)*exp(-max(vT, 0.)*2.2)*5.*(1. - r);
  gl_FragColor = vec4(min(col*vI, vec3(20.)), 1.);
}`;
const CORE_V = COMMON + SYN_UNI + /* glsl */`
attribute vec3 iPos; attribute float iIdx;
varying float vF, vI, vT;
void main(){
  vT = uConn[int(iIdx + .5)];
  float a = uTime*.6 + iIdx;
  vec3 p = position; p.xz = mat2(cos(a), -sin(a), sin(a), cos(a))*p.xz;
  vec3 n = normalize(p);
  p *= .42*(1. + .1*sin(uTime*4. + iIdx) + .14*sin(n.x*7. + uTime*2.)*n.y);
  vec4 v = viewMatrix*vec4(iPos + p, 1.);
  gl_Position = projectionMatrix*v;
  vF = 1. - min(1., abs(dot(normalize((viewMatrix*vec4(n, 0.)).xyz), normalize(v.xyz))));
  vI = (1. - smoothstep(uLit - 12., uLit, -iPos.z))*exp(-length(v.xyz)*.013);
}`;
const CORE_F = /* glsl */`
precision highp float;
varying float vF, vI, vT;
void main(){
  float on = step(0., vT);
  vec3 c = mix(vec3(.02, .2, .5), vec3(.3, 1.3, 2.), vF*vF) + on*vec3(1.2, 2.2, 2.6)*(.5 + 2.*exp(-max(vT, 0.)*2.));
  gl_FragColor = vec4(c*vI, 1.);
}`;
const DEN_V = COMMON + SYN_UNI + /* glsl */`
attribute vec3 aQ;      // next point
attribute vec4 aD;      // side, along 0..1, synapse, width
varying float vSide, vI; varying vec3 vCol;
void main(){
  float s = -position.z, l = aD.y, t = uConn[int(aD.z + .5)];
  vec3 w = .22*l*vec3(sin(uTime*1.3 + s), cos(uTime*1.1 + s*1.7), 0.);
  float thin, d;
  gl_Position = ribbon(position + w, aQ + w, aD.x, aD.w, thin, d);
  float on = step(0., t), b = l - t*1.5;
  float run = on*exp(-b*b*(b > 0. ? 90. : 9.))*7.;
  float idle = pow(fract(l*.9 + uTime*.45 + aD.z*.37), 10.);   // signals come in to the core
  vI = (1. - smoothstep(uLit - 12., uLit, s))*(.4 + idle*1.3 + on*.5 + run)*(1. - l*.65)*thin*exp(-d*.016)*smoothstep(1.2, 6., d);
  vCol = mix(mix(vec3(.1, .65, 1.), vec3(.85, .1, .8), l*.8), vec3(.5, 1., 1.1), clamp(run*.3, 0., .8));
  vSide = aD.x;
}`;

// Plain glow sprite: far pulse of the first beat and the cursor light.
const GLOW_V = /* glsl */`
precision highp float;
uniform vec3 uPos; uniform float uSize;
varying vec2 vUv;
void main(){
  vec4 v = viewMatrix*vec4(uPos, 1.);
  v.xy += position.xy*uSize;
  gl_Position = projectionMatrix*v; vUv = position.xy;
}`;
const GLOW_F = /* glsl */`
precision highp float;
uniform vec3 uCol; uniform float uAmt, uTime, uSharp;
varying vec2 vUv;
void main(){
  float r = length(vUv);
  if(r > 1.) discard;
  float e = (1. - r)*(1. - r);
  float k = exp(-r*r*uSharp)*3.5 + .03/(r + .045)*e*1.6;
  float fl = exp(-abs(vUv.y)*60.)*exp(-abs(vUv.x)*6.)*e*.9;  // small lens streak
  vec3 c = uCol*(k + fl) + vec3(1.)*exp(-r*r*uSharp*3.)*2.;
  gl_FragColor = vec4(c*uAmt, 1.);
}`;
const TRAIL_V = COMMON + /* glsl */`
uniform vec3 uTrail[${TRAIL}];
attribute vec2 aGrid;
varying float vSide, vI; varying vec3 vCol;
void main(){
  int i = int(aGrid.x + .5);
  int a = i < ${TRAIL - 1} ? i : ${TRAIL - 2};
  float l = aGrid.x/${(TRAIL - 1).toFixed(1)}, thin, d;
  gl_Position = ribbon(uTrail[i], uTrail[i] + uTrail[a + 1] - uTrail[a], aGrid.y, .2*(1. - l*.7), thin, d);
  vI = uLightOn*(1. - l)*(1. - l)*1.5*smoothstep(1.5, 5., d);
  vCol = mix(vec3(.2, .85, 1.), vec3(.5, .2, 1.), l);
  vSide = aGrid.y;
}`;

// The Stillness: black spikes with red light inside, pushed in from the walls.
const CRY_V = COMMON + /* glsl */`
attribute vec4 iA;      // s, angle, length, random
attribute vec2 iB;      // width, lean
uniform float uGrow, uCamS;
varying vec3 vW; varying vec3 vL; varying float vD, vR;
void main(){
  float g = smoothstep(iA.w*.45, iA.w*.45 + .55, uGrow);
  float tip = mix(19., 4.9 + iA.w*iA.w*4.5, g) + .12*sin(uTime*(1.5 + iA.w*2.) + iA.w*50.);
  vec2 dir = vec2(cos(iA.y), sin(iA.y)), tan2 = vec2(-dir.y, dir.x);
  float y = position.y, out1 = 1. - y;
  vec3 p = vec3(path(iA.x), -iA.x);
  p.xy += dir*(tip + out1*iA.z) + tan2*position.x*iB.x;
  p.z += position.z*iB.x + out1*iB.y*iA.z;
  vW = p; vL = vec3(position.xz*2., y*iA.z*.9 + iA.w*30.);
  vec4 v = viewMatrix*vec4(p, 1.);
  vD = length(v.xyz); vR = y;
  gl_Position = projectionMatrix*v;
}`;
const CRY_F = /* glsl */`
precision highp float;
uniform vec3 uLight; uniform float uTime, uLightOn, uGrow, uSurge;
varying vec3 vW; varying vec3 vL; varying float vD, vR;
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 e = normalize(cameraPosition - vW);
  if(dot(n, e) < 0.) n = -n;
  float rim = pow(1. - clamp(dot(n, e), 0., 1.), 3.);
  vec3 l = uLight - vW; float ld = dot(l, l);
  float dif = max(dot(n, normalize(l)), 0.)*uLightOn*14./(10. + ld);
  float spec = pow(max(dot(reflect(-normalize(l), n), e), 0.), 24.)*uLightOn*60./(20. + ld);
  // jagged cracks with light inside
  float c = abs(fract(vL.z*.55 + .35*sin(vL.x*5. + vL.z) + .25*sin(vL.y*7.)) - .5);
  float crack = (1. - smoothstep(0., .05, c))*(.6 + .4*sin(uTime*3. + vL.z));
  vec3 col = vec3(.006, .002, .004) + vec3(.02, .1, .15)*dif + vec3(.25, .8, 1.)*spec*.5;
  col += vec3(1., .03, .025)*(rim*.5 + crack*1.9*(.35 + vR) + pow(max(vR, 0.), 7.)*1.3);
  col += vec3(.3, .8, 1.)*uSurge*rim*2.;
  gl_FragColor = vec4(col*exp(-vD*.024)*smoothstep(0., .25, uGrow), 1.);
}`;

const RING_V = /* glsl */`
precision highp float;
uniform vec3 uPos;
varying vec2 vUv; varying float vD;
void main(){
  vec4 v = viewMatrix*vec4(uPos + vec3(position.xy*11., 0.), 1.);
  vD = length(v.xyz); gl_Position = projectionMatrix*v; vUv = position.xy;
}`;
const RING_F = /* glsl */`
precision highp float;
uniform float uTime, uAmt;
varying vec2 vUv; varying float vD;
void main(){
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  if(r > 1.) discard;
  float w = r + .012*sin(a*9. + uTime*3.) + .008*sin(a*17. - uTime*5.);
  float d = abs(w - .5), e = 1. - r;
  float k = exp(-d*d*6000.)*9. + .02/(d + .03)*e*1.6;
  float inner = (1. - smoothstep(0., .5, r))*.45;
  float ray = pow(.5 + .5*sin(a*14. + uTime)*sin(a*9. - uTime*1.4), 4.)*exp(-d*9.)*e*2.;
  vec3 c = vec3(.25, .85, 1.15)*(k + ray) + vec3(.55, .9, 1.)*inner + vec3(.8, .1, .7)*.012/(abs(w - .56) + .03)*e;
  gl_FragColor = vec4(c*uAmt*exp(-vD*.006), 1.);
}`;

// ---------------------------------------------------------------- scene
export function makeSignal({ tier = 2, onSay, onSfx, onDone } = {}) {
  const q = clamp(Math.round(tier) || 0, 0, 3);
  const N_FIBRE = [46, 72, 120, 170][q], N_SEG = [80, 100, 130, 160][q];
  const N_DUST = [260, 450, 900, 1500][q], N_CRY = [70, 100, 160, 230][q];

  let seed = 20240128; // repeatable layout
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Distance flown as a table over time, so the frame rate never changes the level.
  const TAB_HZ = 60, tab = new Float32Array(Math.ceil((T_END + 12) * TAB_HZ) + 2);
  for (let i = 1; i < tab.length; i++) tab[i] = tab[i - 1] + speedAt((i - 0.5) / TAB_HZ) / TAB_HZ;
  const distAt = t => {
    const f = clamp(t * TAB_HZ, 0, tab.length - 1.001), i = f | 0;
    return tab[i] + (tab[i + 1] - tab[i]) * (f - i);
  };
  const ringS = distAt(T_RING);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0.0006, 0.0012, 0.003);
  const camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.1, 420);
  const geos = [], mats = [];

  // Shared by reference between all materials.
  const U = {
    uTime: { value: 0 }, uBase: { value: 0 }, uStep: { value: WINDOW / N_SEG },
    uLit: { value: -100 }, uFront: { value: 0 }, uDark: { value: -1000 }, uRed: { value: 0 },
    uEnergy: { value: 0 }, uLightOn: { value: 0 }, uSpeed: { value: 0 }, uSurge: { value: 0 },
    uLight: { value: new THREE.Vector3(0, 0, -LIGHT_DIST) }, uCamS: { value: 0 }, uGrow: { value: 0 },
    uPul: { value: new Float32Array(4) }, uPulA: { value: new Float32Array(4) },
    uConn: { value: new Float32Array(NSYN).fill(-1) }, uNext: { value: 0 },
  };

  function add(geo, vs, fs, extra, opts, order) {
    const mat = new THREE.ShaderMaterial(Object.assign({
      uniforms: Object.assign({}, U, extra), vertexShader: vs, fragmentShader: fs,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      toneMapped: false,
    }, opts));
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order || 0;
    geos.push(geo); mats.push(mat); scene.add(m);
    return m;
  }
  // Attribute helper: three wants a 'position' for its draw range only when there is no index.
  const attr = (g, name, arr, n) => g.setAttribute(name, new THREE.BufferAttribute(arr, n));
  const iattr = (g, name, arr, n) => g.setAttribute(name, new THREE.InstancedBufferAttribute(arr, n));
  const strip = (idx, k, base) => {
    idx[k] = base; idx[k + 1] = base + 1; idx[k + 2] = base + 2;
    idx[k + 3] = base + 2; idx[k + 4] = base + 1; idx[k + 5] = base + 3;
  };

  // --- wall
  {
    const NA = 40, v = new Float32Array((N_SEG + 1) * (NA + 1) * 2), ix = new Uint32Array(N_SEG * NA * 6);
    let k = 0, j = 0;
    for (let i = 0; i <= N_SEG; i++) for (let a = 0; a <= NA; a++) { v[k++] = i; v[k++] = a / NA * Math.PI * 2; }
    for (let i = 0; i < N_SEG; i++) for (let a = 0; a < NA; a++) {
      const b = i * (NA + 1) + a, c = b + NA + 1;
      ix[j++] = b; ix[j++] = b + 1; ix[j++] = c; ix[j++] = c; ix[j++] = b + 1; ix[j++] = c + 1;
    }
    const g = new THREE.BufferGeometry();
    attr(g, 'aGrid', v, 2); g.setIndex(new THREE.BufferAttribute(ix, 1));
    add(g, WALL_V, WALL_F, {}, { defines: q > 0 ? { FINE: 1 } : {} }, 1);
  }

  // --- fibres
  {
    const nv = N_FIBRE * (N_SEG + 1) * 2;
    const gr = new Float32Array(nv * 2), A = new Float32Array(nv * 4), B = new Float32Array(nv * 3);
    const ix = new Uint32Array(N_FIBRE * N_SEG * 6);
    let v = 0, k = 0;
    for (let f = 0; f < N_FIBRE; f++) {
      const ang = (f + rnd() * 0.9) / N_FIBRE * Math.PI * 2 * 5, rad = 7.4 + Math.pow(rnd(), 1.3) * 5.5;
      const ph = rnd() * 6.283, hue = rnd() < 0.17 ? 0.7 + rnd() * 0.3 : rnd() * 0.16;
      const w = (0.16 + Math.pow(rnd(), 3) * 0.42) * (q === 0 ? 1.35 : 1);
      const len = 38 + rnd() * 45, sp = (45 + rnd() * 45) / len;
      for (let i = 0; i <= N_SEG; i++) for (let e = -1; e <= 1; e += 2) {
        if (e < 0 && i < N_SEG) { strip(ix, k, v); k += 6; }
        gr[v * 2] = i; gr[v * 2 + 1] = e;
        A[v * 4] = ang; A[v * 4 + 1] = rad; A[v * 4 + 2] = ph; A[v * 4 + 3] = hue;
        B[v * 3] = w; B[v * 3 + 1] = len; B[v * 3 + 2] = sp;
        v++;
      }
    }
    const g = new THREE.BufferGeometry();
    attr(g, 'aGrid', gr, 2); attr(g, 'aA', A, 4); attr(g, 'aB', B, 3);
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    add(g, FIBRE_V, FIBRE_F, {}, {}, 2);
  }

  // --- dust
  {
    const c = new Float32Array(N_DUST * 8), P = new Float32Array(N_DUST * 16), ix = new Uint32Array(N_DUST * 6);
    for (let i = 0; i < N_DUST; i++) {
      const a = rnd() * 6.283, r = 1.5 + Math.sqrt(rnd()) * 9, s = rnd() * 90, w = rnd();
      for (let j = 0; j < 4; j++) {
        c[i * 8 + j * 2] = j >> 1; c[i * 8 + j * 2 + 1] = (j & 1) * 2 - 1;
        P.set([a, r, s, w], i * 16 + j * 4);
      }
      strip(ix, i * 6, i * 4);
    }
    const g = new THREE.BufferGeometry();
    attr(g, 'aCorner', c, 2); attr(g, 'aP', P, 4); g.setIndex(new THREE.BufferAttribute(ix, 1));
    add(g, DUST_V, DUST_F, {}, {}, 3);
  }

  // --- synapses: glow, core, dendrites
  const synS = new Float32Array(NSYN), synX = new Float32Array(NSYN), synY = new Float32Array(NSYN);
  const iPos = new Float32Array(NSYN * 3), iIdx = new Float32Array(NSYN);
  for (let i = 0; i < NSYN; i++) {
    synS[i] = distAt(SYN_T[i]) + LIGHT_DIST; synX[i] = SYN_O[i][0]; synY[i] = SYN_O[i][1];
    iPos[i * 3] = pathX(synS[i]) + synX[i]; iPos[i * 3 + 1] = pathY(synS[i]) + synY[i]; iPos[i * 3 + 2] = -synS[i];
    iIdx[i] = i;
  }
  const quad = () => new THREE.PlaneGeometry(2, 2);
  function instanced(src, n) {
    const g = new THREE.InstancedBufferGeometry();
    if (src.index) g.setIndex(src.index);
    g.setAttribute('position', src.attributes.position);
    g.instanceCount = n;
    return g;
  }
  const synParts = [];
  {
    const g = instanced(quad(), NSYN);
    iattr(g, 'iPos', iPos, 3); iattr(g, 'iIdx', iIdx, 1);
    synParts.push(add(g, SYN_V, SYN_F, {}, {}, 5));
    const c = instanced(new THREE.IcosahedronGeometry(1, q > 1 ? 3 : 2), NSYN);
    iattr(c, 'iPos', iPos, 3); iattr(c, 'iIdx', iIdx, 1);
    synParts.push(add(c, CORE_V, CORE_F, {}, {}, 4));

    const P = [], Q = [], D = [], ix = [];
    const branch = (syn, x, y, z, dx, dy, dz, l0, l1, width, depth) => {
      const n = depth ? 6 : 10, step = (l1 - l0) * 9 / n;
      let px = x, py = y, pz = z;
      const pts = [px, py, pz];
      for (let i = 0; i < n; i++) {
        dx += (rnd() - 0.5) * 0.75; dy += (rnd() - 0.5) * 0.75; dz += (rnd() - 0.5) * 0.75;
        const m = step / Math.hypot(dx, dy, dz);
        px += dx * m; py += dy * m; pz += dz * m;
        pts.push(px, py, pz);
        if (depth < 1 && (i === 3 || i === 6)) {
          branch(syn, px, py, pz, dx + (rnd() - 0.5) * 1.6, dy + (rnd() - 0.5) * 1.6, dz + (rnd() - 0.5) * 1.6,
            l0 + (l1 - l0) * (i + 1) / n, l1, width * 0.6, depth + 1);
        }
      }
      const base = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const a = Math.min(i, n - 1) * 3, b = i * 3, l = l0 + (l1 - l0) * i / n;
        for (let e = -1; e <= 1; e += 2) {
          P.push(pts[b], pts[b + 1], pts[b + 2]);
          Q.push(pts[b] + pts[a + 3] - pts[a], pts[b + 1] + pts[a + 4] - pts[a + 1], pts[b + 2] + pts[a + 5] - pts[a + 2]);
          D.push(e, l, syn, width * (1 - l * 0.7));
        }
        if (i < n) { const o = base + i * 2; ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
      }
    };
    const arms = [6, 7, 9, 11][q];
    for (let i = 0; i < NSYN; i++) for (let a = 0; a < arms; a++) {
      const an = (a + rnd() * 0.7) / arms * 6.283;
      branch(i, iPos[i * 3], iPos[i * 3 + 1], iPos[i * 3 + 2], Math.cos(an), Math.sin(an), (rnd() - 0.5) * 1.6, 0, 1, 0.26, 0);
    }
    const d = new THREE.BufferGeometry();
    attr(d, 'position', new Float32Array(P), 3); attr(d, 'aQ', new Float32Array(Q), 3); attr(d, 'aD', new Float32Array(D), 4);
    d.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1));
    synParts.push(add(d, DEN_V, FIBRE_F, {}, {}, 4));
  }

  // --- far pulse of the first beat
  const farU = {
    uPos: { value: new THREE.Vector3(0, 0, -115) }, uSize: { value: 26 },
    uCol: { value: new THREE.Vector3(0.12, 0.45, 1) }, uAmt: { value: 0 }, uSharp: { value: 500 },
  };
  const far = add(quad(), GLOW_V, GLOW_F, farU, {}, 5);

  // --- cursor light and its trail
  const lightU = {
    uPos: U.uLight, uSize: { value: 3.2 }, uCol: { value: new THREE.Vector3(0.1, 0.75, 1) },
    uAmt: { value: 0 }, uSharp: { value: 260 },
  };
  add(quad(), GLOW_V, GLOW_F, lightU, {}, 7);
  const trail = [];
  for (let i = 0; i < TRAIL; i++) trail.push(new THREE.Vector3(0, 0, -LIGHT_DIST + i * 0.02));
  {
    const v = new Float32Array(TRAIL * 4), ix = new Uint16Array((TRAIL - 1) * 6);
    for (let i = 0; i < TRAIL; i++) { v.set([i, -1, i, 1], i * 4); if (i < TRAIL - 1) strip(ix, i * 6, i * 2); }
    const g = new THREE.BufferGeometry();
    attr(g, 'aGrid', v, 2); g.setIndex(new THREE.BufferAttribute(ix, 1));
    add(g, TRAIL_V, FIBRE_F, { uTrail: { value: trail } }, {}, 6);
  }

  // --- the Stillness
  let crystals;
  {
    // five sided spike along y, tip at y = 1, a waist ring makes it jagged
    const p = [], R = [[0, 1], [0.45, 0.72], [0.72, 0.5]], S = 5;
    const at = (r, a) => {
      const an = (a % S) / S * 6.283 + r * 0.5, k = R[r][1] * (0.75 + 0.5 * Math.abs(Math.sin((a % S) * 2.3 + r * 1.7)));
      return [Math.cos(an) * k, R[r][0], Math.sin(an) * k];
    };
    for (let a = 0; a < S; a++) {
      for (let r = 0; r < 2; r++) p.push(...at(r, a), ...at(r, a + 1), ...at(r + 1, a), ...at(r + 1, a), ...at(r, a + 1), ...at(r + 1, a + 1));
      p.push(...at(2, a), ...at(2, a + 1), 0, 1, 0);
    }
    const g = new THREE.InstancedBufferGeometry();
    attr(g, 'position', new Float32Array(p), 3);
    const A = new Float32Array(N_CRY * 4), B = new Float32Array(N_CRY * 2);
    const s0 = distAt(T_CRYSTAL) + 45, s1 = ringS + 6;
    for (let i = 0; i < N_CRY; i++) {
      const f = Math.pow((i + rnd()) / N_CRY, 0.8); // denser towards the ring
      A.set([s0 + (s1 - s0) * f, rnd() * 6.283, 6 + rnd() * 6, rnd()], i * 4);
      B.set([0.7 + rnd() * 1.3, (rnd() - 0.35) * 0.9], i * 2);
    }
    iattr(g, 'iA', A, 4); iattr(g, 'iB', B, 2); g.instanceCount = N_CRY;
    crystals = add(g, CRY_V, CRY_F, {}, { transparent: false, depthWrite: true, blending: THREE.NoBlending }, 0);
  }

  // --- last ring
  const ringU = { uPos: { value: new THREE.Vector3(pathX(ringS), pathY(ringS), -ringS) }, uAmt: { value: 0 } };
  const ring = add(quad(), RING_V, RING_F, ringU, {}, 5);

  // ---------------------------------------------------------------- state
  let t = 0, frames = 0, aspect = 16 / 9, done = false, skipT = -1, white = 0;
  let sx = 0, sy = 0;            // smoothed cursor
  let lx = 0, ly = 0;            // light offset from the tunnel middle
  let ox = 0, oy = 0, roll = 0, kick = 0, energy = 0, next = 0, hits = 0, pulSlot = 0, lastLine = -10;
  let saidLeft = false, saidRight = false, saidMove = false;
  const grab = new Float32Array(NSYN), pulAge = new Float32Array(4).fill(99);
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

  const say = (text, sec) => { lastLine = t; if (onSay) onSay(text, sec); };
  const sfx = name => { if (onSfx) onSfx(name); };

  // One-shot events of the timeline, in order.
  const events = [
    [T_LINE1, () => say('They told me my body would stop.', 3.2)],
    [T_LINE2, () => say('They were right about the body.', 3.2)],
    [T_LIGHT, () => { sfx('spark'); say('Then someone turned on a light.', 3.2); }],
    [T_FLY, () => sfx('whoosh')],
    [T_CRYSTAL + 1.2, () => sfx('crystal')],
    [T_STILL, () => { sfx('crystal'); say('Something in here wants me to stay still.', 3.8); }],
    [T_STILL + 3, () => sfx('crystal')],
    [T_NO, () => { say('No.', 2); sfx('whoosh'); kick = 1; }],
    [T_RING - 0.1, () => sfx('white')],
  ];
  let ev = 0;

  function firePulse(s, amp) {
    U.uPul.value[pulSlot] = s; U.uPulA.value[pulSlot] = amp; pulAge[pulSlot] = 0;
    pulSlot = (pulSlot + 1) & 3;
  }

  function connect(i) {
    U.uConn.value[i] = 0; hits++; kick = Math.max(kick, 0.35);
    firePulse(synS[i], 1.2);
    sfx('node');
    if (hits % 3 === 0) sfx('spark');
    if (t - lastLine < 1.6) return;
    if (!saidLeft && synX[i] < -2) { saidLeft = true; say('Left.', 1.5); }
    else if (!saidRight && synX[i] > 2) { saidRight = true; say('Right.', 1.5); }
    else if (!saidMove && hits >= 3) { saidMove = true; say('It moves when I think it.', 3); }
  }

  function finish() { if (!done) { done = true; white = 1; if (onDone) onDone(); } }

  function setFov(speed) {
    // tall screens need a taller view to keep the synapses in the picture
    let f = 64 + smooth(8, 80, speed) * 26 + kick * 5;
    if (aspect < 1.2) f = Math.max(f, 2 * Math.atan(0.42 / aspect) * 57.2958);
    camera.fov = Math.min(f, 104); camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  function tick(dt, cx, cy) {
    dt = clamp(dt || 0, 0, 0.1);
    cx = clamp(+cx || 0, -1, 1); cy = clamp(+cy || 0, -1, 1);
    frames++;
    t = Math.min(t + dt, T_END + 10);

    if (skipT >= 0) {
      skipT += dt; white = Math.max(white, clamp(skipT / 0.45, 0, 1));
      if (white >= 1) finish();
    } else {
      while (ev < events.length && t >= events[ev][0]) events[ev++][1]();
      // he is flying anyway, so the line stays true even if few were connected
      if (!saidMove && t > 33.5 && t < 38 && t - lastLine > 2) { saidMove = true; say('It moves when I think it.', 3); }
      white = Math.max(white, smooth(T_RING - 0.15, T_END - 0.25, t));
      if (t >= T_END) finish();
    }

    const camS = distAt(t), speed = speedAt(t), lightS = camS + LIGHT_DIST;
    const flying = smooth(T_FLY, T_FLY + 3, t), threat = smooth(T_STILL - 1, T_STILL + 3.5, t) * (1 - smooth(T_NO, T_NO + 0.6, t));
    const surge = smooth(T_NO, T_RING, t);
    sx = damp(sx, cx, 8, dt); sy = damp(sy, cy, 8, dt);
    kick = damp(kick, 0, 2.2, dt);

    // --- camera: leans to the light, looks down the path, rolls into the curve
    const room = (0.25 + 0.75 * flying) * (1 - 0.55 * smooth(T_STILL, T_NO, t));
    ox = damp(ox, clamp(lx * 0.42, -2.4, 2.4) * room, 2.6, dt);
    oy = damp(oy, clamp(ly * 0.42, -2.0, 2.0) * room, 2.6, dt);
    const px = pathX(camS), py = pathY(camS);
    camera.position.set(px + ox, py + oy, -camS);
    const ah = 22;
    v1.set(pathX(camS + ah) + ox * 0.5 + sx * 2.2 * room, pathY(camS + ah) + oy * 0.5 + sy * 1.5 * room, -camS - ah);
    camera.lookAt(v1);
    const bend = pathX(camS + 36) - 2 * pathX(camS + 18) + px;
    roll = damp(roll, clamp(-bend * 0.05 - sx * 0.07 * flying, -0.5, 0.5), 2.2, dt);
    const sh = 0.0012 * flying + kick * 0.006 + threat * 0.0025 + surge * 0.011;
    camera.rotateZ(roll + Math.sin(t * 31) * sh);
    camera.rotateX(Math.sin(t * 37.3 + 1) * sh);
    camera.rotateY(Math.sin(t * 43.1 + 2) * sh);
    setFov(speed);
    camera.updateMatrixWorld();

    // --- the light: on the cursor ray, pulled over by a synapse he points at
    const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * aspect;
    v1.set(cx * tx, cy * ty, -1).transformDirection(camera.matrixWorld);
    const k = 1 / Math.max(-v1.z, 0.2);      // ray length per unit of s
    let wx = camera.position.x + v1.x * k * LIGHT_DIST - pathX(lightS);
    let wy = camera.position.y + v1.y * k * LIGHT_DIST - pathY(lightS);
    const wl = Math.hypot(wx, wy), lim = 6.2;
    if (wl > lim) { wx *= lim / wl; wy *= lim / wl; }

    if (next < NSYN) {
      const ds = synS[next] - lightS, dz = synS[next] - camS;
      if (ds < 30) {
        // Very forgiving: being near it on the screen and leaning a little its way is enough.
        v2.set(pathX(synS[next]) + synX[next], pathY(synS[next]) + synY[next], -synS[next]).project(camera);
        const ex = (cx - v2.x) * Math.min(aspect, 1.1), ey = cy - v2.y;
        const lean = (cx * synX[next] + cy * synY[next]) / Math.hypot(synX[next], synY[next]);
        const miss = Math.hypot(ex, ey), want = miss < 0.16 || (lean > 0.07 && miss < (next < 2 ? 0.8 : 0.62));
        grab[next] = clamp(grab[next] + dt * (want ? 3 : -0.9), 0, 1);
        const pull = grab[next] * smooth(30, 3, ds) * 0.92;
        wx += (synX[next] - wx) * pull; wy += (synY[next] - wy) * pull;
      }
      if (ds <= 0) {
        if (skipT < 0 && Math.hypot(lx - synX[next], ly - synY[next]) < 2.9) connect(next);
        next++;
      }
    }
    lx = damp(lx, wx, 11, dt); ly = damp(ly, wy, 11, dt);
    const L = U.uLight.value;
    L.set(pathX(lightS) + lx, pathY(lightS) + ly, -lightS);

    // trail: points at even spacing behind the light
    v2.copy(trail[1]);
    const gap = v2.distanceTo(L), n = Math.min(TRAIL - 1, Math.floor(gap / 0.42));
    for (let j = 1; j <= n; j++) {
      const last = trail[TRAIL - 1];
      for (let i = TRAIL - 1; i > 1; i--) trail[i] = trail[i - 1];
      trail[1] = last.lerpVectors(v2, L, j / n);
    }
    trail[0].copy(L);

    // --- uniforms
    const step = U.uStep.value;
    U.uTime.value = t;
    U.uCamS.value = camS;
    U.uBase.value = Math.floor((camS - BACK) / step) * step;
    U.uSpeed.value = speed;
    const on = smooth(T_LIGHT, T_LIGHT + 1.1, t);
    const flick = t < T_LIGHT + 0.8 ? 0.55 + 0.45 * Math.sin(t * 47) : 1; // it catches, like an old lamp
    U.uLightOn.value = on * flick;
    lightU.uAmt.value = on * flick * (1 + kick * 1.2) * (0.92 + 0.08 * Math.sin(t * 9));
    lightU.uSize.value = 3.2 + kick * 1.5;
    U.uLit.value = t < T_FLY ? -100 : camS + 5 + Math.pow((t - T_FLY) / 2.6, 1.8) * 200;
    U.uFront.value = t < T_FLY ? 0 : 1 - smooth(T_FLY + 1.5, T_FLY + 3.5, t);
    energy = damp(energy, clamp(0.12 + hits * 0.09, 0, 1) * (1 - 0.5 * threat), 2, dt);
    U.uEnergy.value = energy + kick * 0.5;
    U.uDark.value = t < T_CRYSTAL ? -1000
      : camS - 45 + 105 * smooth(T_CRYSTAL + 2, T_NO - 0.8, t) - 220 * smooth(T_NO, T_NO + 0.9, t);
    U.uRed.value = smooth(T_CRYSTAL, T_STILL, t) * (1 - smooth(T_NO, T_NO + 0.8, t));
    U.uSurge.value = surge * surge * 1.6;
    U.uGrow.value = smooth(T_CRYSTAL, T_NO, t) * (1 - 0.35 * surge);
    U.uNext.value = next;
    for (let i = 0; i < NSYN; i++) if (U.uConn.value[i] >= 0) U.uConn.value[i] += dt;
    for (let i = 0; i < 4; i++) {
      pulAge[i] += dt;
      U.uPul.value[i] += (speed + 120) * dt;
      U.uPulA.value[i] = pulAge[i] < 4 ? 1.2 * Math.exp(-pulAge[i] * 1.1) : 0;
    }

    // heartbeat: two soft beats, pause
    const hb = t % 1.55;
    const beat = Math.exp(-Math.pow((hb - 0.3) * 9, 2)) + 0.6 * Math.exp(-Math.pow((hb - 0.58) * 9, 2));
    farU.uAmt.value = (0.03 + 0.34 * beat) * smooth(0.2, 1.4, t) * (1 - smooth(T_FLY, T_FLY + 2, t));
    ringU.uAmt.value = smooth(T_STILL + 0.5, T_NO, t) * (0.6 + 0.12 * Math.sin(t * 6)) + surge * 1.2;

    // Hide what is not in play; the first frames draw everything once so that
    // no shader has to compile in the middle of the flight.
    const warm = frames <= 2;
    far.visible = warm || t < T_FLY + 2;
    const syn = warm || (t > T_FLY - 0.5 && t < 46);
    for (let i = 0; i < synParts.length; i++) synParts[i].visible = syn;
    crystals.visible = warm || t > T_CRYSTAL;
    ring.visible = warm || t > T_STILL;
  }

  tick(0, 0, 0);
  frames = 0;

  return {
    scene, camera, tick,
    resize(a) { if (a > 0 && isFinite(a)) { aspect = a; setFov(speedAt(t)); } },
    skip() { if (skipT < 0 && !done) { skipT = 0; sfx('white'); } },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      scene.clear();
    },
    get white() { return white; },
  };
}
