/* Rolln Texas — the film camera. When the chair drives itself and nobody clicks, the ride is shown like in a film.
   A shot is only used while the view to Zach is free, so the camera never stands in a wall */
import { camera } from './gfx.js';
import { me } from './chair.js';
import { clear, clamp, lerp, wrap, onRoad } from './plan.js';
import { pilot } from './pilot.js';

export const ride = { on: false, n: -1, t: 0 };
const R = { h: 0, x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, f: 50, px: 0, py: 0, pz: 0, side: 1, k: 0 };
const at = (f, s, y) => { const a = Math.sin(R.h), b = Math.cos(R.h); R.x = me.x + a * f - b * s; R.z = me.z + b * f + a * s; R.y = me.y + y; }, see = (f, s, y) => { const a = Math.sin(R.h), b = Math.cos(R.h); R.lx = me.x + a * f - b * s; R.lz = me.z + b * f + a * s; R.ly = me.y + y; };
const free = () => clear(me.x, me.y + 1.3, me.z, R.x, R.y, R.z, 1) >= 1;
/* s = seconds, w = where it stands and looks, k runs from 0 to 1 */
const SHOTS = [
  { s: 7, w(k) { at(lerp(-.9, 1.7, k), 4 * R.side, .95); see(.5, 0, 1.05); R.f = 44; } },
  { s: 7, w(k) { at(lerp(7.4, 5.2, k), 1.7 * R.side, lerp(.8, 1.25, k)); see(0, 0, 1.1); R.f = 38; } },
  { s: 9, fix: 1, in() { const P = pilot.path; if (!P) return false; const p = P[Math.min(P.length - 1, pilot.i + 15)], q = P[Math.min(P.length - 1, pilot.i + 17)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < .5 || Math.hypot(p[0] - me.x, p[1] - me.z) < 18) return false; const u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l; for (const o of [4.6, -4.2, 3]) { R.px = p[0] - v * o; R.pz = p[1] + u * o; R.py = 1.15; if (clear(me.x, 1.3, me.z, R.px, R.py, R.pz, 1) >= 1 && clear(R.px, 1, R.pz, R.px + u * 1.2, 1, R.pz + v * 1.2, 1) >= 1) return true; } return false; }, w() { R.x = R.px; R.y = R.py; R.z = R.pz; see(0, 0, 1.05); const d = Math.hypot(me.x - R.px, me.z - R.pz); R.f = clamp(64 - d * 1.35, 26, 62); }, end: () => { const dx = R.px - me.x, dz = R.pz - me.z; return dx * Math.sin(me.h) + dz * Math.cos(me.h) < -17; } },
  { s: 9, w(k) { at(lerp(-9, -13, k), lerp(2, 5, k) * R.side, lerp(4.2, 7.5, k)); see(7, 0, .6); R.f = 50; } },
  { s: 7, w(k) { at(-3.6, 1.15 * R.side, lerp(.55, .8, k)); see(7, 0, 1.25); R.f = 58; } },
  { s: 8, w(k) { const a = (k * 1.5 - .4) * R.side, D = 5.4; at(Math.cos(a) * D, Math.sin(a) * D, 1.9); see(0, 0, 1); R.f = 46; } },
];
function next() { for (let i = 0; i < SHOTS.length * 2; i++) { ride.n = (ride.n + 1) % SHOTS.length; R.side = i < SHOTS.length ? R.side : -R.side; const q = SHOTS[ride.n]; if (q.in && !q.in()) continue; q.w(0); if (!free() || (!q.fix && clear(me.x + Math.sin(me.h) * 7, 1.3, me.z + Math.cos(me.h) * 7, R.x + Math.sin(me.h) * 7, R.y, R.z + Math.cos(me.h) * 7, 1) < 1)) continue; R.k = 0; if (Math.random() < .5) R.side = -R.side; q.w(0); if (!free()) { R.side = -R.side; q.w(0); } R.cut = 1; return true; } return false; }
const V = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, f: 50 };
/* true when it has set the camera */
export function tickRide(dt) {
  if (!ride.on) { ride.on = true; R.h = me.h; if (!next()) { ride.on = false; return false; } } R.h += wrap(me.h - R.h) * (1 - Math.exp(-dt * 1.7)); const q = SHOTS[ride.n]; R.k += dt; q.w(clamp(R.k / q.s, 0, 1)); if (R.k > q.s || q.end?.() || !free()) { if (!next()) { ride.on = false; return false; } }
  const e = R.cut ? 1 : 1 - Math.exp(-dt * 9), l = R.cut ? 1 : 1 - Math.exp(-dt * 11); R.cut = 0; V.x += (R.x - V.x) * e; V.y += (Math.max(.35, R.y) - V.y) * e; V.z += (R.z - V.z) * e; V.lx += (R.lx - V.lx) * l; V.ly += (R.ly - V.ly) * l; V.lz += (R.lz - V.lz) * l; V.f += (R.f - V.f) * e;
  camera.up.set(0, 1, 0); camera.position.set(V.x, V.y, V.z); camera.lookAt(V.lx, V.ly, V.lz); if (Math.abs(camera.fov - V.f) > .05) { camera.fov = V.f; camera.updateProjectionMatrix(); } return true;
}
export const stopRide = () => { const was = ride.on; ride.on = false; return was; };
