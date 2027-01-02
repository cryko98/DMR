/* Mind over Mars — chapter six: the Moon itself. One height field for the picture, the feet and the wheels; one low sun whose shadows
   are worked out once for the whole land (the engine's shadow map only reaches 20 m); dust that flies in clean arcs; prints that stay. */
import * as THREE from 'three';
import { scene, U, gfx, sky, moon, hemi, get, noMirror } from './gfx.js';
const { sin, cos, abs, min, max, hypot, atan2, exp, PI, sqrt, floor, tan } = Math, D2 = PI / 180;
const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v1 = V(), v2 = V(), UP = V(0, 1, 0);
let sd = 77; const rnd = (a = 0, b = 1) => { sd = (sd * 16807) % 2147483647; return a + (sd / 2147483647) * (b - a); }, R = (a, b) => a + Math.random() * (b - a);

/* ---------- where things are ---------- */
export const BAND = { x0: -150, x1: 150, z0: -60, z1: 680, c: 1.25 };
export const RILLE = { z: 64, w: 7.2, d: 11 }, CRATER = { x: 10, z: 418, r: 48, d: 9 }, ARENA = { x: 10, z: 585, r: 44 }, HALL = { x: 10, z0: 482, z1: 518, w: 11, h: 11 }, OUTPOST = { x: 0, z: 138 };
export const MAST = [[-80, 214], [72, 262], [-26, 334]];
/* the line of the canyon bends a little */
export const rilleZ = (x) => RILLE.z + sin(x * .045) * 5 + sin(x * .11 + 1) * 1.6;
export const sunD = V(-.90, 0, -.435).normalize().multiplyScalar(cos(19 * D2)).setY(sin(19 * D2)), TE = tan(19 * D2);

