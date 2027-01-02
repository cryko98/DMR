/* Mind over Mars — chapter seven, Mars. Four places in one world, far from each other along +Z, only one is drawn at a time:
   the dunes (z -80..420), the canyon (z 1000..2080), the black citadel with its plateau on top (z 2960..3130), and the quiet
   room in San Antonio (y 300). The air (`air(name)`) decides sky, fog, sun and dust for all of them. */
import * as THREE from 'three';
import { scene, camera, U, gfx, kit, lamps, sky, moon, hemi, noMirror, bakeEnv } from './gfx.js';
import { Prop, props } from './world.js';
import { mergeGeometries } from '../game/vendor/BufferGeometryUtils.js';
import { buildRoom } from './world7-room.js';
export { Prop, props };
const { sin, cos, abs, min, max, hypot, atan2, PI, sqrt, floor, exp } = Math;
const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), v0 = V(), v1 = V(), v2 = V(), m0 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler();
let sd = 77; export const rnd = (a = 0, b = 1) => { sd = (sd * 16807) % 2147483647; return a + (sd / 2147483647) * (b - a); };

/* ---------- what the engine asks ---------- */
export const ZONES = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ a: 1e5 + i, b: 2e5, gate: 3e5 })), gates = [], blocks = [];
export let PACE = 4.6, HALF = 15; export const pace = (v) => { PACE = v; }, half = (v) => { HALF = v; };
export const SEAT = [0, 300, 0, PI], BAKE = [0, 9, 6], RAIN = 0, RIFT = 0, door = null, screen = { draw() {} };
export const LOOK = { eye: .32, eyeMin: .55, eyeMax: 2.1, grade: { contrast: 1.02, sat: 1.04, lift: [.012, .008, .008], haze: 1 }, mist: { d: .004, f: .1, c: [.3, .17, .09] } };
export const lim = { x0: -14, x1: 14, z0: -14, z1: 60 }; /* the piece of open ground I may walk on; the story moves it */
export const mode = { air: null };
export const CZ = [1000, 2080], CIT = { x: 0, z: 3000 }, TOP = { x: 0, y: 64, z: 3100, r: 17 };

/* ---------- noise: one small picture with four kinds of it, used by every surface ---------- */
export const NT = { value: null };
function noiseTex() {
  const S = 256, D = new Uint8Array(S * S * 4); for (let c = 0; c < 4; c++) { const P = [4, 8, 6, 16][c], L = {}, h = (x, y, n) => { const k = (((x % n) + n) % n) * 977 + (((y % n) + n) % n) * 131 + n * 7 + c * 5557; return L[k] ??= (() => { const s = sin(k * 12.9898 + c * 3.1) * 43758.5453; return s - floor(s); })(); }; const F = new Float32Array(S * S); let lo = 9, hi = -9;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let a = .5, s = 0, n = P; for (let o = 0; o < 5; o++) { const u = x / S * n, v = y / S * n, i = floor(u), j = floor(v), f = u - i, g = v - j, fu = f * f * (3 - 2 * f), gv = g * g * (3 - 2 * g); s += a * lerp(lerp(h(i, j, n), h(i + 1, j, n), fu), lerp(h(i, j + 1, n), h(i + 1, j + 1, n), fu), gv); a *= .5; n *= 2; } F[y * S + x] = s; lo = min(lo, s); hi = max(hi, s); }
    for (let i = 0; i < S * S; i++) D[i * 4 + c] = (F[i] - lo) / (hi - lo) * 255; }
  const t = new THREE.DataTexture(D, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = gfx.tier ? 4 : 1; t.needsUpdate = true; NT.value = t;
}
noiseTex();

