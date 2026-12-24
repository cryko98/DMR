/* Rolln Texas — the chair drives itself: keeps to its lane, follows traffic, waits at red lights and goes round whatever is in the way */
import { X, Z, NX, node, route, laneOff, clamp, lerp, wrap, near, halfOf, inForest, TRAIL, trailAt, OIL, RANCH, clear } from './plan.js';
import { me } from './chair.js';
import { cars, people, herd, lightFor } from './life.js';
import { dogs } from './street.js';
import { world } from './city.js';

export const pilot = { hurry: () => false, path: null, i: 0, log: null };
const idAt = (x, z) => { const i = X.indexOf(x), j = Z.indexOf(z); return i < 0 || j < 0 ? -1 : node(i, j); };
let to = null, r0 = 3.4, stops = [], think = 0, plan = [0, 0], stuck = 0, back = 0, backS = 0, queue = 0, tries = 0;
export function startPilot(x, z, r) { to = [x, z]; r0 = r; stuck = back = queue = tries = 0; think = 0; trace(); }
/* the road ahead as a string of points two metres apart, in the right-hand lane */
/* in the forest there are no lanes: follow the trail, then go between the trees */
function woods() {
  const a = inForest(me.x, me.z, 2), b = inForest(...to, 2), S = [me.x, me.z]; if (!a && !b) return [S, to, [], []]; const along = (from, dest) => { const p = trailAt(...from), q = trailAt(...dest), l = [[p.x, p.z]]; if (p.i < q.i) for (let i = p.i + 1; i <= q.i; i++) l.push(TRAIL[i]); else for (let i = p.i; i > q.i; i--) l.push(TRAIL[i]); l.push([q.x, q.z]); return l; }, gate = (p, o) => { const c = [TRAIL[0], TRAIL.at(-1)]; const f = (g) => Math.hypot(g[0] - p[0], g[1] - p[1]) + Math.hypot(g[0] - o[0], g[1] - o[1]); return f(c[0]) < f(c[1]) ? c[0] : c[1]; };
  if (a && b) return Math.hypot(to[0] - S[0], to[1] - S[1]) < 45 ? [null, null, [S, to], []] : [null, null, [S, ...along(S, to), to], []]; const g = gate(S, to); return b ? [S, g, [], [...along(g, to), to]] : [g, to, [S, ...along(S, g)], []];
}
/* on open land (oil field, ranch) there is no road to follow: straight there, round the pumps and barns */
const openLand = (x, z) => [OIL, ...RANCH].find((q) => x > q.x0 - 9 && x < q.x1 + 9 && z > q.z0 - 9 && z < q.z1 + 9);
const free = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ox = (b[1] - a[1]) / l * 1.3, oz = -(b[0] - a[0]) / l * 1.3; return [-1, 0, 1].every((k) => clear(a[0] + ox * k, .6, a[1] + oz * k, b[0] + ox * k, .6, b[1] + oz * k, 1) >= 1); };
function across(a, b) {
  if (free(a, b)) return [a, b]; const C = 3, x0 = Math.min(a[0], b[0]) - 24, z0 = Math.min(a[1], b[1]) - 24, w = Math.ceil((Math.abs(a[0] - b[0]) + 48) / C) + 1, h = Math.ceil((Math.abs(a[1] - b[1]) + 48) / C) + 1, bad = new Uint8Array(w * h), from = new Int32Array(w * h).fill(-1), at = (p) => clamp(Math.round((p[0] - x0) / C), 0, w - 1) + w * clamp(Math.round((p[1] - z0) / C), 0, h - 1), pt = (n) => [x0 + n % w * C, z0 + (n / w | 0) * C];
  for (let n = 0; n < w * h; n++) { const [x, z] = pt(n); near(x, z, 2, (q) => { if (!q.off && q.h > .25 && q.y < 1.4 && Math.hypot(x - clamp(x, q.x0, q.x1), z - clamp(z, q.z0, q.z1)) < 1.6) bad[n] = 1; }); } const A = at(a), B = at(b); bad[A] = bad[B] = 0; from[A] = A; let l = [A]; while (l.length && from[B] < 0) { const m = []; for (const n of l) { const i = n % w, j = n / w | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = n + u + v * w; if (i + u < 0 || i + u >= w || j + v < 0 || j + v >= h || bad[k] || from[k] >= 0) continue; from[k] = n; m.push(k); } } l = m; } if (from[B] < 0) return [a, b];
  const all = [b]; for (let n = from[B]; n !== A; n = from[n]) all.push(pt(n)); all.push(a); all.reverse(); /* pull the string tight */ const out = [a]; let i = 0; while (i < all.length - 1) { let k = all.length - 1; while (k > i + 1 && !free(all[i], all[k])) k--; out.push(all[k]); i = k; } return out;
}
function trace() {
  const la = openLand(me.x, me.z), lb = openLand(...to), [A, B, pre, post] = la && la === lb ? [null, null, across([me.x, me.z], to), []] : woods(), R = A ? route(A[0], A[1], B[0], B[1]) : [], pts = [], N = R.length - 1; stops = []; const off = (a, b) => { const dx = Math.sign(Math.round((b[0] - a[0]) * 10)), dz = Math.sign(Math.round((b[1] - a[1]) * 10)); if (!dx && !dz) return null; let o = 2.6; const na = idAt(...a), nb = idAt(...b); if (na >= 0 && nb >= 0) o = laneOff(na, nb, 0); else { const k = dx ? Z.indexOf(a[1]) : X.indexOf(a[0]); if (k >= 0) o = laneOff(dx ? node(0, k) : node(k, 0), dx ? node(1, k) : node(k, 1), 0); } return { dx, dz, ox: -dz * o, oz: dx * o }; };
  const seg = []; for (let i = 0; i < N - 1; i++) { const o = off(R[i], R[i + 1]); if (o) seg.push({ a: R[i], b: R[i + 1], ...o }); }
  /* a step back along the same road at the start or the end is not worth making */
  for (let i = seg.length - 1; i > 0; i--) if (seg[i].dx === -seg[i - 1].dx && seg[i].dz === -seg[i - 1].dz) { const m = seg[i - 1], o = off(m.a, seg[i].b); if (o) seg.splice(i - 1, 2, { a: m.a, b: seg[i].b, ...o }); else seg.splice(i - 1, 2); }
  seg.forEach((s, i) => { const p = seg[i - 1], n = seg[i + 1]; if (!i) pts.push([s.a[0] + s.ox, s.a[1] + s.oz]); else if (p.dx === s.dx && p.dz === s.dz) pts.push([s.a[0] + s.ox, s.a[1] + s.oz]); pts.push(n && (n.dx !== s.dx || n.dz !== s.dz) ? [s.b[0] + s.ox + n.ox, s.b[1] + s.oz + n.oz] : [s.b[0] + s.ox, s.b[1] + s.oz]); });
  if (la && pts.length && A) pts.unshift(...across([me.x, me.z], pts[0]).slice(0, -1)); if (A && !post.length) { if (lb && pts.length) pts.push(...across(pts.at(-1), to).slice(1)); else pts.push(to); } pts.unshift(...pre); pts.push(...post); const out = []; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 2)); for (let k = 0; k < n; k++) out.push([lerp(ax, bx, k / n), lerp(az, bz, k / n)]); } out.push([...to]);
  /* cut the corners a little rounder */ for (let q = 0; q < 2; q++) for (let i = 1; i < out.length - 1; i++) { out[i][0] = (out[i - 1][0] + out[i][0] * 2 + out[i + 1][0]) / 4; out[i][1] = (out[i - 1][1] + out[i][1] * 2 + out[i + 1][1]) / 4; }
  let b = 0, bd = 1e9; const lim = Math.min(out.length, 60); for (let i = 0; i < lim; i++) { const d = Math.hypot(out[i][0] - me.x, out[i][1] - me.z); if (d < bd) { bd = d; b = i; } } pilot.path = out; pilot.i = b;
  /* where to wait for a green light */ seg.forEach((s, i) => { const id = idAt(...s.b); if (id < 0 || !seg[i + 1]) return; const n = seg[i + 1], right = n.dx === -s.dz && n.dz === s.dx, h = s.dx ? halfOf(id, id + NX < 81 ? id + NX : id - NX) : halfOf(id, id % NX < 8 ? id + 1 : id - 1); if (!right) stops.push({ id, vert: s.dz !== 0, x: s.b[0] - s.dx * (h + 7.4) + s.ox, z: s.b[1] - s.dz * (h + 7.4) + s.oz, dx: s.dx, dz: s.dz }); });
}
const wide = (dt) => { const P = pilot.path; let b = pilot.i, bd = 1e9; for (let i = Math.max(0, pilot.i - 2), n = Math.min(P.length, pilot.i + 16); i < n; i++) { const d = Math.hypot(P[i][0] - me.x, P[i][1] - me.z); if (d < bd) { bd = d; b = i; } } pilot.i = b; return bd; };
const STEER = [-1, -.7, -.45, -.25, -.1, 0, .1, .25, .45, .7, 1], T = [.12, .28, .46, .66, .88, 1.12, 1.4, 1.7, 2.05];
export function pilotDrive(dt) {
  const D = Math.hypot(to[0] - me.x, to[1] - me.z); if (D < r0) return null; const v = me.v, off = wide(dt), P = pilot.path; if (off > 16) { trace(); }
  if (back > 0) { back -= dt; return [backS, v > .5 ? -1 : -.75]; }
  if ((think -= dt) > 0) return drive(plan); think = .07;
  /* how fast: slower for corners, for the end, for the car in front and for a red light */
  const S = me.stats; let want = Math.min(16, S.top); const left = (P.length - 1 - pilot.i) * 2; want = Math.min(want, 1.6 + Math.sqrt(Math.max(0, left - r0) * 5)); for (let k = 0; k < 14; k++) { const i = pilot.i + k, a = P[i], b = P[i + 3], c = P[i + 6]; if (!c) break; const t = Math.abs(wrap(Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]))); if (t > .25) want = Math.min(want, Math.sqrt(((8.6 - clamp(t, 0, 1.3) * 2.2) ** 2) + k * 2 * 9)); }
  const sh = Math.sin(me.h), ch = Math.cos(me.h); if (!pilot.hurry()) for (const s of stops) { const d = (s.x - me.x) * s.dx + (s.z - me.z) * s.dz, side = Math.abs((s.x - me.x) * s.dz - (s.z - me.z) * s.dx); if (d < -.5 || d > 34 || side > 6 || sh * s.dx + ch * s.dz < .5) continue; const l = lightFor(s.id, s.vert); if (l === 'r' || (l === 'y' && d > v * v / 14)) want = Math.min(want, d < .8 ? 0 : Math.sqrt(d * 9)); }
  const waiting = want < .5; let q = false; for (const c of cars) { if (c.mode !== 'lane' && c.mode !== 'cop') continue; const dx = c.x - me.x, dz = c.z - me.z, f = dx * sh + dz * ch, s = Math.abs(dx * ch - dz * sh); if (f < 0 || f > 26 || s > 1.7 || Math.cos(c.h - me.h) < .6 || c.stall > 0) continue; q = true; if (queue < 5) want = Math.min(want, Math.max(0, c.v + (f - c.hl - 3.2) * .9)); } queue = q && v < 1 ? queue + .07 : q ? queue : Math.max(0, queue - .05);
  /* everything near enough to matter */
  const ob = [], R = 9 + v * 2.2; const add = (x, z, r, vx = 0, vz = 0, w = 1) => { if (Math.abs(x - me.x) < R && Math.abs(z - me.z) < R) ob.push([x, z, r, vx, vz, w]); };
  for (const c of cars) { if (c.mode === 'fly' || Math.abs(c.x - me.x) > R + 6 || Math.abs(c.z - me.z) > R + 6) continue; const s = Math.sin(c.h), k = Math.cos(c.h), m = c.mode === 'park' ? 0 : c.v, n = Math.max(2, Math.ceil(c.hl / c.hw)); for (let i = 0; i < n; i++) { const u = (i / (n - 1) * 2 - 1) * (c.hl - c.hw * .8); add(c.x + s * u, c.z + k * u, c.hw * 1.08, s * m, k * m, 1.4); } }
  for (const p of people) if (p.on) { const w = p.clip === 'walk' || p.clip === 'jog' ? (p.sp || 1.4) : 0; add(p.x, p.z, p.fall > 0 ? .9 : .42, Math.sin(p.h) * w, Math.cos(p.h) * w, 1.3); } for (const d of dogs) add(d.x, d.z, .3); for (const c of herd) add(c.x, c.z, 1.1, Math.sin(c.h) * c.v, Math.cos(c.h) * c.v); for (const b of world.breaks) if (!b.gone) add(b.x, b.z, b.r * .8, 0, 0, .5);
  const bx = []; near(me.x, me.z, Math.min(R, 34), (b) => { if (!b.off && b.h > me.y + .25 && b.y < me.y + 1.4 && b.x1 > me.x - R && b.x0 < me.x + R && b.z1 > me.z - R && b.z0 < me.z + R) bx.push(b); });
  const look = 2.8 + Math.abs(v) * .42, A = P[Math.min(P.length - 1, pilot.i + Math.max(1, Math.round(look / 2)))], da = wrap(Math.atan2(A[0] - me.x, A[1] - me.z) - me.h); if (Math.abs(da) > .8) want = Math.min(want, 4.6); const sw = clamp(-da * (Math.abs(v) > 9 ? 2 : 2.6), -1, 1);
  let best = 1e9, pick = [sw, want], hitT = 9; for (const m of want < .4 ? [want] : [want, want * .55, Math.min(want, 2), 0]) for (const s of m < .4 ? [sw] : [sw, ...STEER]) {
    let x = me.x, z = me.z, h = me.h, w = Math.max(0, v), t0 = 0, cost = Math.abs(s - sw) * 1.5 + (want - m) * 2.1, hit = 0; for (const t of T) { const d = t - t0; t0 = t; w += clamp(m - w, -13 * d, S.acc * .8 * d); const e = lerp(me.steer, s, Math.min(1, t * 6)); h -= e * S.yaw * clamp(w / 4.5, .3, 1) * lerp(1, .5, clamp((w - 12) / 26, 0, 1)) * d; x += Math.sin(h) * w * d; z += Math.cos(h) * w * d;
      for (const o of ob) { const l = Math.hypot(o[0] + o[3] * t - x, o[1] + o[4] * t - z) - o[2] - .72; if (l < .14) hit = Math.max(hit, (2.5 - t) * 60 * o[5]); else if (l < .7) cost += (.7 - l) * 5 * o[5] * (w > 1 ? 1 : .1); } for (const b of bx) { const l = Math.hypot(x - clamp(x, b.x0, b.x1), z - clamp(z, b.z0, b.z1)) - .72; if (l < .1) hit = Math.max(hit, (2.5 - t) * 60); else if (l < .5) cost += (.5 - l) * 5; }
      if (hit) { if (w < .7) hit *= .05; break; } if (t === .66 || t === 1.4) { let e2 = 1e9; for (let i = pilot.i, n = Math.min(P.length, i + 22); i < n; i++) e2 = Math.min(e2, Math.hypot(P[i][0] - x, P[i][1] - z)); cost += Math.min(e2, 9) * (t < 1 ? 1.2 : 1.9); } }
    cost += hit; if (cost < best) { best = cost; pick = [s, m]; hitT = hit; } }
  plan = pick; pilot.log = [want, pick[1], pick[0], hitT];
  /* no way forward: back out and try again */ if (Math.abs(v) < .7 && !waiting && !(q && queue < 5)) { if ((stuck += .07) > 1.7) { stuck = 0; tries++; back = .9 + (tries % 3) * .5; backS = -Math.sign(sw || (tries % 2 ? 1 : -1)) * (tries % 2 ? 1 : .6); if (tries % 3 === 0) trace(); } } else if (Math.abs(v) > 3) { stuck = 0; if (v > 8) tries = 0; }
  return drive(plan);
}
const drive = ([s, w]) => [s, w < .3 && Math.abs(me.v) < .4 ? 0 : clamp((w - me.v) * .6, -1, 1)];