/* ---------- heights ---------- */
const h2 = (x, z) => { let a = Math.imul(x, 374761393) + Math.imul(z, 668265263) | 0; a = Math.imul(a ^ a >>> 13, 1274126177); return ((a ^ a >>> 16) >>> 0) / 4294967296; };
const n2 = (x, z) => { const i = floor(x), j = floor(z); let f = x - i, g = z - j; f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10); return lerp(lerp(h2(i, j), h2(i + 1, j), f), lerp(h2(i, j + 1), h2(i + 1, j + 1), f), g) * 2 - 1; };
const fb = (x, z, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += n2(x, z) * a; const t = x * 1.62 + z * 1.18 + 3.7; z = -x * 1.18 + z * 1.62 + 1.9; x = t; a *= .5; } return s; };
/* [x, z, radius, depth]. The big ones are placed by hand, so the rover has something to jump */
const holes = [[-44, 178, 15, 3.4], [22, 196, 19, 4.4], [-14, 232, 13, 3.0], [48, 226, 11, 2.4], [-66, 262, 20, 4.6], [16, 280, 16, 3.6], [64, 306, 18, 4.0], [-58, 312, 12, 2.6], [-96, 246, 12, 2.6], [102, 214, 20, 4.6], [-112, 180, 18, 4.2], [-22, 20, 9, 1.7], [24, 34, 11, 2.0], [-27, 88, 10, 1.9], [30, 98, 12, 2.3], [-74, 104, 17, 3.6], [72, 60, 18, 4.0], [-60, 30, 15, 3.0], [58, 2, 14, 3.0], [-94, 340, 22, 5], [96, 350, 26, 6], [-88, 440, 26, 6], [104, 440, 24, 5.4], [-92, 560, 26, 6], [112, 560, 24, 5.4], [-100, -10, 24, 5]];
{ const far = (x, z, r) => abs(x) > r + 7 || z > 168 && z < 345; for (let i = 0; i < 210; i++) { const r = rnd() ** 2.2 * 8 + 1.1, x = rnd(-140, 140), z = rnd(-50, 670); if (z > 352 && z < 530 && abs(x - 10) < 62 || hypot(x - ARENA.x, z - ARENA.z) < 52 + r || !far(x, z, r) && r > 2 || MAST.some(([a, b]) => hypot(x - a, z - b) < 13 + r) || z > 112 && z < 160 && abs(x) < 42) continue; holes.push([x, z, r, r * rnd(.13, .22) * (abs(x) < 12 && z < 130 ? .55 : 1)]); } }
const bowl = (d, r, dp) => { const q = d / r; if (q > 2.4) return 0; return (q < 1 ? -dp * (1 - q * q) * (1 - .25 * q * q) : 0) + dp * .26 * exp(-(((q - 1) / (q < 1 ? .2 : .42)) ** 2)); };
const cell = {}; for (const h of holes) { const n = h[2] * 2.4; for (let i = floor((h[0] - n) / 20); i <= floor((h[0] + n) / 20); i++) for (let j = floor((h[1] - n) / 20); j <= floor((h[1] + n) / 20); j++) (cell[i + ',' + j] ||= []).push(h); }
/* mountains around the land, rounded like everything up here, and a ground that falls away: the horizon is near */
const wall = (x, z) => { const ex = max(0, abs(x) - 108), ez = max(0, -38 - z, z - 642), e = hypot(ex, ez); return e <= 0 ? 0 : sm(0, 120, e) * (26 + 62 * sm(-.35, .6, fb(x * .0075 + 3, z * .0075, 4))) * (1 - .55 * sm(220, 620, e)); };
export function land(x, z) {
  const c = CRATER, dc = hypot(x - c.x, z - c.z), da = hypot(x - ARENA.x, z - ARENA.z), rover = sm(158, 186, z) * (1 - sm(338, 362, z));
  /* calm where he walks, wild where he drives, higher at the sides */
  let k = .35 + .9 * sm(12, 44, abs(x)) * (1 - rover) + rover * 1.5; k *= 1 - .9 * (1 - sm(10, 15, hypot(x + 24, z + 14))) ; for (const [a, b] of MAST) k *= .12 + .88 * sm(7, 20, hypot(x - a, z - b)); k *= .08 + .92 * sm(20, 38, hypot(x * .7, z - OUTPOST.z)); if (z > 470 && z < 530) k *= .05 + .95 * sm(14, 26, abs(x - HALL.x)); k *= .1 + .9 * sm(ARENA.r - 4, ARENA.r + 14, da);
  let y = k * (fb(x * .021 + 7, z * .021, 3) * 4.4 + fb(x * .11, z * .11, 2) * .55) + wall(x, z);
  const L = cell[floor(x / 20) + ',' + floor(z / 20)]; if (L) { const o = (.14 + .86 * sm(20, 36, hypot(x * .7, z - OUTPOST.z))); for (const [a, b, r, d] of L) { const q = hypot(x - a, z - b); if (q < r * 2.4) y += bowl(q, r, d) * o; } }
  /* the canyon */
  { const d = abs(z - rilleZ(x)), e = 1 - sm(84, 112, abs(x)); if (d < RILLE.w + 6) y += e * (-RILLE.d * (1 - sm(RILLE.w - 3.2, RILLE.w + .5, d)) + .5 * exp(-(((d - RILLE.w - 1.6) / 1.8) ** 2))); }
  /* the black crater: a deep bowl, and the high wall on the sunny side that keeps it dark */
  if (dc < c.r * 2) { const q = dc / c.r, a = atan2(z - c.z, x - c.x), west = exp(-((Math.atan2(sin(a + 2.69), cos(a + 2.69)) / .72) ** 2)); y = lerp(y, y * .25, 1 - sm(.9, 1.5, q)); y += -c.d * (1 - sm(.42, 1.0, q)) + 2.1 * exp(-(((q - 1.06) / .13) ** 2)) * (1 - exp(-(((x - 10) / 9) ** 2))) + west * 31 * exp(-(((q - 1.36) / .27) ** 2)); }
  /* the hill the hall is built into */
  if (z > 466 && z < 540) { const ax = abs(x - HALL.x), e = sm(HALL.w + .5, HALL.w + 7, ax), l = sm(482, 496, z) * (1 - sm(506, 520, z)); y = lerp(y, 0, (1 - sm(HALL.w + 1, HALL.w + 16, ax)) * sm(466, 478, z) * (1 - sm(522, 538, z))); y += l * e * 14 * (1 - sm(34, 62, ax)); }
  /* the rim of the last plain */
  if (da > ARENA.r - 2 && z > 530) y += sm(ARENA.r + 1, ARENA.r + 24, da) * 13 * (1 - (1 - sm(9, 22, abs(x - ARENA.x))) * (1 - sm(540, 556, z)));
  return y;
}
const B = BAND, NX = Math.round((B.x1 - B.x0) / B.c) + 1, NZ = Math.round((B.z1 - B.z0) / B.c) + 1, HG = new Float32Array(NX * NZ);
/* exactly the surface that is drawn */
export function hgt(x, z) { const a = clamp((x - B.x0) / B.c, 0, NX - 1.001), b = clamp((z - B.z0) / B.c, 0, NZ - 1.001), i = a | 0, j = b | 0, f = a - i, g = b - j, o = j * NX + i, p = HG[o + 1], q = HG[o + NX]; return f + g < 1 ? HG[o] + (p - HG[o]) * f + (q - HG[o]) * g : HG[o + NX + 1] + (q - HG[o + NX + 1]) * (1 - f) + (p - HG[o + NX + 1]) * (1 - g); }
export const nrm = (x, z, o = V(), e = .7) => o.set(hgt(x - e, z) - hgt(x + e, z), 2 * e, hgt(x, z - e) - hgt(x, z + e)).normalize();