/* ---------- the air ---------- */
const A0 = { ex: 1, top: [.40, .27, .18], low: [1.02, .70, .46], fog: [.80, .54, .36], dens: .0016, sun: [1, .80, .58], sunI: 4.3, hs: [.86, .68, .54], hg: [.46, .27, .17], hi: 1.5, glow: [.95, .92, .90], veil: .45, storm: 0, stars: 0, dust: .16, wind: 4, flow: .6, env: .9, dir: [-.66, .40, .50], tint: [1, .98, .95], mist: .003 };
export const AIR = {
  golden: { ...A0, ex: .59 },
  brew: { ...A0, ex: .84, top: [.30, .195, .125], low: [.80, .52, .32], fog: [.60, .375, .225], dens: .0036, sunI: 3.6, veil: .7, dust: .4, wind: 9, flow: 1 },
  storm: { ...A0, top: [.105, .058, .030], low: [.27, .150, .075], fog: [.245, .132, .064], dens: .026, sun: [1, .62, .36], sunI: 1.1, hs: [.62, .38, .22], hg: [.34, .16, .08], hi: 1.5, glow: [.12, .06, .03], veil: 1, storm: 1, dust: 1, wind: 20, flow: 1.5, env: .5, mist: .012 },
  blind: { ...A0, top: [.15, .083, .042], low: [.24, .135, .068], fog: [.215, .118, .058], dens: .105, sun: [1, .62, .36], sunI: .6, hs: [.62, .38, .22], hg: [.34, .16, .08], hi: 1.6, glow: [.05, .03, .02], veil: 1, storm: 1, dust: 1, wind: 24, flow: 1.5, env: .5, mist: .0 },
  canyon: { ...A0, ex: 0.74, top: [.24, .135, .070], low: [.56, .31, .155], fog: [.46, .25, .125], dens: .0088, sun: [1, .74, .48], sunI: 3.9, hs: [.72, .46, .30], hg: [.44, .20, .10], hi: 1.5, glow: [.5, .34, .22], veil: .9, storm: .4, dust: .7, wind: 12, flow: 1, dir: [-.50, .62, .55] },
  murk: { ...A0, top: [.060, .034, .024], low: [.215, .112, .064], fog: [.180, .092, .052], dens: .0098, sun: [1, .60, .40], sunI: 1.5, hs: [.56, .36, .26], hg: [.34, .15, .09], hi: 1.5, glow: [.10, .05, .03], veil: 1, storm: .8, dust: .7, wind: 9, flow: 1, env: .7, dir: [-.5, .55, -.62] },
  dusk: { ...A0, top: [.030, .036, .070], low: [.38, .215, .165], fog: [.215, .150, .145], dens: .0026, sun: [.74, .86, 1], sunI: 3.0, hs: [.44, .44, .58], hg: [.34, .20, .15], hi: 1.55, glow: [.34, .66, 1.25], veil: .35, storm: 0, stars: .25, dust: .2, wind: 3, flow: .3, env: .95, dir: [.34, .13, .93], tint: [1, 1, 1], mist: .002 },
  fury: { ...A0, top: [.038, .024, .030], low: [.34, .125, .070], fog: [.165, .072, .050], dens: .0060, sun: [.80, .80, .95], sunI: 2.3, hs: [.50, .36, .36], hg: [.40, .15, .09], hi: 1.5, glow: [.30, .20, .24], veil: 1, storm: .7, dust: .6, wind: 15, flow: 1, env: .8, dir: [.50, .42, .75], tint: [1, .98, .97], mist: .003 },
  frozen: { ...A0, top: [.050, .066, .092], low: [.26, .31, .37], fog: [.170, .205, .245], dens: .0070, sun: [.78, .90, 1], sunI: 2.5, hs: [.50, .58, .70], hg: [.22, .24, .28], hi: 1.4, glow: [.3, .4, .5], veil: .8, storm: .4, dust: .9, wind: 0, flow: 0, env: .8, dir: [.50, .42, .75], tint: [.96, 1, 1.04], mist: .002 },
  silence: { ...A0, top: [.006, .009, .020], low: [.118, .140, .200], fog: [.060, .074, .108], dens: .0050, sun: [.72, .84, 1], sunI: 3.4, hs: [.36, .44, .64], hg: [.15, .13, .15], hi: 1.5, glow: [.22, .40, .75], veil: .15, storm: 0, stars: 1, dust: .35, wind: 0, flow: 0, env: .8, dir: [-.62, .30, .72], tint: [.98, 1, 1.03], mist: .002 },
  dawn: { ...A0, ex: 0.84, top: [.125, .125, .175], low: [1.02, .58, .36], fog: [.66, .40, .28], dens: .0029, sun: [1, .80, .64], sunI: 4.6, hs: [.72, .60, .58], hg: [.46, .25, .15], hi: 1.5, glow: [.80, 1.05, 1.5], veil: .3, storm: 0, stars: .12, dust: .15, wind: 2, flow: .35, env: 1, dir: [-.30, .17, .94], tint: [1, .99, .97], mist: .003 },
  room: { ...A0, top: [0, 0, 0], low: [0, 0, 0], fog: [0, 0, 0], dens: 0, sunI: 0, hi: .28, hs: [.5, .6, .9], hg: [.3, .22, .16], dust: 0, flow: 0, env: .25, mist: 0, glow: [0, 0, 0] },
};
const copy = (o) => JSON.parse(JSON.stringify(o)); export const now = copy(A0); let target = A0, rate = 1, held = 'golden';
export const airName = () => held;
/* glide to another air in s seconds, 0 = at once */
export function air(name, s = 0) { held = name; target = AIR[name]; rate = s ? 2.6 / s : 0; if (!s) { Object.assign(now, copy(target)); paint(); } }
const SU = { uT: U.t, uN: NT, uTop: { value: V() }, uLow: { value: V() }, uGlow: { value: V() }, uSun: { value: V(0, .3, 1) }, uVeil: { value: 0 }, uStorm: { value: 0 }, uStars: { value: 0 }, uWT: { value: 0 }, uFl: { value: new THREE.Vector4(0, .1, 1, 0) }, uEarth: { value: V(-.22, .30, .93).normalize() }, uEk: { value: 0 } };
export const earth = SU.uEarth, earthK = SU.uEk, flashDir = SU.uFl;
export const GU = { uT: U.t, uN: NT, uWT: SU.uWT, uFlow: { value: 0 }, uDust: { value: 0 }, uWind: { value: 0 }, uFog: { value: V() }, uWash: { value: 0 } };
sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...SU, uRift: { value: 0 } }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader: `varying vec3 vD;uniform sampler2D uN;uniform float uT,uVeil,uStorm,uStars,uWT,uEk;uniform vec3 uTop,uLow,uGlow,uSun,uEarth;uniform vec4 uFl;
  float hh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
  void main(){ vec3 d=normalize(vD); float h=max(d.y,0.),su=dot(d,uSun); vec3 c=mix(uTop,uLow,exp(-h*4.6));
   /* fine dust scatters blue light forward: the sun on Mars has a blue halo */
   float g=max(su,0.); c+=uGlow*(pow(g,9.)*.16+pow(g,48.)*.42+pow(g,420.)*1.5)*(1.-uStorm*.8); c+=vec3(1.05,1.02,1.)*smoothstep(.99990,.99996,su)*9.*(1.-uStorm)*smoothstep(-.01,.004,d.y);
   if(uStars>.01&&d.y>0.){ vec3 s=d*210.; float st=hh(floor(s)); c+=step(.9962,st)*smoothstep(.45,0.,length(fract(s)-.5))*(.65+.35*sin(uT*1.6+st*900.))*vec3(.95,.97,1.1)*1.3*smoothstep(.06,.42,h)*uStars; }
   float e=dot(d,uEarth); c+=uEk*(vec3(.55,.85,1.7)*smoothstep(.999975,.999992,e)*9.+vec3(.25,.5,1.1)*(pow(max(e,0.),26000.)*2.2+pow(max(e,0.),1800.)*.10));
   /* long veils of dust */
   if(d.y>-.02){ vec2 q=d.xz/(h+.16); float a=texture2D(uN,q*.045+vec2(uWT*.0009,0.)).r,b=texture2D(uN,q*vec2(.13,.19)+vec2(uWT*.002,.3)).g; float k=smoothstep(.36,.82,a*.7+b*.42)*uVeil*smoothstep(-.02,.10,d.y); vec3 cl=mix(uLow*.92,uLow*.42+uTop*.5,smoothstep(0.,.5,h)); cl+=uGlow*pow(g,5.)*.18; c=mix(c,cl,k*.66);
    if(uStorm>.01){ float t2=texture2D(uN,vec2(atan(d.x,d.z)*.55+uWT*.004,d.y*.9-uWT*.002)).r,t3=texture2D(uN,vec2(atan(d.x,d.z)*1.6-uWT*.007,d.y*2.4)).b; c=mix(c,uLow*(.38+.95*t2*t3*1.7),uStorm*.82*smoothstep(1.,.1,h)); } }
   float f=max(dot(d,normalize(uFl.xyz)),0.); if(uFl.w>.001)c+=vec3(1.,.72,.55)*uFl.w*(pow(f,6.)*.8+pow(f,40.)*1.4)*(.35+texture2D(uN,vec2(atan(d.x,d.z)*1.1,d.y*1.9)).r);
   gl_FragColor=vec4(clamp(c,0.,30.),1.); }` });
export const sunV = V(-23, 20, 17); let dustU = null, seaU = null, wallU = null;
function paint() {
  const a = now; SU.uTop.value.fromArray(a.top); SU.uLow.value.fromArray(a.low); SU.uGlow.value.fromArray(a.glow); SU.uSun.value.fromArray(a.dir).normalize(); SU.uVeil.value = a.veil; SU.uStorm.value = a.storm; SU.uStars.value = a.stars; GU.uFlow.value = a.flow; GU.uDust.value = a.dust; GU.uWind.value = a.wind; GU.uFog.value.fromArray(a.fog);
  scene.fog.color.setRGB(...a.fog); scene.fog.density = a.dens; moon.color.setRGB(...a.sun); moon.intensity = a.sunI; hemi.color.setRGB(...a.hs); hemi.groundColor.setRGB(...a.hg); hemi.intensity = a.hi; scene.environmentIntensity = a.env; gfx.grade.tint = a.tint; gfx.exposure = a.ex; gfx.mist = LOOK.mist; LOOK.mist.d = a.mist; for (let i = 0; i < 3; i++) LOOK.mist.c[i] = a.fog[i] * .8;
  sunV.copy(SU.uSun.value); if (sunV.y < .2) { sunV.y = .2; sunV.normalize(); } sunV.multiplyScalar(40); gfx.sunV = sunV;
}
export const frost = { k: 0 }; /* 1 = the Stillness holds time: nothing in the air moves */
export function airTick(dt) {
  if (rate) { const k = 1 - exp(-dt * rate); for (const n in now) { const q = now[n], t = target[n]; if (Array.isArray(q)) for (let i = 0; i < 3; i++) q[i] += (t[i] - q[i]) * k; else now[n] += (t - q) * k; } }
  if (seaO) seaO.visible = here === 'cit' && camera.position.y > 29; SU.uWT.value += dt * (1 - frost.k); SU.uFl.value.w *= exp(-dt * 7); paint(); if (dustU) { dustU.uA.value = now.dust; drift.x += dt * now.wind * .9 * (1 - frost.k); drift.y += dt * now.wind * .05 * (1 - frost.k); drift.z -= dt * now.wind * .55 * (1 - frost.k); dustU.uO.value.copy(camera.position); dustU.uD.value.copy(drift); dustU.uC.value.setRGB(now.fog[0] * 1.5, now.fog[1] * 1.45, now.fog[2] * 1.4); dustU.uS.value = now.wind * (1 - frost.k); }
}
const drift = V();

