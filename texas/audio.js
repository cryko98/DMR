/* Rolln Texas — the sound of the town. Real CC0 recordings (assets/snd, see CREDITS.md) for the chair, the streets, the weather and the buttons;
   where a file did not load, the old sounds made of oscillators and noise take over. The radio songs are written in code further down.
   Path: voice -> [low-pass] -> [left/right] -> sfx | ui | world (made quieter by loud events) | music -> limiter -> soft clip -> volume */
import { BAYOU, POND, onRoad } from './plan.js';
const store = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } };
const num = (v, d, a = 0, b = 1) => { v = parseFloat(v); return v >= a && v <= b ? v : d; }, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rand = (a, b) => a + Math.random() * (b - a);
export const STATIONS = [['KRLN 94.2', 'Outlaw country'], ['NEON RODEO', 'Synthwave after dark'], ['BAYOU BASS', 'Slow and heavy'], ['LMR RADIO', 'The Last Man Rolln mix'], ['DUSTY TRAILS', 'Western showdown'], ['RADIO OFF', '']];
const OFF = STATIONS.length - 1, LMR = 3, DUSTY = 4;
/* the sound is always on after a reload: a mute never outlives the page. (gtr.radio2: the list got one station longer) */
export const snd = { on: true, vol: num(store('gtr.vol', .8), .8, .02), mus: num(store('gtr.mus', .55), .55), st: num(store('gtr.radio2', store('gtr.radio', 0) === '4' ? OFF : store('gtr.radio', 0)), 0, 0, OFF) | 0 };
let AC = null, lim, sfx, ui, world, duckW, duckM, mus, filt, songs = {}, cur = null, bank = null, beds = null, chair = null, paused = false, lastT = 0; const smp = {}, bufs = {}, shift = {}, voices = [], last = {};
const F = (m) => 440 * Math.pow(2, (m - 69) / 12), SMALL = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const G = (v, to) => { const g = AC.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, side = (to) => { if (!AC.createStereoPanner) { const g = G(1, to); return { n: g, p: null }; } const n = AC.createStereoPanner(); n.connect(to); return { n, p: n.pan }; }, low = (f, to) => { const b = AC.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = .4; b.connect(to); return b; };

/* ---------- start: only ever from a click ---------- */
export function startAudio(o = {}) {
  if (AC) { wake(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!o.ctx && !C) return; AC = o.ctx || new C({ latencyHint: 'interactive' });
  const out = snd.out = G(snd.on ? snd.vol : 0, AC.destination), clip = AC.createWaveShaper(), c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const v = i / 1024 - 1, a = Math.abs(v); c[i] = Math.sign(v) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); } clip.curve = c; clip.connect(out);
  lim = AC.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 18; lim.attack.value = .002; lim.release.value = .12; lim.connect(clip);
  ui = G(1, lim); sfx = G(1, lim); duckW = G(1, lim); world = G(1, duckW); duckM = G(1, lim); filt = low(18000, duckM); mus = G(snd.mus, filt);
  if (!o.ctx) { for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { passive: true, capture: true }); document.addEventListener('visibilitychange', sleepy); addEventListener('pagehide', sleepy); }
  load().catch((e) => console.warn('sound:', e.message || e)); tune(snd.st, true);
}
const hidden = () => typeof document !== 'undefined' && document.hidden, test = () => typeof OfflineAudioContext !== 'undefined' && AC instanceof OfflineAudioContext;
function wake() { if (AC && !test() && !hidden() && AC.state !== 'running' && AC.state !== 'closed') AC.resume().catch(() => {}); }
/* a hidden tab: fade out, then stop the whole engine; it comes back with the tab */
function sleepy() { if (!AC) return; const t = AC.currentTime, g = snd.out.gain; g.cancelScheduledValues(t); if (hidden()) { g.setTargetAtTime(0, t, .02); setTimeout(() => { if (hidden() && AC.state === 'running') AC.suspend().catch(() => {}); }, 120); } else { wake(); vol(); } }
const BASE = new URL('./assets/snd/', import.meta.url).href, get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r; }, decode = (b) => new Promise((ok, no) => { const p = AC.decodeAudioData(b, ok, no); if (p && p.then) p.then(ok, no); });
export let ready = null; const wait = (ms) => new Promise((r) => setTimeout(r, test() ? 0 : ms));
/* the chair, crashes and buttons first; the town and the rare sounds after that, later on phones */
async function load() {
  let done; ready = new Promise((r) => { done = r; }); const one = async (k) => { try { const f = bank.files[k], b = await decode(await (await get(BASE + f.u)).arrayBuffer()), x = b.getChannelData(0), n = Math.min(x.length, b.sampleRate * .5 | 0); let p = 0, i = 0; for (let j = 0; j < n; j++) p = Math.max(p, Math.abs(x[j])); while (i < n && Math.abs(x[i]) < p * .35) i++; /* the click at the front tells how far this browser's decoder moved the file */ shift[k] = p > .02 ? i / b.sampleRate - f.mark : 0; bufs[k] = b; return true; } catch (e) { console.warn('sound file', k, e.message || e); return false; } };
  try { bank = await (await get(BASE + 'bank.json')).json(); } catch (e) { bank = null; }
  if (bank && await one('core')) startChair(); else fallback();
  if (bank) { await wait(SMALL ? 1500 : 0); if (await one('beds')) startBeds(); else oldWind(); await wait(SMALL ? 4000 : 200); await one('far'); } else oldWind(); done(true);
}