/* ---------- the shadow of the whole land. For each place: the height up to which the shadow reaches ---------- */
const OC = new Float32Array(NX * NZ), SA = new Float32Array(NX * NZ), SB = new Float32Array(NX * NZ); let shT = null;
/* things that throw long shadows: a round one, a box */
export function occlude(x, z, r, top, rz = r, ry = 0) { const n = max(r, rz) * 1.5, s = sin(ry), c = cos(ry), round = rz === r && !ry; for (let j = Math.ceil((z - n - B.z0) / B.c); j <= (z + n - B.z0) / B.c; j++) for (let i = Math.ceil((x - n - B.x0) / B.c); i <= (x + n - B.x0) / B.c; i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const dx = B.x0 + i * B.c - x, dz = B.z0 + j * B.c - z, a = dx * c - dz * s, b = dx * s + dz * c; if (round ? dx * dx + dz * dz <= (r + .3) ** 2 : abs(a) <= r && abs(b) <= rz) { const o = j * NX + i; OC[o] = max(OC[o], top); } } }
function sweep(S, occ) { const st = B.c * hypot(1, sunD.z / sunD.x) * TE, dz = (sunD.z / sunD.x) * -1; for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const o = j * NX + i; if (!i) { S[o] = -1e3; continue; } const q = clamp(j + dz, 0, NZ - 1.001), a = q | 0, f = q - a, u = a * NX + i - 1, w = u + NX; const v = (k) => max(S[k], occ ? max(HG[k], OC[k]) : HG[k]); S[o] = lerp(v(u), v(w), f) - st; } }
export function bakeSun() { sweep(SA, false); sweep(SB, true); const d = new Uint16Array(NX * NZ * 4), hf = THREE.DataUtils.toHalfFloat; for (let i = 0; i < NX * NZ; i++) { d[i * 4] = hf(max(-60, SA[i])); d[i * 4 + 1] = hf(max(-60, SB[i])); d[i * 4 + 2] = hf(HG[i]); d[i * 4 + 3] = 15360; } shT?.dispose(); shT = new THREE.DataTexture(d, NX, NZ, THREE.RGBAFormat, THREE.HalfFloatType); shT.minFilter = shT.magFilter = THREE.LinearFilter; shT.needsUpdate = true; uS.uSh.value = shT; }
/* 1 in the sun, 0 in the dark */
export function sunAt(x, y, z, all = true) { const a = clamp((x - B.x0) / B.c, 0, NX - 1.001), b = clamp((z - B.z0) / B.c, 0, NZ - 1.001), i = a | 0, j = b | 0, f = a - i, g = b - j, S = all ? SB : SA, o = j * NX + i; return sm(-.3, .3, y - lerp(lerp(S[o], S[o + 1], f), lerp(S[o + NX], S[o + NX + 1], f), g)); }

/* ---------- light for everything ---------- */
const POOLS = 4, BEAMS = 3;
/* pools: round patches of lamp light [x, z, radius, strength]. beams: strips of thrown sunlight from a to b with a width */
export const pools = Array.from({ length: POOLS }, () => new THREE.Vector4(0, 0, 1, 0)), beamA = Array.from({ length: BEAMS }, () => new THREE.Vector4()), beamB = Array.from({ length: BEAMS }, () => new THREE.Vector4(0, 0, 1, 0));
export const uS = { uSh: { value: null }, uFo: { value: new THREE.Vector4(0, 0, 0, 0) }, uSunW: { value: sunD }, uPo: { value: pools }, uBa: { value: beamA }, uBb: { value: beamB }, uPc: { value: new THREE.Color(1, .9, .72) }, uSunK: { value: 1 } };
const F0 = B.x0 - B.c / 2, GLSL = `uniform sampler2D uSh;uniform vec4 uFo,uPo[${POOLS}],uBa[${BEAMS}],uBb[${BEAMS}];uniform vec3 uSunW,uPc;uniform float uSunK;varying vec3 vSw;
vec2 shT2(vec2 p){return texture2D(uSh,(p-vec2(${F0.toFixed(3)},${(B.z0 - B.c / 2).toFixed(3)}))/vec2(${(NX * B.c).toFixed(3)},${(NZ * B.c).toFixed(3)})).rg;}
float sunK(vec3 p,float gr){ /* no sun inside the hall */ if(p.z>482.2&&p.z<517.8&&length(vec2(p.x-10.,p.y))<11.06)return 0.; vec2 s=shT2(p.xz); float S=s.r; if(gr>.5){ vec2 d=p.xz-uFo.xy,a=normalize(uSunW.xz); float f=max(smoothstep(15.,19.,abs(dot(d,vec2(-a.y,a.x)))),smoothstep(26.,34.,abs(dot(d,a)))); S=mix(s.r,s.g,f); } return smoothstep(-.3,.3,p.y-S)*uSunK; }
float lampK(vec3 p){ float s=0.; for(int i=0;i<${POOLS};i++){ vec4 q=uPo[i]; if(q.w<=0.)continue; float d=length(p.xz-q.xy)/q.z; s+=q.w*smoothstep(1.,.72,d)*(1.15-.5*d); } for(int i=0;i<${BEAMS};i++){ vec4 a=uBa[i],b=uBb[i]; if(b.w<=0.)continue; vec2 e=b.xy-a.xy; float t=clamp(dot(p.xz-a.xy,e)/max(dot(e,e),.01),0.,1.); float d=length(p.xz-a.xy-e*t)/b.z; s+=b.w*smoothstep(1.,.8,d); } return s; }\n`;
/* any standard material: the long shadows, the pools and beams. o.ground: full shadows also from things, and the flat light of moon dust */
export function sunMat(m, o = {}) {
  if (m.userData.sun) return m; m.userData.sun = 1; const was = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.call(m) : ''; const chunk = THREE.ShaderChunk.lights_fragment_begin, mark = 'getDirectionalLightInfo( directionalLight, directLight );';
  m.onBeforeCompile = (s, r) => { was?.call(m, s, r); Object.assign(s.uniforms, uS); s.vertexShader = 'varying vec3 vSw;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n{vec4 q_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq_=instanceMatrix*q_;\n#endif\nvSw=(modelMatrix*q_).xyz;}');
    s.fragmentShader = GLSL + s.fragmentShader.replace('#include <lights_fragment_begin>', chunk.replace(mark, mark + ` directLight.color*=sunK(vSw,${o.ground ? '1.' : '0.'})${o.ground ? '*min(2.1,1.25/(max(dot(geometryNormal,directLight.direction),0.)+.25+.55*max(dot(geometryNormal,geometryViewDir),0.)))' : ''};`) + `\n{ float lk=lampK(vSw); if(lk>0.)reflectedLight.directDiffuse+=BRDF_Lambert(material.diffuseColor)*uPc*lk*${o.ground ? '1.' : '.8'}; }`); };
  m.customProgramCacheKey = () => key + 'sun' + (o.ground ? 'g' : ''); return m;
}