/* ---------- height of the dunes ---------- */
const wave = (a) => { const s = 1 - abs(sin(a)); return s * s * (3 - 2 * s); };
export function dune(x, z) {
  const lane = 3 + 1.15 * sin(z * .047 + x * .03 + .6) + .42 * sin(z * .103 - x * .05), o = sm(13, 62, abs(x)), w = 7 * sin(x * .017 + 1) + 5 * sin(z * .013);
  return lane + o * (2.2 + 9.5 * wave(z * .021 + x * .012 + w * .09) + 4.2 * wave(z * .046 - x * .03 + 2 + w * .05) - 2.5) + sm(200, 420, abs(x)) * 6;
}
export const inDunes = (z) => z > -120 && z < 460;
/* ---------- the canyon: its middle line, its floor ---------- */
export const cx = (z) => { const t = z - CZ[0], k = sm(0, 60, t) * sm(1080, 1000, t); return k * (20 * sin(t * .0135) + 9 * sin(t * .029 + 1.2)); };
export const cy = (z) => { const t = clamp(z - CZ[0], -60, 1200); return 74 - 66 * clamp(t / 1060, 0, 1) + 2.2 * sin(t * .034) * sm(0, 50, t) * sm(1060, 980, t); };
export const cdir = (z) => atan2(cx(z + 1) - cx(z - 1), 2); /* heading of the middle line */
export const CW = 6.4;
const canyonY = (x, z) => { const u = abs(x - cx(z)) / CW; return cy(z) + (u > .55 ? (u - .55) ** 2 * 3.4 : 0); };

/* ---------- platforms: tops of black columns ---------- */
export const pads = []; export const P = {};
export class Pad { constructor(name, x, y, z, r, o = {}) { Object.assign(this, { name, x, y, z, r, on: true, y0: y, x0: x, z0: z }, o); P[name] = this; pads.push(this); } has(p, m = 0) { return this.on && hypot(p.x - this.x, p.z - this.z) < this.r - m; } mid(o = V()) { return o.set(this.x, this.y, this.z); } }
export function padAt(p, up = 1.2) { let b = null; for (const q of pads) if (q.y < p.y + up && (!b || q.y > b.y) && q.has(p, -.1)) b = q; return b; }
const FLOOR = 2; /* plain ground around the citadel */
export function groundAt(p) { const q = padAt(p); if (q) return q.y; if (inDunes(p.z)) return dune(p.x, p.z); if (p.z > 900 && p.z < 2200) return canyonY(p.x, p.z); if (p.y > 250) return 300; return FLOOR; }
const fp = V(); export const floorY = (x, z, y = 0) => groundAt(fp.set(x, y, z));

/* keeps walkers on their platform or on the allowed ground, and out of solid things */
export function solid(p, r) {
  if (mode.air === p) return; const q = padAt(p, 2.6);
  if (q && p.y > q.y - 2.6) { const c = (m) => { const dx = p.x - q.x, dz = p.z - q.z, d = hypot(dx, dz), k = q.r - m; if (d > k) { p.x = q.x + dx / d * k; p.z = q.z + dz / d * k; } }; c(.75); for (const b of blocks) if (!b.off && b.y != null && abs(b.y - q.y) < 1.5) push(p, b, r); for (const b of props) if (b.state === 'rest' && abs(b.p.y - q.y) < 1.5) push(p, { x: b.p.x, z: b.p.z, r: b.r * .8 }, r); c(.6); return; }
  const c = () => { p.x = clamp(p.x, lim.x0, lim.x1); p.z = clamp(p.z, lim.z0, lim.z1); }; c();
  for (let n = 0; n < 3; n++) { let hit = false; for (const b of blocks) if (!b.off && b.y == null && abs(b.z - p.z) < 14 && push(p, b, r)) hit = true; if (!hit) break; }
  for (const b of props) if (b.state === 'rest' && abs(b.p.z - p.z) < 5 && abs(b.p.y - p.y) < 2) push(p, { x: b.p.x, z: b.p.z, r: b.r * .8 }, r); c();
}
function push(p, b, r) { const dx = p.x - b.x, dz = p.z - b.z, d = hypot(dx, dz), k = r * .7 + b.r; if (d < k - .001 && d > .001) { p.x += dx / d * (k - d); p.z += dz / d * (k - d); return true; } return false; }
export function around(p, h, r = .6, far = 3.6) {
  const s = sin(h), c = cos(h); let best = far, out = 0; const see = (x, z, br) => { const dx = x - p.x, dz = z - p.z, f = dx * s + dz * c, l = dx * c - dz * s, w = br + r; if (f > 0 && f - br < best && abs(l) < w) { best = f - br; out = (l > 0 ? -1 : 1) * (1 - max(0, best) / far) * (1.15 - abs(l) / w); } };
  for (const b of blocks) if (!b.off && abs(b.z - p.z) < 12 && (b.y == null ? p.y < 20 : abs(b.y - p.y) < 2)) see(b.x, b.z, b.r); for (const q of props) if (q.state === 'rest' && abs(q.p.z - p.z) < 7 && abs(q.p.y - p.y) < 2) see(q.p.x, q.p.z, q.r * .8); return out;
}
/* the lens stays above the sand */
export function camHit(a, b) { let t = 1; for (let i = 1; i <= 8; i++) { const k = i / 8, x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k), z = lerp(a.z, b.z, k); if (y < groundAt(fp.set(x, y + .5, z)) + .28) { t = (i - 1) / 8; break; } } return max(t, .2); }

