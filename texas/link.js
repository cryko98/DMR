/* Rolln Texas — controls. Neuralink mode needs a cursor and single clicks, nothing is ever held down.
   The cursor is cleaned with a One Euro filter: steady when it rests, quick when it moves. */
import { me } from './chair.js';
import { X, Z, XW, ZW, clamp, lerp, wrap, route, clear, onRoad, snap, halfOf, laneOff } from './plan.js';
import { touch } from './gfx.js';

const KEY = 'gtr.ctl'; let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private window */ }
export const ctl = { mode: touch ? 'touch' : 'link', sens: 1, smooth: .5, dead: .12, assist: .6, dwell: false, dwellT: .8, cruise: false, invert: false, magnet: true, fi: ['m3', 'm0', 'm2', 'm1', 'm4'], fa: ['hop', 'use', 'pulse', 'wheel', 'next'], pref: 'link', ...saved }; ctl.mode = ctl.pref; if (touch) ctl.mode = 'touch'; else if (ctl.mode === 'touch') ctl.mode = 'link';
/* the Link gives a cursor and five clicks, one for each finger. fi = what the computer sees when that finger clicks, fa = what it does here */
export const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'], bus = { save() {} }, learn = { on: null }, fing = { i: -1, t: 0 };
export const inputName = (c) => (!c ? 'Not set' : { m0: 'Left click', m1: 'Middle click', m2: 'Right click', m3: 'Back button', m4: 'Forward button' }[c] || 'Key ' + c.slice(1).replace(/^(Key|Digit)/, ''));
export const fingerOf = (a) => ctl.fa.findIndex((q, i) => q === a && ctl.fi[i]);
export const applyCtl = (o) => { for (const k of ['sens', 'smooth', 'dead', 'assist', 'dwellT']) if (Number.isFinite(o[k])) ctl[k] = o[k]; for (const k of ['dwell', 'cruise', 'invert', 'magnet']) if (typeof o[k] === 'boolean') ctl[k] = o[k]; for (const k of ['fi', 'fa']) if (Array.isArray(o[k]) && o[k].length === 5) ctl[k] = o[k].map((v) => String(v || '')); };
const fire = (code, e) => { const i = ctl.fi.indexOf(code); if (i < 0) return false; fing.i = i; fing.t = 1; note(FINGERS[i].toUpperCase()); on.finger(i, ctl.fa[i], code, e); return true; };
export const saveCtl = () => { bus.save(); try { localStorage.setItem(KEY, JSON.stringify(ctl)); } catch (e) { /* private window */ } };
export const out = { steer: 0, thr: 0, boost: false, hop: false, limit: 1 };
export const cur = { x: innerWidth / 2, y: innerHeight * .4, fx: innerWidth / 2, fy: innerHeight * .4, ui: false, clicks: 0, last: '', lastT: 0, inside: true, vx: 0, vy: 0, sx: 0, sy: 0 };
export const auto = { on: false, path: null, to: null, re: 0, wait: 0 };
export const act = { boostT: 0 };
const keys = new Set(), on = { use() {}, pulse() {}, hop() {}, horn() {}, map() {}, pause() {}, radio() {}, sens() {}, ground() {}, playing: () => false, any() {}, finger() {}, key: () => false }; export { on, keys };

class Euro { constructor() { this.x = null; this.d = 0; } go(v, dt, min, beta) { if (this.x === null) { this.x = v; return v; } const a = (c) => { const r = 6.283 * c * dt; return r / (r + 1); }; const d = (v - this.x) / dt; this.d += (d - this.d) * a(1); this.x += (v - this.x) * a(min + beta * Math.abs(this.d)); return this.x; } }
const ex = new Euro(), ey = new Euro();
export const setSens = (v) => { ctl.sens = Math.round(clamp(v, .3, 3) * 20) / 20; saveCtl(); on.sens(ctl.sens); };
export const boost = () => { if (act.boostT > 0) act.boostT = 0; else if (me.boost > .12) act.boostT = 9; };
let hop = false; export const jump = () => { hop = true; };
export function goTo(x, z, then = null, r = 3.4) { auto.then = then; auto.r = r; auto.to = [x, z]; auto.rest = null; auto.on = true; auto.start?.(x, z, r); }
export const stopAuto = () => { auto.on = false; };