/* ---------- a tile of moon dust: small craters in three sizes, grain. r,g slope, b tone, a height ---------- */
export let detailT = null;
function detail() {
  const n = gfx.tier ? 512 : 256, H = new Float32Array(n * n), h = (x, y) => h2(((x % 64) + 64) % 64 + 901, ((y % 64) + 64) % 64 + 77), W = (x, y, p) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), q = (a, b) => h2(((a % p) + p) % p + p * 13, ((b % p) + p) % p + p * 7); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), w); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, a = 1; for (const p of [8, 16, 32, 64, 128]) { s += (W(i / n * p, j / n * p, p) - .5) * a; a *= .56; } H[j * n + i] = s * .9; }
  const pit = (cx, cy, r, d) => { const k = Math.ceil(r * 1.9); for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) { const q = hypot(x, y) / r; if (q > 1.9) continue; const o = ((floor(cy) + y) % n + n) % n * n + ((floor(cx) + x) % n + n) % n; H[o] += (q < 1 ? -d * (1 - q * q) : 0) + d * .42 * exp(-(((q - 1.02) / (q < 1 ? .2 : .36)) ** 2)); } };
  const u = n / 512; for (let i = 0; i < 420; i++) { const r = (2 + rnd() ** 4 * 34) * u; pit(rnd(0, n), rnd(0, n), r, .12 + r / u * .055); }
  const d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = H[j * n + (i + 1) % n] - H[j * n + (i + n - 1) % n], b = H[((j + 1) % n) * n + i] - H[((j + n - 1) % n) * n + i], o = (j * n + i) * 4, k = 42 / u * .9; d[o] = clamp(128 - a * k, 0, 255); d[o + 1] = clamp(128 - b * k, 0, 255); d[o + 2] = clamp(128 + H[j * n + i] * 40 + (h(i, j) - .5) * 46, 0, 255); d[o + 3] = clamp(128 + H[j * n + i] * 50, 0, 255); }
  detailT = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); detailT.wrapS = detailT.wrapT = THREE.RepeatWrapping; detailT.generateMipmaps = true; detailT.minFilter = THREE.LinearMipmapLinearFilter; detailT.magFilter = THREE.LinearFilter; detailT.anisotropy = gfx.tier ? 8 : 2; detailT.needsUpdate = true; uD.value = detailT;
}
const uD = { value: null };
function groundMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0 }); m.customProgramCacheKey = () => 'moon'; m.onBeforeCompile = (s) => { s.uniforms.uD = uD; s.vertexShader = 'varying vec3 vWn;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWn=objectNormal;');
    s.fragmentShader = 'varying vec3 vWn;uniform sampler2D uD;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec2 wp=vSw.xz; vec4 d1=texture2D(uD,wp*.31),d2=texture2D(uD,mat2(.8,.6,-.6,.8)*wp*.067+.3),d3=texture2D(uD,mat2(.6,-.8,.8,.6)*wp*.0127+.6); float dd=length(vViewPosition),n1=1.-smoothstep(14.,46.,dd); float tn=(d1.b-.5)*.5*(.35+.65*n1)+(d2.b-.5)*.55+(d3.b-.5)*.75; diffuseColor.rgb=vec3(.235,.228,.222)*(1.+tn);`)
      .replace('#include <normal_fragment_maps>', `{ vec2 g=(d1.rg-.5)*.95*n1+(d2.rg-.5)*1.15+(d3.rg-.5)*.7*(1.-.4*n1); vec3 nw=normalize(normalize(vWn)+vec3(g.x,0.,g.y)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }`); };
  return sunMat(m, { ground: true });
}

