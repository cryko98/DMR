/* Rolln Texas — controls. Neuralink mode needs a cursor and single clicks, nothing is ever held down.
   The cursor is cleaned with a One Euro filter: steady when it rests, quick when it moves. */
import { me } from './chair.js';
import { X, Z, XW, ZW, clamp, lerp, wrap, clear, onRoad, vRoad, hRoad } from './plan.js';
import { touch } from './gfx.js';

/* Many phones (Samsung for one) say they have a fine pointer too, so that answer is not trusted. The first real touch or mouse move settles it: see feel() */
export const isPhone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (/Macintosh/.test(navigator.userAgent || '') && navigator.maxTouchPoints > 1);
export let isTouch = touch || isPhone;
const KEY = 'gtr.ctl'; let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private window */ }
/* three clicks, the ones every Link has: left, middle, right. sw = what the switch beside each click goes through, fa = what it does right now */
export const FI = ['m0', 'm1', 'm2'], SW = [['use', 'next', 'stop'], ['next', 'wheel', 'talk', 'map'], ['pulse', 'hop', 'horn']], FA = SW.map((l) => l[0]), MAXSW = 4;
export const DO_IDS = ['use', 'boost', 'pulse', 'hop', 'wheel', 'next', 'out', 'talk', 'stop', 'horn', 'map', 'info', 'radio', 'cruise', 'tune', 'pause'];
/* anything unreadable, and every old five finger setup, becomes the normal three clicks */
const tidy = (c) => { const ok = Array.isArray(c.sw) && c.sw.length === 3 && c.sw.every((l) => Array.isArray(l) && l.length && l.length <= MAXSW && l.every((a, i) => DO_IDS.includes(a) && l.indexOf(a) === i)); c.fi = [...FI]; c.sw = (ok ? c.sw : SW).map((l) => [...l]); const fa = Array.isArray(c.fa) && c.fa.length === 3 ? c.fa : []; c.fa = c.sw.map((l, i) => (ok && l.includes(fa[i]) ? fa[i] : l[0])); return c; };
export const ctl = { mode: 'link', sens: 1, smooth: .5, dead: .12, assist: .6, dwell: false, dwellT: .8, cruise: false, invert: false, magnet: true, ride: true, signal: true, fa: [...FA], sw: SW, pref: 'link', ...saved }; tidy(ctl); ctl.mode = isTouch ? 'touch' : ctl.pref === 'touch' ? 'link' : ctl.pref;
export const FINGERS = ['Left click', 'Middle click', 'Right click'], bus = { save() {} }, fing = { i: -1, t: 0 };
export const fingerOf = (a) => ctl.fa.findIndex((q, i) => q === a && ctl.fi[i]);
export const CTL = ['sens', 'smooth', 'dead', 'assist', 'dwellT', 'dwell', 'cruise', 'invert', 'magnet', 'ride', 'signal', 'sw', 'fa'];
export const applyCtl = (o) => { for (const k of CTL) { const v = o[k], d = ctl[k]; if (Array.isArray(d)) ctl[k] = v; else if (typeof v === typeof d && (typeof v !== 'number' || Number.isFinite(v))) ctl[k] = v; } tidy(ctl); };
export const saveCtl = () => { bus.save(); try { localStorage.setItem(KEY, JSON.stringify(ctl)); } catch (e) { /* private window */ } };
/* the open help for Neuralink players: a little more time and a wider green zone. It is always written on the screen */
export const linkAssist = () => ctl.mode === 'link', EXTRA = 1.35;
export const out = { steer: 0, thr: 0, boost: false, hop: false, limit: 1 };
export const cur = { x: innerWidth / 2, y: innerHeight * .4, fx: innerWidth / 2, fy: innerHeight * .4, ui: null, clicks: 0, last: '', lastT: 0, inside: true, vx: 0, vy: 0, sx: 0, sy: 0 };
export const auto = { on: false, path: null, to: null, re: 0, wait: 0, tail: null, cars: [] };
export const act = { boostT: 0 };
const keys = new Set(), on = { use() {}, pulse() {}, hop() {}, horn() {}, map() {}, pause() {}, radio() {}, sens() {}, ground() {}, playing: () => false, any() {}, finger() {}, saw() {}, key: () => false, touch() {}, keysOn() {} }; export { on, keys };