/* ---------- one-shots ---------- */
const has = (n) => !!(bank && bank.s[n] && bufs[bank.s[n].f]);
const UI = /^(soft|confirm|pick|no|click|coin|cash|win|rank|lose|count|go)$/, LOUD = { boom: [.45, .5], 'crash.big': [.5, .3], shot: [.25, .8], pulse: [.55, .35], burst: [.6, .5], 'thunder.near': [.5, 1.4], win: [.5, 1.6], rank: [.6, 1.2] };
/* plays one take; false = not loaded, the caller makes the old sound. o: v loudness, rate, pan -1..1, at seconds from now, cut low-pass Hz, to 'world' */
function hit(n, o = {}) {
  if (!AC || !has(n)) return false; const e = bank.s[n], V = e.v; let i = Math.random() * V.length | 0; if (V.length > 1 && i === last[n]) i = (i + 1) % V.length; last[n] = i; const v = clamp(o.v ?? 1, 0, 1.6); if (v < .004) return true;
  let same = 0, old = null; for (const q of voices) if (q.n === n) { same++; old ||= q; } if (same > 4) old.end(); else if (voices.length > 30) voices[0].end();
  const [a, d, g] = V[i], s = AC.createBufferSource(), amp = G(g * v), t = AC.currentTime + (o.at || 0), nodes = [s, amp]; s.buffer = bufs[e.f]; s.playbackRate.value = clamp((o.rate || 1) * (UI.test(n) || o.exact ? 1 : rand(.96, 1.04)), .3, 3.5); s.connect(amp); let out = amp;
  const bus = o.to === 'world' ? world : UI.test(n) ? ui : sfx; if (o.cut && o.cut < 16000) { const b = low(o.cut, bus); out.connect(b); nodes.push(b); if (o.pan) { b.disconnect(); const p = side(bus); if (p.p) p.p.value = clamp(o.pan, -1, 1); b.connect(p.n); nodes.push(p.n); } } else if (o.pan) { const p = side(bus); if (p.p) p.p.value = clamp(o.pan, -1, 1); out.connect(p.n); nodes.push(p.n); } else out.connect(bus);
  const q = { n, s, end() { const k = AC.currentTime; amp.gain.cancelScheduledValues(k); amp.gain.setTargetAtTime(0, k, .012); try { s.stop(Math.max(k, t) + .06); } catch (x) { /* over */ } drop(q); } }; s.onended = () => { drop(q); for (const z of nodes) z.disconnect(); }; s.start(t, Math.max(0, a + shift[e.f]), d); voices.push(q); const L = LOUD[n]; if (L && v > .3) duck(1 - (1 - L[0]) * Math.min(1, v), L[1], o.at); return true;
}
const drop = (q) => { const i = voices.indexOf(q); if (i >= 0) voices.splice(i, 1); };
/* a loud event pushes the town and a bit of the music down for a moment */
function duck(to, hold, at = 0) { const t = AC.currentTime + at; for (const [g, k] of [[duckW.gain, to], [duckM.gain, .5 + to * .5]]) { g.cancelScheduledValues(t); g.setTargetAtTime(k, t, .015); g.setTargetAtTime(1, t + .05 + hold, .22 + hold * .25); } }

/* the names the game uses, and which recording they mean at that strength v and speed r */
const NAMES = {
  coin: (v, r) => (v > .74 && v < .95 ? ['cash', v * 1.1] : ['coin', .5 + v * .5, r]), confirm: (v) => (v < .45 ? ['soft', v * 2.2] : ['confirm', v * 1.5]), pick: (v, r) => ['pick', v * 1.4, r], lose: (v, r) => (r > 1.15 ? ['no', v * 2.6] : ['lose', v * 1.25]), surge: (v) => (v > .75 ? ['win', v * 1.1] : ['rank', v * 1.5]),
  hit: (v, r) => (r >= 1.9 ? ['tink', v * 3] : r > 1.25 ? ['tap', v * 2.6] : r > 1.05 ? ['smash', v * 1.8] : v < .32 ? ['bump', v * 3, r + .15] : v < .62 ? ['crash', v * 1.7, .85 + r * .15] : ['crash.big', .4 + v * .65]),
  land: (v, r) => (r > 1.2 ? ['set', v * 3] : r < .8 ? ['land', v * 1.6, .8] : v > .45 ? ['land.big', v * 1.2] : ['land', v * 2]), boom: (v, r) => (r > 1.65 ? ['shot', .6 + v * .5] : r > 1.4 ? ['burst', v * 2.6] : ['boom', .25 + v * .85, r]), rocket: (v, r) => (r > 1.2 ? ['hop', v * 2.6] : ['boost', v * 1.7]),
};
export function play(n, v = 1, rate = 1) {
  if (!AC) return; const m = NAMES[n]; if (!m) { hit(n, { v, rate }); return; } const [k, q, r = 1] = m(v, rate);
  if (hit(k, { v: q, rate: r })) { if (n === 'hit' && (k === 'crash' || k === 'crash.big')) hit('scrape', { v: q * .7, at: .05 }); return; } old(n, v, rate);
}
/* exact calls in the other files that now have a recording: 'type f0 f1' for tone, 'length frequency' for hiss. Null = part of a chord that is one recording now (second entry) */
const CUE = {
  'square 392 388': (v) => ['horn', v * 14, .94], 'square 520 380': () => ['dog', .7], 'square 560 400': [null, 'dog'], 'sawtooth 180 120': () => ['call', .9], 'sawtooth 160 105': [null, 'call'], 'triangle 420 300': [null, 'call'], 'square 440 440': () => ['count', 1], 'square 880 880': () => ['go', 1],
  'sawtooth 160 620': () => ['surge', 1], 'sawtooth 90 900': () => ['pulse', 1], 'sine 1300 60': [null, 'pulse'], 'square 900 500': () => ['bolt', .5], 'square 900 600': () => ['set', .7], 'square 700 900': () => ['click', 1, 1.15], 'square 500 400': () => ['click', .9, .9], 'square 1500 700': () => ['bolt', 1], 'square 200 160': () => ['no', .6], 'square 180 140': () => ['no', .8], 'square 170 120': () => ['no', .9],
  'sine 1900 1500': () => ['clink', .8], 'triangle 150 260': () => ['servo', .7], 'sawtooth 420 520': [null, 'servo'], 'sawtooth 900 200': () => ['zap', 1], 'sine 300 720': () => ['pick', .4],
  '0.9 900': () => ['pour', 1], '0.2 700': () => ['pour', .3, 1.4], '0.15 3000': () => ['whoosh', .6, 1.4], '0.18 2200': () => ['whoosh', .8], '0.3 2600': () => ['tink', .7], '0.5 1500': [null, 'shot'], '1.3 500': [null, 'shot'], '0.07 3000': [null, 'bolt'], '0.4 2600': [null, 'surge'], '0.3 1500': () => ['skid1', 1], '0.8 900': () => ['splash', 1], '0.25 1800': () => ['whoosh', 1.1], '0.6 3000': () => ['steam', 1], '0.5 3200': (v) => ['wings', v * 16], '0.08 5000': () => ['shutter', .9],
};
function cue(key, v, at) { const c = CUE[key]; if (!c) return false; if (Array.isArray(c)) return has(c[1]); const [n, q, r] = c(v); if (n === 'skid1') return squeal(.35); return hit(n, { v: q, rate: r, at }); }
/* a short piece of the tyre loop: braking hard */
function squeal(d) { if (!has('skid')) return false; const [a, , g] = bank.s.skid.v[0], s = AC.createBufferSource(), k = G(0, sfx), t = AC.currentTime; s.buffer = bufs.core; k.gain.setTargetAtTime(g * .7, t, .02); k.gain.setTargetAtTime(0, t + d * .6, .08); s.connect(k); s.start(t, a + shift.core + Math.random(), d + .3); return true; }