/* ---------- surfaces ---------- */
const HEAD = `varying vec3 vWp,vWn;uniform sampler2D uN;uniform float uT,uWT,uFlow,uFlatK;
vec4 tx(vec2 p){return texture2D(uN,p);}
vec3 bump(vec3 vp,vec3 n,float h,float k){ vec3 a=dFdx(vp),b=dFdy(vp),r1=cross(b,n),r2=cross(n,a); float d=dot(a,r1); d*=float(gl_FrontFacing)*2.-1.; vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2)*k; return normalize(abs(d)*n-g); }\n`;
/* kind: 'sand' | 'rock' | 'black' (columns) */
export function marsMat(kind, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: kind === 'black' ? .42 : .96, metalness: kind === 'black' ? .35 : 0, envMapIntensity: kind === 'black' ? 1.1 : .45, side: o.side ?? THREE.FrontSide, flatShading: !!o.flat, vertexColors: !!o.vc }); const u = m.userData.u = { uK: { value: 1 }, uHot: { value: 0 }, uFlatK: { value: 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uN: NT, uT: U.t, uWT: SU.uWT, uFlow: GU.uFlow }, u);
    s.vertexShader = 'varying vec3 vWp,vWn;\n' + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 wq=vec4(transformed,1.); vec3 wn=objectNormal;\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq; wn=mat3(instanceMatrix)*wn;\n#endif\nvWp=(modelMatrix*wq).xyz; vWn=normalize(mat3(modelMatrix)*wn);`);
    const SAND = `{ float a=tx(w.xz*.0061).r,b=tx(w.xz*.043).g,g=tx(w.xz*1.3).b; float sl=clamp(wn.y,0.,1.); vec3 c=mix(vec3(.43,.215,.120),vec3(.64,.375,.225),smoothstep(.25,.75,a*.65+b*.4)); c=mix(c,vec3(.27,.140,.090),smoothstep(.62,.86,tx(w.xz*.0137+.37).r)*.55); c*=.80+.34*g; c*=mix(.80,1.,smoothstep(.80,.97,sl));
        float wr=tx(w.xz*.021).g*5.; float rp=sin((w.z*.92+w.x*.35+wr*1.1)*5.6+b*3.)*.5+.5; rp=pow(rp,1.5); float near=exp(-ds*.045); HGT=rp*.030*near*smoothstep(.25,.6,tx(w.xz*.017+.5).b)+g*.012*exp(-ds*.12); c*=mix(1.,.80+.34*rp,near*.8);
        /* sand that the wind carries over the ground */
        float fl=tx(vec2(w.x*.035+w.z*.02-uWT*.16,w.z*.16-w.x*.05+uWT*.06)).r*tx(vec2(w.x*.09-uWT*.36,w.z*.33+uWT*.2)).b; c=mix(c,vec3(.78,.50,.31),smoothstep(.22,.55,fl)*uFlow*.42*exp(-ds*.012)); ALB=c; RGH=.97; }`;
    const ROCK = `{ float q=tx(w.xz*.009).r*4.2+tx(vec2(w.x+w.z,w.y)*.05).g*.55; float y=w.y+q; float b1=tx(vec2(y*.031,.13)).r,b2=tx(vec2(y*.14,.57)).b,b3=tx(vec2(y*.52,.81)).g; vec3 tw=abs(wn); tw/=tw.x+tw.y+tw.z; float f=tx(w.zy*.33).b*tw.x+tx(w.xz*.33).b*tw.y+tx(w.xy*.33).b*tw.z, f2=tx(w.zy*.085).g*tw.x+tx(w.xz*.085).g*tw.y+tx(w.xy*.085).g*tw.z;
        vec3 c=mix(vec3(.37,.175,.105),vec3(.60,.345,.205),smoothstep(.3,.7,b1)); c=mix(c,vec3(.25,.125,.085),smoothstep(.52,.74,b2)*.62); c=mix(c,vec3(.68,.44,.29),smoothstep(.62,.86,b3)*.28); c*=.62+.62*f*.7+.3*f2; HGT=(f*.10+f2*.30+smoothstep(.4,.6,b2)*.22+smoothstep(.45,.6,b3)*.07)*exp(-ds*.010)*uFlatK;
        float s=smoothstep(.62,.86,wn.y+f*.22-.10); float a=tx(w.xz*.043).g; c=mix(c,vec3(.60,.295,.145)*(.82+.35*a),s); HGT*=1.-s*.8; ALB=c; RGH=mix(.9,.97,s); }`;
    const BLACK = `{ vec3 tw=abs(wn); tw/=tw.x+tw.y+tw.z; float f=tx(w.zy*.21).b*tw.x+tx(w.xz*.21).b*tw.y+tx(w.xy*.21).b*tw.z,f2=tx(w.zy*.06).g*tw.x+tx(w.xz*.06).g*tw.y+tx(w.xy*.06).g*tw.z; vec3 c=mix(vec3(.022,.016,.020),vec3(.075,.052,.052),f*.7+f2*.4); float s=smoothstep(.80,.97,wn.y)*smoothstep(.30,.62,tx(w.xz*.11).r+f*.25); c=mix(c,vec3(.46,.225,.115)*(.7+.5*f),s*.85); HGT=f*.05*exp(-ds*.02); ALB=c; RGH=mix(.24+f*.34,.95,s); MET=mix(.45,0.,s);
        float v=abs(f2-.5+(f-.5)*.16); float vn=smoothstep(.030,.0,v)*(1.-s)*smoothstep(.45,.75,tx(vec2(w.x+w.z,w.y)*.019).r); EMI=vec3(2.6,.20,.07)*vn*(.55+.45*sin(uT*1.5+w.y*.3+w.x*.2))*uK; }`;
    s.fragmentShader = HEAD + 'uniform float uK,uHot;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 w=vWp,wn=normalize(vWn)*(gl_FrontFacing?1.:-1.),ALB=vec3(.5),EMI=vec3(0.); float ds=length(vViewPosition),HGT=0.,RGH=.9,MET=0.; ${{ sand: SAND, rock: ROCK, black: BLACK }[kind]} diffuseColor.rgb*=ALB;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=RGH;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=MET;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(-vViewPosition,normal,HGT,1.);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=EMI+uHot*vec3(3.,.9,.2);');
  }; m.customProgramCacheKey = () => 'm7' + kind + (o.key || ''); return m;
}
export const M = {};
/* ---------- crystal of the Stillness: shards, one material ---------- */
export const crystalM = new THREE.MeshStandardMaterial({ color: 0x0d090c, roughness: .17, metalness: .72, flatShading: true, envMapIntensity: 1.5 }); crystalM.userData.u = { uBurn: { value: 0 }, uLight: { value: 0 } };
crystalM.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uN: NT, uT: U.t }, crystalM.userData.u); s.vertexShader = 'varying vec3 vWp;varying float vH;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;vH=position.y;');
  s.fragmentShader = 'varying vec3 vWp;varying float vH;uniform sampler2D uN;uniform float uT,uBurn,uLight;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `float cv=abs(texture2D(uN,vec2(vWp.x+vWp.z,vWp.y)*.11).r-.5); float rm=pow(max(1.-abs(dot(normal,normalize(vViewPosition))),0.),3.); vec3 rc=mix(vec3(2.7,.20,.07),vec3(3.,2.3,1.5),uLight); cv+=.05*smoothstep(.62,.42,texture2D(uN,vec2(vWp.x-vWp.z,vWp.y*.6)*.023).g); totalEmissiveRadiance+=rc*(smoothstep(.020,0.,cv)*.55+pow(1.-clamp(vH,0.,1.),7.)*.5)*(.65+.35*sin(uT*1.7+vWp.y*.35+vWp.x*.2))*(1.+uBurn*3.)+mix(vec3(.55,.20,.17),vec3(2.2,1.25,.55),uLight)*rm+uLight*mix(vec3(.62,.25,.07),vec3(1.5,.86,.36),smoothstep(.15,1.,vH));`); };
let shG = null; export function shardG() { if (shG) return shG; const L = []; for (const [x, z, r, h, ax, az] of [[0, 0, .2, 1, 0, 0], [.16, .07, .13, .62, .1, -.34], [-.13, .1, .12, .5, .34, .26]]) { const a = new THREE.CylinderGeometry(r * .62, r, h * .72, 5, 1, true), b = new THREE.ConeGeometry(r * .62, h * .28, 5, 1, true); a.translate(0, h * .36 - .06, 0); b.translate(0, h * .86 - .06, 0); for (const g of [a, b]) { g.rotateX(ax); g.rotateZ(az); g.translate(x, 0, z); g.deleteAttribute('uv'); L.push(g.toNonIndexed()); } } const g = mergeGeometries(L); g.computeVertexNormals(); return shG = g; }
const D3 = new THREE.Object3D();
/* list: [x,y,z, width, length, dir x,y,z] ; returns the mesh with grow(k) */
export function crystals(list, parent, cast = true) {
  const o = new THREE.InstancedMesh(shardG(), crystalM, list.length); o.castShadow = cast; o.receiveShadow = true; let was = -1; o.userData.grow = (k) => { if (k === was) return; was = k; o.visible = k > .003; list.forEach((c, i) => { const q = clamp(k * 1.6 - (i % 7) * .1, 0, 1); D3.position.set(c[0], c[1], c[2]); D3.quaternion.setFromUnitVectors(UP, v1.set(c[5] ?? 0, c[6] ?? 1, c[7] ?? 0).normalize()); D3.rotateY(i * 1.7); D3.scale.set(c[3] * q + 1e-4, c[4] * q + 1e-4, c[3] * q + 1e-4); D3.updateMatrix(); o.setMatrixAt(i, D3.matrix); }); o.instanceMatrix.needsUpdate = true; }; o.userData.grow(1); o.computeBoundingSphere(); parent.add(o); return o;
}

/* ---------- stones ---------- */
export const rocks = [];
function stoneG(det, seed, cuts = 9, sy = .72) {
  const g0 = new THREE.IcosahedronGeometry(1, det), p = g0.attributes.position; const C = []; let s = seed * 97 + 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < cuts; i++) { const y = r() * 2 - 1, a = r() * 6.283, k = sqrt(1 - y * y); C.push([k * cos(a), y, k * sin(a), .62 + r() * .26]); }
  for (let i = 0; i < p.count; i++) { v0.fromBufferAttribute(p, i); for (const c of C) { const d = v0.x * c[0] + v0.y * c[1] + v0.z * c[2] - c[3]; if (d > 0) { v0.x -= c[0] * d; v0.y -= c[1] * d; v0.z -= c[2] * d; } } const n = sin(v0.x * 5.1 + seed) * sin(v0.y * 6.3 + seed * 2) * sin(v0.z * 5.7 + seed * 3) * .05 + sin(v0.x * 13 + v0.z * 11) * .012; v0.multiplyScalar(1 + n); p.setXYZ(i, v0.x, v0.y * sy, v0.z); }
  g0.deleteAttribute('uv'); g0.computeVertexNormals(); return g0;
}
/* a list of stones of one form: [x, y, z, sx, sy, sz, ry, tilt] */
export function stones(form, list, parent, cast = true) { const o = new THREE.InstancedMesh(rocks[form], M.rockF, list.length); list.forEach((c, i) => { D3.position.set(c[0], c[1], c[2]); D3.rotation.set(c[7] || 0, c[6] || 0, (c[7] || 0) * .6); D3.scale.set(c[3], c[4], c[5]); D3.updateMatrix(); o.setMatrixAt(i, D3.matrix); }); o.castShadow = cast; o.receiveShadow = true; o.computeBoundingSphere(); parent.add(o); return o; }
/* table mountain: terraced walls, flat top */
function mesaG(X, Z, rx, rz, h, seed, y0 = -4) {
  const n = 46, R = [[1.34, 0], [1.20, .10], [1.10, .22], [1.05, .25], [1.02, .44], [.97, .47], [.95, .66], [.88, .69], [.86, .86], [.83, .90], [.81, 1], [.70, 1.015], [0, 1.03]], P = [], I = [];
  R.forEach(([r, y], j) => { for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, k = 1 + .17 * sin(a * 3 + seed) + .09 * sin(a * 7 + seed * 2.3) + .055 * sin(a * 17 + seed * 5 + j * .4) + .03 * sin(a * 31 + seed); P.push(X + cos(a) * rx * r * k, y0 + h * y * (1 + .05 * sin(a * 5 + seed)), Z + sin(a) * rz * r * k); } });
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; I.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/* a six-sided column with a worn top edge; height 1, radius 1, top at y 0 */
let hexG = null; export function hex() { if (hexG) return hexG; const a = new THREE.CylinderGeometry(1, 1.0, 1, 6, 1, true), b = new THREE.CylinderGeometry(.94, 1, .012, 6, 1, true), c = new THREE.CircleGeometry(.94, 6, PI / 6); a.translate(0, -.512, 0); b.translate(0, -.006, 0); c.rotateX(-PI / 2); hexG = mergeGeometries([a, b, c].map((g) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); q.computeVertexNormals(); return q; })); return hexG; }