/* ---------- the land in tiles, each in three levels of detail ---------- */
const TN = 32, tiles = []; let GM = null;
function index(st) { const W = TN + 1, I = [], sk = W * W; for (let j = 0; j < TN; j += st) for (let i = 0; i < TN; i += st) { const a = j * W + i, b = a + st, c = a + st * W, d = c + st; I.push(a, c, b, b, c, d); } /* a skirt closes the gaps between levels */ const edge = (f, o, flip) => { for (let i = 0; i < TN; i += st) { const a = f(i), b = f(i + st), c = o + i, d = o + i + st; flip ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); } }; edge((i) => i, sk, false); edge((i) => TN * W + i, sk + W, true); edge((i) => i * W, sk + 2 * W, true); edge((i) => i * W + TN, sk + 3 * W, false); return new THREE.BufferAttribute(new Uint16Array(I), 1); }
export const ground = new THREE.Group();
function buildLand() {
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) HG[j * NX + i] = land(B.x0 + i * B.c, B.z0 + j * B.c); OC.fill(-1e3); GM = groundMat(); const IX = [1, 2, 4].map(index), W = TN + 1, tx = Math.ceil((NX - 1) / TN), tz = Math.ceil((NZ - 1) / TN), gh = (i, j) => HG[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)];
  for (let b = 0; b < tz; b++) for (let a = 0; a < tx; a++) { const P = new Float32Array((W * W + 4 * W) * 3), N = new Float32Array(P.length), put = (o, i, j, dn) => { const I = a * TN + i, J = b * TN + j, n = v1.set(gh(I - 1, J) - gh(I + 1, J), 2 * B.c, gh(I, J - 1) - gh(I, J + 1)).normalize(); P[o * 3] = B.x0 + min(I, NX - 1) * B.c; P[o * 3 + 1] = gh(I, J) - dn; P[o * 3 + 2] = B.z0 + min(J, NZ - 1) * B.c; n.toArray(N, o * 3); }; for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) put(j * W + i, i, j, 0); for (let i = 0; i < W; i++) { put(W * W + i, i, 0, 2.5); put(W * W + W + i, i, TN, 2.5); put(W * W + 2 * W + i, 0, i, 2.5); put(W * W + 3 * W + i, TN, i, 2.5); }
    const pa = new THREE.BufferAttribute(P, 3), na = new THREE.BufferAttribute(N, 3), G = IX.map((ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setIndex(ix); return g; }); G[0].computeBoundingSphere(); G[1].boundingSphere = G[2].boundingSphere = G[0].boundingSphere; const m = new THREE.Mesh(G[0], GM); m.receiveShadow = true; m.userData.G = G; m.userData.c = G[0].boundingSphere.center; ground.add(m); tiles.push(m); }
  /* everything further out */
  const n = 86, c = 24, x0 = -n * c / 2, P = [], I = [], q = (i) => x0 + i * c; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = q(i), z = q(j) + 312, ix = clamp(x, B.x0, B.x1), iz = clamp(z, B.z0, B.z1), e = hypot(x - ix, z - iz), inn = x > B.x0 + 1 && x < B.x1 - 1 && z > B.z0 + 1 && z < B.z1 - 1, r = max(0, e - 120); P.push(x, inn ? -30 : land(x, z) - r * r / 5200 - (e < c ? .6 : 0), z); if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); { /* the seam: next to the land the slope is taken from the land */ const p = g.attributes.position, nn = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = hypot(x - clamp(x, B.x0, B.x1), z - clamp(z, B.z0, B.z1)); if (e < c * 1.6) { v1.set(land(x - 2, z) - land(x + 2, z), 4, land(x, z - 2) - land(x, z + 2)).normalize(); nn.setXYZ(i, v1.x, v1.y, v1.z); } } } const f = new THREE.Mesh(g, GM); f.frustumCulled = false; ground.add(f); scene.add(ground);
}

