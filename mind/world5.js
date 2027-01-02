/* Mind over Mars — chapter five, Earth orbit. Nobody stands here, so there is no ground: everything hangs at the height H.
   The way runs along +Z: the ship 04, a field of wrecks, the abandoned station with its mirrors and, far below, its inside.
   The Earth, the sun, the Moon and the stars are one sky shader; the surface of the Earth is painted once into a texture. */
import * as THREE from 'three';
import { scene, U, gfx, kit, mat, tex, lamps, noMirror, sky, moon, hemi, get, bakeEnv } from './gfx.js';
import { Prop, props } from './world.js';
import { mergeGeometries } from '../game/vendor/BufferGeometryUtils.js';
const { sin, cos, abs, min, max, hypot, atan2, PI, sqrt, floor } = Math, D2 = PI / 180, TAU = PI * 2;
const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), q0 = new THREE.Quaternion(), e0 = new THREE.Euler(), m0 = new THREE.Matrix4(), v0 = V(), v1 = V(), v2 = V();
let sd = 29; export const rnd = (a = 0, b = 1) => { sd = (sd * 16807) % 2147483647; return a + (sd / 2147483647) * (b - a); };

/* ---------- what the engine asks for ---------- */
export { Prop, props };
export const H = 400, HI = 180; /* height of the outside and of the inside of the station */
export const ZONES = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ a: 1e4 + i, b: 2e4, gate: 3e4 })), gates = [], blocks = [];
export const SEAT = [2.45, 0, -8.15, PI - .18], BAKE = [0, H + 3, 150], RAIN = 0, RIFT = 0, PACE = 0, HALF = 40, door = null; export let screen = null;
export const LOOK = { exposure: 1, eye: .5, eyeMin: .62, eyeMax: 2.3, grade: { haze: 0, contrast: 1.02, sat: 1.06, vig: .8 }, mist: { d: 0, f: .3, c: [0, 0, 0] } };
export const solid = () => {}, around = () => 0, floorY = (x, z, y = 0) => y, groundAt = () => -1e4, camHit = () => null;

/* ---------- materials ---------- */
const M = {}, tx = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = gfx.tier ? 8 : 2; return t; };
const SIZE = { hull: 6, steel: 3, dark: 3, gold: 2, pv: 6, haz: 1.6 };
function materials() {
  const N = tex('env/blue_metal_plate_n.webp'), std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: N, ...o });
  const hull = tx(1024, 1024, (x, w) => { x.fillStyle = '#c9ccd0'; x.fillRect(0, 0, w, w); for (let i = 0; i < 46; i++) { const a = floor(rnd(0, 8)) * 128, b = floor(rnd(0, 8)) * 128, c = rnd(178, 226) | 0; x.fillStyle = `rgb(${c},${c + 2},${c + 6})`; x.fillRect(a, b, 128 * (1 + floor(rnd(0, 2))), 128); }
    for (let i = 0; i < 900; i++) { const c = rnd(60, 130) | 0; x.fillStyle = `rgba(${c},${c},${c + 8},${rnd(.02, .09)})`; x.fillRect(rnd(0, w), rnd(0, w), rnd(2, 60), rnd(1, 6)); } for (let i = 0; i < 26; i++) { const a = rnd(0, w), b = rnd(0, w), g = x.createLinearGradient(a, b, a, b + 160); g.addColorStop(0, 'rgba(60,56,52,.28)'); g.addColorStop(1, 'rgba(60,56,52,0)'); x.fillStyle = g; x.fillRect(a, b, rnd(3, 18), 160); }
    x.strokeStyle = '#5b6068'; x.lineWidth = 3; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); } for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if (rnd() > .35) { x.beginPath(); x.moveTo(j * 128, i * 128); x.lineTo(j * 128, i * 128 + 128); x.stroke(); }
    x.fillStyle = '#747a82'; for (let i = 0; i < 8; i++) for (let j = 0; j < 32; j++) { x.fillRect(j * 32 + 14, i * 128 + 7, 4, 4); x.fillRect(j * 32 + 14, i * 128 + 118, 4, 4); } });
  const pv = tx(512, 512, (x, w) => { x.fillStyle = '#0a1230'; x.fillRect(0, 0, w, w); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const k = rnd(.7, 1.25); x.fillStyle = `rgb(${14 * k | 0},${26 * k | 0},${74 * k | 0})`; x.fillRect(i * 64 + 3, j * 64 + 3, 58, 58); x.fillStyle = 'rgba(150,170,210,.22)'; for (let l = 1; l < 4; l++) x.fillRect(i * 64 + 3, j * 64 + l * 15, 58, 1); } x.fillStyle = '#8d97a8'; for (let i = 0; i < 9; i++) { x.fillRect(i * 64 - 1, 0, 2, w); x.fillRect(0, i * 64 - 1, w, 2); } });
  const haz = tx(128, 32, (x) => { x.fillStyle = '#b98f1a'; x.fillRect(0, 0, 128, 32); x.fillStyle = '#131317'; for (let i = -1; i < 5; i++) { x.beginPath(); x.moveTo(i * 32, 32); x.lineTo(i * 32 + 16, 32); x.lineTo(i * 32 + 48, 0); x.lineTo(i * 32 + 32, 0); x.fill(); } });
  const st = tex('env/blue_metal_plate_c.webp', 1, true);
  M.hull = std({ map: hull, roughness: .55, metalness: .15, envMapIntensity: .8 }); M.steel = std({ map: st, color: 0xd6dde6, roughness: .42, metalness: .8, envMapIntensity: 1.25 }); M.dark = std({ map: st, color: 0x5a616c, roughness: .6, metalness: .55, envMapIntensity: .8 }); M.gold = std({ color: 0xd99a3a, roughness: .36, metalness: .92, envMapIntensity: 1.3 }); M.gold.normalScale.set(2.2, 2.2); M.pv = std({ map: pv, roughness: .2, metalness: .55, envMapIntensity: 1.5, side: THREE.DoubleSide }); M.haz = new THREE.MeshStandardMaterial({ map: haz, vertexColors: true, roughness: .7, metalness: .1 });
}
export const matOf = (k) => M[k];
const gm = {}; export const glowM = (c, k = 3) => gm[c + '_' + k] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false });

