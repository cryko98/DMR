/* Mind over Mars — chapter two, the road: an endless Texas highway at night.
   The car stays near the origin and the world slides past. road.S is the distance driven, road.v the speed.
   Far things are bent sideways in the vertex shader (uBend), so the road has real curves while everything is still built straight. */
import * as THREE from 'three';
import { scene, camera, U, gfx, kit, merge, mat, tex, ground, lamps, noMirror, sky, hemi, moon } from './gfx.js';
import { wind } from './fx.js';
const { sin, cos, abs, min, max, floor, hypot, PI } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), damp = THREE.MathUtils.damp;
const m4 = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : s);
let sd = 11; const rnd = (a = 0, b = 1) => { sd = (sd * 16807) % 2147483647; return a + (sd / 2147483647) * (b - a); };

/* ---------- what the engine asks for ---------- */
export const ZONES = [0, 1, 2, 3].map((i) => ({ a: 1e6 + i, b: 1e6, gate: 1e6 }));
export const blocks = [], props = [], gates = [], door = { visible: false }, RAIN = .12, RIFT = 0, PACE = 0, BAKE = [0, 2.4, 16], SEAT = [2.45, 0, -8.15, PI - .18];
export class Prop { constructor() { throw new Error('the road has no props'); } }
export const solid = () => {}, around = () => 0, floorY = () => 0;
export const LOOK = { exposure: 1.06, eye: .5, grade: { contrast: 1.06, sat: 1.06, lift: [.008, .011, .022] }, mist: { d: .0075, f: .22, c: [.046, .052, .10] } };

/* ---------- the bend ---------- */
export const uBend = { value: 0 }, uS = { value: 0 }, uSu = { value: 0 }, uSm = { value: 0 }, uGap = { value: new THREE.Vector2(1e5, 1e5) }, uCar = { value: new THREE.Vector4(0, 2.3, 1, 0) }, uWall = { value: -1e4 }, uLC = { value: new THREE.Color(1, .70, .40) };
const SC = THREE.ShaderChunk; SC.common += '\n#ifdef BENDY\nuniform float uBend;\n#endif\n';
SC.project_vertex = SC.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', '#ifdef BENDY\n{ vec4 bw=modelMatrix*mvPosition; float bz=max(0.,abs(bw.z)-12.); bw.x+=uBend*bz*bz; mvPosition=viewMatrix*bw; }\n#else\nmvPosition = modelViewMatrix * mvPosition;\n#endif');
export function bend(m) { m.defines = { ...(m.defines || {}), BENDY: 1 }; const f = m.onBeforeCompile, k = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.uniforms.uBend = uBend; }; m.customProgramCacheKey = () => k + 'B'; return m; }
/* the same bend for things placed by hand: how far to the side a point at z is */
export const bendX = (z) => { const q = max(0, abs(z) - 12); return uBend.value * q * q; };

/* ---------- loading ---------- */
export async function loadSet() {
  const r = await fetch(new URL('./assets/ch2/set.bin', import.meta.url)); if (!r.ok) throw new Error('set ' + r.status); const b = await r.arrayBuffer(), h = new DataView(b).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, h))), base = 4 + h;
  for (const [k, d] of Object.entries(J)) {
    const s16 = new Int16Array(b, base + d.o, d.n * 10), s8 = new Int8Array(b, base + d.o, d.n * 20), u8 = new Uint8Array(b, base + d.o, d.n * 20), P = new Float32Array(d.n * 3), N = new Int8Array(d.n * 4), C = new Uint8Array(d.n * 4), M = new Uint8Array(d.n * 4), B = d.joints && new Uint8Array(d.n * 4);
    for (let i = 0; i < d.n; i++) for (let q = 0; q < 4; q++) { if (q < 3) { P[i * 3 + q] = s16[i * 10 + q] / 32767 * d.s; N[i * 4 + q] = s8[i * 20 + 8 + q]; } C[i * 4 + q] = u8[i * 20 + 12 + q]; M[i * 4 + q] = u8[i * 20 + 16 + q]; if (B && !q) B[i * 4] = s16[i * 10 + 3]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(M, 4, true));
    if (B) { const W = new Uint8Array(d.n * 4); for (let i = 0; i < d.n; i++) W[i * 4] = 255; g.setAttribute('skinIndex', new THREE.BufferAttribute(B, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); }
    const e = base + d.o + d.n * 20; g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.slice(e, e + d.i * 4)), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.joints = d.joints; kit[k] = g;
    let q = g; if (d.l) { q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(new THREE.BufferAttribute(new Uint32Array(b.slice(e + d.i * 4, e + d.i * 4 + d.l * 4)), 1)); q.boundingSphere = g.boundingSphere; q.boundingBox = g.boundingBox; } g.userData.lo = q;
  }
}