class Euro { constructor() { this.x = null; this.d = 0; } go(v, dt, min, beta) { if (this.x === null) { this.x = v; return v; } const a = (c) => { const r = 6.283 * c * dt; return r / (r + 1); }; const d = (v - this.x) / dt; this.d += (d - this.d) * a(1); this.x += (v - this.x) * a(min + beta * Math.abs(this.d)); return this.x; } }
const ex = new Euro(), ey = new Euro();
export const setSens = (v) => { ctl.sens = Math.round(clamp(v, .3, 3) * 20) / 20; saveCtl(); on.sens(ctl.sens); };
export const boost = () => { if (act.boostT > 0) act.boostT = 0; else if (me.boost > .12) act.boostT = 9; };
let hop = false; export const jump = () => { hop = true; };
export function goTo(x, z, then = null, r = 3.4) { auto.then = then; auto.r = r; auto.to = [x, z]; auto.rest = auto.tail = null; auto.on = true; auto.start?.(x, z, r); }
/* stays behind something that moves. o = {x, z}, gap = metres to keep */
export function goAfter(o, gap = 9) { goTo(o.x, o.z, null, 1); auto.tail = { o, gap, x: o.x, z: o.z, v: 0 }; }
export const stopAuto = () => { if (auto.on) soft = .5; auto.on = false; auto.tail = null; };

/* how long nothing was clicked and the cursor only rested. A shaking or slowly drifting cursor still counts as resting */
export const idle = { t: 0, x: cur.x, y: cur.y, wake() { idle.t = 0; idle.x = cur.fx; idle.y = cur.fy; } };
const watch = (dt) => { if (Math.hypot(cur.fx - idle.x, cur.fy - idle.y) > 38) return idle.wake(); idle.t += dt; const k = Math.min(1, dt * .35); idle.x += (cur.fx - idle.x) * k; idle.y += (cur.fy - idle.y) * k; };

/* where the cursor steers from: the middle of the screen, a little below the horizon */
/* The steering circle is a joystick that can only go so far: when the cursor would leave it, the circle comes along.
   So turning back works from the first pixel, however far the cursor went before. It waits in the middle for the cursor, and after a second it goes to it. */