/* plain forms, baked into one mesh per material */
export function builder() {
  const L = {}, B = {
    add(k, g, c = [1, 1, 1]) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const q of Object.keys(g.attributes)) if (!/^(position|normal|uv|color)$/.test(q)) g.deleteAttribute(q); if (!g.index) g.setIndex([...Array(n).keys()]); (L[k] ||= []).push(g); return g; },
    /* o: rx ry rz turn the piece before it is put in place */
    put(k, g, x, y, z, c, o = {}) { if (o.rx || o.ry || o.rz) g.applyQuaternion(q0.setFromEuler(e0.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'))); g.translate(x, y, z); return B.add(k, g, c); },
    box(k, x, y, z, w, h, d, c, o = {}) { const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, s = SIZE[k] || 1, r = o.uv ?? rnd(0, 5); for (let i = 0; i < p.count; i++) { const ax = abs(n.getX(i)) > .5, ay = abs(n.getY(i)) > .5; u.setXY(i, (ax ? p.getZ(i) : p.getX(i)) / s + r, (ay ? p.getZ(i) : p.getY(i)) / (k === 'haz' ? .4 : s) + (k === 'haz' ? 0 : r)); } return B.put(k, g, x, y, z, c, o); },
    /* axis: 'x','y' or 'z' */
    tube(k, x, y, z, r, h, c, o = {}) { const g = new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.n || 24, o.seg || 1, !o.cap, o.a0 || 0, o.al || TAU), u = g.attributes.uv, s = SIZE[k] || 1, al = o.al || TAU; if (o.in) { g.index.array.reverse(); const n = g.attributes.normal; for (let i = 0; i < n.count * 3; i++) n.array[i] *= -1; } if (!o.cap) for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * max(.5, Math.round(al * r / s * 2) / 2), u.getY(i) * h / s); if (o.ax === 'z') g.rotateX(PI / 2); else if (o.ax === 'x') g.rotateZ(-PI / 2); return B.put(k, g, x, y, z, c, o); },
    ring(k, x, y, z, R, r, c, o = {}) { const g = new THREE.TorusGeometry(R, r, o.m || 10, o.n || 48, o.al || TAU), u = g.attributes.uv, s = SIZE[k] || 1; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Math.round(TAU * R / s), u.getY(i) * max(1, Math.round(TAU * r / s))); return B.put(k, g, x, y, z, c, o); },
    ball(k, x, y, z, r, c, o = {}) { const g = new THREE.SphereGeometry(r, o.n || 24, o.m || 16, 0, TAU, o.t0 || 0, o.t1 || PI), u = g.attributes.uv, s = SIZE[k] || 1; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * max(1, Math.round(TAU * r / s)), u.getY(i) * PI * r / s); if (o.sx) g.scale(o.sx, o.sy || 1, o.sz || 1); return B.put(k, g, x, y, z, c, o); },
    bar(k, a, b, w, c, round) { const l = a.distanceTo(b), g = round ? new THREE.CylinderGeometry(w, w, l, round, 1, true) : new THREE.BoxGeometry(w, l, w), u = g.attributes.uv, s = SIZE[k] || 1; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * max(.3, w / s), u.getY(i) * l / s); g.applyQuaternion(q0.setFromUnitVectors(UP, v1.copy(b).sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return B.add(k, g, c); },
    /* square lattice from a to b */
    truss(k, a, b, w, n, t = .16, c) { const d = v2.copy(b).sub(a).normalize().clone(), s = (abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)).cross(d).normalize(), u = d.clone().cross(s), P = (i, j) => a.clone().lerp(b, i / n).addScaledVector(s, (j === 0 || j === 3 ? -1 : 1) * w / 2).addScaledVector(u, (j < 2 ? -1 : 1) * w / 2); for (let j = 0; j < 4; j++) B.bar(k, P(0, j), P(n, j), t * 1.3, c); for (let i = 0; i <= n; i++) for (let j = 0; j < 4; j++) { B.bar(k, P(i, j), P(i, (j + 1) % 4), t * .8, c); if (i < n) B.bar(k, P(i, j), P(i + 1, (j + (i % 2 ? 1 : 3)) % 4), t * .7, c); } },
    glow(x, y, z, w, h, d, c, o = {}) { return B.put('glow' + c, new THREE.BoxGeometry(w, h, d), x, y, z, [1, 1, 1], o); },
    end(parent = scene, o = {}) { const out = []; for (const k in L) { const q = new THREE.Mesh(L[k].length > 1 ? mergeGeometries(L[k]) : L[k][0], /^glow/.test(k) ? glowM(+k.slice(4), o.gk || 3) : M[k]); q.castShadow = !/^glow/.test(k) && o.cast !== false; q.receiveShadow = !/^glow/.test(k); parent.add(q); out.push(q); } return out; },
  }; return B;
}
const WHT = [1, 1, 1], GRY = [.62, .65, .7], DRK = [.34, .36, .4], ORA = [.95, .42, .1], YEL = [.9, .66, .16], RED = [.6, .14, .1];