/* ---------- the ground ---------- */
const LINES = `
  float ux=vW.x>10.2?20.4-vW.x:vW.x,fx=max(fwidth(vW.x),.002); float dsh=step(fract(vW.z/12.),.3)*(1.-uSm*0.); float worn=.55+.45*smoothstep(.2,.6,vn(vec3(vW.xz*vec2(3.,.8),2.)));
  #define LS(d) (1.-smoothstep(.065,.065+fx*1.3,abs(d)))*min(1.,.13/fx+.25)
  float lw=(LS(ux)+LS(ux-3.7)+LS(ux+3.7))*dsh+LS(ux+7.45),ly=LS(ux-7.45); paint=clamp(lw+ly,0.,1.)*worn;
  diffuseColor.rgb*=.78+.5*vn(vec3(vW.x*1.1,7.,vW.z*.03)); diffuseColor.rgb*=1.-.25*smoothstep(.5,.0,abs(abs(mod(ux+7.4,3.7)-1.85)-.85));
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.62,.64,.66),vec3(.66,.42,.07),step(.5,ly)),paint*.85); float js=abs(fract(vW.z/15.)-.5); diffuseColor.rgb*=1.-.35*smoothstep(.4965,.4985,js);`;
function gnd(road) {
  const m = road ? ground({ map: tex('env/asphalt_02_c.webp', 1, true), normal: tex('env/asphalt_02_n.webp'), kind: 'hwy', color: 0x9a9fac, wet: .95 }) : ground({ map: tex('env/hangar_concrete_floor_c.webp', 1, true), normal: tex('env/concrete_layers_02_n.webp'), kind: 'dirt', color: 0x5a4a3a, wet: .28 });
  const f = m.onBeforeCompile; m.onBeforeCompile = (s) => {
    f(s); Object.assign(s.uniforms, { uS, uSu, uSm, uBend, uGap, uCar, uLC, uLive: road ? uLv : uLv, uWall });
    s.vertexShader = 'varying vec3 vQ;uniform float uS,uSu,uBend;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n{vec4 q0=modelMatrix*vec4(position,1.);vMapUv=vec2(q0.x,q0.z+uSu)/5.;vNormalMapUv=vMapUv;}')
      .replace('#include <project_vertex>', 'vec4 mvPosition=modelMatrix*vec4(transformed,1.);vQ=mvPosition.xyz;{float bz=max(0.,abs(vQ.z)-12.);mvPosition.x+=uBend*bz*bz;}vec4 wB=mvPosition;mvPosition=viewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;')
      .replace('vec4 w1=modelMatrix*vec4(transformed,1.);vW=w1.xyz;vR=uRM*w1;', 'vR=uRM*wB;vW=vec3(vQ.xy,vQ.z+uS);');
    s.fragmentShader = 'varying vec3 vQ;uniform float uSm,uWall;uniform vec2 uGap;uniform vec3 uLC;uniform vec4 uCar;float paint=0.;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `if(vQ.z>uGap.x&&vQ.z<uGap.y)discard; vec4 sT=mix(texture2D(map,vMapUv),texture2D(map,vec2(vMapUv.x,vMapUv.y*.05)),uSm*.8); diffuseColor*=sT;`)
      .replace('float fr=smoothstep(', (road ? LINES : 'diffuseColor.rgb*=.55+.9*vn(vec3(vW.xz*vec2(.35,.12),5.));diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.8,.5),smoothstep(.45,.7,vn(vec3(vW.xz*.16,8.))));') + '\nfloat fr=smoothstep(')
      .replace('#include <opaque_fragment>', `{
        float onL=smoothstep(3.,-3.,vW.z-uLive),dz=mod(vW.z+15.,30.)-15.,dA=vW.x-6.6,dB=vW.x-13.8; float pool=(exp(-dz*dz/46.-dA*dA/44.)+exp(-dz*dz/46.-dB*dB/44.))*onL; vec3 al=diffuseColor.rgb*(1.+paint*.6)+.012;
        outgoingLight+=al*uLC*pool*1.15;
        float cz=vQ.z-uCar.y; vec2 q=vec2(vQ.x-uCar.x-uCar.w*cz,cz); float sp=.9+max(q.y,0.)*.16; float e1=(q.x-.62)/sp,e2=(q.x+.62)/sp,e3=(q.y-13.)/9.; float be=(exp(-e1*e1)+exp(-e2*e2))*smoothstep(-.1,3.5,q.y)*exp(-max(q.y,0.)*.026)*(1.+1.2*exp(-e3*e3))*uCar.z;
        outgoingLight+=al*vec3(.82,.92,1.)*be*(.62+paint*1.1);
        float wr=exp(-max(0.,vQ.z-uWall)*.055); outgoingLight+=al*vec3(1.,.10,.05)*wr*1.6; outgoingLight+=vec3(1.,.10,.05)*wr*wr*.10*(.5+.5*vn(vec3(vW.xz*.5,uT)));
      }\n#include <opaque_fragment>`);
  }; m.normalScale.set(.8, .8); return m;
}
const uLv = { value: 0 };
let roadM, dirtM;
function plane(x0, x1, z0, z1, y, m) { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, Math.ceil((z1 - z0) / 7)); g.rotateX(-PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); const o = new THREE.Mesh(g, m); o.position.y = y; o.receiveShadow = true; o.frustumCulled = false; scene.add(o); noMirror.push(o); return o; }

/* ---------- pictures on boards and signs ---------- */
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const fit = (x, s, w, size, font = '900 {}px "Arial Black", Arial') => { do { x.font = font.replace('{}', size); size -= 4; } while (x.measureText(s).width > w); };
const AD = [
  ['#1c2a52', '#f4b13a', 'LAST GAS', 'before nowhere. 2 miles', (x) => { x.fillStyle = '#f4b13a'; for (let i = 0; i < 9; i++) { x.save(); x.translate(850, 190); x.rotate(i / 9 * 6.28); x.fillRect(-9, -150, 18, 70); x.restore(); } x.beginPath(); x.arc(850, 190, 66, 0, 7); x.fill(); }],
  ['#7a1f22', '#ffe9c4', 'BIG AL\'S BRISKET', 'Smoked 14 hours. Gone in 4 minutes.', (x) => { x.fillStyle = '#3a0c0e'; x.beginPath(); x.ellipse(880, 265, 105, 52, -.2, 0, 7); x.fill(); x.fillStyle = '#c0603a'; x.beginPath(); x.ellipse(880, 250, 100, 44, -.2, 0, 7); x.fill(); x.strokeStyle = '#ffe9c4'; x.lineWidth = 6; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(840 + i * 40, 180); x.bezierCurveTo(820 + i * 40, 150, 870 + i * 40, 130, 845 + i * 40, 95); x.stroke(); } }],
  ['#0d1420', '#9fe8ff', 'STARGAZER', 'Drive-in cinema. The sky is free.', (x) => { x.fillStyle = '#fff'; for (let i = 0; i < 90; i++) x.fillRect(rnd(0, 1024), rnd(0, 380), rnd(1, 4), rnd(1, 4)); x.fillStyle = '#ff5b3a'; x.beginPath(); x.arc(905, 110, 44, 0, 7); x.fill(); }],
  ['#e8e1d0', '#22252b', 'CALL YOUR MOTHER', 'She is still awake.', () => {}],
  ['#144a3c', '#fff3d8', 'DESERT ROSE MOTEL', 'Hot water. Cold air. Next exit.', (x) => { x.fillStyle = '#e2557a'; for (let i = 0; i < 6; i++) { x.save(); x.translate(915, 110); x.rotate(i); x.beginPath(); x.ellipse(0, -36, 22, 38, 0, 0, 7); x.fill(); x.restore(); } }],
  ['#2b2b30', '#ffd24a', 'THINK FAST', 'Texas Road Safety', (x) => { x.fillStyle = '#ffd24a'; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(740 + i * 70, 90); x.lineTo(790 + i * 70, 190); x.lineTo(740 + i * 70, 290); x.lineTo(765 + i * 70, 290); x.lineTo(815 + i * 70, 190); x.lineTo(765 + i * 70, 90); x.fill(); } }],
].map(([bg, fg, a, b, art]) => () => canvas(1024, 384, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(0, 0, w, h); art(x); x.fillStyle = fg; const wide = a === 'CALL YOUR MOTHER'; x.textAlign = 'left'; fit(x, a, wide ? 900 : 690, 128); x.fillText(a, 50, 190); fit(x, b, wide ? 900 : 680, 50, '600 {}px Arial'); x.fillText(b, 54, 270); x.fillStyle = 'rgba(30,20,10,.14)'; for (let i = 0; i < 60; i++) { const X = rnd(0, w); x.fillRect(X, rnd(0, h), rnd(1, 3), rnd(20, 160)); } }));
/* Interstate 37 runs south from San Antonio to the sea. How far we are: miles from the city; the films skip a good part of the way.
   The towns ahead come nearer, the exit numbers fall towards zero at the coast */
