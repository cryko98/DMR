/* Rolln Texas — the robot arm on the chair. Whatever other people do with their hands, Zach does with this:
   it picks things up, holds the glass, throws the darts, turns the valves. Zach's own hands stay on the armrests. */
import * as THREE from 'three';
import { GLTFLoader } from '../game/vendor/GLTFLoader.js';
import { kitGeo, kitMat } from './mat.js';
import { Prop, S as SF } from './build.js';
import { clamp } from './plan.js';
import * as snd from './audio.js';

const L1 = .34, L2 = .32, GRAB = .155, BASE = new THREE.Vector3(-.43, .8, -.2);
const REST = { p: [-.47, .86, .2], a: [.1, -.25, 1], g: .12 }, FAST = { p: [-.42, .98, .02], a: [.15, .1, 1], g: 0 };
export const arm = { root: new THREE.Group(), hand: null, busy: false, speed: 1, cargo: new THREE.Group(), n: 0 };
const V = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(...a)); let M = {}, fing = [], geos = [], queue = [], now = null, k = 0, roll = 0, yaw = 0, hum = 0, lastP = new THREE.Vector3(); const st = { p: V(REST.p), a: V(REST.a).normalize(), g: REST.g, r: 0 }, from = { p: new THREE.Vector3(), a: new THREE.Vector3(), g: 0, r: 0 };
export async function loadArm(rig) {
  const G = await new GLTFLoader().loadAsync(new URL('./assets/arm.glb', import.meta.url).href), by = {}; for (const o of G.scene.children) by[o.name] = o; const mk = (n) => { const g = kitGeo(by[n]); const c = g.attributes.color, q = g.attributes.aP; for (let i = 0; i < c.count; i++) if (q.getX(i) > .5) { c.setXYZ(i, .74, .75, .77); q.setX(i, 0); q.setY(i, .26); q.setZ(i, .1); } geos.push(g); return g; }, me = (g, p = arm.root) => { const m = new THREE.Mesh(g, kitMat); m.castShadow = true; m.frustumCulled = false; p.add(m); return m; };
  for (const n of ['base', 'turn', 'upper', 'fore', 'hand']) M[n] = me(mk('arm_' + n)); M.base.position.copy(BASE); M.turn.position.copy(BASE); arm.hand = M.hand; const f = mk('arm_finger'); for (let i = 0; i < 3; i++) { const h = new THREE.Group(); h.rotation.y = i * Math.PI * 2 / 3; const c = new THREE.Group(); c.position.set(0, .085, -.033); h.add(c); M.hand.add(h); me(f, c); fing.push(c); }
  /* the rack behind the seat, only there while something is on it */
  const p = new Prop(); p.box(.7, .018, .24, 0x1a1c22, 0, .515, -.47, { s: SF.metal }); for (const z of [-.36, -.58]) p.cyl(.009, .009, .72, 0xc8ccd8, 0, .56, z, { rz: Math.PI / 2, s: SF.metal, n: 8 }); for (const x of [-.35, .35]) { p.cyl(.009, .009, .22, 0xc8ccd8, x, .56, -.47, { rx: Math.PI / 2, s: SF.metal, n: 8 }); p.cyl(.01, .01, .28, 0x8a8f9c, x * .7, .43, -.42, { rx: .5, s: SF.metal, n: 8 }); } arm.cargo.add(p.mesh()); arm.cargo.visible = false; rig.add(arm.root, arm.cargo); arm.rig = rig;
}
export function armColor(c) { for (const g of geos) { const a = g.attributes.color, q = g.attributes.aP; for (let i = 0; i < a.count; i++) if (q.getW(i) === 6) a.setXYZ(i, c.r, c.g, c.b); a.needsUpdate = true; } }
/* world point -> the chair's own space */
export const local = (v) => arm.rig.worldToLocal(v.clone()), world = (a) => arm.rig.localToWorld(V(a));
/* keep the gripper pointing somewhere, frame by frame: only while arm.lock is on and no move is running */
export function aimArm(p, a, dt) { if (now) return; const e = 1 - Math.exp(-dt * 14); st.p.lerp(V(p), e); st.a.lerp(V(a).normalize(), e).normalize(); st.g += (.12 - st.g) * e; }
/* a list of moves: {p | w: where (chair space | world space), a: which way the gripper points, g: how open, r: twist, t: seconds, on: when there} */
export function act(steps, o = {}) { if (arm.busy && !o.force) return Promise.resolve(false); drop(); arm.busy = true; queue = steps.slice(); return new Promise((res) => { arm.done = res; next(); }); }
function drop() { queue = []; now = null; if (arm.done) { const d = arm.done; arm.done = null; d(false); } }
export function calm() { drop(); arm.busy = false; letGo(true); }
function next() { now = queue.shift() || null; k = 0; from.p.copy(st.p); from.a.copy(st.a); from.g = st.g; from.r = st.r; if (now) { const d = now.t || .6; if (d > .25 && (now.p || now.w)) { snd.tone('triangle', 150, 260, d * .6, .012); snd.tone('sawtooth', 420, 520, d * .5, .004); } } else { arm.busy = false; const d = arm.done; arm.done = null; d?.(true); } }
export function hold(o, keep) { if (keep) M.hand.attach(o); else { M.hand.add(o); o.position.set(0, GRAB, 0); o.rotation.set(0, 0, 0); } arm.held = o; }
export function letGo(away) { const o = arm.held; arm.held = null; if (o && away) o.removeFromParent(); return o; }
/* store a small thing on the rack */
export function stow(o) { arm.cargo.visible = true; const i = arm.n++; letGo(); o.removeFromParent(); o.scale.setScalar(1 / 1.3); o.position.set((i % 3 - 1) * .222, .525 + (i / 3 | 0) * .3, -.47); o.rotation.set(0, i, 0); arm.cargo.add(o); }
export function unload() { arm.n = 0; arm.cargo.visible = false; for (const o of arm.cargo.children.slice(1)) o.removeFromParent(); }
const rackAt = () => [((arm.n % 3) - 1) * .222, .72 + (arm.n / 3 | 0) * .3, -.46];
/* take something from the ground (world position of its middle) and put it on the rack */
export function fetch(obj, w, hw = .4) { return act([{ w: w.clone().setY(w.y + .35), a: [0, -1, .12], g: hw + .2, t: .5 }, { w, a: [0, -1, .05], g: hw + .1, t: .28 }, { g: hw, t: .14, on: () => { hold(obj, true); snd.tone('square', 900, 600, .05, .03); } }, { p: [-.52, 1.15, -.1], a: [0, -1, -.1], t: .42 }, { p: [-.3, 1.12, -.48], a: [.2, -1, 0], t: .34 }, { p: rackAt(), a: [.05, -1, 0], t: .32, on: () => { stow(obj); snd.play('land', .25, 1.6); } }, { p: [-.4, 1.1, -.4], a: [0, -.4, 1], g: .4, t: .26 }], { force: 1 }); }
export const wave = () => act([{ p: [-.5, 1.42, .1], a: [0, 1, .15], g: .5, t: .4 }, { p: [-.66, 1.38, .1], a: [-.45, 1, .1], g: .6, t: .2 }, { p: [-.38, 1.42, .1], a: [.4, 1, .1], g: .6, t: .24 }, { p: [-.66, 1.38, .1], a: [-.45, 1, .1], g: .5, t: .24 }]);
export const cheer = () => act([{ p: [-.45, 1.5, .05], a: [0, 1, .05], g: 0, t: .34 }, { p: [-.45, 1.34, .1], a: [0, 1, .2], g: 0, r: 1.5, t: .2 }, { p: [-.45, 1.52, .05], a: [0, 1, .05], g: 0, r: 3, t: .18 }, { p: [-.45, 1.34, .1], a: [0, 1, .2], g: .5, r: 4.5, t: .2 }, { p: [-.45, 1.52, .05], a: [0, 1, .05], g: .6, r: 6.283, t: .18 }, { t: .4 }]);
/* works on the chair: the garage */
export const wrench = (spark) => act([{ p: [-.55, .42, .1], a: [.8, -.4, -.3], g: .1, t: .4 }, ...[0, 1, 2, 3].map((i) => ({ p: [-.5, .38 + (i % 2) * .07, .02 + i * .03], a: [.9, -.3, -.2], g: .05, r: i % 2 ? 1.6 : 0, t: .16, on: () => spark(world([-.42, .36, .06])) })), { t: .15 }], { force: 1 });