/* ---------- places ---------- */
export const place = { dunes: new THREE.Group(), canyon: new THREE.Group(), cit: new THREE.Group(), home: new THREE.Group() }; export let here = 'dunes';
/* only one place is drawn */
export function go(name) { here = name; for (const k in place) place[k].visible = k === name;  if (dustO) dustO.visible = streakO.visible = name !== 'home'; sky.visible = name !== 'home'; }
export const mars = { bake: null };
let env1 = null; /* metal mirrors the place: photographed again behind a cut */
export function photo(x, y, z, hide = []) { if (!gfx.tier) return; const e = env1, f = [dustO, streakO], w = f.map((o) => o.visible); f.forEach((o) => { o.visible = false; }); bakeEnv(x, y, z, hide); f.forEach((o, i) => { o.visible = w[i]; }); env1 = scene.environment; if (e && e !== env1) (e.userData.rt || e).dispose(); paint(); }

function buildDunes() {
  const G = place.dunes, nx = gfx.tier ? 110 : 84, nz = gfx.tier ? 400 : 270, sx = (t) => (t * .22 + t * t * t * .78) * 190, g = new THREE.PlaneGeometry(1, 1, nx, nz); g.rotateX(-PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = sx(p.getX(i) * 2), z = 165 + p.getZ(i) * 560; p.setXYZ(i, x, dune(x, z), z); } g.computeVertexNormals(); g.computeBoundingSphere(); const o = new THREE.Mesh(g, M.sand); o.receiveShadow = true; o.frustumCulled = false; G.add(o);
  /* the plain far outside */
  { const f = new THREE.PlaneGeometry(1, 1, 90, 90); f.rotateX(-PI / 2); const q = f.attributes.position, e = (t) => (t * .3 + t * t * t * .7) * 900; for (let i = 0; i < q.count; i++) { const x = e(q.getX(i) * 2), z = 165 + e(q.getZ(i) * 2), d = max(abs(x) - 178, abs(z - 165) - 268); q.setXYZ(i, x, d < 0 ? -9 : lerp(dune(clamp(x, -189, 189), clamp(z, -114, 444)) - .6, 5 + 9 * wave(x * .008 + z * .011) + 5 * wave(z * .019 - x * .006), sm(0, 120, d)), z); } f.computeVertexNormals(); const m = new THREE.Mesh(f, M.sand); m.frustumCulled = false; G.add(m); }
  const L = [[-250, 90, 90, 130, 120, 1], [-210, 330, 70, 90, 96, 2], [240, 40, 80, 100, 104, 3], [290, 250, 110, 120, 140, 4], [-370, 260, 120, 160, 170, 5], [170, 420, 60, 60, 80, 6], [-120, 520, 70, 60, 92, 7], [420, 420, 130, 150, 190, 8], [-440, -30, 120, 150, 150, 9], [380, -120, 120, 120, 130, 10], [-190, -170, 80, 60, 74, 11], [150, -210, 70, 70, 82, 12], [60, 640, 120, 60, 116, 13], [-330, 620, 130, 110, 160, 14], [-96, 190, 15, 20, 38, 15], [104, 130, 18, 16, 34, 16], [112, 300, 20, 26, 46, 17]].map((a) => mesaG(...a)); const me = new THREE.Mesh(mergeGeometries(L), M.rock); me.frustumCulled = false; me.castShadow = false; G.add(me); mesas = me;
  const by = [[], [], []], put = (x, z, s, sink = .25) => { const f = rnd() * 3 | 0, k = rnd(.8, 1.25); by[f].push([x, dune(x, z) - s * sink, z, s * rnd(.85, 1.2), s * k * .85, s * rnd(.85, 1.2), rnd(0, 6.28), rnd(-.2, .2)]); };
  for (let i = 0; i < 300; i++) { const z = rnd(-90, 430), a = (rnd() > .5 ? 1 : -1) * (rnd() < .4 ? rnd(4, 15) : rnd(16, 120)), big = abs(a) > 17; put(a, z, big ? rnd(.3, 2.6) * (rnd() > .9 ? 2.2 : 1) : rnd(.07, .26), .2); }
  /* stones one can see the size of, along the way; solid */
  for (const [x, z, s] of [[-10.5, 9, 1.5], [9.6, 19, 1.9], [-12, 33, 2.1], [11.4, 46, 1.5], [-9.4, 62, 1.7], [10.2, 76, 2.3], [-11, 88, 1.8], [8.8, 103, 1.4], [-8.6, 118, 2.0], [11.5, 131, 1.9]]) { put(x, z, s, .3); blocks.push({ x, z, r: s * .95, h: dune(x, z) + s * .8 }); }
  by.forEach((l, i) => stones(i, l, G));
  for (const c of COVER) { const y = dune(c.x, c.z); stones(c.f, [[c.x, y + .25, c.z, c.r * 1.22, c.h * 1.12, c.r * .95, c.a, c.t || 0]], G); }
}
/* what one hides behind in the storm: two at each step, left and right */
export const COVER = []; for (let i = 0; i < 9; i++) for (const s of i === 0 || i === 8 ? [0] : [-1, 1]) COVER.push({ i, s, x: s * (4.6 + (i * 1.7) % 1.9) + (i % 2 ? .6 : -.5), z: 176 + i * 17 + s * 1.2, r: 2.15 + (i * .37) % .5, h: 2.9 + (i * .53) % .9, f: (i + (s > 0 ? 1 : 0)) % 3, a: i * 1.3 + s, t: 0 });