const TOWNS = [['Pleasanton', 33], ['Three Rivers', 72], ['Mathis', 107], ['Corpus Christi', 143]], MILE = [[0, 9], [4200, 30], [9000, 44], [15000, 66], [20000, 88], [40000, 120]];
const mile = (S) => { let i = 0; while (i < MILE.length - 2 && S > MILE[i + 1][0]) i++; const [a, b] = MILE[i], [c, d] = MILE[i + 1]; return b + (d - b) * clamp((S - a) / (c - a), 0, 1); };
export function signText(n) { const m = mile(n * 60), k = (n / 9 | 0) % 3, L = TOWNS.filter((t) => t[1] - m > 1.5); if (k === 1) return [['Exit ' + Math.round(143 - m), ''], ['Desert Rose Rd', '1/2 mile']]; if (k === 2) return [['Mile ' + Math.round(143 - m), ''], ['Keep moving', '']]; return [L[0], L.length > 1 ? L[L.length - 1] : ['Gulf Coast', 160]].map(([a, b]) => [a, String(Math.max(1, Math.round(b - m)))]); }
const signPic = (L) => canvas(768, 320, (x, w, h) => { x.fillStyle = '#0d4a34'; x.fillRect(0, 0, w, h); x.strokeStyle = '#dfe9e4'; x.lineWidth = 9; x.beginPath(); x.roundRect(14, 14, w - 28, h - 28, 26); x.stroke(); x.fillStyle = '#eef6f2'; L.forEach(([a, b], i) => { fit(x, a, b ? w - 130 - b.length * 36 : w - 110, 78, '600 {}px Arial'); x.textAlign = 'left'; x.fillText(a, 52, 130 + i * 110); x.font = '600 60px Arial'; x.textAlign = 'right'; x.fillText(b, w - 52, 130 + i * 110); }); });
/* a lit picture: brighter when its lamps are awake */
function picture(t, w, h, k = .55) { const m = bend(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: k, roughness: .6, metalness: 0 })); const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.frustumCulled = false; return o; }

/* ---------- the road ---------- */
const L = 60, N = 8, BACK = 1;
export const road = { S: 0, v: 0, bend: 0, want: 0, head: 0, g: new THREE.Group(), curves: true, feat: true, lightning: 1, slots: [], t: 0, pools: {}, night: null, show(on) { this.g.visible = on; }, near: 0 };
const shared = { m: null };
const put = (k, x, y, z, ry = 0, s = 1, rx = 0, rz = 0, c) => [k, m4(x, y, z, ry, s, rx, rz), c];
const PAINT = [[.55, .1, .12], [.16, .3, .55], [.7, .7, .72], [.12, .13, .15], [.6, .42, .16], [.2, .34, .26]];
function variant(i) {
  const l = []; for (let k = 0; k < 10; k++) { l.push(put('jersey', 10.2, 0, k * 6 + 3)); l.push(put('rail', -10.1, 0, k * 6 + 3, PI)); } l.push(put('mast', 10.2, 0, 0)); l.push(put('mast', 10.2, 0, 30));
  for (let k = 0; k < 3; k++) l.push(put(rnd() < .5 ? 'mesq1' : 'mesq2', -rnd(15, 42), 0, rnd(4, 56), rnd(0, 6), rnd(.9, 1.5))); l.push(put('mesq1', rnd(36, 60), 0, rnd(4, 56), rnd(0, 6), rnd(1, 1.5)));
  for (let k = 0; k < 3; k++) l.push(put('pear', -rnd(12.5, 22), 0, rnd(2, 58), rnd(0, 6), rnd(.8, 1.4))); l.push(put('pole2', -19, 0, 30));
  /* the other side of the road stands still: cars stopped where the Stillness caught them */
  const n = [2, 1, 2, 1][i]; for (let k = 0; k < n; k++) { const x = [12.9 + 2, 18.6, 22.4][rnd(0, 3) | 0], z = 8 + k * 28 + rnd(0, 14), up = rnd() < .4, hang = up ? 1.5 + rnd(0, .55) : 0, tilt = (a, m) => { const v = rnd(-a, a); return v + Math.sign(v || 1) * m; };
    const kind = ['sedan', 'pickup', 'muscle'][rnd(0, 3) | 0], ry = PI + rnd(-.25, .25) + (up ? rnd(-.5, .5) : 0), dx = sin(ry), dz = cos(ry); l.push(put(kind, x, hang, z, ry, 1, up ? tilt(.1, .12) : 0, up ? tilt(.14, .12) : 0, PAINT[rnd(0, 6) | 0]));
    /* a car off the ground is run through by crystal: a tall row along its whole length, whose points stand out above the roof, and two struts that carry it */
    if (up) { l.push(put('bigspikes', x, 0, z, ry + PI / 2, rnd(1.08, 1.2))); for (const s of [-1, 1]) l.push(put('spikes', x + dx * s * 1.55, 0, z + dz * s * 1.55, ry + rnd(-.3, .3), rnd(1.3, 1.5))); } else l.push(put('spikes', x + rnd(-1, 1), 0, z + rnd(-1, 1), rnd(0, 6), rnd(.8, 1.3)));
    if (rnd() < .5) l.push(put('crystal' + (1 + rnd(0, 3) | 0), x - 2.4, 0, z - 2, rnd(0, 6), rnd(.7, 1.1))); (road.held ||= []).push({ i, x, z, up }); }
  for (let k = 0; k < 2; k++) l.push(put(rnd() < .5 ? 'bigspikes' : 'spikes', rnd() < .7 ? -rnd(13, 34) : rnd(33, 50), 0, rnd(4, 56), rnd(0, 6), rnd(.7, 1.4)));
  return merge(l);
}
/* what stands at chunk n of the endless road */
function feature(n) { if (!road.feat) return null; if (road.low && (n % 9 === 4 || n % 9 === 7)) return null; const q = ((n * 7919) % 97 + 97) % 97; if (n % 9 === 4) return ['over', 0]; if (n % 9 === 7) return ['gantry', n]; if (n % 9 === 1) return ['station', 0]; if (n % 3 === 2) return ['board', q % AD.length]; return null; }
function addFeat(k, n, make) { road.pools[k] = Array.from({ length: n }, (_, i) => { const o = make(i); o.visible = false; road.g.add(o); o.traverse((q) => { q.frustumCulled = false; }); return o; }); }