export const range = () => Math.min(innerWidth, innerHeight * 1.5) * .18 / ctl.sens; export const ring = { x: 0, y: 0, on: false, t: 0 }, TALL = .62;
export const centre = () => (ring.on ? [ring.x, ring.y] : [innerWidth / 2, innerHeight * .54]);
export const ringHome = () => { ring.on = false; ring.t = 0; };
const mid = (v, a, b) => (a > b ? (a + b) / 2 : clamp(v, a, b));
function reel(dt) {
  const R = range(), V = R * TALL, [cx, cy] = centre(); if (!ring.on) { if ((Math.abs(cur.fx - cx) > R || Math.abs(cur.fy - cy) > V) && (ring.t += dt) < 1) return; ring.on = true; ring.x = cx; ring.y = cy; }
  /* each direction by itself: a turn does not take the speed away. Never over the buttons at the bottom */
  ring.x = mid(clamp(ring.x, cur.fx - R, cur.fx + R), R, innerWidth - R); ring.y = mid(clamp(ring.y, cur.fy - V, cur.fy + V), innerHeight * .34, innerHeight * .62);
}
let soft = 0, uiT = 0, held = 0, back = 0;
function linkInput(dt) {
  /* it has just arrived: stay there until the cursor is moved on purpose */ if (auto.rest) { ringHome(); if (idle.t > 0 && !(act.boostT > 0)) return [0, me.v > .8 ? -.8 : 0]; auto.rest = null; soft = .4; }
  /* the cursor rests on a button or left the window: straight on, then softly to a stop */
  if (cur.ui || !cur.inside) { uiT += dt; if (uiT > .7) ringHome(); cur.sx = 0; cur.sy = uiT < .7 ? Math.max(0, cur.sy) : me.v > .6 ? -.42 : me.v < -.4 ? .5 : 0; return [0, cur.sy]; } uiT = 0; reel(dt);
  const [cx, cy] = centre(), R = range(), dx = (cur.fx - cx) / R, dy = (cy - cur.fy) / (R * TALL), dz = ctl.dead, l = Math.abs(dx); let s = l < dz ? 0 : Math.sign(dx) * Math.pow(clamp((l - dz) / (1 - dz), 0, 1), 1.45); if (ctl.invert) s = -s;
  let t = ctl.cruise ? (dy < -.75 ? clamp((dy + .75) * 2, -1, 0) : 1) : Math.abs(dy) < .14 ? 0 : clamp((Math.abs(dy) - .14) / .6, 0, 1) * Math.sign(dy);
  /* a hard turn asked for from a standstill needs a little push, or nothing would happen */ if (!t && l > .55 && Math.abs(me.v) < 2 && Math.abs(dy) < .14) t = .28;
  /* braking ends in a stop. Going backwards starts a moment later, or at once when the cursor is far down */ if (t < 0 && me.v > .6) held = .4; else if (held > 0) { held -= dt; if (t < 0 && dy > -.95) t = me.v > .1 ? -.3 : 0; }
  if (soft > 0) { soft -= dt; const k = 1 - clamp(soft / .5, 0, 1); s *= k; t *= k; } cur.sx = s; cur.sy = t; return [s, t];
}

/* ---------- steering help. The cursor always wins: the further out it is, the less of this is left ---------- */
const PI2 = Math.PI / 2, LANES = [[-2.5, 2.5], [-6.2, -2.4, 2.4, 6.2]];
/* the street that runs in this direction under the chair: g = which way the numbers grow when the nose turns left */
export function along(h) { const n = Math.round(h / PI2), v = n % 2 === 0, P = v ? X : Z, W = v ? XW : ZW, O = v ? Z : X, p = v ? me.x : me.z, o = v ? me.z : me.x; let i = -1; for (let k = 0; k < P.length; k++) if (Math.abs(p - P[k]) < W[k] + 1.2) i = k; if (i < 0 || o < O[0] - 14 || o > O[O.length - 1] + 14) return null; let j = 0; while (j < O.length - 2 && o > O[j + 1]) j++; const is = (q) => q >= 0 && q < O.length - 1 && (v ? vRoad(i, q) : hRoad(q, i)); if (!is(j) && !(o - O[j] < 14 && is(j - 1)) && !(O[j + 1] - o < 14 && is(j + 1))) return null; const q = n * PI2; return { q, v, lat: p - P[i], c: P[i], w: W[i], g: v ? Math.round(Math.cos(q)) : -Math.round(Math.sin(q)), to: (Math.abs(o - O[j]) < Math.abs(o - O[j + 1]) ? O[j] - o : O[j + 1] - o) * Math.sign(v ? Math.cos(q) : Math.sin(q)), i, j: Math.abs(o - O[j]) < Math.abs(o - O[j + 1]) ? j : j + 1 }; }
/* a corner: a small lean towards a side street near a crossing is enough, the chair takes the turn. Back to the middle or a full move stops the help */
const turn = { on: 0, q: 0, t: 0, h0: 0 };
function corner(s, a, h, v, dt) { const l = Math.abs(s), g = Math.sign(s); turn.t = l > .12 && g === turn.g ? turn.t + dt : 0; if (turn.g !== g || l < .12) turn.h0 = h; turn.g = g; if (turn.on && (l < .06 || g !== turn.on || l > .86 || v < 1)) turn.on = 0;
  if (!turn.on && a && turn.t > .12 && l < .86 && Math.abs(wrap(h - a.q)) < .5) { const q = a.q - g * PI2; const ok = a.v ? (Math.sin(q) > 0 ? hRoad(a.i, a.j) : hRoad(a.i - 1, a.j)) : Math.cos(q) > 0 ? vRoad(a.j, a.i) : vRoad(a.j, a.i - 1); if (ok) { if (a.to > -2 && a.to < 9 + v * .8) lane.cap = 10; if (a.to > -2 && a.to < (g > 0 ? 8.5 : 5) + a.w * .25) { turn.on = g; turn.q = q; } } }
  if (turn.on) { const e = Math.abs(wrap(h - turn.q)); if (e < .1) { turn.on = 0; turn.t = -9; lane.t = 0; } else { lane.cap = 10; return g * Math.max(l, clamp(e * 1.7, .25, 1) * Math.min(1, ctl.assist * 1.7)); } } return s; }