function buildCanyon() {
  const G = place.canyon, step = gfx.tier ? 2.6 : 4, n = floor((CZ[1] - CZ[0] + 90) / step), S = [[-64, 52], [-46, 50], [-30, 47], [-22, 41], [-19.5, 30], [-17.5, 27], [-15.5, 18], [-13.4, 15], [-11.6, 8.2], [-9.6, 5.4], [-8.0, 2.1], [-6.9, .75], [-5.2, .2], [-3, 0], [0, 0]], C = [...S, ...S.slice(0, -1).reverse().map(([x, y]) => [-x, y])], K = C.length;
  for (let part = 0; part < 6; part++) { const a = floor(n * part / 6), b = floor(n * (part + 1) / 6), P = [], I = []; for (let i = a; i <= b; i++) { const z = CZ[0] - 50 + i * step, X = cx(z), Y = cy(z), d = cdir(z); C.forEach(([u, h], j) => { const s = Math.sign(u), w = h > 1.5 ? 1 : 0, k = 1 + w * (.16 * sin(z * .05 + s * 2 + h * .03) + .09 * sin(z * .13 + s * 5 + h * .1) + .05 * sin(z * .31 + j)), hh = h * (1 + w * (.16 * sin(z * .021 + s) + .08 * sin(z * .067 + s * 3))); const fx2 = u * k; P.push(X + fx2 * cos(d), (w ? Y + hh : Y + (abs(u) / CW > .55 ? (abs(u) / CW - .55) ** 2 * 3.4 : 0)), z - fx2 * sin(d)); }); }
    for (let i = 0; i < b - a; i++) for (let j = 0; j < K - 1; j++) { const q = i * K + j; I.push(q, q + K, q + 1, q + 1, q + K, q + K + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); const o = new THREE.Mesh(g, M.wall); o.receiveShadow = true; G.add(o); }
  const by = [[], [], []]; for (let i = 0; i < 260; i++) { const z = rnd(CZ[0] - 30, CZ[1]), s = rnd() > .5 ? 1 : -1, u = s * rnd(6.9, 9.4), d = cdir(z), k = rnd(.25, 1.1); by[i % 3].push([cx(z) + u * cos(d), cy(z) + (abs(u) - 6.4) * 1.05, z - u * sin(d), k, k * .8, k, rnd(0, 6), rnd(-.3, .3)]); } for (let q = 0; q < 4; q++) by.forEach((l, i) => stones(i, l.filter((c) => c[2] >= CZ[0] - 40 + q * 280 && c[2] < CZ[0] + 240 + q * 280), G));
  /* bridges of stone high above, they give the speed something to pass under */
  const B = []; for (const t of [130, 260, 395, 540, 655, 790, 905]) { const z = CZ[0] + t, y = cy(z) + 15 + (t % 7), pts = []; for (let i = 0; i <= 8; i++) { const u = -22 + i * 5.5, d = cdir(z); pts.push(V(cx(z) + u * cos(d), y + 5 * (1 - (u / 22) ** 2) + sin(i * 2 + t) * .8, z - u * sin(d) + sin(i + t) * 1.5)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 2.6, 9, false), p = g.attributes.position; for (let i = 0; i < p.count; i++) { v0.fromBufferAttribute(p, i); const k = sin(v0.x * .9 + t) * .35 + sin(v0.y * 1.7 + v0.z * 1.1) * .3; p.setXYZ(i, v0.x, v0.y + k, v0.z + k * .7); } g.deleteAttribute('uv'); g.computeVertexNormals(); B.push(g); } const br = new THREE.Mesh(mergeGeometries(B), M.rock); br.castShadow = true; G.add(br);
}
/* the black citadel: columns, towers, and the stairs of platforms that lead up to the plateau */
export const towers = { front: null, back: null }; export const beam = { o: null, k: 1 };
function buildCitadel() {
  const G = place.cit, pl = new THREE.Mesh(new THREE.CircleGeometry(700, 60), M.sand); { const p = pl.geometry; p.rotateX(-PI / 2); } pl.position.set(0, FLOOR, CIT.z + 20); pl.receiveShadow = true; G.add(pl);
  const H = [], col = (x, y, z, r, ry = 0) => H.push([x, y, z, r, y + 8, ry]), add = (n, x, y, z, r, o) => { const q = new Pad(n, x, y, z, r, o); return q; };
  /* platforms: [name, x, y, z, radius]. Each stands on a bundle of columns whose tops make its floor */
  const way = [['gate', 0, 5, 2998, 8.2], ['a1', -9, 9.5, 3011, 4.2], ['a2', -19, 14.5, 3017, 4.2], ['a3', -27, 20, 3027, 4.4], ['eye', -24, 26, 3042, 8.4], ['b1', -11, 32, 3050, 4.2], ['b2', 1, 37.5, 3052, 4.2], ['b3', 13, 43, 3055, 4.4], ['light', 25, 48, 3067, 9.2], ['c1', 15, 54, 3079, 4.2], ['top', TOP.x, TOP.y, TOP.z, TOP.r]];
  for (const [n, x, y, z, r] of way) { add(n, x, y, z, r); const s = r > 10 ? 2.5 : 1.55, N = Math.ceil(r / s) + 2; for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const X = (i + (j & 1) * .5) * s * 1.732, Z = j * s * 1.5, d = hypot(X, Z); if (d < r - s * .1) col(x + X, y - .001 * ((i * 7 + j * 3) & 3), z + Z, s * 1.0); else if (d < r + s * 1.5) col(x + X, y - rnd(.5, 1.2) - (d - r) * rnd(1, 2.6), z + Z, s * .985); else if (d < r + s * 2.6 && rnd() > .45) col(x + X, y * rnd(.45, .8), z + Z, s * .98); } }
  const mk = (list, m) => { const o = new THREE.InstancedMesh(hex(), m, list.length); list.forEach((c, i) => { D3.position.set(c[0], c[1], c[2]); D3.rotation.set(0, c[5], 0); D3.scale.set(c[3], c[4], c[3]); D3.updateMatrix(); o.setMatrixAt(i, D3.matrix); }); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); G.add(o); return o; };
  const lo = H.filter((c) => c[2] < 3034), mid = H.filter((c) => c[2] >= 3034 && c[2] < 3078), hi = H.filter((c) => c[2] >= 3078); mk(lo, M.black); mk(mid, M.black); mk(hi, M.black);
  /* fields of lower columns around the foot, and the wall of towers behind */
  const F = []; for (let i = 0; i < 260; i++) { const a = rnd(0, 6.283), r = rnd(40, 120), x = cos(a) * r * 1.1, z = 3062 + sin(a) * r; if (abs(x) < 13 && z < 3010) continue; if (way.some((w) => hypot(w[1] - x, w[3] - z) < w[4] + 7)) continue; const s = rnd(2, 6.5), h = rnd(2, 15) * (1.5 - r / 130) + 2; F.push([x, h, z, s, h + 6, 0]); } mk(F, M.black);
  const T = []; const tw = (x, z, w, h, lx = 0, lz = 0) => T.push([x, 0, z, w, h, lx, 1, lz]); for (let i = 0; i < 26; i++) { const a = -.15 + i / 25 * 3.45, r = rnd(44, 78), x = cos(a) * r * 1.15, z = 3100 + sin(a) * r * .8 + 12; tw(x, z, rnd(26, 62), rnd(70, 170) * (.55 + .6 * sin(clamp(a, 0, PI))), cos(a) * .18 + rnd(-.1, .1), sin(a) * .14); } for (const [x, z, w, h, l] of [[-52, 3030, 40, 84, -.16], [56, 3034, 44, 92, .18], [-70, 3066, 52, 120, -.14], [72, 3078, 50, 130, .14], [-38, 2996, 26, 46, -.25], [40, 2998, 30, 52, .24]]) tw(x, z, w, h, l, .02); towers.back = crystals(T, G, false);
  const R2 = []; for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283 + .09, x = sin(a), z = cos(a); if (z < -.72) continue; const r = TOP.r + rnd(1.6, 3.6); R2.push([TOP.x + x * r, TOP.y - 4, TOP.z + z * r, rnd(4, 9), rnd(7, 15) * (z > .3 ? 1.25 : .8), x * .22, 1, z * .22]); } towers.front = crystals(R2, G, false);
  /* the red voice: a line of light into the sky */
  const bm = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 520, 20, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: U.t, k: { value: 1 }, c: { value: new THREE.Vector3(2.4, .30, .10) } }, vertexShader: 'varying vec3 n,e;varying float h;void main(){h=position.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;varying float h;uniform float uT,k;uniform vec3 c;void main(){float f=abs(dot(n,e));gl_FragColor=vec4(c*(f*f*.55+pow(f,9.)*1.3)*(.8+.2*sin(h*.16-uT*5.))*k,1.);}' })); bm.position.set(0, TOP.y + 262, 3142); bm.frustumCulled = false; G.add(bm); beam.o = bm; beam.u = bm.material.uniforms;
}
/* a copy of the citadel's outline far behind the dunes, so that the goal is always in sight */
export const far = new THREE.Group();
function buildFar() { const L = []; for (let i = 0; i < 24; i++) { const a = i / 23 * PI, x = cos(a) * 62, k = sin(a); L.push([x + rnd(-5, 5), -4, rnd(-16, 16), rnd(34, 62), rnd(60, 110) + k * 130, cos(a) * .2, 1, rnd(-.1, .1)]); } crystals(L, far, false); const b = beam.o.clone(); b.material = beam.o.material; b.position.set(0, 300, 0); b.scale.set(1.9, 1, 1.9); far.add(b); far.position.set(-34, 4, 640); place.dunes.add(far); }

