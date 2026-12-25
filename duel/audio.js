/* Sound engine. Only plays the recorded CC0 samples packed in assets/snd (bank.json says where each one sits), it generates nothing.
   Signal path:  voice -> [low-pass] -> [panner] -> own | world bus (ducked by our own shots) -> effects -> master -> limiter -> safety curve
                                      \-> open-deck / hangar convolver (impulses cut from real recordings) -> world
   Positions are [x,y,z] or {x,y,z}, metres. Everything is safe to call before the files are ready: one-shots are dropped, loops start later. */
const BASE = new URL('./assets/snd/', import.meta.url), SOUND = 343, TAU = Math.PI * 2;
const VOICES = 40, PER_NAME = 6;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

let ctx = null, bank = null, ready = false, starting = null, preload = null, node = null, occlude = null, space = 0, musicNow = null, ambOn = false, seq = 0;
const bufs = {}, shift = {}, voices = [], loops = new Set(), amb = [], last = {}, ear = { x: 0, y: 1.6, z: 0, h: 0 };
const vol = { master: 0.8, effects: 1, music: 0.5, world: 0.8, ui: 0.8 }; let muted = false;
try { Object.assign(vol, JSON.parse(localStorage.getItem('duel.vol') || '{}')); muted = localStorage.getItem('duel.mute') === '1'; } catch {}
for (const k of Object.keys(vol)) if (!(vol[k] >= 0 && vol[k] <= 1)) vol[k] = k === 'music' ? 0.5 : 0.8;
const save = () => { try { localStorage.setItem('duel.vol', JSON.stringify(vol)); localStorage.setItem('duel.mute', muted ? '1' : '0'); } catch {} };

// how a sound spreads: ref = distance of full level, roll = how fast it fades, max = not played beyond, pri = kept when voices run out
const KIND = [
  [/\.(close|far|tail)$/, { ref: 14, roll: 0.75, max: 900, pri: 5, send: 0.35 }],
  [/^(crack|whiz|hit\.head|hit|kill|tagOut|start|round|win|lose|matchPoint)$/, { ref: 8, roll: 0.8, max: 400, pri: 6, send: 0.15 }],
  [/^(step|run|cloth|gear|servo|scope)/, { ref: 2.6, roll: 1.25, max: 45, pri: 2, send: 0.12 }],
  [/^(land|slide|jump|chair)/, { ref: 3.5, roll: 1.1, max: 70, pri: 3, send: 0.2 }],
  [/^(thruster|grapple)/, { ref: 6, roll: 0.9, max: 160, pri: 4, send: 0.25 }],
  [/^(hit\.|ricochet|splash|drone)/, { ref: 5, roll: 0.95, max: 160, pri: 3, send: 0.25 }],
  [/^(jet|gull)/, { ref: 60, roll: 0.7, max: 3000, pri: 3, send: 0.1 }],
  [/./, { ref: 2.5, roll: 1.1, max: 50, pri: 2, send: 0.15 }],
], kinds = new Map();
const kindOf = (n) => { let k = kinds.get(n); if (!k) kinds.set(n, k = KIND.find((e) => e[0].test(n))[1]); return k; };