export const lane = { to: null, t: 0, cap: 99, key: '' };
/* the best lane to rest in: near, on the right side, nobody slow or oncoming in it */
function pickLane(a) { const L = LANES[a.w > 10 ? 1 : 0], sh = Math.sin(me.h), ch = Math.cos(me.h), sg = a.g; let b = 0, m = 1e9; for (const l of L) { const right = -l * sg > 0; let c = Math.abs(l - a.lat) + (right ? 0 : 5.5) + (l === lane.to ? -.7 : 0); for (const q of auto.cars) { const dx = q.x - me.x, dz = q.z - me.z, f = dx * sh + dz * ch; if (f < -3 || f > 12 + me.v * 2.2) continue; if (Math.abs((a.v ? q.x : q.z) - a.c - l) > 2.1) continue; const same = q.v * Math.cos(q.h - me.h); c += same < -2 ? 7 : same < me.v - 1.5 ? 4 * (1 - f / (16 + me.v * 2.2)) : 0; } if (c < m) { m = c; b = l; } } return b; }
function help(s, t, dt) {
  lane.cap = 99; const A = ctl.assist; if (A <= 0 || me.air) return [s, t]; const h = me.h, v = me.v, l = Math.abs(s), rest = 1 - clamp((l - .04) / .16, 0, 1);
  if (v < -.4) { /* backwards: with the cursor in the middle the nose turns to where the road is free */
    if (rest > 0) { let best = 0, bd = -1; for (const a of [0, .5, -.5, 1, -1, 1.5, -1.5]) { const d = clear(me.x, .8, me.z, me.x + Math.sin(h + a) * 16, .8, me.z + Math.cos(h + a) * 16, 1) * (onRoad(me.x + Math.sin(h + a) * 11, me.z + Math.cos(h + a) * 11) ? 1 : .55) - Math.abs(a) * .06; if (d > bd + .02) { bd = d; best = a; } } s += clamp(best * 1.3, -1, 1) * rest * A; }
    if (t < 0) { const r = clear(me.x, .8, me.z, me.x - Math.sin(h) * 5, .8, me.z - Math.cos(h) * 5, 1) * 5; if (r < 2.6) t *= clamp((r - .9) / 1.7, 0, 1); } return [clamp(s, -1, 1), t]; }
  const a = along(h), d = a ? wrap(h - a.q) : 0; let k = 0; s = corner(s, a, h, v, dt); const busy = turn.on !== 0;
  if (a && !busy && rest > 0 && Math.abs(d) < .62 && v > 1.5) { if ((lane.t -= dt) < 0 || lane.key !== a.q + '|' + a.w) { lane.t = .5; lane.key = a.q + '|' + a.w; lane.to = pickLane(a); } const e = lane.to - a.lat, aim = clamp(e * a.g / (5.5 + v * .9), -.24, .24); k += clamp((d - aim) * 2.4, -.8, .8) * rest * Math.min(1, A * 1.7); } else lane.t = 0;
  /* round the corner: when the nose is nearly in line with the next street the turn gets softer, so it does not swing too far */
  if (!busy && l > .2 && l < .86 && v > 2 && Math.abs(wrap(h - turn.h0)) > .5) { const n = s > 0 ? Math.floor(h / PI2 - .02) : Math.ceil(h / PI2 + .02), e = Math.abs(h - n * PI2); if (e < .6 && along(n * PI2)) s *= lerp(1, clamp(e / .55, .22, 1), Math.min(1, A * 1.5) * (1 - clamp((l - .7) / .16, 0, 1))); }
  /* softly away from walls */
  const L = 5 + Math.max(0, v) * .55, eye = (q) => clear(me.x, .9, me.z, me.x + Math.sin(h - q) * L, .9, me.z + Math.cos(h - q) * L, 1); const f = Math.min(eye(0), eye(.09), eye(-.09)); if (f < 1 && v > 2) { const r = eye(.5), q = eye(-.5); if (Math.abs(r - q) > .1) k += Math.sign(r - q) * (1 - f) * 1.4 * A * (1 - clamp((l - .5) / .4, 0, 1) * .7); }
  /* slower before a tight turn, a wall or a car that is in the way. A boost is a boost: it is left alone */
  if (!(act.boostT > 0)) { if (l > .35 && onRoad(me.x, me.z, 2)) lane.cap = Math.min(lane.cap, lerp(17, 10.5, clamp((l - .35) / .5, 0, 1))); if (f < 1) lane.cap = Math.min(lane.cap, 2.6 + Math.sqrt(Math.max(0, f * L - 1.6) * 15)); if (rest > .4) { const sh = Math.sin(h), ch = Math.cos(h); for (const c of auto.cars) { const dx = c.x - me.x, dz = c.z - me.z, w = dx * sh + dz * ch; if (w < 0 || w > 5 + v * 1.1 || Math.abs(dx * ch - dz * sh) > 1.55 || Math.cos(c.h - h) < .5) continue; lane.cap = Math.min(lane.cap, Math.max(1.5, c.v + (w - (c.hl || 2.3) - 2.2) * 1.3)); } } if (v > lane.cap) t = Math.min(t, -clamp((v - lane.cap) * .14, 0, .75) * Math.min(1, A * 1.7)); else if (lane.cap < 90) t = Math.min(t, clamp((lane.cap - v) * .5 + .12, 0, 1)); }
  return [clamp(s + k, -1, 1), t];
}
/* pilot.js does the driving */
function autopilot(dt) { const q = auto.drive?.(dt); if (q) return q; auto.on = false; auto.tail = null; auto.rest = 1; idle.wake(); idle.t = .01; on.any('arrived'); return [0, -.8]; }
export function readInput(dt) {
  dt = Math.max(dt, .001); const min = lerp(6, .7, ctl.smooth), ox = cur.fx, oy = cur.fy; cur.fx = ex.go(cur.x, dt, min, .012); cur.fy = ey.go(cur.y, dt, min, .012); cur.vx = (cur.fx - ox) / dt; cur.vy = (cur.fy - oy) / dt; watch(dt); if (cur.ui && (!cur.ui.isConnected || cur.ui.offsetParent === null && !cur.ui.getClientRects().length)) cur.ui = null;
  let s = 0, t = 0; const k = (...l) => l.some((q) => keys.has(q)), ks = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0), kt = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
  if (ks || kt) { s = ks; t = kt; if (auto.on) stopAuto(); idle.wake(); } else if (auto.on) { ringHome(); [s, t] = autopilot(dt); } else if (ctl.mode === 'link') { [s, t] = linkInput(dt); if (!auto.rest) [s, t] = help(s, t, dt); } else if (ctl.mode === 'touch') { s = stick.x; t = stick.y; if (s || t) idle.wake(); [s, t] = help(s, t, dt); }
  if (act.boostT > 0) { act.boostT -= dt; if (me.boost <= .03) act.boostT = 0; } out.steer = s; out.thr = act.boostT > 0 && t >= 0 && !auto.on ? 1 : t; out.boost = (act.boostT > 0 && !(auto.on && t < .2)) || k('ShiftLeft', 'ShiftRight'); out.hop = hop; hop = false; return out;
}