/* ---------- crystal: black, with red light inside ---------- */
export const uCr = { k: { value: 1 } };
export const crystalM = new THREE.MeshStandardMaterial({ color: 0x0d090c, roughness: .2, metalness: .7, flatShading: true, envMapIntensity: 1.5 });
crystalM.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uT: U.t, uCk: uCr.k }); s.vertexShader = 'varying vec3 wP;varying float vH,vB,vR;attribute float aB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=aB<-.5?-aB-1.:position.y;vB=max(aB,0.);vR=aB<-.5?1.:.3;').replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_INSTANCING\nwP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nwP=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif');
  s.fragmentShader = `varying vec3 wP;varying float vH,vB,vR;uniform float uT,uCk;float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}\n` + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float cv=abs(n3(wP*.8)-.5);totalEmissiveRadiance+=uCk*(vec3(2.2,.16,.05)*(smoothstep(.022,0.,cv)*.5+pow(1.-clamp(vH,0.,1.),9.)*.22*vR)*(.65+.35*sin(uT*1.7+wP.y*.35+wP.x*.2))+vec3(.13,.035,.045)*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.))+vB*vec3(6.,2.6,.8)*(.35+.65*n3(wP*3.+uT*3.));`); };
let shG = null; export function shard() {
  if (shG) return shG; const L = []; for (const [x, z, r, h, ax, az] of [[0, 0, .2, 1, 0, 0], [.16, .07, .13, .62, .1, -.34], [-.13, .1, .12, .5, .34, .26]]) { const a = new THREE.CylinderGeometry(r * .62, r, h * .72, 5, 1, true), b = new THREE.ConeGeometry(r * .62, h * .28, 5, 1, true); a.translate(0, h * .36 - .06, 0); b.translate(0, h * .86 - .06, 0); for (const g of [a, b]) { g.rotateX(ax); g.rotateZ(az); g.translate(x, 0, z); g.deleteAttribute('uv'); L.push(g.toNonIndexed()); } }
  shG = mergeGeometries(L); shG.computeVertexNormals(); return shG;
}
/* a growth of shards. list: [x,y,z, dx,dy,dz, size]; k 1 grown, 0 gone; heat: how much it burns */
export const ice = {};
export function growth(name, list, parent = scene) { const g = shard().clone(); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1)); const o = new THREE.InstancedMesh(g, crystalM, list.length); o.castShadow = o.receiveShadow = true; const q = ice[name] = { o, k: 1, to: 1, sp: 1, heat: 0, list: list.map(([x, y, z, dx, dy, dz, s]) => ({ p: V(x, y, z), q: new THREE.Quaternion().setFromUnitVectors(UP, V(dx, dy, dz).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, 6))), s, r: rnd() })) }; fill(q); o.computeBoundingSphere(); parent.add(o); return q; }
function fill(q) { const a = q.o.geometry.attributes.aB; q.list.forEach((e, i) => { const k = clamp(q.k * 1.6 - e.r * .6, 0, 1); q.o.setMatrixAt(i, m0.compose(e.p, e.q, v0.set(e.s * sqrt(k), e.s * k, e.s * sqrt(k)).addScalar(1e-5))); a.array[i] = q.heat * (1 - e.r * .5) + (k < 1 && k > 0 ? .6 : 0); }); a.needsUpdate = true; q.o.instanceMatrix.needsUpdate = true; }
export function setIce(n, k, now) { const q = ice[n]; q.to = k; if (now) { q.k = k; q.heat = 0; fill(q); } q.o.visible = q.k > 0 || k > 0; }
export function heatIce(n, h) { const q = ice[n]; if (abs(q.heat - h) > .02 || h === 0 && q.heat) { q.heat = h; fill(q); } }
export function iceTick(dt) { for (const n in ice) { const q = ice[n]; if (q.k === q.to) continue; q.k = q.to > q.k ? min(q.to, q.k + dt * q.sp) : max(q.to, q.k - dt * .7 * q.sp); if (q.k === q.to) q.heat = 0; fill(q); q.o.visible = q.k > 0; } }
/* shards on a ball of radius r, longer where (dx,dy,dz) points */
export const burr = (x, y, z, r, n, s0, s1, L = []) => { for (let i = 0; i < n; i++) { const a = i * 2.39996, h = 1 - 2 * (i + .5) / n, w = sqrt(1 - h * h), d = V(cos(a) * w, h, sin(a) * w); L.push([x + d.x * r, y + d.y * r, z + d.z * r, d.x + rnd(-.25, .25), d.y + rnd(-.25, .25), d.z + rnd(-.25, .25), rnd(s0, s1)]); } return L; };

/* ---------- the sky: Earth, sun, Moon, Mars, stars ---------- */
const TILT = .20, uC = V(0, -cos(TILT), sin(TILT)), RO = 1.066;
export const day = { k: 0, to: 0, speed: .004, az: 50, inside: 0, moonR: .03 }, sunV = V(20, 10, 20), sunD = V(0, 0, 1); let skyU = null, earthT = null;
const NO = `float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}\n`;
/* the part of the Earth that can be seen, painted once. r land, g clouds, b lights of the towns, a height */
function paintEarth() {
  const n = gfx.tier ? 2048 : 1024, rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); rt.texture.wrapS = rt.texture.wrapT = THREE.MirroredRepeatWrapping; rt.texture.anisotropy = gfx.tier ? 8 : 4;
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;${NO}
  float fb(vec2 p,float z){float s=0.,a=.5;for(int i=0;i<7;i++){s+=a*n3(vec3(p,z+float(i)*7.));p=mat2(1.62,1.18,-1.18,1.62)*p+3.1;a*=.5;}return s;}
  float rg(vec2 p,float z){return 1.-abs(n3(vec3(p,z))*2.-1.);}
  void main(){ vec2 p=v*7.; vec2 w=vec2(fb(p*.9,1.),fb(p*.9+9.,2.))-.5; float h=fb(p*.62+w*1.5+2.4,3.); float land=smoothstep(.487,.508,h); float coast=exp(-abs(h-.505)*55.);
   vec2 c=p*1.25+w*2.6; vec2 sw=vec2(fb(c*.5,11.),fb(c*.5+5.,12.))-.5; float cl=fb(c*vec2(1.,1.5)+sw*4.5,13.); float big=fb(p*.45+4.,15.); cl=smoothstep(.50,.80,cl*.75+big*.42); cl*=.45+.75*fb(c*9.+sw*6.,17.);
   float pop=smoothstep(.50,.80,fb(p*1.9+w,21.)+coast*.16); float tw=pow(n3(vec3(p*58.,31.)),5.)*1.5+pow(n3(vec3(p*150.,33.)),7.)*2.; float road=pow(rg(p*6.+w*5.,35.),26.)*.55+pow(rg(p*14.+w*7.,37.),30.)*.4; float li=land*(pop*(tw*1.35+road*(.35+tw*2.))+.14*tw*tw);
   gl_FragColor=vec4(land,clamp(cl,0.,1.),clamp(li,0.,1.),h); }` })); const s = new THREE.Scene(), cam = new THREE.Camera(); q.frustumCulled = false; s.add(q); const rd = get.rd, was = rd.getRenderTarget(); rd.setRenderTarget(rt); rd.render(s, cam); rd.setRenderTarget(was); q.geometry.dispose(); q.material.dispose(); earthT = rt.texture;
}
function makeSky() {
  const e1 = V(1, 0, 0), e2 = V().crossVectors(uC, e1).normalize();
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: U.t, uMap: { value: earthT }, uSun: { value: sunD }, uRift: { value: 0 }, uNight: { value: 1 }, uMR: { value: .03 }, uHush: { value: 0 }, uMoon: { value: V(-.33, .34, .88).normalize() }, uMars: { value: V(.36, .42, .84).normalize() } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vD;uniform sampler2D uMap;uniform float uT,uMR,uNight,uHush;uniform vec3 uSun,uMoon,uMars;${NO}
    const vec3 C=vec3(${[uC.x, uC.y, uC.z].map((x) => x.toFixed(6))}),E1=vec3(${[e1.x, e1.y, e1.z].map((x) => x.toFixed(6))}),E2=vec3(${[e2.x, e2.y, e2.z].map((x) => x.toFixed(6))}); const float RO=${RO};
    void main(){ vec3 d=normalize(vD); float b=dot(d,C)*RO,D=b*b-RO*RO+1.; vec3 c=vec3(0.); float su=dot(d,uSun);
    if(D>0.&&b>0.){ float t=b-sqrt(D); vec3 n=d*t-C*RO; vec2 uv=vec2(dot(n,E1),dot(n,E2))/.82+.5+vec2(.00006,.00022)*uT; vec4 q=texture2D(uMap,uv); vec4 f=texture2D(uMap,uv*6.3+.17);
      float ns=dot(n,uSun),mu=clamp(-dot(d,n),0.,1.),dy=smoothstep(-.05,.2,ns),tw=exp(-pow((ns-.015)/.06,2.)); float cl=clamp(q.g*(.72+.75*f.g)+.10*f.g*q.g,0.,1.);
      float hi=q.a; vec3 land=mix(vec3(.055,.085,.03),vec3(.26,.19,.10),smoothstep(.52,.62,hi+f.a*.05-.02)); land=mix(land,vec3(.42,.38,.33),smoothstep(.64,.72,hi)); vec3 sea=mix(vec3(.008,.028,.075),vec3(.02,.09,.13),smoothstep(.44,.49,hi)); vec3 al=mix(sea,land*(.7+.6*f.a),q.r); 
      vec3 hv=normalize(uSun-d); float gl=pow(max(dot(n,hv),0.),90.)*(1.-q.r)*(1.-cl); vec3 sc=mix(vec3(1.,.48,.2),vec3(1.,.97,.92),smoothstep(.02,.24,ns));
      vec3 lit=(al*1.5+gl*3.*vec3(1.,.85,.6))*max(ns,0.)*3.1*sc; lit=mix(lit,vec3(.92)*sc*max(ns+.05,0.)*3.,cl*.93);
      vec3 nt=vec3(.012,.022,.055)*(.35+al*5.)+cl*vec3(.030,.046,.090); float spot=q.b*(.55+1.3*f.b+.5*f.a); nt+=vec3(1.5,.74,.26)*spot*spot*2.3*(1.-cl*.82)*uNight+vec3(.35,.16,.06)*smoothstep(0.,.7,q.b)*.12*uNight;
      c=mix(nt,lit,dy)+vec3(.95,.34,.12)*tw*(.10+.5*cl)*.55; float rim=pow(1.-mu,3.2); vec3 air=mix(vec3(.018,.06,.15),mix(vec3(.5,.3,.25),vec3(.20,.48,1.15),smoothstep(-.02,.2,ns)),smoothstep(-.14,.12,ns)); c=mix(c,air*1.15,rim*.86)+air*.10*dy; }
    else { /* stars */ vec3 s=d*210.; float st=h3(floor(s)); vec3 f=fract(s)-.5; c+=step(.9955,st)*smoothstep(.42,0.,length(f))*(.35+2.2*pow(fract(st*733.),6.))*mix(vec3(1.,.86,.72),vec3(.78,.88,1.15),fract(st*91.)); vec3 s2=d*480.; float s3=h3(floor(s2)+7.); c+=step(.994,s3)*smoothstep(.5,0.,length(fract(s2)-.5))*.28;
      float mw=exp(-pow(dot(d,normalize(vec3(.55,.62,-.45)))*3.4,2.)); c+=mw*(.35+.9*n3(d*5.+2.))*vec3(.016,.018,.032)*(.5+n3(d*17.)); 
      float md=dot(d,uMoon); vec3 mx=normalize(cross(uMoon,vec3(0,1,0))),my=cross(mx,uMoon); vec2 mp=vec2(dot(d,mx),dot(d,my))/uMR; float mr=length(mp); if(md>0.&&mr<1.){ float z=sqrt(1.-mr*mr); vec3 n=vec3(mp.x,mp.y,z); vec3 wn=mx*n.x+my*n.y-uMoon*z; float mar=smoothstep(.42,.62,n3(n*1.7+3.)*.65+n3(n*3.9)*.35),cr=n3(n*9.)*.5+n3(n*22.)*.3+n3(n*50.)*.2; vec3 k1=n*7.,i1=floor(k1),f1=fract(k1)-.5; float pit=smoothstep(.3,.24,length(f1.xy))*step(.55,h3(i1)); float li=clamp(dot(wn,uSun)*1.25+.25+(cr-.5)*.5,0.,1.); c=mix(c,vec3(1.,.97,.92)*(.42+.55*mar+.35*(cr-.5)-pit*.1)*(.035+li*1.5),smoothstep(1.,.985,mr)); } c+=vec3(.4,.5,.75)*pow(max(md,0.),300.)*.05;
      float ma=dot(d,uMars); c+=vec3(1.,.27,.09)*(smoothstep(.99995,.99999,ma)*7.+pow(max(ma,0.),9000.)*1.4+pow(max(ma,0.),900.)*.05); }
    /* the thin line of air */
    float alt=sqrt(max(RO*RO-b*b,0.))-1.; if(alt>0.&&b>0.){ vec3 nt=normalize(d*b-C*RO); float s=dot(nt,uSun),sy=smoothstep(-.13,.10,s); vec3 dayC=mix(vec3(1.5,.5,.14),vec3(.22,.56,1.35),smoothstep(-.03,.15,s)); float g=max(dot(d,uSun),0.); c=c*(1.-exp(-alt*260.)*.85)+exp(-alt*230.)*mix(vec3(.02,.075,.16),dayC*1.5,sy)+exp(-alt*75.)*mix(vec3(.004,.014,.034),mix(vec3(.5,.15,.07),vec3(.05,.2,.62),smoothstep(-.03,.15,s))*.8,sy); c+=vec3(.03,.11,.07)*exp(-pow((alt-.0155)*620.,2.))*(1.-sy)*.7; c+=vec3(1.6,.62,.2)*pow(g,26.)*exp(-alt*110.)*sy; }
    float vis=(D>0.&&b>0.)?0.:1.; float up=smoothstep(-.012,.012,1.-0.-(1.-alt*60.)); c+=vis*vec3(60.,52.,42.)*smoothstep(.99990,.99996,su)+(vec3(1.5,1.12,.8)*pow(max(su,0.),700.)*1.3+vec3(.55,.42,.34)*pow(max(su,0.),60.)*.16)*mix(.35,1.,vis)*(1.-uHush*.7);
    gl_FragColor=vec4(clamp(c,0.,60.),1.); }` }); sky.material = m; skyU = m.uniforms;
}
export const skyUn = () => skyU;
/* everything the sun changes. k 0: under the edge of the Earth, .15: it stands on the edge, 1: high */
const kc = new THREE.Color(), cW = new THREE.Color(1, .52, .26), cN = new THREE.Color(1, .955, .9);
export function sunlight(k = day.k) {
  const e = lerp(-14.5, 26, k) * D2, a = day.az * D2; sunD.set(sin(a) * cos(e), sin(e), cos(a) * cos(e)); sunV.copy(sunD).multiplyScalar(40); gfx.sunV = sunV; const up = smooth(.03, .14, k), w = smooth(.06, .5, k), inn = day.inside; kc.lerpColors(cW, cN, w); moon.color.copy(kc); moon.intensity = inn ? 0 : up * lerp(3.1, 4.2, w);
  hemi.color.setRGB(.10, .15, .30); hemi.groundColor.setRGB(lerp(.16, .36, w), lerp(.30, .62, w), lerp(.72, 1.15, w)); hemi.intensity = inn ? .42 : lerp(1.15, 1.5, w); if (inn) { hemi.color.setRGB(.5, .62, .95); hemi.groundColor.setRGB(.28, .34, .55); } scene.environmentIntensity = inn === 1 ? .55 : inn ? .6 : lerp(.95, 1.35, w); skyU.uMR.value = day.moonR;
}
export function dayTick(dt) { if (day.k !== day.to) day.k = day.to > day.k ? min(day.to, day.k + dt * day.speed) : max(day.to, day.k - dt * day.speed); sunlight(); iceTick(dt); }
export const toMoon = () => skyU.uMoon.value;

/* ---------- groups: outside, inside, Zach's room ---------- */
export const out = new THREE.Group(), inn = new THREE.Group(), home = new THREE.Group(), homeL = [], innL = [];
/* 0 outside, 1 in the station, 2 at home */
export function place(n) { out.visible = n === 0; inn.visible = n === 1; home.visible = n === 2; day.inside = n; for (const l of homeL) { l.pin = n === 2; l.i = n === 2 ? l.i0 : 0; if (n === 2) l.on = 1; } for (const l of innL) { l.pin = n === 1 ? undefined : false; } for (const l of outL) l.pin = n === 0 ? undefined : false; gfx.grade.haze = n === 1 ? 1 : 0; gfx.shY = n === 0 ? H : n === 1 ? HI : 0; scene.fog.color.setRGB(...(n === 1 ? [.018, .03, .055] : n ? [.03, .03, .05] : [.010, .020, .045])); scene.fog.density = n === 1 ? .011 : n ? .012 : .0011; sunlight(); }
export const outL = [];

/* ---------- the ship 04 ---------- */
export const ship = new THREE.Group(), SHIP = V(0, H, -24); export let engine = null; export const shipDoor = [];
function flame() { return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, uT: U.t }, vertexShader: 'varying vec3 n,e;varying float h;void main(){h=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;varying float h;uniform float k,uT;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.5);float d=.8+.2*sin(h*30.+uT*50.);gl_FragColor=vec4(mix(vec3(.3,.9,2.6),vec3(5.,5.2,6.),h*h*h)*f*h*h*d*k,1.);}' }); }
function buildShip() {
  const B = builder(), r = 5, W0 = .52; /* half the width of the opening, as an angle */
  B.tube('steel', 0, -32, 0, r, 60, WHT, { n: 56 }); B.tube('steel', 0, 24.2, 0, r, 40, WHT, { n: 56 }); B.tube('steel', 0, 1.1, 0, r, 6.2, WHT, { n: 48, a0: W0, al: TAU - W0 * 2 }); for (const y of [-52, -40, -28, -16, -2.05, 4.25, 16, 28, 40]) B.ring('steel', 0, y, 0, r + .02, .09, GRY, { rx: PI / 2, n: 64, m: 6 });
  const P = []; for (const [y, q] of [[0, 5], [4, 4.8], [9, 4.1], [14, 3], [19, 1.5], [22, .1]]) P.push(new THREE.Vector2(q, y)); { const g = new THREE.LatheGeometry(P, 56); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 10, u.getY(i) * 7); g.translate(0, 44.2, 0); B.add('steel', g, WHT); }
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; B.box('steel', sin(a) * 6.2, -54, cos(a) * 6.2, .4, 13, 4, GRY, { ry: a }); B.box('steel', sin(a) * 5.7, 42, cos(a) * 5.7, .3, 6, 2.6, GRY, { ry: a }); } B.box('dark', -3.9, 8, 3.6, .5, 70, .9, DRK, { ry: -.8 });
  for (const [x, z] of [[0, 0], [2.3, 0], [-2.3, 0], [0, 2.3], [0, -2.3]]) B.tube('dark', x, -63.2, z, 1.15, 2.6, GRY, { r2: .7, n: 24 }); B.tube('dark', 0, -62.2, 0, 5, .4, DRK, { cap: 1, n: 40 });
  /* the bay: floor, back wall, ribs, strips, straps, a round window on the left */
  B.tube('dark', 0, -2.1, 0, 4.9, .2, GRY, { cap: 1, n: 40 }); B.tube('dark', 0, 4.3, 0, 4.9, .2, GRY, { cap: 1, n: 40 }); B.tube('hull', 0, 1.1, 0, 4.72, 6.2, [.62, .66, .74], { n: 40, a0: W0 + .06, al: TAU - W0 * 2 - .12, in: 1 }); for (let i = 0; i < 8; i++) { const a = .95 + i * .625; B.box('steel', sin(a) * 4.6, 1.1, cos(a) * 4.6, .34, 6.2, .22, GRY, { ry: a }); }
  for (const s of [-1, 1]) { B.box('haz', s * 2.62, 1.1, 4.28, .3, 6.2, .34, WHT, { ry: s * .55 }); B.glow(s * 2.3, 1.1, 4.25, .05, 5.4, .05, 0x6fe4ff); B.glow(s * 3.4, 4.1, 1.5, .14, .08, 3, 0xffdcae); B.glow(s * 2.6, 4.1, -2.6, .14, .08, 2, 0xffdcae); B.bar('haz', V(s * 3.9, -.6, 2), V(s * 4.4, 3, .4), .06, YEL, 8); } B.box('haz', 0, -2.02, 4.5, 5, .18, .36); B.box('haz', 0, 4.22, 4.5, 5, .18, .36);
  for (const [x, y, z, a] of [[-3.1, -1.2, -2.7, .8], [3.2, -1.3, -2.5, -.7], [0, -1.35, -4, 0]]) { B.box('hull', x, y, z, 1.5, 1.5, 1, [.8, .82, .86], { ry: a }); B.box('dark', x, y + .2, z + .1, 1.54, .12, 1.04, DRK, { ry: a }); B.glow(x * .9, y + .45, z + .56, .3, .05, .02, 0x6fe4ff, { ry: a }); } B.end(ship);
  const num = tx(256, 256, (x) => { x.clearRect(0, 0, 256, 256); x.fillStyle = '#1b1f26'; x.font = '900 170px Segoe UI,sans-serif'; x.textAlign = 'center'; x.fillText('04', 128, 188); }); const nm = new THREE.Mesh(new THREE.CylinderGeometry(5.03, 5.03, 5, 20, 1, true, -.5, 1), new THREE.MeshStandardMaterial({ map: num, transparent: true, roughness: .5, metalness: .4, depthWrite: false })); nm.position.y = 12; ship.add(nm);
  for (const s of [-1, 1]) { const D = builder(); D.tube('steel', 0, 1.1, 0, 5.02, 6.0, WHT, { n: 14, a0: s > 0 ? 0 : -W0, al: W0 }); D.tube('dark', 0, 1.1, 0, 4.85, 6.0, GRY, { n: 14, a0: s > 0 ? 0 : -W0, al: W0, in: 1 }); const g = new THREE.Group(); D.end(g); ship.add(g); shipDoor.push({ g, s }); }
  engine = new THREE.Group(); const fm = flame(), fg = new THREE.CylinderGeometry(1, .1, 1, 24, 8, true); fg.translate(0, -.5, 0); for (const [x, z] of [[0, 0], [2.3, 0], [-2.3, 0], [0, 2.3], [0, -2.3]]) { const m = new THREE.Mesh(fg, fm); m.position.set(x, -64.4, z); engine.add(m); } engine.userData.m = fm; engine.visible = false; ship.add(engine); ship.position.copy(SHIP); out.add(ship);
}
export const openShip = (k) => { for (const q of shipDoor) { q.g.rotation.y = q.s * k * .56; q.g.position.z = k > .02 ? .14 : 0; } };
export const fire = (k) => { engine.visible = k > .01; engine.userData.m.uniforms.k.value = k; for (const m of engine.children) m.scale.set(1, 6 + k * 15, 1); };

/* ---------- the station ---------- */
export const ST = V(0, H, 235), wheel = new THREE.Group(), dockDoor = []; export const live = { value: 0 };
function buildStation() {
  const B = builder(), S = V(0, H, 0), tb = (z0, z1, r, k = 'hull', c = WHT, o = {}) => B.tube(k, 0, H, (z0 + z1) / 2, r, z1 - z0, c, { ax: 'z', n: 40, ...o });
  /* the spine */
  tb(212, 232, 4.2); tb(232, 236, 5.2, 'dark', GRY); tb(236, 258, 4.2); tb(258, 262, 5.2, 'dark', GRY); tb(262, 282, 3.4, 'gold'); tb(282, 284, 3.9, 'dark', GRY, { cap: 1 }); B.tube('hull', 0, H, 209.5, 4.2, 5, WHT, { ax: 'z', r2: 4.2, n: 40 }); for (const z of [214, 220, 226, 240, 246, 252]) B.ring('steel', 0, H, z, 4.28, .13, GRY, { n: 48, m: 6 }); tb(203, 207, 4.9, 'dark', GRY, {}); B.ring('steel', 0, H, 203, 4.5, .42, GRY, { n: 48 }); B.ring('haz', 0, H, 203.3, 4.05, .2, YEL, { n: 48 });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; B.box('steel', sin(a) * 4.5, H + cos(a) * 4.5, 224, .5, .5, 14, GRY, { rz: -a }); if (i % 3 === 0) { B.tube('gold', sin(a) * 5.6, H + cos(a) * 5.6, 245, .9, 10, WHT, { ax: 'z', n: 16 }); B.ball('gold', sin(a) * 5.6, H + cos(a) * 5.6, 240, .9, WHT, { n: 16, m: 10 }); B.ball('gold', sin(a) * 5.6, H + cos(a) * 5.6, 250, .9, WHT, { n: 16, m: 10 }); } }
  /* the inside of the dock: a dark tube, a door at its end, two strips */
  B.tube('dark', 0, H, 208, 3.9, 9, GRY, { ax: 'z', n: 32, in: 1 }); B.tube('hull', 0, H, 212.4, 3.95, .3, [.5, .54, .6], { ax: 'z', n: 32, cap: 1 }); B.ring('haz', 0, H, 212.1, 2.6, .14, YEL, { n: 32 }); for (const z of [206, 208.5, 211]) B.ring('steel', 0, H, z, 3.85, .12, GRY, { n: 32, m: 6 }); for (const s of [-1, 1]) B.glow(s * 2.7, H + 2.6, 208, .1, .1, 6, 0x6fe4ff);
  /* modules at the sides */
  for (const s of [-1, 1]) { B.tube('hull', s * 9, H, 216, 3, 11, WHT, { ax: 'x', n: 32 }); B.ball('hull', s * 14.5, H, 216, 3, [.9, .92, .96], { sx: .6 }); B.ring('steel', s * 6, H, 216, 3.1, .2, GRY, { ry: PI / 2 }); B.ring('steel', s * 12, H, 216, 3.1, .2, GRY, { ry: PI / 2 }); B.tube('hull', 0, H + s * 8.6, 229, 2.6, 9, WHT, { n: 32 }); B.ball('dark', 0, H + s * 13, 229, 2.6, GRY, { sx: 1, sy: .7 }); for (let i = 0; i < 4; i++) B.box('dark', s * (8 + i * 1.4), H + 2.95, 216, .7, .2, .7, DRK); }
  /* the long beam and its wings of solar cells */
  B.truss('steel', V(-63, H + 7, 225), V(63, H + 7, 225), 2.2, 42, .17, GRY); B.truss('steel', V(0, H + 3, 225), V(0, H + 26, 225), 1.4, 12, .12, GRY); B.ball('hull', 0, H + 27, 225, 1.6, WHT); { const g = new THREE.SphereGeometry(5.4, 28, 10, 0, TAU, 0, .75); g.scale(1, .8, 1); B.put('hull', g, 0, H + 26.2, 222, [.95, .96, 1], { rx: PI / 2 + .25 }); B.bar('steel', V(0, H + 28, 221), V(0, H + 27, 214), .1, GRY, 8); }
  const bent = { '1_2_1': [.5, .2, .12], '-1_1_-1': [-.35, -.3, -.2], '-1_3_1': [.2, .5, .3] }; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (const u of [-1, 1]) { const x = s * (21 + i * 12.4), b = bent[`${s}_${i}_${u}`] || [0, 0, 0], o = { rx: .1 * u + b[0], ry: b[1], rz: b[2] }, y = H + 7 + u * (1.8 + 15); if (s === 1 && i === 3 && u === -1) continue; B.bar('steel', V(x, H + 7, 225), V(x, H + 7 + u * 3, 225), .3, GRY, 8); B.box('pv', x, y, 225, 11, 29, .1, [1, 1, 1], { ...o, uv: 0 }); for (const e of [-5.6, 0, 5.6]) { const g = new THREE.BoxGeometry(e ? .2 : .3, 29.4, .3); g.translate(e, 0, 0); B.put('steel', g, x, y, 225, GRY, o); } for (const e of [-14.6, 14.6]) { const g = new THREE.BoxGeometry(11.4, .26, .3); g.translate(0, e, 0); B.put('steel', g, x, y, 225, GRY, o); } }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.box('hull', s * (7 + i * .1), H - 12 - i * 5.2, 252, 9, 4.8, .2, [1.05, 1.05, 1.08], { rz: s * .06 }); B.truss('steel', V(0, H - 4, 252), V(0, H - 27, 252), 1.2, 10, .1, GRY);
  /* dead lamps and portholes */
  for (let z = 213; z < 256; z += 3.4) for (const a of [.9, 2.24, 4.04, 5.38]) B.put('dark', new THREE.CylinderGeometry(.42, .42, .12, 16).rotateX(PI / 2), sin(a) * 4.25, H + cos(a) * 4.25, z, [.1, .1, .12], { ry: a, rx: 0 }); B.end(out);
  /* the wheel where people lived */
  const R = builder(); R.ring('hull', 0, 0, 0, 25, 3.1, WHT, { n: 96, m: 18 }); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; R.ring('steel', sin(a) * 25, cos(a) * 25, 0, 3.16, .16, GRY, { rx: PI / 2, ry: 0, rz: 0, n: 24, m: 6, ...{ rz: -a } }); } for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; R.tube('steel', sin(a) * 13.5, cos(a) * 13.5, 0, 1.1, 17.5, GRY, { rz: -a, n: 16 }); R.bar('steel', V(sin(a) * 5, cos(a) * 5, 1.8), V(sin(a + .5) * 22.4, cos(a + .5) * 22.4, 0), .14, GRY, 6); R.bar('steel', V(sin(a) * 5, cos(a) * 5, 1.8), V(sin(a - .5) * 22.4, cos(a - .5) * 22.4, 0), .14, GRY, 6); } R.end(wheel); wheel.position.set(0, H, 247); out.add(wheel);
  /* windows that wake up when the station is free */
  const wl = new THREE.MeshBasicMaterial({ color: 0x0a0c10, fog: false }), W = []; for (let i = 0; i < 96; i++) { if (i % 4 === 3) continue; const a = i / 96 * TAU + .016, g = new THREE.BoxGeometry(.9, .7, .1); g.translate(0, 0, -3.1); g.rotateX(-.35); g.applyMatrix4(m0.makeTranslation(0, 25, 0)); g.rotateZ(-a); W.push(g); } const wm = new THREE.Mesh(mergeGeometries(W), wl); wheel.add(wm); live.m = wl;
  const ng = []; for (let z = 213; z < 256; z += 3.4) for (const a of [.9, 2.24, 4.04, 5.38]) { const g = new THREE.CylinderGeometry(.3, .3, .14, 16); g.rotateX(PI / 2); g.rotateY(a); g.translate(sin(a) * 4.27, H + cos(a) * 4.27, z); ng.push(g); } out.add(new THREE.Mesh(mergeGeometries(ng), wl));
  /* the door of the dock: two halves */
  for (const s of [-1, 1]) { const D = builder(), g = new THREE.Group(); D.tube('steel', 0, 0, 0, 4, .5, GRY, { ax: 'z', n: 24, cap: 1, a0: s > 0 ? 0 : PI, al: PI }); for (let i = -1; i < 2; i++) D.box('dark', s * 1.9, i * 2, -.3, 3, .3, .2, DRK); D.box('haz', s * .22, 0, -.32, .36, 7.6, .14, WHT); D.end(g); g.position.set(0, H, 204); out.add(g); dockDoor.push({ g, s }); }
}
export const openDock = (k) => { for (const q of dockDoor) { q.g.position.x = q.s * k * 3.9; q.g.visible = k < .99; } };
/* warm windows, and the wheel turns again */
export function wake(k) { live.value = k; live.m.color.setRGB(.04 + k * 2.6, .045 + k * 1.7, .06 + k * .9); }

/* ---------- mirrors, ray of the sun ---------- */
export class Mirror {
  constructor(x, y, z, r = 4.6) { const B = builder(), g = this.g = new THREE.Group(); this.p = V(x, y, z); this.r = r; B.put('dark', new THREE.CylinderGeometry(r * .96, r * .7, .5, 6).rotateX(PI / 2), 0, 0, -.32, GRY); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = a + TAU / 6, R = r * 1.03; B.bar('steel', V(sin(a) * R, cos(a) * R, 0), V(sin(b) * R, cos(b) * R, 0), .3, GRY); B.bar('steel', V(sin(a) * R, cos(a) * R, -.1), V(0, 0, -1.6), .16, GRY, 8); B.box('haz', sin(a) * R, cos(a) * R, 0, .5, .5, .5); } B.tube('gold', 0, 0, -1.7, .7, 1.2, WHT, { ax: 'z', cap: 1, n: 16 }); for (const s of [-1, 1]) B.box('pv', s * 2.1, 0, -2, 2.6, 1, .06, WHT, { uv: 0 }); B.end(g);
    this.face = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .06, 6).rotateX(PI / 2), new THREE.MeshStandardMaterial({ color: 0xffe9c8, roughness: .07, metalness: 1, envMapIntensity: 1.9, flatShading: true })); g.add(this.face); { const s = new THREE.Mesh(new THREE.RingGeometry(r * .99, r * 1.02, 6, 1, PI / 6), glowM(0x1c2a30, 1)); s.position.z = .1; this.seam = s; g.add(s); } g.position.copy(this.p); this.n = V(0, 0, -1); this.want = V(0, 0, -1); this.lit = 0; this.dest = null; this.aim = V(x, y, z - 30); }
  center(o) { return o.copy(this.p); }
  /* turns so that light from `src` goes to `to` */
  face2(src, to) { v0.copy(src).sub(this.p).normalize(); v1.copy(to).sub(this.p).normalize(); v0.add(v1); if (v0.lengthSq() > 1e-4) this.want.copy(v0.normalize()); }
  tick(dt, now) { this.n.lerp(this.want, now ? 1 : 1 - Math.exp(-dt * 5)).normalize(); this.g.quaternion.setFromUnitVectors(v0.set(0, 0, 1), this.n); this.g.position.copy(this.p); this.face.material.emissive.setRGB(1, .8, .5); this.face.material.emissiveIntensity = this.lit * .9; }
}
const rayG = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true); rayG.translate(0, .5, 0);
/* light that stays: sun rays, warning lines, the lines of the Halo */
export class Ray {
  constructor(soft = 1) { this.m = new THREE.Mesh(rayG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(3, 2.3, 1.3) }, k: { value: 1 }, l: { value: 1 }, h: { value: 1 }, uT: U.t }, vertexShader: 'varying vec3 n,e;varying float y;void main(){y=position.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: `varying vec3 n,e;varying float y;uniform vec3 c;uniform float k,l,h,uT;void main(){if(y>h)discard;float f=pow(abs(dot(normalize(n),normalize(e))),${soft ? '2.2' : '1.2'});float w=.86+.14*sin(y*l*.5-uT*5.)*sin(y*l*.17+uT*2.);gl_FragColor=vec4(c*f*k*w*smoothstep(h,h-.04/max(l*.02,.05),y)*.5,1.);}` })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 6; scene.add(this.m); noMirror.push(this.m); this.a = V(); this.b = V(); }
  set(a, b, w, k = 1, c) { const m = this.m, u = m.material.uniforms; this.a.copy(a); this.b.copy(b); const L = a.distanceTo(b); m.visible = k > .003 && L > .01; if (!m.visible) return; m.position.copy(a); m.quaternion.setFromUnitVectors(UP, v0.copy(b).sub(a).multiplyScalar(1 / L)); m.scale.set(w, L, w); u.k.value = k; u.l.value = L; u.h.value = 1; if (c) u.c.value.setRGB(...c); }
  off() { this.m.visible = false; }
}

/* ---------- wrecks that can be lifted ---------- */
const junkG = {}; export const JUNK = ['tank', 'sat', 'panel', 'strut'];
export function junk(k) { if (!junkG[k]) { const B = builder(), g = new THREE.Group(); if (k === 'tank') { B.tube('gold', 0, 0, 0, .8, 1.7, WHT, { n: 20 }); for (const s of [-1, 1]) B.ball('gold', 0, s * .85, 0, .8, WHT, { sy: .6 }); B.ring('steel', 0, .3, 0, .84, .07, GRY, { rx: PI / 2, n: 24 }); B.ring('steel', 0, -.3, 0, .84, .07, GRY, { rx: PI / 2, n: 24 }); B.tube('dark', 0, 1.5, 0, .2, .4, GRY, { cap: 1, n: 12 }); }
    if (k === 'sat') { B.box('gold', 0, 0, 0, 1.2, 1.5, 1.2, WHT); B.box('dark', 0, .9, 0, .9, .3, .9, DRK); for (const s of [-1, 1]) { B.bar('steel', V(s * .6, 0, 0), V(s * 1.1, 0, 0), .08, GRY, 8); B.box('pv', s * 2.2, 0, 0, 2.2, 1.1, .05, WHT, { uv: 0, rz: s * .08 }); } B.ball('hull', 0, 1.25, 0, .55, WHT, { t1: 1.2 }); }
    if (k === 'panel') { B.box('hull', 0, 0, 0, 2.6, 1.9, .16, WHT, { rz: .1 }); B.box('dark', .2, .2, .16, 1.5, .2, .2, DRK); B.box('haz', -.9, -.6, .1, .7, .3, .06); B.bar('steel', V(1.2, .6, 0), V(1.9, 1.1, .4), .08, GRY, 6); }
    if (k === 'strut') { B.truss('steel', V(-1.7, 0, 0), V(1.7, 0, 0), .7, 4, .1, GRY); B.box('dark', 1.7, 0, 0, .5, 1, 1, DRK); }
    if (k === 'cell') { B.tube('hull', 0, 0, 0, .62, 1.5, WHT, { n: 20, cap: 1 }); for (const s of [-1, 1]) B.tube('dark', 0, s * .85, 0, .7, .3, GRY, { n: 20, cap: 1 }); for (let i = 0; i < 4; i++) { const a = i * PI / 2; B.glow(sin(a) * .62, 0, cos(a) * .62, .18, 1.1, .1, 0x6fe4ff, { ry: a }); } B.ring('haz', 0, .5, 0, .66, .06, YEL, { rx: PI / 2, n: 24 }); }
    if (k === 'clamp') { B.box('dark', 0, 0, 0, 1.3, 1.8, 1.1, [.5, .5, .55]); B.box('haz', 0, .5, .56, 1.1, .3, .06); B.box('steel', 0, -1.1, .2, .7, .8, .5, GRY); B.glow(0, 0, .58, .7, .1, .05, 0xff5a30); } B.end(g); junkG[k] = g; } return junkG[k].clone(); }

/* ---------- inside the station: rings of panels around the way, windows where panels are missing ---------- */
/* radius of the free space at z; the robot and the lens stay within it */
const PROF = [[-9, 4.1], [30, 4.1], [33, 11.5], [63, 11.5], [66, 4.1], [92, 4.1], [95, 13.5], [124, 13.5]];
export function radius(z) { for (let i = 1; i < PROF.length; i++) if (z < PROF[i][0]) { const [a, r] = PROF[i - 1], [b, q] = PROF[i]; return lerp(r, q, clamp((z - a) / (b - a), 0, 1)); } return 13.5; }
export const innDoor = [], inA = {};
function buildInside() {
  const B = builder(), Y = HI, pn = (r, z, d, n, skip, c, k = 'hull') => { for (let i = 0; i < n; i++) { const a = (i + .5) / n * TAU, w = 2 * (r + .2) * Math.tan(PI / n); if (skip?.(i, a)) { /* a window: a frame and two bars */ B.box('dark', sin(a) * (r + .1), Y + cos(a) * (r + .1), z - d / 2 + .15, w, .5, .3, GRY, { rz: -a }); B.box('dark', sin(a) * (r + .1), Y + cos(a) * (r + .1), z + d / 2 - .15, w, .5, .3, GRY, { rz: -a }); continue; } const g = .86 + rnd(0, .2), q = [c[0] * g, c[1] * g, c[2] * g]; B.box(k, sin(a) * (r + .2), Y + cos(a) * (r + .2), z, w - .1, .4, d - .1, q, { rz: -a }); if (rnd() > .55) B.box('dark', sin(a) * (r - .05), Y + cos(a) * (r - .05), z + rnd(-.3, .3) * d, w * rnd(.25, .6), .24, d * rnd(.2, .5), GRY, { rz: -a }); } };
  const hoop = (r, z, n, w = .36, k = 'steel') => B.ring(k, 0, Y, z, r + .1, w * .55, GRY, { n, m: 6, rz: PI / 2 + PI / n }), C = [.72, .76, .84], C2 = [.62, .68, .8];
  for (let z = -7.5; z < 30; z += 3) { pn(4.3, z, 3, 8, (i) => z > 6 && floor(z / 3) % 3 === 1 && (i === 2 || i === 3 || i === 4), C); hoop(4.3, z + 1.5, 8); } for (let z = 67.5; z < 92; z += 3) { pn(4.3, z, 3, 8, (i) => floor(z / 3) % 3 === 0 && (i === 4 || i === 5), C2); hoop(4.3, z + 1.5, 8); }
  for (let z = 35.5; z < 62; z += 5) { pn(11.8, z, 5, 12, (i) => (i === 3 || i === 4 || i === 7 || i === 8) && z > 38 && z < 58, C); hoop(11.8, z + 2.5, 12, .6); } hoop(11.8, 33, 12, .8); for (let z = 97; z < 124; z += 4.5) { pn(13.8, z, 4.5, 14, (i) => i === 4 || i === 9, [.5, .54, .66]); hoop(13.8, z + 2.25, 14, .6); }
  /* end walls with a round hole */
  const wall = (z, r, hole, k = 'hull', c = C) => { const g = new THREE.RingGeometry(hole, r, 32, 2), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 6, p.getY(i) / 6); const h = g.clone(); h.rotateY(PI); B.put(k, g, 0, Y, z + .15, c); B.put(k, h, 0, Y, z - .15, c); B.ring('steel', 0, Y, z, hole, .34, GRY, { n: 40 }); B.ring('haz', 0, Y, z - .3, hole + .5, .12, YEL, { n: 40, m: 6 }); B.ring('haz', 0, Y, z + .3, hole + .5, .12, YEL, { n: 40, m: 6 }); };
  wall(31.5, 12.2, 3.9); wall(64.5, 12.2, 3.9); wall(93.5, 14.2, 3.9, 'hull', [.5, .54, .66]); wall(-8.8, 4.6, .05); wall(124, 14.2, .05, 'hull', [.42, .46, .58]);
  /* pipes, hand rails, lamps in the corridors */
  for (const [z0, z1] of [[-8, 31], [66, 93]]) for (const a of [.39, 2.75, 3.53, 5.9]) { B.bar('haz', V(sin(a) * 3.95, Y + cos(a) * 3.95, z0), V(sin(a) * 3.95, Y + cos(a) * 3.95, z1), .06, YEL, 8); B.bar('steel', V(sin(a + .2) * 4, Y + cos(a + .2) * 4, z0), V(sin(a + .2) * 4, Y + cos(a + .2) * 4, z1), .11, GRY, 8); }
  for (let z = -6; z < 31; z += 6) { B.glow(0, Y + 3.98, z, 1.1, .08, 2, 0xffe6c2); B.glow(0, Y - 3.98, z, .5, .06, 1.2, 0x49b8e6); } for (let z = 69; z < 92; z += 6) { B.glow(0, Y + 3.98, z, 1.1, .08, 2, 0xff6a48); } for (const z of [39, 49, 59]) for (const s of [-1, 1]) B.glow(s * 6.4, Y + 9.4, z, 2.6, .1, 1, 0xffe6c2, { rz: -s * .6 });
  /* hub: a broken table, boxes, seats on the walls */
  B.tube('steel', 0, Y - 8.4, 48, 3.2, .3, GRY, { cap: 1, n: 32 }); B.tube('dark', 0, Y - 10, 48, .8, 3, DRK, { n: 16 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; B.box('hull', sin(a) * 4.6, Y - 9.6, 48 + cos(a) * 4.6, 1.1, 1.4, 1.1, [.7, .5, .36], { ry: a }); } for (const [x, y, z, a] of [[9.6, 1, 36, 1.2], [-9.7, -1, 60, 1.4], [-9.2, 3.6, 36.5, .7], [9, -4, 60.5, .9]]) { B.box('dark', x, Y + y, z, 1.6, 3, 2.4, [.5, .54, .6], { rz: a }); }
  /* core: the cage of the heart of the station */
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, p = V(sin(a) * 4.6, Y + cos(a) * 4.6, 112); B.bar('steel', p, V(sin(a) * 13.4, Y + cos(a) * 13.4, 116), .34, GRY, 10); B.bar('steel', p, V(sin(a) * 13.4, Y + cos(a) * 13.4, 107), .2, GRY, 8); } B.ring('steel', 0, Y, 112, 4.6, .3, GRY, { n: 48 }); B.ring('haz', 0, Y, 111.6, 4.6, .12, YEL, { n: 48, m: 6 }); for (let i = 0; i < 14; i++) { const a = (i + .5) / 14 * TAU; B.glow(sin(a) * 13.5, Y + cos(a) * 13.5, 104, .24, .1, 5, i % 2 ? 0x49b8e6 : 0xff6a48, { rz: -a }); } B.end(inn);
  /* two doors that open like an eye */
  for (const z of [64.5, 93.5]) { const d = { z, k: 0, to: 0, L: [] }; for (let i = 0; i < 6; i++) { const D = builder(), g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(4.1, -2.4); s.lineTo(4.1, 2.4); D.put('steel', new THREE.ExtrudeGeometry(s, { depth: .24, bevelEnabled: false }), 0, 0, -.12, GRY); D.box('haz', 3, 0, -.16, .3, 2.6, .05); D.box('haz', 3, 0, .16, .3, 2.6, .05); D.end(g); const h = new THREE.Group(); h.rotation.z = i / 6 * TAU; h.position.set(0, Y, z); h.add(g); inn.add(h); d.L.push(g); } innDoor.push(d); }
  /* the heart */
  inA.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 2.4, 3.4), fog: false })); inA.core.position.set(0, Y, 112); inn.add(inA.core); inA.cage = []; for (let i = 0; i < 2; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * .6, .1, 8, 48), M.steel.clone()); t.material.vertexColors = false; t.position.copy(inA.core.position); inn.add(t); inA.cage.push(t); }
  for (const [x, y, z, c, i, r] of [[0, 3.2, 0, 0xffe0b8, 24, 15], [0, 3.2, 12, 0xffe0b8, 22, 15], [0, 3.2, 24, 0xffe0b8, 22, 15], [5, 7, 39, 0xffe0b8, 60, 24], [-5, 7, 49, 0xffe0b8, 60, 24], [5, 6, 58, 0xffe0b8, 50, 22], [0, 3.1, 70, 0xff7a50, 22, 14], [0, 3.1, 82, 0xff7a50, 22, 14], [0, 0, 110, 0x8fe2ff, 70, 30], [0, 9, 100, 0xffb890, 60, 24], [0, -9, 104, 0x6fc8ff, 50, 24]]) { const l = { x, y: Y + y, z, c, i, r, always: true, hi: .8 }; lamps.push(l); innL.push(l); }
  inn.visible = false; scene.add(inn);
  const L1 = []; for (let i = 0; i < 20; i++) { const a = rnd(0, 6.28), z = rnd(8, 29); L1.push([sin(a) * 4, Y + cos(a) * 4, z, -sin(a), -cos(a), rnd(-.5, .5), rnd(.5, 1.5)]); } growth('in0', L1, inn); const L2 = []; for (let i = 0; i < 46; i++) { const a = rnd(0, 6.28), z = rnd(35, 62); L2.push([sin(a) * 11.5, Y + cos(a) * 11.5, z, -sin(a), -cos(a), rnd(-.6, .6), rnd(1, 3.2)]); } for (let i = 0; i < 24; i++) { const a = rnd(0, 6.28), z = rnd(68, 92); L2.push([sin(a) * 4, Y + cos(a) * 4, z, -sin(a), -cos(a), rnd(-.5, .5), rnd(.5, 1.6)]); } growth('in1', L2, inn);
  const L3 = burr(0, Y, 112, 1.9, 40, 1.4, 3); for (let i = 0; i < 50; i++) { const a = rnd(0, 6.28), z = rnd(97, 123); L3.push([sin(a) * 13.4, Y + cos(a) * 13.4, z, -sin(a), -cos(a), rnd(-.6, .6), rnd(1.2, 4)]); } growth('core', L3, inn);
}
export const iris = (i, k) => { const d = innDoor[i]; d.k = k; for (const g of d.L) { g.position.x = k * 4.3; g.visible = k < .97; } };

/* ---------- Zach's room: the garage of the first chapter ---------- */
function room() {
  const g = new THREE.Mesh(kit.garage, mat({ glow: 2.4 })); g.receiveShadow = true; home.add(g); const d = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.2, .1), new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: .6, metalness: .5 })); d.position.set(0, 1.5, -.1); home.add(d); const c = document.createElement('canvas'); c.width = 512; c.height = 314; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(.67, .41), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5) })); m.position.set(2.5, 1.28, -9.262); home.add(m); home.visible = false; scene.add(home);
  screen = { m, text: '', draw(T) { x.fillStyle = '#04121c'; x.fillRect(0, 0, 512, 314); x.lineWidth = 2.5; for (let k = 0; k < 4; k++) { x.strokeStyle = k === 2 ? '#ff3c96' : '#38e0ff'; x.beginPath(); for (let i = 0; i <= 128; i++) { const u = i / 128 * 9 + T * 1.6 + k * 7, s = sin(u * 3) * sin(u * 7.3) * sin(u * .9), sp = max(0, sin(u * 1.7 + k)) ** 24 * 22; x[i ? 'lineTo' : 'moveTo'](20 + i * 3.7, 190 + k * 30 - s * 9 - sp); } x.stroke(); } x.fillStyle = '#9ff2ff'; x.font = '700 24px Segoe UI,sans-serif'; x.fillText('BODY: EARTH ORBIT', 20, 34); x.font = '800 84px Segoe UI,sans-serif'; x.fillStyle = '#eafcff'; x.fillText(screen.text || '408 km', 20, 134); t.needsUpdate = true; } }; screen.draw(0);
  for (const [X, Y, Z, C, i, r] of [[2.3, 1.45, -8.95, 0x58dcff, 2.6, 4], [0, 3, -5, 0xffc890, 9, 12]]) { const l = { x: X, y: Y, z: Z, c: C, i: 0, i0: i, r, always: true, pin: false }; lamps.push(l); homeL.push(l); }
}

export function buildWorld() {
  gfx.noMir = 1; gfx.rain = () => false; materials(); paintEarth(); makeSky(); scene.add(out); buildShip(); buildStation(); buildInside(); room();
  for (const [x, y, z, c, i, r] of [[0, H + 3.4, -24, 0xffdcae, 26, 11], [0, H, 199, 0xff5a3a, 30, 22]]) { const l = { x, y, z, c, i, r, always: true }; lamps.push(l); outL.push(l); }
  /* crystal on the station: both wings, the dock, the wheel and the rest */
  const pick = (n, f, L = []) => { for (let i = 0; i < n; i++) L.push(f(i)); return L; };
  growth('A', pick(30, () => { const x = rnd(37, 52), y = rnd(-4, 20); return [x, H + 9 + y, 224.4, rnd(-.5, .5), rnd(-.4, .6), -1, rnd(2, 6.5)]; }), out); growth('B', pick(30, () => { const x = rnd(-52, -36), y = rnd(-22, 6); return [x, H + 3 + y, 224.4, rnd(-.5, .5), rnd(-.5, .4), -1, rnd(2, 6.5)]; }), out);
  growth('dock', pick(44, (i) => { const a = i / 44 * TAU * 3, r = rnd(.5, 5.4); return [sin(a) * r, H + cos(a) * r, 203.4, sin(a) * r * .22, cos(a) * r * .22, -1, rnd(2, 5)]; }), out);
  growth('rest', pick(90, (i) => { if (i < 46) { const a = rnd(0, 6.28), z = rnd(210, 262); return [sin(a) * 4.2, H + cos(a) * 4.2, z, sin(a), cos(a), rnd(-.5, .5), rnd(1.5, 5)]; } if (i < 66) { const x = rnd(-60, 60); return [x, H + 7 + rnd(-1, 1), 224, rnd(-.6, .6), rnd(-.6, .6), -1, rnd(1.5, 4)]; } const a = rnd(0, 6.28); return [sin(a) * 25, H + cos(a) * 25, 244.4, sin(a) * rnd(-.5, 1), cos(a) * rnd(-.5, 1), -1, rnd(2, 6)]; }), out);
  openShip(0); openDock(0); wake(0); place(0); sunlight();
}
export async function loadSet() {}