/* ---------- dust in the air, the wall of the storm, the sea of dust ---------- */
let dustO = null, streakO = null, seaO = null; export const wall = { o: null, z: 420 };
function buildDust() {
  const n = gfx.tier ? [0, 54, 84, 120][gfx.tier] : 34, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([rnd(0, 64), rnd(0, 22), rnd(0, 64), rnd(0, 1)], i * 4); g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: SU.uWT, uN: NT, uO: { value: V() }, uD: { value: V() }, uC: { value: new THREE.Color() }, uA: { value: 0 }, uS: { value: 0 } }, vertexShader: 'attribute vec4 a;uniform vec3 uO,uD;uniform float uT;varying vec2 u;varying float k,s;void main(){vec3 b=vec3(64.,22.,64.);vec3 p=mod(a.xyz+uD*(.7+.6*a.w)-uO+b*.5,b)-b*.5+uO;s=a.w*17.;vec4 q=viewMatrix*vec4(p,1.);float d=-q.z;k=smoothstep(2.5,9.,d)*smoothstep(32.,22.,length(p.xz-uO.xz));float r=3.+5.*a.w,t=s+uT*(.1+.2*a.w),c=cos(t),n=sin(t);u=position.xy;q.xy+=mat2(c,n,-n,c)*position.xy*r*vec2(1.5,.8);gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec2 u;varying float k,s;uniform sampler2D uN;uniform vec3 uC;uniform float uA;void main(){float r=dot(u,u);if(r>1.||k<.01)discard;float n=texture2D(uN,u*.16+s*.37).r*.7+texture2D(uN,u*.4+s).b*.4;gl_FragColor=vec4(uC*(.85+.3*u.y),(1.-r)*(1.-r)*smoothstep(.3,.9,n)*k*uA*.42);}' }); dustU = m.uniforms; dustO = new THREE.Mesh(g, m); dustO.frustumCulled = false; dustO.renderOrder = 5; scene.add(dustO); noMirror.push(dustO);
  /* grains: thin lines along the wind */
  const k = gfx.tier ? 620 : 260, Q = new Float32Array(k * 6), S = new Float32Array(k * 4); for (let i = 0; i < k; i++) { const x = rnd(0, 30), y = rnd(0, 13), z = rnd(0, 30), w = rnd(0, 1); Q.set([x, y, z, x, y, z], i * 6); S.set([0, w, 1, w], i * 4); } const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.BufferAttribute(Q, 3)); l.setAttribute('k', new THREE.BufferAttribute(S, 2)); streakO = new THREE.LineSegments(l, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...dustU }, vertexShader: 'attribute vec2 k;uniform vec3 uO,uD;uniform float uS,uA;varying float f;void main(){vec3 b=vec3(30.,13.,30.);vec3 p=mod(position+uD*(1.1+.9*k.y)-uO+b*.5,b)-b*.5+uO;p+=vec3(.85,.04,-.52)*k.x*(.03+uS*.030*(.5+k.y));f=(.3+.7*k.x)*smoothstep(15.,9.,length(p-uO));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'varying float f;uniform vec3 uC;uniform float uA;void main(){gl_FragColor=vec4(uC*1.5,f*uA*.5);}' })); streakO.frustumCulled = false; streakO.renderOrder = 5; scene.add(streakO); noMirror.push(streakO);
  /* the front of the storm: a wall from one side of the world to the other */
  const wg = new THREE.CylinderGeometry(560, 560, 150, 64, 1, true, PI - 1.15 + PI, 2.3); wg.translate(0, 62, -560); const wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: SU.uWT, uN: NT, uC: { value: new THREE.Vector3(.40, .205, .095) }, uF: { value: new THREE.Vector4(.5, .3, 0, 0) }, uK: { value: 1 }, uFog: GU.uFog }, vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec2 u;varying vec3 w;uniform sampler2D uN;uniform float uT,uK;uniform vec3 uC,uFog;uniform vec4 uF;void main(){ vec2 p=vec2(u.x*5.,u.y*1.05); float a=texture2D(uN,p*.55+vec2(uT*.0012,-uT*.004)).r,b=texture2D(uN,p*1.7+vec2(-uT*.003,-uT*.009)+a*.25).g,c=texture2D(uN,p*4.6+vec2(uT*.006,-uT*.016)+b*.2).b; float d=a*.55+b*.35+c*.18; float e=u.y+(a-.5)*.34+(b-.5)*.20+(c-.5)*.07; float top=smoothstep(.80,.70,e); float lit=clamp(.5+(a-texture2D(uN,p*.55+vec2(uT*.0012+.016,-uT*.004+.035)).r)*4.+(b-texture2D(uN,p*1.7+vec2(-uT*.003+.01,-uT*.009+.03)+a*.25).g)*2.2,0.,1.); float bil=lit; vec3 col=mix(uC*.30,uC*1.9,lit*(.30+.9*smoothstep(.1,.8,e))); col=mix(col,uFog,.16+.5*smoothstep(.16,0.,u.y)); float fl=exp(-length((u-uF.xy)*vec2(9.,2.6))*3.2)*uF.z; col+=vec3(1.5,1.05,.75)*fl*(.3+bil*1.6); gl_FragColor=vec4(col,top*uK*smoothstep(0.,.10,u.x)*smoothstep(1.,.90,u.x)); }` }); wallU = wm.uniforms; wall.o = new THREE.Mesh(wg, wm); wall.o.frustumCulled = false; wall.o.renderOrder = 2; wall.u = wallU; place.dunes.add(wall.o);
  /* above the storm: its upper side lies there like a sea */
  const sg = new THREE.RingGeometry(1, 760, 72, 26); { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { v0.fromBufferAttribute(p, i); const r = v0.length(), k = (r / 760) ** 1.8; v0.multiplyScalar(k * 760 / max(r, .01)); p.setXYZ(i, v0.x, v0.y, 0); } } sg.rotateX(-PI / 2); const sgm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: SU.uWT, uN: NT, uL: SU.uLow, uF: GU.uFog, uG: SU.uGlow, uS: SU.uSun, uK: { value: 1 }, uFl: { value: 0 } }, vertexShader: 'varying vec3 w;uniform sampler2D uN;uniform float uT;void main(){w=(modelMatrix*vec4(position,1.)).xyz;float a=texture2D(uN,w.xz*.0042+uT*.0006).r;w.y+=(a-.5)*15.;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform sampler2D uN;uniform float uT,uK,uFl;uniform vec3 uL,uF,uG,uS;void main(){ vec3 e=w-cameraPosition; float d=length(e); e/=d; vec2 q=w.xz*.0042; float a=texture2D(uN,q+uT*.0006).r,b=texture2D(uN,q*3.3-uT*.0014).g,c=texture2D(uN,q*9.+uT*.003).b; float h=a*.6+b*.3+c*.12; float gx=texture2D(uN,q+uT*.0006+uS.xz*.012).r-a; float li=clamp(.5-gx*3.2+(b-.5)*.5,0.,1.); vec3 k=mix(uF*.55,uL*1.25,li*.8+.1*h); k+=uG*pow(max(dot(e,normalize(vec3(uS.x,.0,uS.z))),0.),6.)*.16*(.4+li); k+=vec3(1.2,.5,.3)*uFl*exp(-abs(w.x-30.)*.02)*h; k=mix(k,mix(uF,uL,.45),1.-exp(-d*d*.0000042)); float al=smoothstep(.12,.62,h+.34*smoothstep(8.,60.,d))*smoothstep(3.,22.,d)*uK; gl_FragColor=vec4(k,al*.97); }` }); seaO = new THREE.Mesh(sg, sgm); seaO.position.set(0, 27, 3060); seaO.renderOrder = 3; seaO.frustumCulled = false; scene.add(seaO); noMirror.push(seaO); seaU = sgm.uniforms;
}
export const sea = { get u() { return seaU; }, get o() { return seaO; } };
/* lightning inside the wall: where (0..1 along it, height) and how strong */
export function wallFlash(x = rnd(.3, .7), y = rnd(.2, .6), k = 1) { wallU.uF.value.set(x, y, k, 0); }