/* ---------- clicks ---------- */
const UI = 'button,a,input,select,label,.panel,.card,#tune,#wheel,.uiZ';
const isUi = (e) => e.target?.closest?.(UI);
const note = (n) => { cur.clicks++; cur.last = n; cur.lastT = 1; };
let quiet = 0, lastTouch = -1e9; const last = {};
/* something new came up by itself: the click that was meant for the street is not taken as an answer */
export const calm = (ms = 450) => { quiet = Math.max(quiet, performance.now() + ms); };
/* a click that lands just beside a button still counts */
export function nearButton(x, y, max = 30) { let b = null, m = max; for (const q of document.querySelectorAll('button:not(:disabled),a[href],#mapC')) { const r = q.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue; const nx = clamp(x, r.left + 1, r.right - 1), ny = clamp(y, r.top + 1, r.bottom - 1), d = Math.hypot(x - nx, y - ny); if (d >= m) continue; const t = document.elementFromPoint(nx, ny); if (!t || !(t === q || q.contains(t))) continue; m = d; b = q; } return b; }
const reachPx = () => (ctl.magnet ? (on.playing() ? 14 : 34) : 1);
const press = (b) => { b.focus?.({ preventScroll: true }); if (b.id === 'mapC') on.mapTap?.({ clientX: cur.x, clientY: cur.y }); else b.click(); };
/* any click presses what the cursor points at (menus) */
export const pressAt = () => { const b = nearButton(cur.x, cur.y, reachPx()); if (b) press(b); return !!b; };
function linkClick(code, e) {
  const n = performance.now(), i = ctl.fi.indexOf(code); if (i < 0) return false; if (n - (last[code] ?? -1e9) < 240) return true; /* a click that twitched twice */ last[code] = n; idle.wake(); on.saw(i);
  if (!i && e.target?.matches?.('input')) return false;
  /* all three clicks press what the cursor points at. Only the row in the street is different: there middle and right keep their own work, unless they point at a switch */
  const b = nearButton(cur.x, cur.y, reachPx()); if (b && (!i || !b.classList.contains('fg'))) { if (n < quiet) return true; note('CLICK'); fing.i = i; fing.t = 1; press(b); return true; }
  if (n < quiet) return true; fing.i = i; fing.t = 1; note(FINGERS[i].toUpperCase()); on.finger(i, ctl.fa[i], code, e); return true;
}
/* thumb stick for phones: appears where the left thumb lands */
export const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
/* the first real touch switches to the phone controls, a real mouse switches back */
function feel(e) { const t = e.pointerType === 'touch'; if (t) lastTouch = performance.now(); if (t === isTouch || (!t && (e.pointerType !== 'mouse' || performance.now() - lastTouch < 1500 || (e.type === 'pointermove' && !e.movementX && !e.movementY)))) return; isTouch = t; on.touch(t); }
export function bindInput(canvas) {
  const fromTouch = () => performance.now() - lastTouch < 900; let eat = -1e9; addEventListener('pointerdown', feel, true); addEventListener('pointermove', feel, true);
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') { if (e.pointerId !== stick.id) return; const R = 54; let x = (e.clientX - stick.ox) / R, y = (stick.oy - e.clientY) / R; const l = Math.hypot(x, y); if (l > 1) { /* the stick follows a thumb that wandered off */ stick.ox += (x - x / l) * R; stick.oy -= (y - y / l) * R; x /= l; y /= l; } stick.x = Math.sign(x) * Math.pow(Math.abs(x), 1.35); stick.y = Math.abs(y) < .15 ? (Math.abs(x) > .4 ? .5 : 0) : y; on.stick?.(); return; }
    if (fromTouch()) return; cur.x = e.clientX; cur.y = e.clientY; cur.inside = true; cur.ui = isUi(e) || null;
  });
  document.addEventListener('mouseleave', () => { cur.inside = false; }); document.addEventListener('mouseenter', () => { cur.inside = true; });
  /* mousedown, not pointerdown: that one stays silent for a second button pressed at the same time */
  addEventListener('mousedown', (e) => {
    if (fromTouch() || isTouch) return; const code = 'm' + e.button; if (e.button) e.preventDefault(); cur.x = e.clientX; cur.y = e.clientY; on.any('down');
    if (ctl.mode === 'link') { if (linkClick(code, e)) { if (!e.target?.matches?.('input')) e.preventDefault(); if (code === 'm0') eat = performance.now(); } return; }
    if (isUi(e) || !on.playing()) return; note(['CLICK', 'HOP', 'PULSE'][e.button] || 'CLICK'); if (e.button === 2) on.pulse(); else if (e.button === 1) jump(); else if (!e.button) on.use('click', e);
  }, true);
  /* the browser's own click comes a moment later. When the press already did its work it must not press a second thing */
  addEventListener('click', (e) => { if (e.isTrusted && e.detail && performance.now() - eat < 700) { eat = -1e9; e.preventDefault(); e.stopPropagation(); } }, true);
  addEventListener('mouseup', (e) => { if (e.button) e.preventDefault(); }, true); for (const n of ['auxclick', 'contextmenu', 'dragstart']) addEventListener(n, (e) => e.preventDefault(), true);
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; on.any('down'); idle.wake(); /* browsers send no click for a second finger while the first one steers: press it here */ if (stick.id !== null && e.pointerId !== stick.id) { const b = e.target.closest?.('#hud button'); if (b) { eat = performance.now(); b.click(); return; } } if (!on.playing() || isUi(e)) return; if (e.clientX < innerWidth * .46 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0; if (auto.on) stopAuto(); on.stick?.(); } else on.use('tap', e); });
  const up = (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; on.stick?.(); } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('input,select,textarea') && e.target.type !== 'range') return; const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault(); if (e.repeat) return;
    idle.wake(); if (on.key(c, e)) { e.preventDefault(); return; } keys.add(c); if (e.key === '+' || c === 'Equal' || c === 'NumpadAdd') setSens(ctl.sens + .1); else if (e.key === '-' || c === 'Minus' || c === 'NumpadSubtract') setSens(ctl.sens - .1);
    if (c === 'Escape' || c === 'KeyP') on.pause(); else if (c === 'KeyM' || c === 'Tab') on.map(); if (!on.playing()) return; if (c === 'KeyE' || c === 'Enter') on.use('key'); else if (c === 'Space') jump(); else if (c === 'KeyF' || c === 'KeyQ') on.pulse(); else if (c === 'KeyH') on.horn(); else if (c === 'KeyR') on.radio();
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  /* the button a near miss would press is marked, and resting the cursor on it presses it (optional) */
  let el = null, nearB = null, t = 0, was = performance.now(), nx = 0; (function dwell(n) { requestAnimationFrame(dwell); const dt = Math.min(.05, (n - was) / 1000 || 0); was = n; if (ctl.mode !== 'link') { if (nearB) { nearB.classList.remove('near'); nearB = null; } return; } if (n > nx) { nx = n + 70; const b = cur.inside ? nearButton(cur.x, cur.y, reachPx()) : null; if (b !== nearB) { nearB?.classList.remove('near'); nearB = b; nearB?.classList.add('near'); } }
    const q = ctl.dwell && nearB && nearB.id !== 'mapC' ? nearB : null; if (q !== el) { el?.style.removeProperty('--dw'); el = q; t = 0; } if (!el || t < 0) return; t += dt; el.style.setProperty('--dw', Math.min(1, t / ctl.dwellT)); if (t > ctl.dwellT) { t = -1; el.style.removeProperty('--dw'); note('DWELL'); el.click(); } })(was);
}