export function buildWorld() {
  scene.add(road.g); roadM = gnd(true); dirtM = gnd(false);
  road.ground = [plane(-10.6, 31, -150, 420, 0, roadM), plane(-260, -10.6, -150, 420, -.05, dirtM), plane(31, 260, -150, 420, -.05, dirtM)]; for (const o of road.ground) road.g.add(o);
  for (const k of ['station']) { const a = kit[k].attributes.aC.array; for (let i = 0; i < a.length; i += 4) if (a[i] > 150 && a[i] < 205 && a[i + 1] < 75 && a[i + 2] > 80 && a[i + 2] < 125) { a[i] = 138; a[i + 1] = 48; a[i + 2] = 42; } }
  const fm = shared.m = bend(mat({ fixed: true, glow: 3 })), VA = [0, 1, 2, 3].map(variant);
  for (let i = 0; i < N; i++) { const o = new THREE.Mesh(VA[i % 4], fm); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; road.g.add(o); road.slots.push({ o, n: null, i }); } road.VA = VA;
  const one = (l) => { const o = new THREE.Mesh(merge(l), fm); o.castShadow = o.receiveShadow = true; return o; };
  addFeat('over', 1, () => one([put('overpass', -1.5, 0, 30)]));
  addFeat('gantry', 2, () => { const g = new THREE.Group(); g.add(one([put('gantry', -.9, 0, 30)])); const a = picture(null, 6.6, 2.75, .32), b = a.clone(); a.rotation.y = PI; a.position.set(3.2, 8.1, 29.5); b.position.set(-4.2, 8.1, 29.5); b.rotation.y = PI; g.add(a, b); g.userData.pic = a; return g; });
  addFeat('board', 3, () => { const g = new THREE.Group(); g.add(one([put('board', -21, 0, 30, PI + .2)])); const a = picture(null, 12.9, 4.5, .55); a.rotation.y = PI + .2; a.position.set(-21 - sin(.2) * .2, 11, 30 - .2); g.add(a); g.userData.pic = a; return g; });
  addFeat('station', 1, () => one([put('station', -27, 0, 30, PI / 2), put('sedan', -19, 0, 20, .4, 1, 0, 0, PAINT[1]), put('spikes', -18, 0, 17)]));
  road.ads = AD.map((f) => f()); road.signs = [0, 1].map(() => signPic([['Pleasanton', '24'], ['Corpus Christi', '134']])); for (const k of ['gantry', 'board']) for (const o of road.pools[k]) { const q = o.userData.pic.material; q.map = q.emissiveMap = k === 'gantry' ? road.signs[road.pools.gantry.indexOf(o)] : road.ads[0]; }
  far(); streaks(); lamps.push(...road.lamps = Array.from({ length: 5 }, () => ({ x: 7, y: 9.3, z: 0, c: 0xffb469, i: 62, r: 26 })));
  night(); tunnelSet(); fireSet(); roadTick(0);
}