/* ---------- dust devils ---------- */
export const devils = []; function buildDevils() { const g = new THREE.CylinderGeometry(1, .22, 1, 20, 18, true); g.translate(0, .5, 0); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: SU.uWT, uN: NT, uC: GU.uFog, uK: { value: 1 } }, vertexShader: 'varying vec2 u;varying float f;uniform float uT;void main(){u=uv;vec3 p=position;float s=p.y;p.xz*=.35+s*s*1.3;p.x+=sin(s*4.+uT*1.3)*.55*s;p.z+=cos(s*3.+uT)*.5*s;vec4 q=modelViewMatrix*vec4(p,1.);vec3 n=normalize(normalMatrix*vec3(normal.x,0.,normal.z));f=abs(dot(n,normalize(-q.xyz)));gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec2 u;varying float f;uniform sampler2D uN;uniform float uT,uK;uniform vec3 uC;void main(){float a=texture2D(uN,vec2(u.x*2.-uT*.55-u.y*1.2,u.y*1.3-uT*.12)).r,b=texture2D(uN,vec2(u.x*5.-uT*1.1,u.y*3.)).b;float k=smoothstep(.3,.75,a*.7+b*.4)*f*f*smoothstep(1.,.55,u.y)*smoothstep(0.,.05,u.y);gl_FragColor=vec4(uC*(1.05+.5*b),k*.62*uK);}' });
  for (const [x, z, h, r, v] of [[-52, 120, 62, 5, 1], [66, 210, 84, 7, -.7], [-88, 260, 96, 8, .5], [34, 330, 70, 6, -1]]) { const o = new THREE.Mesh(g, m); o.scale.set(r, h, r); o.position.set(x, dune(x, z) - 1, z); o.renderOrder = 4; o.userData = { x, z, v }; place.dunes.add(o); devils.push(o); } }

/* ---------- footprints ---------- */
let fpO = null, fpN = 0; const FPN = 90; function buildPrints() { const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d'); x.filter = 'blur(2px)'; x.fillStyle = 'rgba(0,0,0,.95)'; x.beginPath(); x.roundRect(8, 6, 16, 30, 7); x.fill(); x.beginPath(); x.roundRect(9, 40, 14, 17, 6); x.fill(); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(6, 3, 20, 2); const t = new THREE.CanvasTexture(c), g = new THREE.PlaneGeometry(.26, .46); g.rotateX(-PI / 2); fpO = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: t, color: 0x3a1508, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), FPN); fpO.frustumCulled = false; fpO.renderOrder = 1; fpO.count = 0; scene.add(fpO); noMirror.push(fpO); }
export function print(x, z, h, y) { if (!fpO) return; const n = 1.2; v1.set(floorY(x - n, z, y) - floorY(x + n, z, y), 2 * n, floorY(x, z - n, y) - floorY(x, z + n, y)).normalize(); D3.position.set(x, floorY(x, z, y) + .012, z); D3.quaternion.setFromUnitVectors(UP, v1).multiply(q0.setFromAxisAngle(UP, h + PI)); D3.scale.setScalar(1); D3.updateMatrix(); fpO.setMatrixAt(fpN % FPN, D3.matrix); fpN++; fpO.count = min(FPN, fpN); fpO.instanceMatrix.needsUpdate = true; }
export const noPrints = () => { fpN = 0; if (fpO) fpO.count = 0; };

/* a stone that can be lifted: in the format of the engine's kit */
function addKit() {
  rocks.push(stoneG(4, 3), stoneG(4, 8, 11, .8), stoneG(4, 14, 8, .66)); const g = stoneG(3, 21, 12, .85), n = g.attributes.position.count, C = new Uint8Array(n * 4), Mm = new Uint8Array(n * 4), p = g.attributes.position; g.scale(.62, .62, .62); g.translate(0, .42, 0); for (let i = 0; i < n; i++) { const k = .8 + .3 * sin(p.getX(i) * 9 + p.getY(i) * 13) * sin(p.getZ(i) * 8), t = clamp(p.getY(i), 0, 1); C.set([190 * k, (104 + 22 * t) * k, (70 + 14 * t) * k, 120 + 135 * t], i * 4); Mm.set([0, 235, 0, 0], i * 4); } g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(Mm, 4, true)); g.setIndex([...Array(n).keys()]); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.lo = g; kit.mstone = g;
}
export async function loadSet() {}
export function buildWorld() {
  addKit(); M.sand = marsMat('sand'); M.rock = marsMat('rock', { side: THREE.DoubleSide }); M.rockF = marsMat('rock', { key: 'f' }); M.rockF.userData.u.uFlatK.value = .5; M.wall = marsMat('rock', { side: THREE.DoubleSide, key: 'w' }); M.black = marsMat('black', { flat: true }); for (const k in place) scene.add(place[k]);
  buildDunes(); buildCanyon(); buildCitadel(); buildFar(); buildDust(); buildDevils(); buildPrints(); buildRoom(place.home); gfx.noMir = true; gfx.rain = () => false; moon.shadow.normalBias = .05; go('dunes'); air('golden');
}
let mesas = null; export function worldTick(dt, t) { airTick(dt); if (mesas) mesas.visible = now.dens < .015; /* behind thick dust there is only dust */ wallU.uF.value.z *= exp(-dt * 6); for (const d of devils) { const u = d.userData; d.position.x = u.x + sin(t * .11 * u.v + u.z) * 14; d.position.z = u.z + cos(t * .09 * u.v) * 18; } if (beam.u) beam.u.k.value = beam.k; }
/* ---------- what the jets and the gear ask ---------- */
export const R0 = { x: 1e9, z: 1e9 }; export const terrain = (x, z) => floorY(x, z, -5);
Pad.prototype.clampTo = function (p, m, o) { const dx = p.x - this.x, dz = p.z - this.z, d = hypot(dx, dz), k = max(.1, this.r - m); if (d > k) { o.x = this.x + dx / d * k; o.z = this.z + dz / d * k; } else { o.x = p.x; o.z = p.z; } return o; };
const gm = {}; export const glowM = (c, k = 3.2) => gm[c + '_' + k] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false });
const BM = {}; const bm = (k) => BM[k] ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: k === 'paint' ? .5 : .34, metalness: k === 'paint' ? .25 : .85, envMapIntensity: 1.1 });
/* plain forms baked into one mesh per material (the same calls as in chapter four) */
export function builder() {
  const L = {}, add = (k, g, c = [1, 1, 1]) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); (L[k] ||= []).push(g); return g; }, turn = (g, o) => { if (o.rz) g.rotateZ(o.rz); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); return g; };
  const B = { add, box(k, x, y, z, w, h, d, c, o = {}) { const g = turn(new THREE.BoxGeometry(w, h, d), o); g.translate(x, y, z); return add(k, g, c); }, tube(k, x, y, z, r, h, c, o = {}) { const g = turn(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.n || 20, 1, !o.cap), o); g.translate(x, y, z); return add(k, g, c); }, ball(k, x, y, z, r, c, o = {}) { const g = new THREE.SphereGeometry(r, o.n || 20, o.m || 12, 0, 6.2832, 0, o.t1 || PI); g.translate(x, y, z); return add(k, g, c); }, glow(x, y, z, w, h, d, c) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return add('glow' + c, g); },
    end(parent = scene) { const out = []; for (const k in L) { const o = new THREE.Mesh(L[k].length > 1 ? mergeGeometries(L[k]) : L[k][0], /^glow/.test(k) ? glowM(+k.slice(4)) : bm(k)); o.castShadow = o.receiveShadow = !/^glow/.test(k); parent.add(o); out.push(o); } return out; } }; return B;
}