// ---------- start ----------
/** Fetch the files early (before the first click), nothing is decoded yet. */
export function preloadAudio() {
  return preload ||= (async () => { const get = async (u, t) => { const r = await fetch(new URL(u, BASE)); if (!r.ok) throw new Error('sound file ' + u + ' ' + r.status); return r[t](); }; const b = await get('bank.json', 'json'); return { b, get, sfx: get(b.files.sfx.u, 'arrayBuffer'), amb: get(b.files.amb.u, 'arrayBuffer') }; })().catch((e) => { preload = null; throw e; });
}
/** Call from the first click or key press. Safe to call many times. opts.muteKey: key code (default 'KeyM', null = none). opts.ctx: test context. */
export function initAudio(opts = {}) {
  if (starting) { wake(); return starting; }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!opts.ctx && !AC) return Promise.resolve(false);
  ctx = opts.ctx || new AC({ latencyHint: 'interactive' }); graph(); wake();
  if (!opts.ctx) {
    for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { wake(); applyVol(); });
    const mk = opts.muteKey === undefined ? 'KeyM' : opts.muteKey; if (mk) addEventListener('keydown', (e) => { if (e.code === mk && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') && !e.target?.isContentEditable) toggleMute(); });
  }
  return starting = (async () => {
    try {
      const p = await preloadAudio(); bank = p.b; await decode('sfx', await p.sfx);
      const ir = (n) => { const [at, d] = bank.s[n].v[0], s = bufs.sfx, a = Math.round((at + shift.sfx) * s.sampleRate), b = ctx.createBuffer(1, Math.round(d * s.sampleRate), s.sampleRate); b.getChannelData(0).set(s.getChannelData(0).subarray(a, a + b.length)); return b; };
      node.deckIR.buffer = ir('ir.deck'); node.hallIR.buffer = ir('ir.hangar'); ready = true; for (const l of loops) l._start();
      await decode('amb', await p.amb); if (ambOn) startAmb(); if (musicNow) startMusic(); return true;
    } catch (e) { console.warn('audio off:', e.message || e); starting = null; preload = null; return false; }
  })();
}
async function decode(k, ab) {
  const b = await ctx.decodeAudioData(ab), x = b.getChannelData(0), n = Math.min(x.length, b.sampleRate * 0.5 | 0); let p = 0, i = 0; for (let j = 0; j < n; j++) p = Math.max(p, Math.abs(x[j]));
  while (i < n && Math.abs(x[i]) < p * 0.35) i++; // the recorded click at the front shows how much this browser's decoder shifted the file
  shift[k] = p > 0.02 ? i / b.sampleRate - bank.files[k].mark : 0; bufs[k] = b;
}
function wake() { if (ctx && ctx.resume && ctx.state !== 'running' && ctx.state !== 'closed' && !(ctx instanceof (globalThis.OfflineAudioContext || Function))) ctx.resume().catch(() => {}); }
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
function graph() {
  const curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const v = i / 1024 - 1, a = Math.abs(v); curve[i] = Math.sign(v) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
  const safe = ctx.createWaveShaper(); safe.curve = curve; safe.connect(ctx.destination);
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.09; lim.connect(safe);
  const master = gain(0, lim), fx = gain(0, master), music = gain(0, master), own = gain(1, fx), world = gain(1, fx), duckM = gain(1, music), uiB = gain(0, master), ambV = gain(0, world);
  const deckIR = ctx.createConvolver(), hallIR = ctx.createConvolver(), deckOut = gain(0.55, world), hallOut = gain(0, world), send = gain(1); send.connect(deckIR); send.connect(hallIR); deckIR.connect(deckOut); hallIR.connect(hallOut);
  node = { master, fx, music, own, world, duckM, ui: uiB, amb: ambV, deckIR, hallIR, deckOut, hallOut, send, lim }; applyVol(true); setSpace(space);
}

// ---------- volume ----------
function applyVol(now) { if (!node) return; const t = ctx.currentTime, hid = typeof document !== 'undefined' && document.hidden, set = (p, v) => (now ? (p.value = v) : (p.cancelScheduledValues(t), p.setTargetAtTime(v, t, 0.03))); set(node.master.gain, muted || hid ? 0 : vol.master ** 1.6 * 0.62); set(node.fx.gain, vol.effects ** 1.6); set(node.music.gain, vol.music ** 1.6); set(node.amb.gain, (vol.world / 0.8) ** 1.6); set(node.ui.gain, (vol.ui / 0.8) ** 1.6); } // 0.8 is the mixed level of these two
/** setVol('master'|'effects'|'music'|'world' (sea, wind, ship, gulls)|'ui', 0..1), remembered, works before initAudio */
export function setVol(k, v) { if (!(k in vol) || !Number.isFinite(+v)) return; vol[k] = clamp(+v, 0, 1); save(); applyVol(); }
export const getVol = (k) => (k ? vol[k] : { ...vol });
export function toggleMute(on = !muted) { muted = !!on; save(); applyVol(); if (typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent('duel-mute', { detail: muted })); return muted; }
export const isMuted = () => muted;

// ---------- where the listener is ----------
/** Camera position and yaw (forward = sin h, 0, cos h), optional pitch. Every frame. */
export function listener(p, h, pitch = 0) {
  if (Array.isArray(p)) { ear.x = p[0]; ear.y = p[1]; ear.z = p[2]; } else { ear.x = p.x; ear.y = p.y; ear.z = p.z; } ear.h = h; if (!ctx) return;
  const L = ctx.listener, c = Math.cos(pitch), s = Math.sin(pitch), fx = Math.sin(h) * c, fz = Math.cos(h) * c, ux = -Math.sin(h) * s, uz = -Math.cos(h) * s;
  if (L.positionX) { L.positionX.value = ear.x; L.positionY.value = ear.y; L.positionZ.value = ear.z; L.forwardX.value = fx; L.forwardY.value = s; L.forwardZ.value = fz; L.upX.value = ux; L.upY.value = c; L.upZ.value = uz; }
  else { L.setPosition(ear.x, ear.y, ear.z); L.setOrientation(fx, s, fz, ux, c, uz); }
}
/** fn(fromXYZ array, toXYZ array) -> true when the way is clear (phys.clear fits), or a number 0 open .. 1 blocked */
export function setOcclusion(fn) { occlude = fn; }
/** 0 = open deck, 1 = inside the hangar/tower */
export function setSpace(k) { space = clamp(k, 0, 1); if (node) { const t = ctx.currentTime; node.deckOut.gain.setTargetAtTime(0.55 * (1 - space), t, 0.15); node.hallOut.gain.setTargetAtTime(0.8 * space, t, 0.15); } }

const A = [0, 0, 0], B = [0, 0, 0];
function blocked(x, y, z) { if (!occlude) return 0; A[0] = x; A[1] = y; A[2] = z; B[0] = ear.x; B[1] = ear.y; B[2] = ear.z; try { const r = occlude(A, B); return r === true ? 0 : r === false ? 1 : clamp(+r || 0, 0, 1); } catch { return 0; } }
const airCut = (d) => clamp(20000 * Math.exp(-d / 85), 1100, 20000);

// ---------- voices ----------
function pick(name) { const v = bank.s[name].v; if (v.length === 1) return v[0]; let i = Math.random() * v.length | 0; if (i === last[name]) i = (i + 1) % v.length; last[name] = i; return v[i]; } // never the same take twice in a row
function room(name, pri) { // make space for a new voice, false = drop it
  let same = 0, oldest = null, weak = null; for (const v of voices) { if (v.name === name) { same++; if (!oldest || v.id < oldest.id) oldest = v; } if (!weak || v.pri < weak.pri || (v.pri === weak.pri && v.id < weak.id)) weak = v; }
  if (same >= PER_NAME) { oldest.stop(0.03); return true; } if (voices.length < VOICES) return true; if (weak.pri > pri) return false; weak.stop(0.02); return true;
}
/** One-shot. o: p position (none = in our own hands), vol, rate, delay (s), hrtf (enemy), lag false = no speed-of-sound delay, bus 'own'|'world'|'ui'|'amb', send (reverb 0..1), occ false = skip occlusion test */
export function sfx(name, o = {}) {
  if (!ready || !bank.s[name] || ctx.state === 'closed') return null; const k = kindOf(name), e = bank.s[name]; let d = 0, x, y, z;
  if (o.p) { const p = o.p; if (Array.isArray(p)) { x = p[0]; y = p[1]; z = p[2]; } else { x = p.x; y = p.y; z = p.z; } d = Math.hypot(x - ear.x, y - ear.y, z - ear.z); if (!(d <= k.max)) return null; }
  if (!room(name, k.pri)) return null;
  const [at, dur, g] = pick(name), src = ctx.createBufferSource(), rate = clamp((o.rate || 1) * (/^(ui|start|round|win|lose|matchPoint|kill)/.test(name) ? 1 : 0.97 + Math.random() * 0.06), 0.25, 4), nodes = [src];
  src.buffer = bufs[e.f]; src.playbackRate.value = rate; const amp = gain(g * (o.vol ?? 1)); nodes.push(amp); src.connect(amp); let out = amp;
  if (o.p) {
    const occ = o.occ === false || d < 1.5 ? 0 : blocked(x, y, z), cut = airCut(d) * (1 - 0.88 * occ);
    if (cut < 17000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.4; out.connect(f); out = f; nodes.push(f); } if (occ) amp.gain.value *= 1 - 0.45 * occ;
    const pn = ctx.createPanner(); pn.panningModel = o.hrtf ? 'HRTF' : 'equalpower'; pn.distanceModel = 'inverse'; pn.refDistance = k.ref; pn.rolloffFactor = k.roll; pn.maxDistance = 10000; if (pn.positionX) { pn.positionX.value = x; pn.positionY.value = y; pn.positionZ.value = z; } else pn.setPosition(x, y, z); out.connect(pn); out = pn; nodes.push(pn);
  }
  const bus = o.bus || (name.startsWith('ui.') ? 'ui' : o.p ? 'world' : 'own'); out.connect(node[bus]); const s = o.send ?? (bus === 'ui' ? 0 : k.send * (o.p ? 1 + Math.min(1.2, d / 60) : 0.6)); if (s > 0.01) { const sg = gain(s, node.send); out.connect(sg); nodes.push(sg); }
  const t = ctx.currentTime + (o.delay || 0) + (o.p && o.lag !== false && d > 5 ? d / SOUND : 0), v = { name, id: ++seq, pri: k.pri, src, stop(f = 0.04) { if (v.dead) return; v.dead = true; drop(v); const n = ctx.currentTime; amp.gain.cancelScheduledValues(n); amp.gain.setTargetAtTime(0, n, f / 3); try { src.stop(Math.max(n, t) + f * 2); } catch {} } };
  src.onended = () => { v.dead = true; drop(v); for (const n of nodes) n.disconnect(); }; src.start(t, Math.max(0, at + shift[e.f]), dur); voices.push(v); return v;
}
const drop = (v) => { const i = voices.indexOf(v); if (i >= 0) { voices[i] = voices[voices.length - 1]; voices.pop(); } };
/** Interface sound: click, hover, back, confirm, error, equip, count, go */
export const ui = (name) => sfx('ui.' + name) || sfx(name, { bus: 'ui', send: 0 });

// ---------- guns ----------
const GUNS = { longhorn: 1, dmr: 0.7, rattler: 0.5 };
/** A shot of ours (own = true, p optional) or of somebody else at p: close body, distance version and the echo are blended by range. */
export function shot(gun, p, own) {
  if (!ready) return; if (!(gun in GUNS)) gun = 'dmr'; const k = GUNS[gun];
  if (own) { sfx(gun + '.close', { bus: 'own', send: 0.22 * k }); sfx(gun + '.tail', { bus: 'own', send: 0.1 }); duck(k); return; }
  if (!p) return; const x = p.x ?? p[0], y = p.y ?? p[1], z = p.z ?? p[2], d = Math.hypot(x - ear.x, y - ear.y, z - ear.z), far = smooth(12, 95, d);
  if (far < 0.98) sfx(gun + '.close', { p, hrtf: true, vol: Math.sqrt(1 - far) * 0.9 }); if (far > 0.02) sfx(gun + '.far', { p, hrtf: true, vol: Math.sqrt(far) * 1.25 }); sfx(gun + '.tail', { p, vol: 0.8, occ: false });
}
function duck(k) { // our own shot pushes the rest of the world down for a moment
  const t = ctx.currentTime; for (const [n, lo] of [[node.world, 1 - 0.65 * k], [node.duckM, 1 - 0.4 * k]]) { const g = n.gain; g.cancelScheduledValues(t); g.setTargetAtTime(lo, t, 0.006); g.setTargetAtTime(1, t + 0.07 + 0.1 * k, 0.16 + 0.14 * k); }
}
/** Weapon handling by gun: boltOpen, boltClose, magOut, magIn, rack, dry */
export const gunSfx = (gun, part, o) => sfx(gun + '.' + part, o);
/** A round fired from o along unit direction d at `speed` m/s passes our head: supersonic crack or whiz, at the moment it really arrives. len = metres it flies before hitting something. */
export function flyby(o, d, speed = 850, len = 2000) {
  if (!ready) return; const ox = o.x ?? o[0], oy = o.y ?? o[1], oz = o.z ?? o[2], dx = d.x ?? d[0], dy = d.y ?? d[1], dz = d.z ?? d[2], along = (ear.x - ox) * dx + (ear.y - oy) * dy + (ear.z - oz) * dz; if (along < 2 || along > len + 2) return;
  const px = ox + dx * along, py = oy + dy * along, pz = oz + dz * along, miss = Math.hypot(px - ear.x, py - ear.y, pz - ear.z); if (miss > 14) return; const p = [px, py, pz], near = 1 - miss / 14, sup = speed > SOUND * 1.05;
  const wait = along / speed + miss * (sup ? Math.sqrt(1 / SOUND ** 2 - 1 / speed ** 2) : 1 / SOUND); // shock front of a supersonic round / plain sound of a slow one
  if (sup) sfx('crack', { p, delay: wait, lag: false, hrtf: true, vol: 0.35 + 0.65 * near, occ: false }); if (miss < 6) sfx('whiz', { p, delay: wait + (sup ? 0.012 : 0), lag: false, hrtf: true, vol: (sup ? 0.55 : 1) * (1 - miss / 7), occ: false });
}
const RICO = { steel: 0.45, deck: 0.22, cargo: 0.2 };
/** Bullet hits a surface: steel deck glass rubber cargo water, or body */
export function impact(surf, p, vol = 1) { if (!ready) return; const n = 'hit.' + surf; sfx(bank.s[n] ? n : 'hit.steel', { p, vol }); if (Math.random() < (RICO[surf] || 0)) sfx('ricochet', { p, vol: 0.8 * vol, delay: 0.02 }); }
/** Footstep. surf as in deck.js, run = sprinting. enemy = placed with HRTF. */
export function step(surf, run, p, enemy) { const s = surf === 'deck' || surf === 'rubber' ? surf : 'steel'; return sfx((run ? 'run.' : 'step.') + s, p ? { p, hrtf: !!enemy, vol: enemy ? 1.25 : 1 } : undefined); }
/** Landing: v = fall speed m/s, chair = wheelchair */
export function land(surf, v = 5, p, chair) { const s = surf === 'deck' || surf === 'rubber' ? surf : 'steel', a = clamp(v / 9, 0.25, 1.15); return sfx(chair ? (v > 4 ? 'chair.land' : 'chair.bump') : 'land.' + s, { p, vol: a }); }

// ---------- loops ----------
class Loop {
  constructor(name, o) { this.name = name; this.o = { vol: 1, rate: 1, ...o }; this.src = null; this.dead = false; this.v = -1; this.r = -1; loops.add(this); if (ready) this._start(); }
  _start() {
    const e = bank.s[this.name]; if (this.src || this.dead || !e || !bufs[e.f]) return; const [at, d, g] = e.v[0], s = this.src = ctx.createBufferSource(), a = at + shift[e.f], k = kindOf(this.name); this.g = g; s.buffer = bufs[e.f]; s.loop = true; s.loopStart = a; s.loopEnd = a + d; this.amp = gain(0); s.connect(this.amp); let out = this.amp;
    if (this.o.p) { this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; const pn = this.pn = ctx.createPanner(); pn.panningModel = this.o.hrtf ? 'HRTF' : 'equalpower'; pn.distanceModel = 'inverse'; pn.refDistance = k.ref; pn.rolloffFactor = k.roll; out.connect(this.lp); this.lp.connect(pn); out = pn; }
    this.out = out; out.connect(this.o.to || node[this.o.p ? 'world' : 'own']); s.start(ctx.currentTime, a + Math.random() * d * 0.9); this.v = this.r = -1; this.set({});
  }
  /** set({vol, rate, p}) as often as you like */
  set(o) {
    Object.assign(this.o, o); if (!this.src) return this; const t = ctx.currentTime, v = Math.max(0, this.o.vol), r = clamp(this.o.rate, 0.2, 4);
    if (Math.abs(v - this.v) > 0.004) { this.v = v; this.amp.gain.setTargetAtTime(v * this.g, t, 0.05); } if (Math.abs(r - this.r) > 0.004) { this.r = r; this.src.playbackRate.setTargetAtTime(r, t, 0.05); }
    if (this.pn && this.o.p) { const p = this.o.p, x = p.x ?? p[0], y = p.y ?? p[1], z = p.z ?? p[2]; if (this.pn.positionX) { this.pn.positionX.value = x; this.pn.positionY.value = y; this.pn.positionZ.value = z; } else this.pn.setPosition(x, y, z); const f = airCut(Math.hypot(x - ear.x, y - ear.y, z - ear.z)); if (Math.abs(f - (this.f || 0)) > 150) { this.f = f; this.lp.frequency.setTargetAtTime(f, t, 0.08); } } return this;
  }
  stop(f = 0.12) { if (this.dead) return; this.dead = true; loops.delete(this); if (!this.src) return; const t = ctx.currentTime; this.amp.gain.cancelScheduledValues(t); this.amp.gain.setTargetAtTime(0, t, f / 3); this.src.stop(t + f * 2); this.src.onended = () => { this.out.disconnect(); this.amp.disconnect(); this.lp?.disconnect(); }; }
}
/** Endless sound: const l = loop('chair.roll', {p, vol, rate, hrtf}); l.set({...}); l.stop() */
export const loop = (name, o = {}) => new Loop(name, o);
/** The whole wheelchair in one object. tick(speed m/s, {p, ground, jet, turn}) each frame. own = our chair (no position). */
export function chairSound(own, p) {
  const o = own ? {} : { p: p || [0, 0, 0], hrtf: true }, mk = (n) => loop(n, { ...o, vol: 0 }), roll = mk('chair.roll'), motor = mk('chair.motor'), hum = mk('chair.hum'), jet = mk('chair.jet'), all = [roll, motor, hum, jet];
  const m = { vol: 0, rate: 1 }; return {
    tick(speed, s = {}) { const v = Math.abs(speed), g = s.ground === false ? 0 : 1, turn = Math.min(1, Math.abs(s.turn || 0)); if (s.p) m.p = s.p; const put = (l, vol, rate) => { m.vol = vol; m.rate = rate; l.set(m); };
      put(roll, g * smooth(0.1, 6, v) * 1.1, 0.65 + Math.min(1, v / 9) * 0.75); put(motor, Math.min(1, smooth(0.05, 4, v) * (g ? 0.8 : 0.35) + turn * 0.3), 0.55 + Math.min(1, v / 9) * 0.8 + turn * 0.08); put(hum, 0.7, 1 + Math.min(0.2, v / 40)); put(jet, s.jet ? 1 : 0, 1); },
    stop() { all.forEach((l) => l.stop()); } };
}

// ---------- ambience and music ----------
let gullT = 0;
/** Sea, wind over the deck and the ship's engines, gulls now and then. ambience(true|false) */
export function ambience(on) { ambOn = !!on; if (!ambOn) { amb.splice(0).forEach((l) => l.stop(0.8)); clearTimeout(gullT); } else if (ready && bufs.amb) startAmb(); }
function startAmb() { if (amb.length) return; for (const n of ['amb.sea', 'amb.wind', 'amb.ship']) amb.push(new Loop(n, { to: node.amb })); if (typeof document !== 'undefined') gull(); }
function gull() { clearTimeout(gullT); gullT = setTimeout(() => { if (!ambOn) return; const a = Math.random() * TAU; if (!document.hidden) sfx('gull', { p: [ear.x + Math.sin(a) * 70, ear.y + 25, ear.z + Math.cos(a) * 70], vol: 1.4, occ: false, bus: 'amb', send: 0 }); gull(); }, 9000 + Math.random() * 22000); }
/** Wind and sea follow where we stand: height above deck in metres, speed m/s */
export function ambienceMix(height = 0, speed = 0) { if (amb.length < 3) return; const i = 1 - 0.7 * space; amb[0].set({ vol: i * clamp(1 - height / 60, 0.5, 1) }); amb[1].set({ vol: i * clamp(0.7 + height / 25 + speed / 22, 0.6, 1.9), rate: clamp(0.95 + speed / 60, 0.9, 1.25) }); amb[2].set({ vol: 0.8 + 0.8 * space }); }
let musicLoop = null, musicFile = null;
/** music('menu' | 'tension' | null). The file is only loaded when first asked for. */
export function music(name) { const n = name ? 'music.' + name : null; if (n === musicNow) return; musicNow = n; musicLoop?.stop(0.9); musicLoop = null; if (n && ready) startMusic(); }
async function startMusic() { const n = musicNow; if (!n || musicLoop || !bank.s[n]) return; try { if (!bufs.music) await (musicFile ||= preload.then((p) => p.get(bank.files.music.u, 'arrayBuffer')).then((b) => decode('music', b))); } catch { musicFile = null; return; } if (musicNow === n && !musicLoop) musicLoop = new Loop(n, { to: node.duckM }); }
/** Jet passes overhead: from a to b in s seconds */
export function jet(a, b, s = 5) { const v = sfx('jet', { p: [(a.x ?? a[0]) * 0.5 + (b.x ?? b[0]) * 0.5, (a.y ?? a[1]) * 0.5 + (b.y ?? b[1]) * 0.5, (a.z ?? a[2]) * 0.5 + (b.z ?? b[2]) * 0.5], occ: false, lag: false, rate: clamp(5 / s, 0.7, 1.5) }); return v; }
/** For tests and the options page */
export const audioInfo = () => ({ ready, state: ctx?.state, voices: voices.length, loops: loops.size, shift: { ...shift }, names: bank ? Object.keys(bank.s) : [], muted, vol: { ...vol }, reduction: node?.lim.reduction });