/* ---------- sky: stars, the Earth, Mars, the sun ---------- */
const NO = `float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}\n`;
export const earthD = V(.30, .33, .90).normalize(), marsD = V(-.24, .46, .86).normalize(), uSky = { uEarth: { value: null }, uED: { value: earthD }, uER: { value: .105 }, uMD: { value: marsD }, uMR: { value: .0016 }, uMG: { value: .5 }, uRed: { value: 0 }, uSt: { value: 1 }, uRift: { value: 0 } };
function makeSky() {
  const n = gfx.tier ? 1024 : 512, rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;${NO} float fb(vec3 p){float s=0.,a=.5;for(int i=0;i<7;i++){s+=a*n3(p);p=p*2.03+vec3(3.1,1.7,5.3);a*=.52;}return s;}
   void main(){ float r=length(v); vec3 n=vec3(v,sqrt(max(0.,1.-r*r))); float c=.94,s=.342; n.xy=mat2(c,s,-s,c)*n.xy; vec3 p=n*1.55+vec3(4.2,1.3,7.7); float h=fb(p+.55*vec3(fb(p*1.3),fb(p*1.3+5.),0.)); float l=smoothstep(.555,.575,h),la=abs(n.y); vec3 sea=mix(vec3(.012,.045,.14),vec3(.03,.15,.24),smoothstep(.49,.56,h)); vec3 ld=mix(vec3(.08,.13,.045),vec3(.36,.26,.14),smoothstep(.35,.62,fb(n*4.+9.)+.25-la*.5)); vec3 a=mix(sea,ld,l); a=mix(a,vec3(.85,.9,.95),smoothstep(.80,.9,la+.1*(h-.5)));
   vec3 w=n*vec3(2.1,3.6,2.1); vec3 tw=vec3(fb(w*.8+2.),fb(w*.8+8.),fb(w*.8+4.))-.5; float cl=smoothstep(.50,.74,fb(w+tw*2.9+11.)); cl*=.5+.8*fb(w*5.+tw*4.); gl_FragColor=vec4(mix(a,vec3(.93),clamp(cl,0.,1.)),1.); }` })), sc = new THREE.Scene(), rd = get.rd, was = rd.getRenderTarget(); q.frustumCulled = false; sc.add(q); rd.setRenderTarget(rt); rd.render(sc, new THREE.Camera()); rd.setRenderTarget(was); rt.texture.anisotropy = 4; uSky.uEarth.value = rt.texture;
  sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: U.t, uSun: { value: sunD }, ...uSky }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 vD;uniform sampler2D uEarth;uniform float uT,uER,uMR,uMG,uRed,uSt;uniform vec3 uSun,uED,uMD;${NO}
   void main(){ vec3 d=normalize(vD),c=vec3(.0016,.0018,.003); vec3 s=d*190.; float st=h3(floor(s)); vec3 f=fract(s)-.5; c+=uSt*step(.9935,st)*smoothstep(.44,0.,length(f))*(.3+2.6*pow(fract(st*733.),5.))*mix(vec3(1.,.86,.72),vec3(.78,.88,1.15),fract(st*91.)); vec3 s2=d*430.; c+=uSt*step(.993,h3(floor(s2)+7.))*smoothstep(.5,0.,length(fract(s2)-.5))*.26; float mw=exp(-pow(dot(d,normalize(vec3(.62,.58,-.35)))*3.2,2.)); c+=uSt*mw*(.3+1.*n3(d*5.+2.))*vec3(.020,.021,.034)*(.4+n3(d*19.));
   { vec3 x=normalize(cross(vec3(0.,1.,0.),uED)),y=cross(uED,x); vec2 p=vec2(-dot(d,x),dot(d,y))/uER; float r=length(p),md=dot(d,uED); if(md>0.){ float z=sqrt(max(0.,1.-min(r*r,1.))); vec3 n=vec3(p,z),wn=-x*n.x+y*n.y-uED*z; vec3 L=normalize(vec3(-.74,.34,-.42)); float nl=dot(wn,L),di=smoothstep(-.08,.28,nl); vec3 a=texture2D(uEarth,p*.5+.5).rgb; vec3 e=a*max(nl+.05,0.)*2.5*mix(vec3(1.,.62,.4),vec3(1.),smoothstep(0.,.3,nl)); e+=vec3(.10,.30,.85)*pow(1.-z,2.6)*di*1.35+vec3(.03,.10,.26)*di*.5; e+=vec3(.005,.008,.016); float in1=smoothstep(1.,.988,r); c=mix(c,e,in1); float h=max(r-.985,0.); c+=(1.-in1*.6)*vec3(.12,.38,1.05)*exp(-h*34.)*smoothstep(-.25,.4,dot(normalize(vec3(-x*p.x+y*p.y)+1e-4),L)+.15)*.8+vec3(.03,.08,.2)*exp(-h*3.2)*.16; } }
   { float md=dot(d,uMD); vec3 x=normalize(cross(vec3(0.,1.,0.),uMD)),y=cross(uMD,x); vec2 p=vec2(-dot(d,x),dot(d,y))/uMR; float r=length(p); if(md>0.){ if(r<1.&&uMR>.004){ float z=sqrt(1.-r*r); vec3 n=vec3(p,z); float al=n3(n*2.6+1.)*.5+n3(n*6.)*.3+n3(n*15.)*.2; vec3 a=mix(vec3(.34,.10,.04),vec3(.86,.42,.20),smoothstep(.3,.7,al)); a=mix(a,vec3(.9,.85,.8),smoothstep(.86,.93,n.y+.06*al)); float cr=1.-smoothstep(0.,.05,abs(n3(n*3.1+9.)-.5)); float nl=clamp(dot(n,normalize(vec3(-.6,.35,.6)))*1.15+.08,0.,1.); c=mix(c,a*vec3(1.,.72,.62)*nl*1.05+vec3(1.9,.1,.04)*cr*uRed*(.25+.2*sin(uT*2.+n.x*6.)),smoothstep(1.,.98,r)); } else c+=vec3(1.,.27,.09)*smoothstep(1.,.3,r)*5.*step(uMR,.004); c+=vec3(1.,.22,.07)*(exp(-max(r-1.,0.)*uMR*260.)*.10*uMG+exp(-max(r-1.,0.)*uMR*26.)*.05*uRed); } }
   float su=max(dot(d,uSun),0.); c+=vec3(60.,56.,50.)*smoothstep(.99988,.99995,su)+vec3(1.5,1.35,1.15)*(pow(su,1400.)*1.6+pow(su,90.)*.10);
   gl_FragColor=vec4(min(c,vec3(60.)),1.); }` });
}