/* ---------- the old synthesised sounds ---------- */
export function tone(type, f0, f1, d, v = .1, at = 0) { if (!AC || cue(type + ' ' + f0 + ' ' + f1, v, at)) return; const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(sfx); o.start(t); o.stop(t + d + .02); }
export function hiss(d, v = .1, f = 1200, q = .7) { if (!AC || cue(d + ' ' + f, v, 0)) return; const s = AC.createBufferSource(), g = AC.createGain(), b = AC.createBiquadFilter(), t = AC.currentTime; s.buffer = buf(2); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b); b.connect(g); g.connect(sfx); s.start(t, Math.random() * .5, d + .1); s.stop(t + d + .05); }
let nb = null; function buf(sec = 2) { if (nb) return nb; nb = AC.createBuffer(1, AC.sampleRate * sec, AC.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return nb; }
function voice(type, f) { const o = AC.createOscillator(), g = G(0, sfx), q = AC.createBiquadFilter(); o.type = type; o.frequency.value = f; q.type = 'lowpass'; q.frequency.value = 1500; o.connect(q); q.connect(g); o.start(); return { o, g }; }
let eng = null, siren = null, rush = null;
function oldWind() { const s = AC.createBufferSource(), q = AC.createBiquadFilter(); rush = G(0, sfx); s.buffer = buf(2); s.loop = true; q.type = 'bandpass'; q.frequency.value = 600; q.Q.value = .4; s.connect(q); q.connect(rush); s.start(); siren = voice('sawtooth', 700); }
/* our files did not load: fetch the small set the kart game uses */
function fallback() { const b0 = new URL('../game/assets/sfx/', import.meta.url).href; for (const n of ['coin.wav', 'pick.ogg', 'boom.ogg', 'confirm.ogg', 'hit.ogg', 'lose.ogg', 'surge.ogg', 'land.ogg', 'rocket.ogg', 'engine.ogg']) get(b0 + n).then((r) => r.arrayBuffer()).then(decode).then((b) => { smp[n.split('.')[0]] = b; if (n === 'engine.ogg') { const s = AC.createBufferSource(), g = G(0, sfx); s.buffer = b; s.loop = true; s.connect(g); s.start(); eng.s = s; eng.g = g; } }).catch(() => {}); eng = { w: voice('triangle', 90) }; }
function old(n, v, rate) { if (smp[n]) { const s = AC.createBufferSource(); s.buffer = smp[n]; s.playbackRate.value = rate; s.connect(G(v, sfx)); s.start(); return; } if (n === 'hit' || n === 'boom' || n === 'land') hiss(.31 + v * .2, v * .3, n === 'boom' ? 220 : 480); else if (n === 'lose') tone('triangle', 320, 150, .41, v * .2); else if (n === 'rocket') hiss(.51, v * .3, 1300); else tone('triangle', 620, 930, .16, v * .16); }

/* ---------- horns and animals ---------- */
export const horn = (k = 0) => {
  if (k === 1 && hit('horn.truck', { v: 1 })) return; if (k === 2 && hit('horn.harp', { v: 1, exact: 1 })) return; if (!k && hit('horn', { v: 1 })) return; if (k === 3 && has('horn.note')) { [0, 0, 5, 9, 7, 5, 9, 12].forEach((m, i) => { hit('horn.note', { v: i < 7 ? .6 : .85, rate: 2 ** ((m - 5) / 12), at: i * .15, exact: 1 }); }); return; }
  if (k === 1) { for (const f of [155, 196, 233]) tone('sawtooth', f, f * .98, .9, .09); } else if (k === 2) { tone('sawtooth', 380, 900, .22, .08); tone('sawtooth', 900, 1250, .16, .09, .2); tone('sawtooth', 1250, 420, .5, .08, .36); } else if (k === 3) [67, 67, 72, 76, 74, 72, 76, 79].forEach((m, i) => { tone('square', F(m), F(m), .16, .06, i * .13); tone('square', F(m - 4), F(m - 4), .16, .04, i * .13); }); else { tone('square', 440, 436, .32, .07); tone('square', 554, 550, .32, .06); }
};
export const moo = (v = .1) => { if (!AC || hit('cow', { v: v * 9, to: 'world', cut: 2500 + v * 90000 })) return; tone('sawtooth', 145, 118, .9, v); tone('triangle', 150, 105, 1, v); };
/* animal('dog' | 'horse' | 'snort' | 'deer' | 'cow', metres away, pan) */
export const animal = (n, d = 5, pan = 0) => { hit(n, { v: 1.1 / (1 + d / 9), pan, to: 'world', cut: 18000 * Math.exp(-d / 60) + 900 }); };

/* ---------- loops ---------- */
/* w = 1: the same recording twice, half a loop apart, left and right: a wide town out of a small mono file */
class Loop {
  constructor(n, to, w = 0) { const e = bank.s[n], [a, d, g] = e.v[0], t0 = a + shift[e.f]; this.g = g; this.v = 0; this.r = 1; this.amp = G(0); this.lp = low(20000, to); this.amp.connect(this.lp); this.src = []; const at = Math.random() * d * .5; for (const k of w ? [-1, 1] : [0]) { const s = AC.createBufferSource(); s.buffer = bufs[e.f]; s.loop = true; s.loopStart = t0; s.loopEnd = t0 + d; const p = side(this.amp); if (p.p) p.p.value = k * .8; if (!k) this.pan = p.p; s.connect(p.n); s.start(AC.currentTime, t0 + at + (k > 0 ? d * .5 : 0)); this.src.push(s); } if (w) this.g *= .75; }
  set(v, r, tau = .08) { const t = AC.currentTime; if (Math.abs(v - this.v) > .003 || (!v && this.v)) { this.v = v; this.amp.gain.setTargetAtTime(v * this.g, t, tau); } if (r && Math.abs(r - this.r) > .003) { this.r = r; for (const s of this.src) s.playbackRate.setTargetAtTime(r, t, tau); } return this; }
  cut(f) { if (Math.abs(f - (this.f || 20000)) > 60) { this.f = f; this.lp.frequency.setTargetAtTime(f, AC.currentTime, .15); } return this; }
  stop() { for (const s of this.src) try { s.stop(); } catch (e) { /* over */ } this.amp.disconnect(); this.lp.disconnect(); }
}
function startChair() { chair = {}; for (const n of ['motor', 'whine', 'hum', 'roll', 'sand', 'skid', 'rocket']) { chair[n] = new Loop(n, sfx); chair[n].g *= 1.3; } }
function startBeds() { beds = {}; chair && (chair.wind = new Loop('wind', sfx)); }
/* a bed runs only while it can be heard */
const WIDE = /^(traffic|birds|forest|wind|crickets|cicadas|rain|rain\.big|bar|people)$/;
function bed(n, v, tau = .9) { let b = beds[n]; if (v < .01) { if (b) { b.l.set(0, 0, tau); if ((b.q ||= AC.currentTime) < AC.currentTime - 6) { b.l.stop(); delete beds[n]; } } return null; } b ||= beds[n] = { l: new Loop(n, world, !SMALL && WIDE.test(n)), q: 0 }; b.q = 0; return b.l.set(v, 0, tau); }

/* ---------- the chair, every frame ---------- */
const st = { v: 0, load: 0, roll: 0, amb: -9, pv: 0, sir: 0 };
/* me (optional) = the chair: rough, air, drift, steer, stats.rockets. Without it the ground comes from the town plan. */
export function run(speed, boost, sir, inside, pause, me) {
  if (!AC) return; const t = AC.currentTime, dt = clamp(t - lastT, 0, .1); lastT = t; const v = Math.abs(speed) || 0, k = Math.min(1.3, v / 34), full = pause && boost === 0, q = inside || pause ? 0 : 1; sir = clamp(+sir || 0, 0, 1);
  if (full !== paused) { paused = full; /* the map, the menu, a hidden tab: silence */ sfx.gain.setTargetAtTime(full ? 0 : 1, t, .04); if (full) for (const o of voices.slice()) if (!UI.test(o.n)) o.end(); }
  world.gain.setTargetAtTime(full || (st.amb >= 0 && t - st.amb > .9) ? 0 : 1, t, .12);
  st.load += (clamp((v - st.v) / Math.max(dt, .008) / 14, -1, 1) - st.load) * Math.min(1, dt * 7); st.v = v; const up = Math.max(0, st.load), rock = boost && (me?.stats ? !!me.stats.rockets : true), air = !!me?.air, steer = Math.abs(me?.steer || 0);
  if (chair) {
    const c = chair, x = me?.x ?? W.x, z = me?.z ?? W.z, rough = me ? !!me.rough : !onRoad(x, z, 4), go = Math.min(1, v / 2.5), gr = air ? 0 : 1;
    c.hum.set(q * .8, 1 + k * .25); c.motor.set(q * (go * (.42 + up * .5) + steer * .12 * (1 - go)), .55 + k * .95 + up * .1 + (air ? .12 : 0) + (boost ? .1 : 0)); c.whine.set(q * go * (.06 + k * .34 + up * .22 + (boost ? .15 : 0)), .5 + k * 1.05 + (boost ? .14 : 0));
    c.roll.set(q * gr * (rough ? .25 : 1) * Math.min(1, v / 9) * (.55 + k * .5), .6 + k * .8); c.sand.set(q * gr * (rough ? 1 : 0) * Math.min(1, v / 7) * .95, .7 + k * .6, .12);
    const dr = me ? clamp(((me.drift || 0) - 2.6) / 5, 0, 1) : 0; c.skid.set(q * gr * dr * (rough ? .15 : .85), .85 + k * .3, .05); if (rough && dr) c.sand.set(q * gr * (.95 + dr * .5), .8 + k * .7, .08); c.rocket.set(q * (boost ? (rock ? .85 : .3) : 0), .9 + k * .25, boost ? .05 : .16); c.wind?.set(q * clamp(k - .35, 0, 1) * .9, .95 + k * .3, .2);
    /* gaps between the slabs of the sidewalk */ if (q && gr && !rough && v > 1.2 && (st.roll += v * dt) > 1.6) { st.roll = 0; if (me ? me.y > .1 && me.y < .2 : W.area !== 'Tall Pines Forest' && !onRoad(x, z, -.4)) hit('joint', { v: .5 + k * .5, rate: .9 + k * .3 }); }
  } else if (eng) { eng.g?.gain.setTargetAtTime(q * (.05 + k * .13 + (boost ? .12 : 0)), t, .08); eng.s?.playbackRate.setTargetAtTime(.55 + k * 1.1 + (boost ? .25 : 0), t, .1); eng.w.o.frequency.setTargetAtTime(110 + k * 520, t, .06); eng.w.g.gain.setTargetAtTime(q * (.008 + k * .018), t, .08); }
  if (beds) { if (sir > .02 && !full && !inside) { const l = (beds.siren ||= { l: new Loop('siren', world), q: 0 }).l; beds.siren.q = 0; l.set(sir * .8, .98, .15); l.cut(1400 + sir * sir * 12000); st.sir = 1; } else if (st.sir) { st.sir = 0; beds.siren?.l.set(0, 0, .3); } }
  if (rush) { rush.gain.setTargetAtTime(q * Math.max(0, k - .3) * .12, t, .1); siren.g.gain.setTargetAtTime(q * sir * .045, t, .1); siren.o.frequency.setTargetAtTime(760 + Math.sin(t * (t % 6 < 3 ? 3.4 : 13)) * 260, t, .02); }
  filt.frequency.setTargetAtTime(pause ? 900 : 18000, t, .15); mus.gain.setTargetAtTime(full && t > st.pv ? 0 : snd.mus * (pause && !full ? .5 : 1) * (snd.duck || 1), t, .1); bandG?.gain.setTargetAtTime(full ? 0 : snd.mus * .9, t, .1);
}

/* ---------- the town ---------- */
const W = { x: 0, z: 0, h: 0, night: 0, area: '', rain: 0, crowd: 0, inBar: false };
/* traffic, birds, wind, insects, neon, horns and sirens far off */
const AREA = { 'Downtown': [1, .3, .15, .15, .25, 1], 'Midtown': [.85, .45, .18, .3, .2, .9], 'Honky-Tonk Strip': [.75, .3, .15, .3, 1, .8], 'The Heights': [.35, .9, .2, .8, 0, .3], 'West Side': [.45, .65, .35, .65, .1, .4], 'The Works': [.8, .25, .3, .25, .1, .6], 'Oil Field': [.3, .25, .75, .45, 0, .15], 'Ranch Land': [.1, .85, .75, 1, 0, 0], 'Bayou Bend': [.3, .75, .35, 1, 0, .15], 'Tall Pines Forest': [.05, .3, .3, .9, 0, 0], 'Open Range': [.12, .5, 1, .9, 0, 0] };
const mix = AREA.Midtown.slice(), slots = [{}, {}, {}], next = { honk: 9, siren: 30, pass: 6, beast: 14 }; let ambT = 0;
/* A few times a second while the world runs (not on the map or in the pause menu; without calls the town goes quiet).
   x, z where we are, h the way we look, night 0..1, area = area(x, z) of map.js, rain 0..1, crowd 0..1 people close by, inBar, cars (optional) = the list of life.js: the nearest ones are heard passing left and right */
export function ambient(o = {}) {
  Object.assign(W, o); if (!AC) return; const t = AC.currentTime, dt = clamp(t - ambT, 0, 1); ambT = st.amb = t; if (!beds) return;
  const a = AREA[W.area] || AREA['Open Range'], e = st.on ? 1 - Math.exp(-dt * .8) : 1; st.on = 1; for (let i = 0; i < 6; i++) mix[i] += (a[i] - mix[i]) * e; const [tr, bi, wi, ins, neon, busy] = mix, n = clamp(+W.night || 0, 0, 1), dry = 1 - clamp(W.rain * 1.4, 0, .9), out = W.inBar ? 0 : 1, crowd = clamp(+W.crowd || 0, 0, 1), wood = W.area === 'Tall Pines Forest', wet = Math.max(clamp(1 - Math.max(BAYOU[0] - W.z, W.z - BAYOU[1], 0) / 45, 0, 1), clamp(1 - (Math.hypot(W.x - POND[0], W.z - POND[1]) - POND[2]) / 30, 0, 1));
  const muf = W.inBar ? 420 : 20000, T = bed('traffic', tr * (W.inBar ? .5 : .95 - n * .3)); T?.cut(muf); bed('birds', out * bi * (1 - n) * dry * (wood ? .2 : 1)); bed('forest', out * (wood ? 1 : 0) * (1 - n * .92) * dry); bed('wind', out * wi * (.55 + W.rain * .5)); bed('crickets', out * ins * n * dry); bed('cicadas', out * ins * (1 - n) * .5 * dry); bed('frogs', out * wet * n * .9); bed('water', out * wet);
  bed('neon', out * neon * n * .8); bed('bar', W.inBar ? 1 : 0, .4); bed('people', out * crowd * .9, .6); bed('steps', out * crowd * .6 * dry, .6); wetness();
  if (!out) { for (const s of slots) s.l?.set(0, 0, .2); return; } traffic(o.cars, dt);
  if ((next.honk -= dt) < 0) { next.honk = rand(12, 38); if (Math.random() < busy) hit('honk', { v: rand(.3, .8), pan: rand(-.8, .8), rate: rand(.85, 1.12), cut: 2600, to: 'world' }); }
  if ((next.siren -= dt) < 0) { next.siren = rand(50, 120); if (Math.random() < busy) farSiren(); }
  if ((next.beast -= dt) < 0) { next.beast = rand(14, 40); const k = W.area, r = Math.random(), far = rand(25, 60), p = rand(-.8, .8); if (k === 'Ranch Land') animal(r < .6 ? 'cow' : r < .85 ? 'horse' : 'snort', far * .7, p); else if (wood) { if (r < .35 && has('deer')) animal('deer', far, p); } else if ((k === 'The Heights' || k === 'West Side') && r < .6) animal('dog', far, p); }
}
function farSiren() { if (!has('siren')) return; const l = new Loop('siren', world), t = AC.currentTime, a = rand(-.7, .7), p = l.amp.gain; l.cut(1100); p.setValueAtTime(0, t); p.linearRampToValueAtTime(l.g * .22, t + 5); p.linearRampToValueAtTime(0, t + 14); if (l.pan) { l.pan.setValueAtTime(a, t); l.pan.linearRampToValueAtTime(-a, t + 14); } l.src[0].stop(t + 14.2); l.src[0].onended = () => l.stop(); }
/* the three nearest moving cars each get a voice: loudness and dullness by distance, side by where they are, pitch by how fast they come */
const best = [null, null, null], bd = [0, 0, 0];
function traffic(cars, dt) {
  if (!cars) { if ((next.pass -= dt) < 0) { next.pass = rand(5, 16) / Math.max(.2, mix[0]); if (onRoad(W.x, W.z, 14)) { const s = Math.random() < .5 ? 1 : -1; hit('pass', { v: rand(.35, .8), pan: s * .6, rate: rand(.85, 1.15), to: 'world' }); } } return; }
  best.fill(null); bd.fill(1e9); for (const c of cars) { if (c.mode === 'park' || c.mode === 'fly') continue; const v = Math.abs(c.v ?? c.sp ?? 6); if (v < 1.5) continue; const d = Math.hypot(c.x - W.x, c.z - W.z); if (d > 48) continue; for (let i = 0; i < 3; i++) if (d < bd[i]) { for (let j = 2; j > i; j--) { bd[j] = bd[j - 1]; best[j] = best[j - 1]; } bd[i] = d; best[i] = c; break; } }
  for (const s of slots) if (s.c && !best.includes(s.c)) { s.c = null; s.l.set(0, 0, .12); }
  for (let i = 0; i < 3; i++) { const c = best[i]; if (!c) continue; let s = slots.find((q) => q.c === c); if (!s) { s = slots.find((q) => !q.c); s.c = c; s.d = bd[i]; s.l ||= new Loop('car', world); s.k = c.kind === 'bus' ? .78 : rand(.9, 1.12); } const d = bd[i], v = Math.abs(c.v ?? c.sp ?? 6), come = dt > .02 ? clamp((s.d - d) / dt, -40, 40) : 0; s.d = d; const dx = c.x - W.x, dz = c.z - W.z; s.l.set(Math.min(1, v / 9) * 1.15 / (1 + (d / 7) ** 1.6), s.k * (.75 + Math.min(.4, v / 40)) * (1 + come / 340 * 1.6), .14); s.l.cut(900 + 12000 * Math.exp(-d / 16)); s.l.pan?.setTargetAtTime(clamp((dz * Math.sin(W.h) - dx * Math.cos(W.h)) / Math.max(4, d), -.9, .9), AC.currentTime, .12); }
}

/* ---------- weather and shows ---------- */
function wetness() { const a = clamp(+W.rain || 0, 0, 1), f = W.inBar ? 700 : 20000, k = W.inBar ? .5 : 1; bed('rain', k * Math.min(1, a * 2.2) * (1 - a * .4))?.cut(f); bed('rain.big', k * clamp((a - .35) / .65, 0, 1))?.cut(f); }
/* rain(0..1): 0 dry, .3 a shower, 1 a downpour */
export function rain(a) { W.rain = clamp(+a || 0, 0, 1); if (AC && beds) wetness(); }
/* thunder(metres away): call it with the flash, the sound comes after it as in real life (at most 6 s) */
export function thunder(d = 1500) { if (!AC) return; d = Math.max(0, +d || 0); const at = Math.min(6, d / 343), k = W.inBar ? 500 : 20000, v = clamp(1.15 - d / 5200, .25, 1); if (!(d < 1100 ? hit('thunder.near', { v, at, cut: Math.min(k, 9000 * Math.exp(-d / 700) + 900), pan: rand(-.4, .4), to: 'world' }) : hit('thunder.far', { v, at, cut: k, pan: rand(-.5, .5), to: 'world' }))) { hiss(2.4, .3 * v, 110, .5); } }
/* firework(metres away): call it when the shell opens. firework(d, true) = the whistle when it goes up */
export function firework(d = 120, rising = false) { if (!AC) return; d = Math.max(0, +d || 0); const at = Math.min(2.5, d / 343), v = 1.1 / (1 + d / 220), p = rand(-.5, .5); if (rising) { hit('whistle', { v, at, pan: p, to: 'world', cut: 14000 * Math.exp(-d / 400) + 1500 }); return; } if (!hit('burst', { v, at, pan: p, rate: rand(.85, 1.1), cut: 15000 * Math.exp(-d / 300) + 1200 })) hiss(.61, .2 * v, 200); }

/* ---------- volume and radio ---------- */
const vol = () => { if (snd.out && !hidden()) { const t = AC.currentTime, g = snd.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(snd.on ? snd.vol : 0, t, .02); } }; let tick = 0;
export const setVol = (v) => { snd.vol = num(v, .8); keep('gtr.vol', snd.vol); vol(); const n = Date.now(); if (AC && n - tick > 120) { tick = n; hit('click', { v: .7 }); } }, setMus = (v) => { snd.mus = num(v, .55); keep('gtr.mus', snd.mus); if (AC) st.pv = AC.currentTime + 1.6; /* let it be heard in the pause menu while the slider moves */ }, setOn = (v) => { snd.on = !!v; vol(); };
const fade = (c) => { if (!c) return; try { const t = AC.currentTime; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, .03); c.s.stop(t + .2); } catch (e) { /* not started */ } }, spin = (b, v, to) => { const s = AC.createBufferSource(), g = G(0, to); s.buffer = b; s.loop = true; s.connect(g); s.start(); g.gain.setTargetAtTime(v, AC.currentTime, .05); return { s, g }; };
const file = (u) => get(u).then((r) => r.arrayBuffer()).then(decode);
export async function tune(i, quiet) { snd.st = ((i % STATIONS.length) + STATIONS.length) % STATIONS.length; keep('gtr.radio2', snd.st); if (!AC) return; if (!quiet) hiss(.35, .12, 2400, .5); fade(cur); cur = null; const n = snd.st; if (n === OFF) return; songs[n] ||= n === LMR ? file(new URL('../game/assets/sfx/music.ogg', import.meta.url).href) : n === DUSTY ? file(BASE + 'station.mp3') : song(n); let b = await songs[n].catch(() => null); if (!b) { songs[n] = null; b = await (songs[0] ||= song(0)).catch(() => null); } if (!b || snd.st !== n || cur) return; cur = spin(b, n === LMR ? .55 : .8, mus); }
/* for tests */ export const info = () => ({ state: AC?.state, files: Object.keys(bufs), names: bank ? Object.keys(bank.s) : [], voices: voices.length, beds: beds ? Object.keys(beds) : null, chair: !!chair, paused, red: lim?.reduction, shift: { ...shift }, has });

