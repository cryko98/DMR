/* Mind over Mars — the language of film: easings, camera moves, cuts, focus pulls, and a game camera that never goes through things.
   How to use it: promo/mind/CHAPTERS.md, section "Film language". Every function here is optional. */
import * as THREE from 'three';
import { gfx, U, camera } from './gfx.js';
const { sin, cos, max, min, abs, hypot, atan2, tan, PI } = Math, clamp = (v, a, b) => min(b, max(a, v)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v1 = V(), v2 = V(), v3 = V(), UP = V(0, 1, 0);
const get = (x) => typeof x === 'function' ? x() : x, rad = PI / 180;
/* how a move starts and stops. 'glide' never fully stops, so the next cut lands on a living picture (the default) */
export const EASE = { linear: (k) => k, inout: (k) => k * k * (3 - 2 * k), soft: (k) => k * k * k * (k * (k * 6 - 15) + 10), in: (k) => k * k, out: (k) => 1 - (1 - k) * (1 - k), glide: (k) => k * .45 + k * k * (3 - 2 * k) * .55, snap: (k) => 1 - (1 - k) ** 4 };

/* ---------- moves: each returns a path(k, o) that fills o.p (camera), o.l (look), and may set o.fov ---------- */
/* around something: radius r0 -> r1, height h0 -> h1 over the subject, angle a0 -> a1 in degrees (0 = on the +Z side of it, 90 = on the +X side) */
export const orbit = (who, { r = 4, r1 = r, h = 1.5, h1 = h, a = 0, a1 = a + 30, look = 0, look1 = look, side = 0 } = {}) => (k, o) => { const c = get(who), g = (a + (a1 - a) * k) * rad, R = r + (r1 - r) * k; o.p.set(c.x + sin(g) * R, c.y + h + (h1 - h) * k, c.z + cos(g) * R); o.l.set(c.x - cos(g) * side, c.y + look + (look1 - look) * k, c.z + sin(g) * side); };
/* a crane: from a to b on a curve that rises (or sinks) by `lift` on the way */
export const crane = (a, b, la, lb = la, lift = 1.5) => (k, o) => { o.p.copy(get(a)).lerp(v1.copy(get(b)), k); o.p.y += sin(k * PI) * lift; o.l.copy(get(la)).lerp(v1.copy(get(lb)), k); };
/* straight track; the same as a plain shot, for completeness */
export const dolly = (a, b, la, lb = la) => crane(a, b, la, lb, 0);
/* the camera moves with somebody: off and look are offsets; yaw (a number or function) turns both with them */
export const follow = (who, off, look = V(0, 1.4, 0), yaw = 0, off1 = off) => (k, o) => { const c = get(who), y = get(yaw); o.p.copy(off).lerp(off1, k).applyAxisAngle(UP, y).add(c); o.l.copy(look).applyAxisAngle(UP, y).add(c); };
/* dolly zoom: the subject keeps its size while the room behind it stretches */
export const vertigo = (who, dir, d0, d1, fov0) => { const n = dir.clone().normalize(), h = d0 * tan(fov0 * rad / 2); return (k, o) => { const d = d0 + (d1 - d0) * k; o.p.copy(get(who)).addScaledVector(n, d); o.l.copy(get(who)); o.fov = 2 * Math.atan(h / d) / rad; }; };
/* places the camera so that somebody fills the picture: returns [camera, look].
   at: middle of what should be seen, size: its height in metres, fill: part of the open picture it takes, yaw/pitch: where the camera stands (degrees, 0 = +Z side; pitch below 0 = from below), third: -1 subject left, 1 right, 0 middle */
export function frameOn(at, { size = 1.8, fill = .7, yaw = 0, pitch = 0, fov = 36, third = 0, head = .04 } = {}) {
  const d = size / (fill * .82) / (2 * tan(fov * rad / 2)), y = yaw * rad, p = pitch * rad, P = V(sin(y) * cos(p), sin(p), cos(y) * cos(p)).multiplyScalar(d).add(at), w = 2 * d * tan(fov * rad / 2), L = V().copy(at); L.x -= cos(y) * third * w * camera.aspect / 6; L.z += sin(y) * third * w * camera.aspect / 6; L.y += head * size; return [P, L];
}

/* ---------- the player's hand on the film: called by main.js ---------- */
const bars = document.querySelector('#bars'), o = { p: V(), l: V(), fov: 0 };
const dist = (x, cam) => { x = get(x); return x == null ? null : typeof x === 'number' ? x : cam.distanceTo(x); };
/* a new shot begins */
export function enter(q, first) {
  if (q.xf && !first) gfx.dissolve(q.xf); else if (q.dip) { gfx.black = 1; gfx.blackTo = 0; gfx.blackT = q.dip; } gfx.cut(q.xf ? 0 : 1);
  gfx.shot = q.look || null; gfx.key = q.key || null; gfx.blur = q.blur ?? 1; document.documentElement.style.setProperty('--bar', (q.bars ?? 9) + 'vh'); gfx.moment?.();
}
export function leave() { gfx.shot = null; gfx.key = null; gfx.blur = 0; gfx.blackTo = 0; gfx.blackT = .5; gfx.dof = 0; gfx.cut(1); camera.up.set(0, 1, 0); }
/* one picture of a shot */
export function roll(q, t, cam, camL) {
  const k = clamp(t / q.s, 0, 1), e = (EASE[q.ease] || q.ease || EASE.glide)(k); o.fov = q.fov + ((q.fov2 ?? q.fov) - q.fov) * e;
  if (q.path) { q.path(e, o); cam.copy(o.p); camL.copy(o.l); } else { cam.copy(get(q.a)).lerp(v1.copy(get(q.b)), e); camL.copy(get(q.la)).lerp(v2.copy(get(q.lb)), e); } camera.fov = o.fov;
  let f = cam.distanceTo(camL); if (q.rack) { const [a, b, t0 = q.s * .4, d = .9] = q.rack, A = dist(a, cam), B = dist(b, cam); f = A + (B - A) * EASE.inout(clamp((t - t0) / d, 0, 1)); } else if (q.focus) f = dist(q.focus, cam); gfx.focus = f; gfx.dof = q.dof ?? clamp((22 - f) / 8, 0, 1);
  if (q.out && t > q.s - q.out) gfx.black = clamp((t - q.s + q.out) / q.out, 0, 1);
}
/* a hand that holds the camera: slow breathing, and with more weight the small corrections of an operator */
export function hand(t, a, look, fov = 42) { const z = a * .011 * fov / 42; look.x += (sin(t * .83) + sin(t * 1.9 + 1) * .5 + sin(t * 4.3) * .12 * a) * z; look.y += (sin(t * 1.07 + 3) + sin(t * 2.3) * .4 + sin(t * 5.1 + 2) * .1 * a) * z * .8; return sin(t * .61 + 1) * .0016 * a; }

/* ---------- the game camera and solid things ---------- */
/* how far along a -> b the lens may go (0..1). Poles, crystals, cars, containers; a world may add `camHit(a, b)` for its own walls */
export function clear(a, b, W, skip, pad = .34) {
  let best = 1; const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y, L2 = dx * dx + dz * dz; if (L2 < .01) return 1;
  const hit = (x, z, r, top) => { r += pad; const fx = a.x - x, fz = a.z - z, B = fx * dx + fz * dz, C = fx * fx + fz * fz - r * r; if (C < 0) return; const D = B * B - L2 * C; if (D < 0) return; const t = (-B - Math.sqrt(D)) / L2; if (t < 0 || t > best) return; if (a.y + dy * t > top + .25) return; best = t; };
  for (const q of W.blocks || []) { if (q.off || q.gate?.open || q.melt && q.z < U.live.value - 3 || abs(q.z - a.z) > 12 || abs(q.x - a.x) > 12) continue; hit(q.x, q.z, q.r, q.h ?? (q.melt ? q.r * 5 : 9)); }
  for (const q of W.props || []) { if (q === skip || q.state !== 'rest' && q.state !== 'hang' || abs(q.p.z - a.z) > 12) continue; if (q.p.y > max(a.y, b.y)) continue; if (q.car) { const s = sin(q.o.rotation.y), c = cos(q.o.rotation.y); for (const k of [-1.45, 0, 1.45]) hit(q.p.x + s * k, q.p.z + c * k, .95, q.p.y + 1.5); } else hit(q.p.x, q.p.z, q.r * .9, q.p.y + 1.1); }
  const w = W.camHit?.(a, b); return w != null ? min(best, w) : best;
}

/* over the shoulder: everything the lens does while somebody plays. s: what main.js knows */
const fr = V(), pv = V(), lk = V(), st = { t: 1, lead: 0, pull: 0, push: 0, wide: 0, aim: 0, n: 0 };
export function playCam(dt, s, cs, cl, cam, camL) {
  const { me, boss, W, G, snap } = s, k = (r) => snap ? 1 : 1 - Math.exp(-dt * r), sn = sin(me.h), cn = cos(me.h); st.n += dt;
  /* room in the direction of travel, a wider view for a crowd, a step closer for the last blow */
  st.lead += (clamp((me.tv || 0) * .55, -1.1, 1.1) - st.lead) * k(3.2); st.pull += (clamp(me.walk / 5.2, 0, 1) * .3 - st.pull) * k(2); st.push += ((G.slowT > 0 ? 1 : 0) - st.push) * k(G.slowT > 0 ? 7 : 2.2); st.wide += (s.near * .22 - st.wide) * k(1.5);
  const L = boss && !boss.dead ? boss : G.fight ? me.lock : null; let a = 0; if (L && L.p) { a = atan2(L.p.x - me.p.x, L.p.z - me.p.z) - me.h; a = clamp(atan2(sin(a), cos(a)), -.5, .5) * .32; } st.aim += (a - st.aim) * k(2.4);
  const back = st.pull + st.wide - st.push * 1.1, br = sin(st.n * 1.1) * .018, b2 = sin(st.n * .73 + 1) * .022; cs.x -= sn * back; cs.z -= cn * back; cs.y += st.wide * .25 + br - st.push * .25;
  cl.x += cn * (st.lead + st.aim * 9 + b2); cl.z -= sn * (st.lead + st.aim * 9 + b2); cl.y += br * .6;
  if (snap) { fr.copy(cs); lk.copy(cl); st.t = 1; } else { fr.lerp(cs, k(10)); lk.lerp(cl, k(10)); }
  /* never through things: a wide feeler eases the lens in early, a narrow one is the law */
  pv.set(me.p.x - cn * .3, me.p.y + 1.75, me.p.z + sn * .3); const soft = clear(pv, fr, W, me.held, .75), hard = clear(pv, fr, W, me.held, .3); st.t += (min(soft, hard) - st.t) * k(soft < st.t ? 9 : 2.2); st.t = clamp(min(st.t, hard), .16, 1);
  cam.copy(pv).lerp(fr, st.t); cam.y += (1 - st.t) * .55; camL.copy(lk);
  /* looking up at something tall must not push the robot out of the bottom of the picture */
  const dh = Math.hypot(me.p.x - cam.x, me.p.z - cam.z), dl = Math.hypot(lk.x - cam.x, lk.z - cam.z), over = atan2(lk.y - cam.y, dl) - atan2(me.p.y + 1 - cam.y, dh) - .37; if (over > 0) camL.y = cam.y + dl * Math.tan(atan2(lk.y - cam.y, dl) - over * clamp((dh - 2) / 2, 0, 1));
  return -st.push * 7;
}