/* ---------- dust without air: every grain is thrown once and follows its arc; the graphics card does the flying ---------- */
export const GR = 2.3; let dustM = null, dN = 0, dI = 0, dA, dB, dC, now = 0;
function makeDust() {
  dN = gfx.tier ? 2600 : 1100; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = (k) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(dN * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); return q; }; dA = a('aA'); dB = a('aB'); dC = a('aC'); for (let i = 0; i < dN; i++) dA.array[i * 4 + 3] = -99; g.instanceCount = dN;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uN: { value: 0 } }, vertexShader: `attribute vec4 aA,aB,aC;uniform float uN;varying vec2 u;varying vec2 k;void main(){ float t=uN-aA.w,T=aB.w; u=position.xy; k=vec2(0.); if(t<0.||t>T){gl_Position=vec4(2.,2.,2.,1.);return;} vec3 p=aA.xyz+aB.xyz*t; p.y-=${(GR / 2).toFixed(3)}*t*t; float q=t/T; k=vec2(aC.z*smoothstep(1.,.72,q)*smoothstep(0.,.04,t),aC.y); vec4 c=viewMatrix*vec4(p,1.); vec3 w=(viewMatrix*vec4(aB.x,aB.y-${GR.toFixed(2)}*t,aB.z,0.)).xyz; float s=aC.x*(1.+aC.w*q); vec2 d=normalize(w.xy+1e-4); c.xy+=d*position.y*(s+min(length(w.xy)*.018,s*1.6))+vec2(-d.y,d.x)*position.x*s; gl_Position=projectionMatrix*c; k.x*=smoothstep(.5,1.6,-c.z); }`, fragmentShader: 'varying vec2 u;varying vec2 k;void main(){float r=dot(u,u);if(r>1.)discard;float a=(1.-r);gl_FragColor=vec4(vec3(1.,.97,.93)*k.y,a*a*k.x);}' });
  dustM = new THREE.Mesh(g, m); dustM.frustumCulled = false; dustM.renderOrder = 5; scene.add(dustM);
}
const grain = (x, y, z, vx, vy, vz, T, s, l, a, gr) => { const i = dI; dI = (dI + 1) % dN; dA.setXYZW(i, x, y, z, now); dB.setXYZW(i, vx, vy, vz, T); dC.setXYZW(i, s, l, a, gr); dirty = true; }; let dirty = false;
/* n grains thrown with speed v. o: dir (a direction they prefer), up (0..1 how steep), s (size), w (width of the place), l (brightness), ring (flat ring outwards) */
export function dust(x, y, z, n = 12, v = 2, o = {}) {
  if (!dustM) return; const near = hypot(x - cam.x, z - cam.z); if (near > 130) return; n = Math.ceil(n * (gfx.tier ? 1 : .5)); const l = (o.l ?? 1) * lerp(.07, .56, sunAt(x, y + .6, z)), s0 = o.s ?? 1, w = o.w ?? .2;
  for (let i = 0; i < n; i++) { const a = o.ring ? i / n * 6.283 + R(-.1, .1) : R(0, 6.283), k = R(.35, 1) * v, e = o.ring ? R(.18, .5) : R(.3, 1) * (o.up ?? 1), c = cos(e * 1.35), px = x + cos(a) * w * R(.3, 1), pz = z + sin(a) * w * R(.3, 1); let vx = cos(a) * c * k, vz = sin(a) * c * k, vy = sin(e * 1.35) * k; if (o.dir) { vx = vx * .45 + o.dir.x * k; vz = vz * .45 + o.dir.z * k; vy += (o.dir.y || 0) * k; } const y0 = y + .03, T0 = 2 * vy / GR, g = hgt(px + vx * T0, pz + vz * T0), T = clamp((vy + sqrt(max(0, vy * vy + 2 * GR * (y0 - g)))) / GR, .15, 7); const fine = i % 3; grain(px, y0, pz, vx, vy, vz, T, (fine ? R(.018, .05) : R(.13, .34)) * s0, l * (fine ? R(.8, 1.3) : R(.6, .9)), fine ? .85 : .2, fine ? 0 : 1.2); }
}