/* ---------- the little window that shows what the Link reads ---------- */
const trail = [], spikes = Array.from({ length: 5 }, () => new Float32Array(74)); let sp = 0, spT = 0;
export function drawLink(cv, dt) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, [cx, cy] = centre(), R = range(), C = h / 2, r = h * .4; g.clearRect(0, 0, w, h); const nx = clamp((cur.fx - cx) / R, -1.15, 1.15), ny = clamp((cur.fy - cy) / (R * .62), -1.15, 1.15), rx = clamp((cur.x - cx) / R, -1.2, 1.2), ry = clamp((cur.y - cy) / (R * .62), -1.2, 1.2); trail.push([nx, ny]); if (trail.length > 26) trail.shift();
  g.strokeStyle = '#ffffff30'; g.lineWidth = 1.5; g.beginPath(); g.arc(C, C, r, 0, 6.3); g.moveTo(C - r, C); g.lineTo(C + r, C); g.moveTo(C, C - r); g.lineTo(C, C + r); g.stroke(); g.fillStyle = '#1ef2ff14'; g.fillRect(C - r * ctl.dead, C - r, r * ctl.dead * 2, r * 2);
  trail.forEach(([a, b], i) => { g.fillStyle = `rgba(30,242,255,${i / 60})`; g.beginPath(); g.arc(C + a * r, C + b * r, 2.4, 0, 6.3); g.fill(); }); g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(C + rx * r, C + ry * r, 2, 0, 6.3); g.fill(); g.fillStyle = cur.lastT > .4 ? '#ff2bd6' : '#1ef2ff'; g.beginPath(); g.arc(C + nx * r, C + ny * r, cur.lastT > 0 ? 5 + cur.lastT * 5 : 5, 0, 6.3); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(C, C); g.lineTo(C + out.steer * r * .9, C - out.thr * r * .9); g.stroke();
  /* five channels: they fire with movement and clicks */ spT += dt; const mv = clamp(Math.hypot(cur.vx, cur.vy) / 700, 0, 1); while (spT > .028) { spT -= .028; sp = (sp + 1) % 74; spikes.forEach((c, i) => { const p = [clamp(-cur.vx / 500, 0, 1), clamp(cur.vx / 500, 0, 1), clamp(-cur.vy / 400, 0, 1), clamp(cur.vy / 400, 0, 1), cur.lastT][i]; c[sp] = Math.random() < .07 + p * .75 ? .35 + Math.random() * (.3 + p * .6) : Math.random() * .1; }); } cur.lastT = Math.max(0, cur.lastT - dt * 2.4);
  const x0 = h + 8, W = w - x0 - 4; spikes.forEach((c, i) => { const y = 12 + i * (h - 14) / 5; g.strokeStyle = ['#1ef2ff', '#1ef2ff', '#7dff9a', '#ffb62e', '#ff2bd6'][i]; g.globalAlpha = .9; g.lineWidth = 1.4; g.beginPath(); for (let k = 0; k < 74; k++) { const v = c[(sp + 1 + k) % 74], x = x0 + k / 74 * W; g.moveTo(x, y + 6); g.lineTo(x, y + 6 - v * 15); } g.stroke(); g.globalAlpha = 1; g.fillStyle = '#ffffff70'; g.font = '700 9px Manrope'; g.fillText(['L', 'R', 'UP', 'DN', 'CLICK'][i], x0 - 1, y - 6 + 14 - 15); });
}
export const intent = () => (auto.on && !(cur.lastT > 0) ? 'AUTOPILOT' : cur.lastT > 0 ? cur.last : cur.ui ? 'MENU' : [out.steer < -.12 ? 'LEFT' : out.steer > .12 ? 'RIGHT' : '', out.thr > .12 ? 'GO' : out.thr < -.12 ? 'BRAKE' : ''].filter(Boolean).join(' + ') || 'REST');