const w0 = new THREE.Vector3(), d0 = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Zv = new THREE.Vector3(), E = new THREE.Vector3(), H = new THREE.Vector3(), mt = new THREE.Matrix4(), tp = new THREE.Vector3(), ta = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const set = (m, pos, dir, side) => { Y.copy(dir).normalize(); X.copy(side).addScaledVector(Y, -side.dot(Y)); if (X.lengthSq() < 1e-5) X.set(1, 0, 0); X.normalize(); Zv.crossVectors(X, Y); m.quaternion.setFromRotationMatrix(mt.makeBasis(X, Y, Zv)); m.position.copy(pos); };
export function tickArm(dt, t, v = 0) {
  if (!M.hand) return;
  if (now) { k += dt * arm.speed / (now.t || .6); const q = clamp(k, 0, 1), e = now.snap ? q * q : q * q * (3 - 2 * q); if (now.w) tp.copy(local(now.w)); else if (now.p) tp.copy(V(typeof now.p === 'function' ? now.p() : now.p)); else tp.copy(from.p); st.p.lerpVectors(from.p, tp, e); if (now.a) { ta.copy(V(now.a)).normalize(); st.a.lerpVectors(from.a, ta, e); if (st.a.lengthSq() < .02) st.a.set(-.3, .3, .3); st.a.normalize(); } if (now.g !== undefined) st.g = from.g + (now.g - from.g) * e; if (now.r !== undefined) st.r = from.r + (now.r - from.r) * e; if (k >= 1) { const f = now.on; if (now.r >= 6.28) st.r = 0; next(); f?.(); } }
  else if (!arm.lock) { const R = v > 12 ? FAST : REST, e = 1 - Math.exp(-dt * 3.4); st.p.lerp(tp.set(R.p[0], R.p[1] + Math.sin(t * 1.4) * .006 + Math.sin(t * 23) * .003 * Math.min(1, v / 14), R.p[2] + Math.sin(t * .7) * .008), e); st.a.lerp(ta.set(...R.a), e).normalize(); st.g += (R.g + Math.max(0, Math.sin(t * .9) - .92) * 3 - st.g) * e; st.r += (0 - st.r) * e; }
  /* keep the gripper out of Zach's lap while it travels */
  { const c = clamp((st.p.x + .4) / .2, 0, 1); if (c > 0 && st.p.y < 1.02 && st.p.z > -.3 && st.p.z < .32) st.p.y += (1.02 - st.p.y) * c; }
  H.copy(st.p).addScaledVector(st.a, -GRAB); d0.subVectors(H, BASE); let D = d0.length(); const mx = L1 + L2 - .004; if (D > mx) { d0.multiplyScalar(mx / D); D = mx; H.copy(BASE).add(d0); } const mn = .13; if (D < mn) { d0.multiplyScalar(mn / Math.max(D, .001)); D = mn; H.copy(BASE).add(d0); }
  const hr = Math.hypot(d0.x, d0.z); if (hr > .05) { const y = Math.atan2(d0.x, d0.z); yaw += Math.atan2(Math.sin(y - yaw), Math.cos(y - yaw)) * Math.min(1, dt * 14 * Math.min(1, hr * 5)); }
  const fx = Math.sin(yaw), fz = Math.cos(yaw), al = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)); w0.set(fz, 0, -fx); Y.copy(d0).normalize(); Zv.crossVectors(Y, w0).normalize(); if (Zv.y < 0) Zv.negate(); E.copy(BASE).addScaledVector(Y, Math.cos(al) * L1).addScaledVector(Zv, Math.sin(al) * L1); M.turn.rotation.y = yaw;
  set(M.upper, BASE, tp.subVectors(E, BASE), w0); set(M.fore, E, tp.subVectors(H, E), w0); tp.set(st.a.z + w0.x * .3, 0, -st.a.x + w0.z * .3); set(M.hand, H, st.a, tp.lengthSq() < .01 ? w0 : tp); if (st.r) M.hand.rotateY(st.r); for (const f of fing) f.rotation.x = .2 - st.g * 1.15;
}