/* ---------- the far country ---------- */
const farG = road.far = new THREE.Group();
function far() {
  road.g.add(farG); const plain = bend(mat({ glow: 3 }));
  road.turb = [[-120, 90], [-170, 260], [150, 200], [-210, 420], [190, 380]].map(([x, z]) => { const g = new THREE.Group(), a = new THREE.Mesh(kit.turbine, plain), b = new THREE.Mesh(kit.rotor, plain); b.position.set(0, 58.6, -2.2); b.rotation.order = 'YXZ'; g.add(a, b); g.rotation.y = PI + .25; g.userData = { x, z, b, w: rnd(.5, .9) }; g.traverse((o) => { o.frustumCulled = false; }); road.g.add(g); return g; });
  const wire = new THREE.BufferGeometry(), P = []; for (const [h, w] of [[19.6, 7.5], [24.6, 6.3], [29.6, 5]]) for (const s of [-1, 1]) for (let k = 0; k < 12; k++) for (const t of [k / 12, (k + 1) / 12]) P.push(s * w, h - sin(t * PI) * 5.5, t * 150); wire.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const wm = bend(new THREE.LineBasicMaterial({ color: 0x141826 }));
  road.pyl = Array.from({ length: 4 }, (_, i) => { const g = new THREE.Group(); g.add(new THREE.Mesh(kit.pylon, plain), new THREE.LineSegments(wire, wm)); g.userData.z = i * 150; g.traverse((o) => { o.frustumCulled = false; }); road.g.add(g); return g; });
  /* hills: two rings of silhouettes, the nearer one darker. They turn with the road */
  for (const [r, h0, h1, c, s] of [[560, 10, 42, 0x141a34, 3], [470, 2, 20, 0x0b0f20, 8]]) { const n = 180, p = [], ix = []; for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, h = h0 + (h1 - h0) * max(0, .5 + .28 * sin(a * s + r) + .17 * sin(a * s * 2.7 + 1) + .09 * sin(a * s * 7.3)) ** 1.6; p.push(sin(a) * r, -14, cos(a) * r, sin(a) * r, h, cos(a) * r); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, fog: false, side: THREE.DoubleSide })); o.frustumCulled = false; farG.add(o); }
  /* a town far ahead, other lights, red lamps on distant turbines */
  const q = [], col = [], sz = []; for (let i = 0; i < 260; i++) { const a = (i < 190 ? .16 + (rnd() - .5) * rnd() * .9 : rnd(-PI, PI)), r = 455, warm = rnd(); q.push(sin(a) * r, rnd(-1, i < 190 ? 9 * rnd() : 3), cos(a) * r); const k = rnd(.5, 1.6); col.push(k, k * (warm < .8 ? .66 : .92), k * (warm < .8 ? .32 : 1), 0); sz.push(rnd(1.4, 3)); } for (let i = 0; i < 26; i++) { const a = -1.1 + i * .09 + rnd(-.02, .02); q.push(sin(a) * 452, rnd(16, 30), cos(a) * 452); col.push(2.6, .16, .1, 1); sz.push(3.4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('c', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('s', new THREE.Float32BufferAttribute(sz, 1));
  const pt = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: U.t, px: U.px }, vertexShader: 'attribute vec4 c;attribute float s;uniform float uT;uniform vec2 px;varying vec3 k;void main(){k=c.rgb*(c.a>.5?smoothstep(.1,.5,sin(uT*2.4+position.x*.001)):.75+.25*sin(uT*3.+position.x));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=s*px.y/720.*1.6;}', fragmentShader: 'varying vec3 k;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(k*exp(-r*r*3.)*step(r,1.),1.);}' })); pt.frustumCulled = false; farG.add(pt);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(420, 120), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){float k=exp(-dot(u*vec2(1.6,2.2),u*vec2(1.6,2.2))*1.6)*(1.-smoothstep(.7,1.,abs(u.x)))*(1.-smoothstep(.7,1.,abs(u.y)));gl_FragColor=vec4(vec3(.16,.085,.05)*k,1.);}' })); gl.position.set(sin(.16) * 575, 6, cos(.16) * 575); gl.lookAt(0, 6, 0); farG.add(gl);
  /* lightning: a bolt, and the cloud around it lit from inside */
  const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, sd: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform float k,sd;float h(float n){return fract(sin(n*12.9898+sd)*43758.5453);}float n1(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f*f*(3.-2.*f));}
    void main(){float y=1.-u.y;float x=(u.x-.5)*2.;float p=(n1(y*5.)-.5)*.5*y+(n1(y*17.+9.)-.5)*.16+(n1(y*53.+4.)-.5)*.05;float d=abs(x-p);float b=.0032/(d+.0016)*smoothstep(0.,.04,y)*smoothstep(1.,.97,y);float q=(n1(y*7.+30.)-.5)*.8*(y-.35)+p+ (y-.35)*.5;b+=.0012/(abs(x-q)+.002)*step(.35,y)*smoothstep(.85,.5,y);float c=exp(-x*x*2.25-(y-.02)*(y-.02)*10.24)*(.5+.8*n1(x*6.+y*3.));float ed=smoothstep(1.,.7,abs(x));c*=smoothstep(0.,.22,y);gl_FragColor=vec4((vec3(.55,.66,1.)*b*.55+vec3(.22,.26,.5)*c*1.3)*k*ed,1.);}` });
  const bo = road.bolt = new THREE.Mesh(new THREE.PlaneGeometry(300, 190), bm); bo.position.set(-200, 84, 500); bo.visible = false; farG.add(bo); road.boltT = 3;
}
export function strike(x = null, k = 1) { const b = road.bolt, a = x ?? rnd(-1.1, 1.1); b.position.set(sin(a) * 540, 84, cos(a) * 540); b.lookAt(0, 84, 0); b.material.uniforms.sd.value = rnd(0, 90); b.visible = true; road.fl = { t: 0, k }; road.onBolt?.(k); }

/* ---------- air that rushes past: drops and dust drawn as lines as long as the speed ---------- */
function streaks() {
  const n = gfx.tier ? 520 : 240, P = new Float32Array(n * 6), K = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = rnd(0, 2 * PI), r = rnd(1.5, 15), x = cos(a) * r, y = abs(sin(a)) * r * .75 + .05, z = rnd(0, 70), s = rnd(.5, 1); P.set([x, y, z, x, y, z], i * 6); K.set([0, s, 1, s], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('k', new THREE.BufferAttribute(K, 2)); const m = road.stM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uS, v: { value: 0 }, a: { value: 1 }, o: { value: V() } }, vertexShader: 'attribute vec2 k;uniform float uS,v;uniform vec3 o;varying float f;void main(){vec3 p=position;p.z=mod(p.z-uS*1.12-o.z+12.,70.)-12.+o.z;p.x+=o.x;p.z+=k.x*v*.042*k.y;p.y+=k.x*.05*v*.03;float d=length(p-cameraPosition);f=(.25+.75*k.x)*k.y*smoothstep(1.2,4.,d)*smoothstep(60.,22.,d);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'varying float f;uniform float a;void main(){gl_FragColor=vec4(vec3(.20,.25,.36)*f*a,1.);}' });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; road.g.add(o); noMirror.push(o);
}

/* ---------- the light of each part: always night, never the same night ---------- */
const M3 = (...a) => new THREE.Color(...a);
/* fog, thickness, sky: times and glow over the horizon, hemisphere above and below, moon, street lamps, grade */
export const MOOD = {
  blue: { f: [.050, .078, .165], d: .0056, s: [.88, 1.02, 1.18], h: [.012, .040, .085], u: [.14, .26, .62], g: [.012, .010, .016], m: [.38, .54, 1], l: [1, .68, .36], t: [.97, 1.0, 1.04], sat: 1.08 },
  red: { f: [.110, .030, .034], d: .0072, s: [1.10, .62, .58], h: [.190, .034, .020], u: [.46, .17, .20], g: [.035, .008, .008], m: [1, .50, .42], l: [1, .56, .26], t: [1.05, .95, .90], sat: 1.08 },
  amber: { f: [.098, .070, .030], d: .0078, s: [1.0, .86, .56], h: [.170, .100, .026], u: [.42, .33, .17], g: [.03, .018, .006], m: [1, .80, .50], l: [1, .74, .36], t: [1.05, 1.0, .88], sat: 1.04 },
  storm: { f: [.022, .066, .072], d: .0068, s: [.50, .98, .96], h: [.008, .095, .088], u: [.10, .40, .42], g: [.006, .014, .014], m: [.44, .92, .90], l: [.80, 1, .84], t: [.93, 1.03, 1.0], sat: 1.04 },
  fire: { f: [.165, .058, .014], d: .0076, s: [1.15, .62, .36], h: [.420, .130, .020], u: [.62, .27, .09], g: [.05, .014, .002], m: [1, .58, .28], l: [1, .52, .18], t: [1.06, .97, .86], sat: 1.08 },
  tunnel: { f: [.050, .060, .066], d: .0060, s: [.55, .66, .72], h: [.02, .03, .04], u: [.34, .42, .48], g: [.02, .02, .024], m: [.70, .84, 1], l: [.86, .94, 1], t: [1, 1.01, 1.0], sat: .98 },
  dawn: { f: [.110, .068, .100], d: .0052, s: [1.05, .86, 1.10], h: [.300, .130, .090], u: [.42, .34, .58], g: [.03, .016, .02], m: [.86, .70, 1], l: [1, .70, .40], t: [1.03, .99, 1.0], sat: 1.08 },
  cold: { f: [.050, .058, .095], d: .0058, s: [.80, .86, 1.0], h: [.040, .020, .035], u: [.24, .30, .50], g: [.016, .012, .016], m: [.60, .70, 1], l: [1, .70, .40], t: [1, .99, 1.0], sat: 1.0 } };
const uMood = { value: new THREE.Vector3(1, 1, 1) }, uHz = { value: new THREE.Vector3() }, cm = JSON.parse(JSON.stringify(MOOD.blue)); let moodN = 'blue', moodK = 1, moodSnap = true;
{ const q = sky.material; q.uniforms.uMood = uMood; q.uniforms.uHz = uHz; q.fragmentShader = q.fragmentShader.replace('void main(){ vec3 d', 'uniform vec3 uMood,uHz;void main(){ vec3 d').replace('gl_FragColor=vec4(c,1.); }', 'c=c*uMood+uHz*(exp(-max(h,0.)*7.)+.22*exp(-max(h,0.)*2.)); gl_FragColor=vec4(c,1.); }'); q.needsUpdate = true; }
/* snap: at once (behind a cut); otherwise it drifts over in a few seconds */
export function mood(n, snap, k = .55) { moodN = n; moodK = k; if (snap) moodSnap = true; }
function moodTick(dt) {
  const T = MOOD[moodN], k = moodSnap ? 1 : 1 - Math.exp(-dt * moodK); moodSnap = false; for (const n in T) if (typeof T[n] === 'number') cm[n] += (T[n] - cm[n]) * k; else for (let i = 0; i < 3; i++) cm[n][i] += (T[n][i] - cm[n][i]) * k;
  if (road.room?.visible) { scene.fog.color.setRGB(.05, .06, .12); gfx.grade.tint = [1, 1, 1]; hemi.color.setRGB(.16, .24, .58); moon.color.setRGB(.4, .54, 1); return; }
  scene.fog.color.setRGB(...cm.f); scene.fog.density = cm.d; uMood.value.set(...cm.s); uHz.value.set(...cm.h); hemi.color.setRGB(...cm.u); hemi.groundColor.setRGB(...cm.g); moon.color.setRGB(...cm.m); uLC.value.setRGB(cm.l[0], cm.l[1], cm.l[2]); road.lampC = uLC.value.getHex(); gfx.grade.tint = cm.t.slice(); gfx.grade.sat = cm.sat; gfx.mist.c = [cm.f[0] * .8 + .01, cm.f[1] * .8 + .01, cm.f[2] * .7 + .01];
}

/* ---------- a tunnel: from a to b on the road (both on a multiple of 60) ---------- */
export const TUN = { a: 1e9, b: 1e9 }; const TN = 12, tun = {};
function tunnelSet() {
  const box = (l) => { const G = l.map(([x, y, z, w, h, d, rz = 0]) => { const g = new THREE.BoxGeometry(w, h, d, 1, 1, max(1, Math.round(d / 8))); g.rotateZ(rz); g.translate(x, y, z); return g; }), n = G.reduce((s, g) => s + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), ix = []; let o = 0; for (const g of G) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (const i of g.index.array) ix.push(i + o); o += g.attributes.position.count; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(ix); return g; };
  const wall = bend(new THREE.MeshStandardMaterial({ color: 0x5d6468, roughness: .62, metalness: 0 })), dark = bend(new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: .5, metalness: .4 })), lit = bend(new THREE.MeshBasicMaterial({ color: M3(2.1, 2.5, 2.8), fog: true })), red = bend(new THREE.MeshBasicMaterial({ color: M3(3.2, .28, .10), fog: true }));
  const f = wall.onBeforeCompile; wall.onBeforeCompile = (s, r) => { f.call(wall, s, r); s.uniforms.uS = uS; s.vertexShader = 'uniform float uS;varying vec3 vT;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvT=(modelMatrix*q).xyz;vT.z+=uS;}'); s.fragmentShader = 'varying vec3 vT;\n' + s.fragmentShader.replace('#include <color_fragment>', 'float pz=abs(fract(vT.z/3.)-.5),py=abs(fract(vT.y/1.6)-.5);float jn=smoothstep(.492,.498,pz)+smoothstep(.485,.496,py);diffuseColor.rgb*=1.-.45*min(1.,jn);diffuseColor.rgb*=mix(.55,1.,smoothstep(0.,3.4,vT.y));diffuseColor.rgb*=mix(vec3(1.),vec3(1.5,1.12,.5),step(1.35,vT.y)*step(vT.y,1.62));'); };
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; o.visible = false; road.g.add(o); return o; };
  tun.wall = inst(box([[11.3, 5.2, 15, 1, 10.6, 30], [-11.5, 5.2, 15, 1, 10.6, 30], [0, 11.0, 15, 24, .8, 30], [9.9, 9.7, 15, 3.4, .5, 30, -.72], [-10.1, 9.7, 15, 3.4, .5, 30, .72]]), wall, TN);
  tun.rib = inst(box([0, 10, 20].flatMap((z) => [[10.7, 5, z, .34, 10.2, .5], [-10.9, 5, z, .34, 10.2, .5], [0, 10.45, z, 21, .34, .5]]).concat([[10.55, 3.2, 15, .12, .16, 30], [10.55, 3.5, 15, .12, .1, 30], [-10.75, 3.2, 15, .12, .16, 30], [10.3, .45, 15, .8, .9, 30], [-10.5, .45, 15, .8, .9, 30]])), dark, TN);
  tun.lit = inst(box([2, 12, 22].flatMap((z) => [[3.7, 10.5, z + 3, .34, .1, 5.6], [-3.7, 10.5, z + 3, .34, .1, 5.6]])), lit, TN);
  tun.red = inst(box([0, 10, 20].flatMap((z) => [[10.34, 1.15, z + 5, .1, .1, 1.1], [-10.54, 1.15, z + 5, .1, .1, 1.1]])), red, TN);
  /* the mouth: a broad face of concrete with a frame of light */
  tun.end = inst(box([[17.3, 7, 0, 13, 15, 1.6], [-17.5, 7, 0, 13, 15, 1.6], [0, 13, 0, 24, 3.4, 1.6]]), wall, 2); tun.rim = inst(box([[10.7, 5.4, -.86, .22, 11, .14], [-10.9, 5.4, -.86, .22, 11, .14], [0, 10.9, -.86, 21.8, .22, .14]]), lit, 2);
}
export function tunnel(a, b) { TUN.a = a == null ? 1e9 : Math.round(a / 60) * 60; TUN.b = b == null ? 1e9 : Math.round(b / 60) * 60; tunnelTick(); }
/* the far mouth of the tunnel, m metres from here */
export function tunnelEnd(m) { if (TUN.a < 1e8) tunnel(TUN.a, max(TUN.a + 60, road.S + m)); }
const tM = new THREE.Matrix4();
function tunnelTick() {
  const S = road.S, on = TUN.a < S + 470 && TUN.b > S - 70, inT = S + 2 > TUN.a && S - 12 < TUN.b ? 1 : 0; road.roof = on ? clamp(min((S + 30 - TUN.a) / 30, (TUN.b - S + 10) / 30), 0, 1) : 0; road.inT = inT; for (const k in tun) tun[k].visible = on; if (!on) return;
  const i0 = max(TUN.a, floor((S - 60) / 30) * 30); let n = 0; for (let i = 0; i < TN; i++) { const z = i0 + i * 30; if (z >= TUN.b) break; tM.makeTranslation(0, 0, z - S); for (const k of ['wall', 'rib', 'lit', 'red']) tun[k].setMatrixAt(n, tM); n++; } for (const k of ['wall', 'rib', 'lit', 'red']) { tun[k].count = n; tun[k].instanceMatrix.needsUpdate = true; }
  for (const k of ['end', 'rim']) { tM.makeTranslation(0, 0, TUN.a - S); tun[k].setMatrixAt(0, tM); tM.makeTranslation(0, 0, min(TUN.b - S, 2000)); tun[k].setMatrixAt(1, tM); tun[k].instanceMatrix.needsUpdate = true; }
}

/* ---------- dry grass on fire on both sides of the road, from a to b ---------- */
export const FIRE = { a: 1e9, b: 1e9 }; let fireM = null;
function fireSet() {
  const n = gfx.tier ? 84 : 46, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); q.translate(0, .5, 0); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const A = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const s = i & 1 ? 1 : -1, far = rnd() < .4; A.set([s < 0 ? -rnd(12, far ? 34 : 17) : 11.6 + rnd(0, far ? 24 : 3), i / n * 240 + rnd(-2, 2), rnd(2.6, 6.2) * (far ? 1.3 : 1), rnd(0, 50)], i * 4); } g.setAttribute('k', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uS, uT: U.t, uBend, ab: { value: new THREE.Vector2(1e9, 1e9) } }, vertexShader: 'attribute vec4 k;uniform float uS,uBend;uniform vec2 ab;varying vec2 u;varying float s,on;void main(){u=uv;s=k.w;float z=mod(k.y-uS,240.)-24.;float R0=z+uS;on=smoothstep(ab.x,ab.x+60.,R0)*(1.-smoothstep(ab.y-60.,ab.y,R0))*smoothstep(214.,170.,z);vec3 c=vec3(k.x,-.05,z);float bz=max(0.,abs(z)-12.);c.x+=uBend*bz*bz;vec2 d=normalize(cameraPosition.xz-c.xz+vec2(.001));vec3 r=vec3(d.y,0.,-d.x);vec3 p=c+r*position.x*k.z*1.15*on+vec3(0.,1.,0.)*position.y*k.z*(.4+.6*on);if(on<.01)p=vec3(0.,-50.,0.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: `varying vec2 u;varying float s,on;uniform float uT;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){ vec2 p=vec2((u.x-.5)*2.,u.y); float t=uT*1.7+s; float a=n(vec2(p.x*2.2+s,p.y*2.6-t*1.5))*.6+n(vec2(p.x*5.+s,p.y*5.5-t*2.9))*.3+n(vec2(p.x*11.,p.y*11.-t*4.5))*.15; float w=abs(p.x+(n(vec2(s,p.y*2.-t))-.5)*.5*p.y); float tg=.30+.62*n(vec2(p.x*2.6+s*3.,t*.55))*(1.-.5*p.x*p.x)+.16*n(vec2(p.x*6.5-s,t*1.1)); float sw=n(vec2(p.x*3.+s,p.y*3.-t*1.4))-.5; float f=smoothstep(0.,.34,tg-p.y+sw*.42*(.3+p.y)+(a-.5)*.25)*smoothstep(1.,.55,abs(p.x)+.25*sw); f*=.45+.75*a; f*=smoothstep(0.,.05,p.y)*smoothstep(1.,.72,p.y)*smoothstep(1.,.8,abs(p.x)); vec3 c=mix(vec3(.9,.13,.015),vec3(2.1,.95,.26),f*f); gl_FragColor=vec4(c*f*on*.85,1.); }` });
  fireM = new THREE.Mesh(g, m); fireM.frustumCulled = false; fireM.visible = false; fireM.renderOrder = 3; road.g.add(fireM);
}
export function fire(a, b) { FIRE.a = a ?? 1e9; FIRE.b = b ?? 1e9; fireM.material.uniforms.ab.value.set(FIRE.a, FIRE.b); fireM.visible = a != null; }
/* how near the fire is to the car: 0..1 */
export const fireK = () => clamp(min((road.S - FIRE.a + 30) / 60, (FIRE.b - road.S) / 60), 0, 1);

/* ---------- the room in San Antonio: shown while he remembers ---------- */
export let screen = null; const roomG = new THREE.Group();
function night() {
  const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  screen = { mode: 'road', draw(T) { x.fillStyle = '#04070f'; x.fillRect(0, 0, 320, 180); const g = x.createLinearGradient(0, 40, 0, 100); g.addColorStop(0, '#0a1430'); g.addColorStop(1, '#274a7a'); x.fillStyle = g; x.fillRect(0, 0, 320, 84); const s = sin(T * .5) * 26; x.fillStyle = '#121820'; x.beginPath(); x.moveTo(150 + s, 84); x.lineTo(170 + s, 84); x.lineTo(330, 180); x.lineTo(-10, 180); x.fill(); x.fillStyle = '#9fe8ff'; for (let i = 0; i < 7; i++) { const k = ((i / 7 + T * .9) % 1) ** 2.2, y = 84 + k * 96, w = 1 + k * 9; x.fillRect(160 + s * (1 - k) - w / 2, y, w, 1 + k * 16); } x.fillStyle = '#5ff0ff'; x.beginPath(); x.arc(160 + sin(T) * 40, 128, 5, 0, 7); x.fill(); x.strokeStyle = '#5ff0ff'; x.lineWidth = 2; x.strokeRect(6, 6, 308, 168); t.needsUpdate = true; } };
  const shell = new THREE.Mesh(kit.garage, mat({ glow: 1.15 })); shell.receiveShadow = true; roomG.add(shell); const fl = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.6), new THREE.MeshStandardMaterial({ map: tex('env/garage_floor_c.webp', 2, true), normalMap: tex('env/garage_floor_n.webp', 2), color: 0x8d8884, roughness: .62 })); fl.rotation.x = -PI / 2; fl.position.set(0, .012, -4.9); fl.receiveShadow = true; roomG.add(fl);
  const gd = new THREE.Mesh(kit.garagedoor, mat({})); roomG.add(gd); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .84), new THREE.MeshBasicMaterial({ map: t, color: 0xd8e8ff })); s.position.set(2.75, 1.5, -10.0 + .5); roomG.add(s); const fr = new THREE.Mesh(new THREE.BoxGeometry(1.58, .92, .05), new THREE.MeshStandardMaterial({ color: 0x0a0b0e, roughness: .4 })); fr.position.copy(s.position); fr.position.z -= .035; roomG.add(fr); roomG.visible = false; scene.add(roomG); road.room = roomG; road.scr = s;
}
export function room(on) { roomG.visible = on; road.g.visible = !on; }

/* ---------- each frame ---------- */
/* no bridge and no sign beam over the road while he stands on a roof */
export function lowRoad(on) { road.low = on; if (on) for (const k of ['over', 'gantry']) for (const o of road.pools[k] || []) { o.visible = false; o.userData.n = null; } }
export function setRoad(S = 0) { road.S = S; for (const s of road.slots) s.n = null; for (const k in road.pools) for (const o of road.pools[k]) { o.visible = false; o.userData.n = null; } uGap.value.set(1e5, 1e5); }
let curveAt = 0;
export function roadTick(dt) {
  const R = road; R.t += dt; R.S += R.v * dt; const S = R.S; uS.value = S; uSu.value = S % 100; uSm.value = damp(uSm.value, clamp((R.v - 2) / 26, 0, 1), 4, dt || 1); const ns = .8 - .55 * uSm.value; roadM.normalScale.set(ns, ns); dirtM.normalScale.set(ns, ns);
  /* curves come and go softly; the sky and the hills turn the other way */
  if (R.curves) { if (S > curveAt || S < curveAt - 900) { curveAt = S + rnd(160, 380); R.want = abs(R.want) > .0002 ? 0 : (rnd() < .5 ? -1 : 1) * rnd(.0005, .00115); } } else R.want = 0;
  R.bend = damp(R.bend, R.want, .55, dt); uBend.value = R.bend; R.head += R.bend * 2 * R.v * dt * .32; R.head -= R.head * dt * .012; farG.rotation.y = R.head; sky.rotation.y = R.head; farG.position.set(camera.position.x, 0, camera.position.z);
  wind.z = -R.v * .8; uLv.value = S + U.live.value;
  const n0 = floor((S - BACK * L) / L); for (const s of R.slots) { const n = n0 + (((s.i - n0) % N) + N) % N; if (s.n !== n) { s.n = n; s.o.geometry = R.VA[((n * 5) % 4 + 4) % 4]; const f = feature(n); if (f) { const P = R.pools[f[0]], o = P.find((q) => q.userData.n == null || !q.visible) || P[0]; o.userData.n = n; o.visible = true; const pic = o.userData.pic; if (pic) { if (f[0] === 'board') pic.material.map = pic.material.emissiveMap = R.ads[f[1]]; else { const s = R.pools.gantry.indexOf(o), t = signPic(signText(n)); R.signs[s]?.dispose(); R.signs[s] = pic.material.map = pic.material.emissiveMap = t; } } } } const z = n * L - S; s.o.position.z = z; s.o.visible = n * L < (R.cut ?? 1e9) && z > -L - 10 - (R.back || 0) && !(z + L > uGap.value.x && z < uGap.value.y) && !(n * L > TUN.a - 1 && n * L + L < TUN.b + 1); }
  moodTick(dt); tunnelTick();
  for (const k in R.pools) for (const o of R.pools[k]) if (o.userData.n != null) { const z = o.userData.n * L - S; o.position.z = z; if (z < -L - 12 || z > N * L || R.cut || o.userData.n * L > TUN.a - 90 && o.userData.n * L < TUN.b + 30 || z + L > uGap.value.x && z < uGap.value.y) { o.visible = false; if (z < -L - 12 || z > N * L) o.userData.n = null; } else o.visible = true; }
  const wrap = (z, len) => ((z % len) + len) % len; for (const g of R.turb) { const q = g.userData; g.position.set(q.x, 0, wrap(q.z - S * .9, 560) - 100); q.b.rotation.z += q.w * dt; } for (const g of R.pyl) g.visible = !R.cut; for (const g of R.pyl) g.position.set(-62, 0, wrap(g.userData.z - S, 600) - 170);
  const l0 = Math.ceil((S - 18) / 30); R.lamps.forEach((l, i) => { const z = (l0 + i) * 30 - S; if (l.n !== l0 + i) { l.n = l0 + i; } l.z = z; const tn = S + z > TUN.a && S + z < TUN.b; l.x = (tn ? 0 : 6.9) + bendX(z); l.y = tn ? 8.6 : 9.3; l.c = tn ? 0xdcecff : R.lampC || 0xffb469; l.i = z > uGap.value.x && z < uGap.value.y || !R.g.visible || S + z > (R.cut ?? 1e9) ? 0 : 62; });
  const m = R.stM.uniforms; m.v.value = R.v; m.a.value = clamp((R.v - 6) / 26, 0, 1.25) * (R.air ?? 1) * (1 - .8 * (R.roof || 0)); m.o.value.set(camera.position.x * .9, 0, camera.position.z);
  if (R.lightning && (R.boltT -= dt) < 0) { R.boltT = rnd(4, 11) * (R.storm ?? 1); strike(); } if (R.fl) { const f = R.fl; f.t += dt; const k = f.t < .5 ? (f.t % .17 < .09 ? 1 : .35) * (1 - f.t * 1.6) : 0; R.bolt.material.uniforms.k.value = k * f.k * 1.5; R.flash = k * f.k; if (f.t > .5) { R.bolt.visible = false; R.fl = null; R.flash = 0; } }
}
