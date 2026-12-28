/* Rolln Texas — sixty seconds to get used to it: steer to a light, stop, click all three once, press a switch, let the chair drive. Every step can be skipped with one click */
import { $, el, btn, show, put } from './ui.js';
import { me } from './chair.js';
import { ctl, cur, FINGERS, auto, stopAuto, idle, linkAssist } from './link.js';
import { clear, clamp } from './plan.js';
import { J } from './missions.js';
import * as fx from './fx.js';
import * as snd from './audio.js';

const KEY = 'gtr.warm'; export const warm = { on: false, step: -1, swapped: false, go() {}, end() {}, cap: () => '' };
export const isNew = () => { try { return !localStorage.getItem(KEY); } catch (e) { return false; } }, seen = () => { try { localStorage.setItem(KEY, '1'); } catch (e) { /* private window */ } };
let mark = null, t = 0, been = 0, again = 0, got = new Set(), side = 1, was = '';
const drop = () => { const i = J.goals.indexOf(mark); if (i >= 0) J.goals.splice(i, 1); mark = null; };
/* a light in front of the chair, on the free side of the street */
function put2(far, off) { drop(); const s = Math.sin(me.h), c = Math.cos(me.h); let d = far; for (; d > 9; d -= 3) if (clear(me.x, 1, me.z, me.x + s * (d + 3), 1, me.z + c * (d + 3), 1) >= 1) break; mark = { x: me.x + s * d - c * off, z: me.z + c * d + s * off, r: 4, c: '#ffd23a', warm: 1 }; J.goals.push(mark); }
const set = [
  { t: 'Move the cursor up', s: 'Up is go. Roll to the yellow light.', in() { put2(24, 0); }, ok: () => mark && Math.hypot(me.x - mark.x, me.z - mark.z) < 4.6 },
  { t: 'Now steer', s: 'Point where you want to go. The street helps you.', in() { side = -side; put2(26, 3.4 * side); }, ok: () => mark && Math.hypot(me.x - mark.x, me.z - mark.z) < 4.6 },
  { t: 'And stop', s: 'Bring the cursor back to the middle. Down is the brake.', in: drop, ok: (dt) => (t = Math.abs(me.v) < .7 && !cur.ui ? t + dt : 0) > .5 },
  { t: 'Click left, middle and right', s: 'The row below always says what each click does.', in() { got.clear(); fingers(); }, ok: () => got.size >= 3 },
  { t: 'Now press a switch', s: 'Point at the two arrows beside a button and click. That button now does something else.', in() { was = ctl.fa.join(); }, ok: () => ctl.fa.join() !== was || warm.swapped },
  { t: 'Let the chair drive', get s() { return `${warm.cap('next')}: Drive me there. Then lean back.`; }, in() { stopAuto(); const i = Math.max(0, ctl.sw.findIndex((l) => l.includes('next'))); ctl.fa = ctl.sw.map((l) => l[0]); if (!ctl.fa.includes('next') && ctl.sw[i].includes('next')) ctl.fa[i] = 'next'; }, ok: () => auto.on },
];
function fingers() { const f = $('wmF'); f.textContent = ''; FINGERS.forEach((n, i) => { if (ctl.fi[i]) f.append(el('i', got.has(i) ? 'ok' : '', n)); }); }
function step(i) { warm.step = i; warm.swapped = false; t = been = again = 0; $('wmF').textContent = ''; if (i >= set.length) return done(true); const q = set[i]; put('wmT', `${i + 1} of ${set.length}  ${q.t}`); put('wmS', q.s); q.in?.(); const b = $('wmB'); b.textContent = ''; if (i < set.length - 1) b.append(btn('act', 'Next', () => step(i + 1))); b.append(btn('act alt', 'Skip all', () => done(false))); }
/* the question before it: yes or no, one click */
export function offer() { if (warm.on || !linkAssist()) return; seen(); warm.on = true; warm.step = -1; put('wmT', 'Warm up first?'); put('wmS', 'One minute: steer, stop and try your three clicks.'); $('wmF').textContent = ''; const b = $('wmB'); b.textContent = ''; b.append(btn('act main', 'Warm up', () => step(0)), btn('act alt', 'Skip, just play', () => done(false))); show('warm', true); }
export function begin() { warm.on = true; show('warm', true); step(0); }
export function done(ok) { drop(); warm.on = false; warm.step = -1; show('warm', false); if (ok) { snd.play('surge', .5); fx.confetti(me.x, 2, me.z, 40); } warm.end(ok); }
/* true: the click belonged to the warm-up */
export function finger(i) { if (!warm.on || warm.step < 0) return false; if (warm.step === 3) { if (!got.has(i)) { got.add(i); snd.play('coin', .5, 1 + got.size * .07); fingers(); } return true; } if (warm.step === 5) return ctl.fa[i] !== 'next'; return true; }
export function tick(dt) { if (!warm.on || warm.step < 0) return; if (J.on) return done(false); /* nobody gets stuck here: a missed light comes back in front of the chair, and after a while it goes on by itself */ been += dt; if (warm.step < 2 && (again += dt) > 8 && been < 20) { again = 0; set[warm.step].in(); } if (warm.step < 3 && been > 20) return step(warm.step + 1); if (set[warm.step].ok(dt)) { snd.play('confirm', .6); if (mark) fx.ring(mark.x, .3, mark.z, 6, 0xffd23a); step(warm.step + 1); } }