/* ---------- prints that stay: soles, wheels, burnt places ---------- */
const PN = 2400; let prM = null, pI = 0; const O = new THREE.Object3D(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
function makePrints() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 128);
  /* a sole: bright edge away from the sun, dark bed, treads */ const blob = (ox, f) => { const d = x.getImageData(ox, 0, 64, 128), p = d.data; for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const v = clamp(128 + f((i + .5) / 32 - 1, (j + .5) / 64 - 1) * 127, 0, 255), o = (j * 64 + i) * 4; p[o] = p[o + 1] = p[o + 2] = v; p[o + 3] = 255; } x.putImageData(d, ox, 0); };
  const ss = (p, q, v) => { const t = clamp((v - p) / (q - p), 0, 1); return t * t * (3 - 2 * t); }, rim = (e, a) => .15 * ss(.98, 1.1, e) * ss(1.34, 1.12, e) * (a > 0 ? 1 : -.5);
  /* a round heel, a narrow middle, a wide ball and round toes; every edge runs out softly to nothing */
  blob(0, (a, b) => { const w = .44 + .13 * sin(b * 2.6 + .25) + .05 * ss(-.35, -.7, b), e = ((abs(a) / w) ** 2.4 + (abs(b) / .8) ** 4.5) ** .42, t = ss(-.25, .25, sin(b * 23 + a * a * 2.5)) * ss(.9, .66, e) * (1 - .7 * ss(.16, .05, abs(b + .22))); return (-.5 * ss(1.14, .8, e) * (1 - .42 * t) + rim(e, a)) * ss(1, .9, max(abs(a), abs(b))); });
  blob(64, (a, b) => { const e = abs(a) / .62; return (-.38 * ss(1.14, .84, e) * (1 - .45 * ss(-.3, .3, sin(b * PI * 6 + abs(a) * 4)) * ss(.95, .7, e)) + rim(e, a)) * ss(1, .55, abs(b)); });
  blob(128, (a, b) => { const r = hypot(a, b); return r > 1 ? 0 : -.75 * (1 - r) ** .7 * (.8 + .3 * sin(atan2(b, a) * 9) * r); }); blob(192, (a, b) => { const r = hypot(a, b); return r > 1 ? 0 : .5 * (1 - r) * max(0, sin(atan2(b, a) * 13 + r * 3)) - .25 * (1 - r); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = gfx.tier ? 8 : 2; t.generateMipmaps = true; const g = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2); g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(PN * 2), 2));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation, uniforms: { a: { value: t } }, vertexShader: 'attribute vec2 aK;varying vec2 u;varying float k;void main(){u=vec2((uv.x*.94+.03+aK.x)*.25,uv.y);vec4 p=viewMatrix*instanceMatrix*vec4(position,1.);k=aK.y*smoothstep(70.,40.,-p.z);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying float k;uniform sampler2D a;void main(){gl_FragColor=vec4(vec3(mix(.5,texture2D(a,u).r,k)),1.);}' });
  prM = new THREE.InstancedMesh(g, m, PN); prM.count = 0; prM.frustumCulled = false; prM.renderOrder = 1; scene.add(prM);
}
/* kind 0 sole, 1 wheel, 2 burnt, 3 rays */
export function print(kind, x, z, h, w, l, k = 1) { if (!prM) return; const i = pI; pI = (pI + 1) % PN; prM.count = max(prM.count, i + 1); nrm(x, z, v1, max(.35, l * .5)); qa.setFromUnitVectors(UP, v1); qb.setFromAxisAngle(UP, h); O.position.set(x, hgt(x, z) + .012, z); O.quaternion.copy(qa).multiply(qb); O.scale.set(w, 1, l); O.updateMatrix(); prM.setMatrixAt(i, O.matrix); const a = prM.geometry.attributes.aK; a.setXY(i, kind, k); prM.instanceMatrix.needsUpdate = a.needsUpdate = true; }
export const noPrints = () => { if (prM) { prM.count = 0; pI = 0; } };

/* ---------- each picture ---------- */
const cam = V(); let lodT = 0;
export function moonTick(dt, focus, c) {
  now += dt; cam.copy(c); dustM.material.uniforms.uN.value = now; if (dirty) { dirty = false; dA.needsUpdate = dB.needsUpdate = dC.needsUpdate = true; } uS.uFo.value.set(focus.x, focus.z + 7, 0, 0);
  if ((lodT -= dt) < 0) { lodT = .2; lod(); }
}
export function lod(c = cam) { const k = gfx.tier > 1 ? 1.4 : gfx.tier ? 1 : .6; for (const m of tiles) { const d = hypot(m.userData.c.x - c.x, m.userData.c.z - c.z) - 20, g = m.userData.G[d < 46 * k ? 0 : d < 120 * k ? 1 : 2]; if (m.geometry !== g) m.geometry = g; } }
export function light() { gfx.sunV = v2.copy(sunD).multiplyScalar(40).clone(); moon.color.setRGB(1, .965, .91); moon.intensity = 5.6; hemi.color.setRGB(.34, .5, .95); hemi.groundColor.setRGB(.42, .42, .46); hemi.intensity = .62; scene.environmentIntensity = .5; scene.fog.density = 0; scene.fog.color.setRGB(0, 0, 0); }
export function buildMoon() { detail(); buildLand(); makeSky(); makeDust(); makePrints(); noMirror.push(ground, dustM, prM); light(); }