/* where the cursor steers from: the middle of the screen, a little below the horizon */
export const centre = () => [innerWidth / 2, innerHeight * .56]; export const range = () => Math.min(innerWidth, innerHeight * 1.5) * .3 / ctl.sens;
function linkInput(dt) {
  /* it has just arrived: stay there until the cursor is moved on purpose */ if (auto.rest) { if (Math.hypot(cur.x - auto.rest[0], cur.y - auto.rest[1]) < 40 && !(act.boostT > 0)) return [0, me.v > .8 ? -.8 : 0]; auto.rest = null; }
  const [cx, cy] = centre(), R = range(); let dx = (cur.fx - cx) / R, dy = (cy - cur.fy) / (R * .62); const dz = ctl.dead, l = Math.abs(dx); let s = l < dz ? 0 : Math.sign(dx) * Math.pow(clamp((l - dz) / (1 - dz), 0, 1), 1.45); if (ctl.invert) s = -s; let t = ctl.cruise ? (dy < -.75 ? clamp((dy + .75) * 2, -1, 0) : 1) : Math.abs(dy) < .14 ? 0 : clamp((Math.abs(dy) - .14) / .6, 0, 1) * Math.sign(dy); if (cur.ui || !cur.inside) { s = 0; t = Math.min(t, me.v > 9 ? .1 : .3); if (t < 0) t = 0; }
  cur.sx = s; cur.sy = t; return [s, t];
}
/* keeps the chair straight along the street and off the walls while the cursor rests */
function help(s, t) {
  if (ctl.assist <= 0 || me.v < 4 || me.air) return s; let k = 0; const h = me.h, free = 1 - clamp(Math.abs(s) / .35, 0, 1); if (free > 0 && onRoad(me.x, me.z)) { const q = Math.round(h / (Math.PI / 2)) * Math.PI / 2, d = wrap(h - q); if (Math.abs(d) < .45) k += d * 2.2 * free; }
  const L = 6 + me.v * .5, eye = (a) => clear(me.x, 1, me.z, me.x + Math.sin(h - a) * L, 1, me.z + Math.cos(h - a) * L); const f = eye(0); if (f < 1) { const r = eye(.5), l = eye(-.5); if (Math.abs(r - l) > .12) k += Math.sign(r - l) * (1 - f) * 1.3; } return clamp(s + k * ctl.assist, -1, 1);
}
/* pilot.js does the driving */
function autopilot(dt) { const q = auto.drive?.(dt); if (q) return q; stopAuto(); auto.rest = [cur.x, cur.y]; on.any('arrived'); return [0, -.8]; }
export function readInput(dt) {
  dt = Math.max(dt, .001); const min = lerp(6, .7, ctl.smooth), ox = cur.fx, oy = cur.fy; cur.fx = ex.go(cur.x, dt, min, .012); cur.fy = ey.go(cur.y, dt, min, .012); cur.vx = (cur.fx - ox) / dt; cur.vy = (cur.fy - oy) / dt; let s = 0, t = 0; const k = (...l) => l.some((q) => keys.has(q)), ks = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0), kt = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
  if (ks || kt) { s = ks; t = kt; if (auto.on) stopAuto(); } else if (auto.on) [s, t] = autopilot(dt); else if (ctl.mode === 'link') { [s, t] = linkInput(dt); s = help(s, t); } else if (ctl.mode === 'touch') { s = stick.x; t = stick.y; s = help(s, t); }
  if (act.boostT > 0) { act.boostT -= dt; if (me.boost <= .03) act.boostT = 0; } out.steer = s; out.thr = act.boostT > 0 && t >= 0 && !auto.on ? 1 : t; out.boost = act.boostT > 0 || k('ShiftLeft', 'ShiftRight'); out.hop = hop; hop = false; return out;
}
/* thumb stick for phones: appears where the left thumb lands */
export const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
const isUi = (e) => e.target?.closest?.('button,a,input,select,.panel,.card,#mini,#linkHud,#tune,#wheel,#fun .fnB,#talk .tkB');
const note = (n) => { cur.clicks++; cur.last = n; cur.lastT = 1; };
export function bindInput(canvas) {
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') { if (e.pointerId === stick.id) { const R = 56; let dx = (e.clientX - stick.ox) / R, dy = (stick.oy - e.clientY) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } stick.x = Math.sign(dx) * Math.pow(Math.abs(dx), 1.3); stick.y = Math.abs(dy) < .15 ? (Math.abs(dx) > .4 ? .5 : 0) : dy; on.stick?.(); } return; } cur.x = e.clientX; cur.y = e.clientY; cur.inside = true; cur.ui = !!isUi(e); });
  document.addEventListener('mouseleave', () => { cur.inside = false; }); document.addEventListener('mouseenter', () => { cur.inside = true; });
  /* a click that lands just beside a button still counts */
  const beside = (x, y) => { let b = null, m = 26; for (const q of document.querySelectorAll('button:not(:disabled)')) { const r = q.getBoundingClientRect(); if (!r.width) continue; const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < m) { m = d; b = q; } } return b; };
  for (const n of ['mousedown', 'mouseup']) addEventListener(n, (e) => { if (e.button > 2) e.preventDefault(); });
  addEventListener('pointerdown', (e) => { if (learn.on && e.pointerType !== 'touch') { if (e.target.closest?.('[data-skip]')) return; e.preventDefault(); return learn.on('m' + e.button); } on.any('down'); if (e.pointerType !== 'touch') { cur.x = e.clientX; cur.y = e.clientY; const code = 'm' + e.button; if (ctl.mode === 'link') { if (code === 'm0' && isUi(e)) { note('CLICK'); return; } if (code === 'm0' && ctl.magnet) { const b = beside(e.clientX, e.clientY); if (b) { note('CLICK'); e.preventDefault(); b.click(); return; } } if (e.button) e.preventDefault(); if (fire(code, e)) return; } } if (!on.playing() || isUi(e)) return; if (e.pointerType === 'touch') { if (e.clientX < innerWidth * .5 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0; if (auto.on) stopAuto(); on.stick?.(); } else on.use('tap', e); return; } if (e.button === 2) { note('PULSE'); on.pulse(); } else if (e.button === 1) { e.preventDefault(); note('HOP'); jump(); } else { note('CLICK'); on.use('click', e); } });
  const up = (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; on.stick?.(); } }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('auxclick', (e) => e.preventDefault());
  addEventListener('keydown', (e) => { if (e.target.matches?.('input,select,textarea') && e.target.type !== 'range') return; const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault(); if (e.repeat) return; if (learn.on) { if (c !== 'Escape') { e.preventDefault(); return learn.on('k' + c); } } if (ctl.mode === 'link' && ctl.fi.includes('k' + c) && fire('k' + c, e)) { e.preventDefault(); return; } if (on.key(c, e)) { e.preventDefault(); return; } keys.add(c); if (e.key === '+' || c === 'Equal' || c === 'NumpadAdd') setSens(ctl.sens + .1); else if (e.key === '-' || c === 'Minus' || c === 'NumpadSubtract') setSens(ctl.sens - .1); if (c === 'Escape' || c === 'KeyP') on.pause(); else if (c === 'KeyM' || c === 'Tab') on.map(); if (!on.playing()) return; if (c === 'KeyE' || c === 'Enter') on.use('key'); else if (c === 'Space') jump(); else if (c === 'KeyF' || c === 'KeyQ') on.pulse(); else if (c === 'KeyH') on.horn(); else if (c === 'KeyR') on.radio(); });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  /* resting the cursor on a button presses it (optional) */
  let el = null, t = 0, last = performance.now(); (function dwell(n) { requestAnimationFrame(dwell); const dt = Math.min(.05, (n - last) / 1000 || 0); last = n; if (!ctl.dwell || touch) { if (el) { el.style.removeProperty('--dw'); el = null; } return; } const q = document.elementFromPoint(cur.x, cur.y)?.closest('button:not(:disabled),a.btn,.place'); if (q !== el) { el?.style.removeProperty('--dw'); el = q; t = 0; } if (!el || t < 0) return; t += dt; el.style.setProperty('--dw', Math.min(1, t / ctl.dwellT)); if (t > ctl.dwellT) { t = -1; el.style.removeProperty('--dw'); note('DWELL'); el.click(); } })(last);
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
export const intent = () => (auto.on ? 'AUTOPILOT' : cur.lastT > 0 ? cur.last : cur.ui ? 'MENU' : [out.steer < -.12 ? 'LEFT' : out.steer > .12 ? 'RIGHT' : '', out.thr > .12 ? 'GO' : out.thr < -.12 ? 'BRAKE' : ''].filter(Boolean).join(' + ') || 'REST');