/* writes one song: 0 country, 1 synthwave, 2 bass, 5 the band in the bar */
export function song(kind) {
  const bpm = [118, 104, 76, 0, 0, 132][kind], q = 60 / bpm, bars = 16, len = bars * 4 * q, R = 32000, o = new OfflineAudioContext(2, Math.ceil(len * R), R), out = o.createDynamicsCompressor(), mix = o.createGain(); mix.gain.value = .5; mix.connect(out); out.connect(o.destination);
  /* a little room */ const ir = o.createBuffer(2, R * 1.4, R); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); } const rv = o.createConvolver(); rv.buffer = ir; const rs = o.createGain(); rs.gain.value = kind === 1 ? .3 : .16; rs.connect(rv); rv.connect(mix);
  const nb = o.createBuffer(1, R, R), nd = nb.getChannelData(0); for (let i = 0; i < R; i++) nd[i] = Math.random() * 2 - 1; const chan = (p, wet) => { const n = o.createStereoPanner(); n.pan.value = p; n.connect(mix); if (wet) n.connect(rs); return n; }, bus = { l: chan(-.35, 1), r: chan(.35, 1), c: chan(0, 0), w: chan(0, 1) };
  const env = (g, t, a, d, v) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d); };
  /* plucked string (Karplus-Strong), kept per note */ const strings = new Map(); const pluck = (t, m, v, b, bright = .5, d = 1.4) => { const key = m + ':' + bright; let sb = strings.get(key); if (!sb) { const f = F(m), N = Math.round(R / f), L = Math.round(R * 1.6), a = new Float32Array(L), ring = Float32Array.from({ length: N }, () => Math.random() * 2 - 1); for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) ring[i] = ring[i] * bright + ring[(i + 1) % N] * (1 - bright); let p = 0; for (let i = 0; i < L; i++) { const n = (p + 1) % N; a[i] = ring[p]; ring[p] = (ring[p] + ring[n]) * .4985; p = n; } sb = o.createBuffer(1, L, R); sb.copyToChannel(a, 0); strings.set(key, sb); } const s = o.createBufferSource(), g = o.createGain(); s.buffer = sb; g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t + d * .7, .08); s.connect(g); g.connect(bus[b]); s.start(t); s.stop(Math.min(len, t + d + .3)); };
  const osc = (t, m, d, v, type, cut, b, o2 = {}) => { for (const dt of o2.fat ? [-7, 7] : [0]) { const s = o.createOscillator(), g = o.createGain(), f = o.createBiquadFilter(); s.type = type; s.detune.value = dt; s.frequency.setValueAtTime(F(m + (o2.slide || 0)), t); if (o2.slide) s.frequency.exponentialRampToValueAtTime(F(m), t + (o2.st || .12)); if (o2.vib) { const l = o.createOscillator(), lg = o.createGain(); l.frequency.value = 5.4; lg.gain.value = F(m) * .012; l.connect(lg); lg.connect(s.frequency); l.start(t + .1); l.stop(t + d); } f.type = 'lowpass'; f.Q.value = o2.q || .7; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(90, cut * (o2.close ?? .4)), t + d); env(g, t, o2.a || .008, d, v); s.connect(f); f.connect(g); g.connect(bus[b]); s.start(t); s.stop(Math.min(len, t + d + .05)); } };
  const hit = (t, type, f, d, v, b = 'c', Q = 1) => { const s = o.createBufferSource(), g = o.createGain(), e = o.createBiquadFilter(); s.buffer = nb; e.type = type; e.frequency.value = f; e.Q.value = Q; env(g, t, .002, d, v); s.connect(e); e.connect(g); g.connect(bus[b]); s.start(t, Math.random() * .4); s.stop(Math.min(len, t + d + .03)); };
  const kick = (t, v = .9, lo = 44, d = .3) => { const s = o.createOscillator(), g = o.createGain(); s.frequency.setValueAtTime(150, t); s.frequency.exponentialRampToValueAtTime(lo, t + .1); env(g, t, .003, d, v); s.connect(g); g.connect(bus.c); s.start(t); s.stop(Math.min(len, t + d + .05)); }, snare = (t, v = .4) => { hit(t, 'bandpass', 1900, .17, v, 'w', .6); osc(t, 55, .1, v * .5, 'triangle', 900, 'c'); };
  const rnd = (() => { let s = 77 + kind * 13; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  if (kind === 0 || kind === 5) { /* train beat, boom-chick bass, picked guitar, steel and fiddle */
    const pr = kind === 0 ? [[55, 'M'], [55, 'M'], [60, 'M'], [55, 'M'], [52, 'm'], [60, 'M'], [62, 'M'], [55, 'M']] : [[57, 'M'], [57, 'M'], [62, 'M'], [57, 'M'], [62, 'M'], [57, 'M'], [64, 'M'], [57, 'M']], key = pr[0][0] + 12, sc = [0, 2, 4, 7, 9, 12, 14, 16]; for (let b = 0; b < bars; b++) { const [r, mm] = pr[b % 8], third = mm === 'M' ? 4 : 3, T = b * 4 * q, ch = [r, r + third, r + 7, r + 12, r + 12 + third]; for (let i = 0; i < 4; i++) { const t = T + i * q; if (i % 2 === 0) { kick(t, .7, 52, .2); osc(t, r - 12 + (i ? 7 - 12 : 0), q * .85, .5, 'triangle', 700, 'c'); } else { snare(t, .26); ch.slice(1).forEach((m, k) => pluck(t + k * .006, m, .12, 'l', .35, .22)); } for (let k = 0; k < 4; k++) hit(t + k * q / 4, 'highpass', 7000, .03, k === 2 ? .12 : .055, 'c'); for (const k of [0, .5]) pluck(t + k * q, ch[[0, 2, 1, 3, 2, 4, 3, 2][i * 2 + k * 2]] + 0, .24, 'r', .55, .6); }
      let n = b % 4 === 3 ? 4 : 2; if (b >= (kind === 5 ? 0 : 4)) for (let i = 0; i < 8; i++) if (rnd() < (b % 4 === 3 ? .35 : .72)) { n = Math.max(0, Math.min(7, n + (rnd() * 5 | 0) - 2)); const m = key + sc[n], t = T + i * q / 2; b % 8 < 4 ? osc(t, m, q * (rnd() < .3 ? 1.2 : .5), .085, 'sawtooth', 2600, 'w', { vib: 1, slide: rnd() < .3 ? -2 : 0, close: .8, a: .03 }) : pluck(t, m, .34, 'w', .75, .7); } if (b % 2 === 0) osc(T, r + 12 + third, q * 6, .06, 'sine', 3000, 'l', { slide: -2, st: .5, a: .3, close: .9, vib: 1 }); }
  } else if (kind === 1) { const pr = [[45, 57, 60, 64], [41, 53, 57, 60], [48, 55, 60, 64], [43, 55, 59, 62]], mel = [76, 0, 74, 72, 0, 0, 69, 0, 72, 0, 74, 0, 76, 0, 79, 0, 77, 0, 76, 72, 0, 0, 69, 0, 71, 0, 74, 0, 71, 0, 67, 0]; for (let b = 0; b < bars; b++) { const c = pr[(b >> 1) % 4], T = b * 4 * q; for (let i = 0; i < 4; i++) { const t = T + i * q; if (b > 1) kick(t, .85); if (i % 2 && b > 1) { snare(t, .5); hit(t, 'bandpass', 1500, .3, .16, 'w', .5); } hit(t + q / 2, 'highpass', 8500, .05, .13, 'r'); for (let k = 0; k < 4; k++) osc(t + k * q / 4, c[0] - 12 + (k === 3 ? 12 : 0), q * .23, .3, 'sawtooth', 500 + b * 25, 'c', { q: 5 }); for (let k = 0; k < 4; k++) osc(t + k * q / 4, c[1 + (i * 4 + k) % 3] + 12 + (k === 2 ? 12 : 0), q * .3, .05, 'square', 2200, k % 2 ? 'l' : 'r'); } if (b % 2 === 0) for (const m of c.slice(1)) osc(T, m, q * 8, .06, 'sawtooth', 1300, 'w', { fat: 1, a: .5, close: .9 }); if (b > 7) for (let i = 0; i < 16; i++) { const m = mel[(b % 2) * 16 + i]; if (m) osc(T + i * q / 4, m, q * .7, .1, 'sawtooth', 3200, 'w', { fat: 1, vib: 1 }); } } }
  else { const pr = [38, 38, 34, 36]; for (let b = 0; b < bars; b++) { const r = pr[(b >> 1) % 4], T = b * 4 * q; for (const [k, l] of [[0, .9], [1.5, .4], [2.75, .6]]) { kick(T + k * q, 1, 40, .5); osc(T + k * q, r, q * l * 1.7, .7, 'sine', 400, 'c', { slide: 5, st: .06, close: .9 }); } snare(T + 2 * q, .6); hit(T + 2 * q, 'bandpass', 1200, .22, .3, 'w', .5); for (let i = 0; i < 16; i++) { const roll = b % 4 === 3 && i > 11; hit(T + i * q / 4, 'highpass', 9000, .035, i % 4 === 2 ? .16 : .08, 'r'); if (roll) hit(T + i * q / 4 + q / 8, 'highpass', 9000, .03, .1, 'l'); } const ph = [62, 0, 65, 0, 69, 67, 0, 65]; for (let i = 0; i < 8; i++) if (ph[i] && b > 1) pluck(T + i * q / 2, ph[i] + (b % 4 === 2 ? -4 : b % 4 === 3 ? -2 : 0), .3, i % 2 ? 'l' : 'r', .3, 1.2); if (b % 4 === 0) for (const m of [r + 24, r + 27, r + 31]) osc(T, m, q * 15, .045, 'sawtooth', 700, 'w', { fat: 1, a: 1.2, close: .9 }); } }
  return o.startRendering();
}
let band = null, bandG = null, bandN = 0; export async function barBand(on2) { if (!AC) return; const me = ++bandN; fade(band); band = bandG = null; snd.duck = on2 ? .001 : 1; if (!on2) return; songs.bar ||= song(5); const b = await songs.bar; if (me !== bandN) return; band = spin(b, snd.mus * .9, lim); bandG = band.g; }
