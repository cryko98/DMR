// All sound for the game. Effects and beds are layered from real CC0 recordings (assets/sfx, see SOURCES.md
// there); music, UI and energy layers are synthesised live. Until a recording is ready, or if it fails to
// load, the synthesised version of the same effect plays instead.
// Graph: music / fx / loops -> pre -> slow-motion lowpass -> compressor -> soft clip -> master -> out
//        sends -> one shared convolution reverb -> pre
// Every public call is wrapped: a sound error can never reach the game.

const LOOK = 0.25;        // music look-ahead, seconds
const MAX_VOICES = 28;    // live sfx cap
const MUSIC_LEVEL = 0.82; // music sits under the effects

let ctx = null, failed = false;
let pre, slowLP, fxLP, muffled = 0, master, musicBus, musicDuck, musicDip, musicSend, fxBus, fxSend, loopBus;
let white, brown;
let wanted = 'off', cur = null, slowV = 0, duckEnd = 0;
let fading = [];          // old tracks ringing out
const live = [];          // live sfx: { v, vol, t, end }
const lastAt = {};        // per-name spam guard
const loops = {};         // name -> { level, sent, node, idleAt }
const shapes = {};

const volume = { master: 0.8, music: 0.6, fx: 0.9 };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (x, d) => (Number.isFinite(x) ? x : d);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const safe = (fn) => (...a) => { try { return fn(...a); } catch (e) { /* sound must never break the game */ } };
const glide = (param, v, tau = 0.05) => param.setTargetAtTime(v, ctx.currentTime, tau);

/* ------------------------------------------------------------------ setup */

function gain(v, to) {
  const g = ctx.createGain();
  g.gain.value = v;
  if (to) g.connect(to);
  return g;
}

function biquad(type, f, q) {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = clamp(f, 10, 20000);
  b.Q.value = q;
  return b;
}

function shaper(amount) {
  if (!shapes[amount]) {
    const c = new Float32Array(1024);
    const n = Math.tanh(amount);
    for (let i = 0; i < 1024; i++) c[i] = Math.tanh(((i / 1023) * 2 - 1) * amount) / n;
    shapes[amount] = c;
  }
  const w = ctx.createWaveShaper();
  w.curve = shapes[amount];
  return w;
}

function makeNoise() {
  const n = Math.floor(ctx.sampleRate * 2);
  white = ctx.createBuffer(1, n, ctx.sampleRate);
  brown = ctx.createBuffer(1, n, ctx.sampleRate);
  const w = white.getChannelData(0), b = brown.getChannelData(0);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const r = Math.random() * 2 - 1;
    w[i] = r;
    y = (y + 0.03 * r) / 1.03;
    b[i] = y * 4;
  }
}

// Stereo noise tail that gets darker as it decays: a wide, wet street at night.
function makeImpulse(seconds) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const a = 0.75 * Math.pow(1 - k, 1.5) + 0.03;
      y += a * ((Math.random() * 2 - 1) - y);
      d[i] = y * Math.pow(1 - k, 3.2) * Math.min(1, i / (sr * 0.004));
    }
    for (let e = 0; e < 7; e++) {                       // early reflections
      const at = Math.floor(sr * rand(0.008, 0.07));
      if (at < n) d[at] += rand(-0.6, 0.6);
    }
  }
  return buf;
}

function build() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { failed = true; return; }
  ctx = new AC({ latencyHint: 'interactive' });

  master = gain(volume.master, ctx.destination);

  const clip = ctx.createWaveShaper();                  // linear below .7, rounded above
  const cv = new Float32Array(2048);
  for (let i = 0; i < 2048; i++) {
    const x = (i / 2047) * 2 - 1, a = Math.abs(x);
    cv[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
  }
  clip.curve = cv;
  clip.connect(master);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 5;   // lets the hit through, then holds
  comp.attack.value = 0.008; comp.release.value = 0.16;
  comp.connect(clip);

  slowLP = biquad('lowpass', 20000, 0.5);
  slowLP.connect(comp);
  pre = gain(0.62, slowLP);

  makeNoise();
  const phone = Math.min(window.innerWidth || 1000, window.innerHeight || 1000) < 500;
  const verb = ctx.createConvolver();
  verb.buffer = makeImpulse(phone ? 1.6 : 2.4);
  verb.connect(gain(0.9, pre));

  musicDip = gain(MUSIC_LEVEL, pre);                    // big hits push the music down for a moment
  musicDuck = gain(1, musicDip);
  musicBus = gain(volume.music, musicDuck);
  // The music send copies volume and duck so reverb follows the music level.
  musicSend = gain(volume.music, verb);
  fxLP = biquad('lowpass', muffled ? 20000 * Math.pow(0.02, muffled) : 20000, 0.5); fxLP.connect(pre); // no air: effects sound through the suit
  fxBus = gain(volume.fx, fxLP);
  fxSend = gain(volume.fx, verb);
  loopBus = gain(1, fxBus);

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', safe(() => {
      const p = document.hidden ? ctx.suspend() : ctx.resume();
      if (p && p.catch) p.catch(() => {});
    }));
  }
}

/* ------------------------------------------------------------- recordings */

// name -> number of variations, in loading order (first needed first)
const FILES = [
  ['rainLoop', 0], ['click', 1], ['step', 5], ['servoLoop', 0], ['servo', 4], ['boot', 1], ['humLoop', 0], ['door', 1],
  ['whoosh', 4], ['punch', 4], ['punchHeavy', 3], ['shot', 4], ['shotHit', 4], ['clang', 4], ['spark', 3], ['explode', 3],
  ['hurt', 3], ['enemyShot', 2], ['shatter', 2], ['lampOn', 2], ['grab', 1], ['throw', 2], ['dash', 2], ['slam', 2],
  ['explodeBig', 2], ['crystal', 1], ['stomp', 3], ['roar', 2], ['catch', 1], ['fail', 1], ['ratchet', 1], ['hoverLoop', 0],
];
// Seamless length in seconds. Each loop file holds this plus 0.3 s of its own beginning, so the loop can
// run from 0.1 s to 0.1 s + length and never touches the silence that mp3 adds at the edges.
const LOOP_LEN = { rainLoop: 13, servoLoop: 1.9, hoverLoop: 2, humLoop: 5 };
const bank = {};          // name -> [{ buf, skip }]
const lastPick = {};
let loading = false;

const decode = (data) => new Promise((ok, no) => {      // callback form too, for older Safari
  const p = ctx.decodeAudioData(data, ok, no);
  if (p && p.then) p.then(ok, no);
});

async function loadOne(name, file) {
  for (let go = 0; go < 2; go++) {
    try {
      const r = await fetch(new URL('./assets/sfx/' + file + '.mp3', import.meta.url));
      if (!r.ok) throw new Error(r.status);
      const buf = await decode(await r.arrayBuffer());
      const d = buf.getChannelData(0), max = Math.min(d.length, buf.sampleRate * 0.12);
      let i = 0;
      while (i < max && Math.abs(d[i]) < 0.004) i++;    // mp3 padding: skip it so the hit is on time
      (bank[name] || (bank[name] = [])).push({ buf, skip: i < max ? Math.max(0, i / buf.sampleRate - 0.0005) : 0 });
      refreshLoops(name);
      return;
    } catch (e) { /* once more, then stay with the synthesised version */ }
  }
}

function loadBank() {
  if (loading || typeof fetch !== 'function') return;
  loading = true;
  const list = [];
  for (const [name, n] of FILES) {
    if (!n) list.push([name, name]);
    else for (let i = 1; i <= n; i++) list.push([name, name + i]);
  }
  const next = () => { const j = list.shift(); if (j) loadOne(...j).then(next, next); };
  for (let i = 0; i < 4; i++) next();
}

// A random variation, never the same one twice in a row.
function pickSample(name) {
  const a = bank[name];
  if (!a) return null;
  let i = (Math.random() * a.length) | 0;
  if (a.length > 1 && i === lastPick[name]) i = (i + 1) % a.length;
  lastPick[name] = i;
  return a[i];
}

/* ----------------------------------------------------------------- voices */

// One sound made of several layers. Frees all its nodes when the last source ends.
class Voice {
  constructor(dest, t, pitch = 1) {
    this.dest = dest; this.t = t; this.p = pitch;
    this.nodes = []; this.srcs = []; this.left = 0; this.end = t; this.onfree = null;
  }

  add(n) { this.nodes.push(n); return n; }

  play(src, t0, t1, offset) {
    this.nodes.push(src); this.srcs.push(src);
    if (offset === undefined) src.start(t0); else src.start(t0, offset);
    src.stop(t1);
    this.left++;
    this.end = Math.max(this.end, t1);
    src.onended = () => { if (--this.left <= 0) this.free(); };
  }

  free() {
    for (const n of this.nodes) { try { n.disconnect(); } catch (e) { /* already gone */ } }
    this.nodes = []; this.srcs = [];
    const f = this.onfree; this.onfree = null;
    if (f) f();
  }

  stop(at) { for (const s of this.srcs) { try { s.stop(at); } catch (e) { /* ended */ } } }

  // Shared chain: [filter | formants] -> [drive] -> envelope gain -> dest. Returns input nodes and end time.
  // L: t delay, a attack, h hold, d decay, g peak, ft/f.../q filter, form formant list, drive amount
  chain(L, filt) {
    const t0 = this.t + (L.t || 0), a = L.a || 0.002, h = L.h || 0, d = L.d || 0.1;
    const peak = Math.max(0.0002, L.g === undefined ? 0.3 : L.g);
    const g = this.add(gain(0, this.dest));
    g.gain.setValueAtTime(0.0001, t0);
    if (L.swell) g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    else g.gain.linearRampToValueAtTime(peak, t0 + a);
    if (h) g.gain.setValueAtTime(peak, t0 + a + h);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + h + d);
    const len = a + h + d;
    let into = g;
    if (L.drive) { into = this.add(shaper(L.drive)); into.connect(g); }
    let inputs = [into];
    if (L.form) {
      inputs = L.form.map((f) => {
        const b = this.add(biquad('bandpass', f, L.fq || 4));
        b.connect(into);
        return b;
      });
    } else if (filt) {
      const b = this.add(biquad(filt.type, filt.f, filt.q));
      if (filt.to) {
        b.frequency.setValueAtTime(clamp(filt.f, 10, 20000), t0);
        b.frequency.exponentialRampToValueAtTime(clamp(filt.f * filt.to, 10, 20000), t0 + (filt.time || len));
      }
      b.connect(into);
      inputs = [b];
    }
    return { inputs, t0, t1: t0 + len + 0.02, len };
  }

  // Oscillator layer. f number or list, to = pitch ratio at the end, time = sweep time,
  // fm [ratio, index, decay], wob [hz, cents], det = alternating detune, lp / lpTo / q lowpass
  tone(L) {
    const c = this.chain(L, L.lp ? { type: 'lowpass', f: L.lp, to: L.lpTo, q: L.q || 0.8, time: L.lpTime } : null);
    const fs = Array.isArray(L.f) ? L.f : [L.f];
    let mod = null, wob = null;
    if (L.fm) {
      const f0 = fs[0] * this.p, o = ctx.createOscillator();
      o.frequency.value = clamp(f0 * L.fm[0], 1, 20000);
      mod = this.add(gain(f0 * L.fm[1]));
      mod.gain.setValueAtTime(f0 * L.fm[1], c.t0);
      mod.gain.exponentialRampToValueAtTime(0.01, c.t0 + (L.fm[2] || c.len));
      o.connect(mod);
      this.play(o, c.t0, c.t1);
    }
    if (L.wob) {
      const o = ctx.createOscillator();
      o.frequency.value = L.wob[0];
      wob = this.add(gain(L.wob[1]));
      o.connect(wob);
      this.play(o, c.t0, c.t1);
    }
    fs.forEach((f, i) => {
      const o = ctx.createOscillator(), f0 = clamp(f * this.p, 1, 20000);
      o.type = L.type || 'sine';
      o.frequency.setValueAtTime(f0, c.t0);
      if (L.to) o.frequency.exponentialRampToValueAtTime(clamp(f0 * L.to, 1, 20000), c.t0 + (L.time || c.len));
      if (L.det) o.detune.value = (i % 2 ? 1 : -1) * L.det;
      if (mod) mod.connect(o.frequency);
      if (wob) wob.connect(o.detune);
      for (const n of c.inputs) o.connect(n);
      this.play(o, c.t0, c.t1);
    });
    return this;
  }

  // Noise layer. ft filter type, f cutoff, to = cutoff ratio at the end, q, dark = brown noise
  noise(L) {
    const c = this.chain(L, { type: L.ft || 'bandpass', f: L.f * this.p, to: L.to, q: L.q || 0.8, time: L.time });
    const s = ctx.createBufferSource();
    s.buffer = L.dark ? brown : white;
    s.loop = true;
    for (const n of c.inputs) s.connect(n);
    this.play(s, c.t0, c.t1, Math.random() * 1.8);
    return this;
  }

  // Recorded layer: g gain, t delay, rate extra pitch ratio. Silent if the file is not loaded.
  sample(name, g = 1, t = 0, rate = 1) {
    const b = pickSample(name);
    if (!b) return this;
    const s = ctx.createBufferSource(), r = clamp(this.p * rate, 0.1, 6), t0 = this.t + t;
    s.buffer = b.buf;
    s.playbackRate.value = r;
    s.connect(g === 1 ? this.dest : this.add(gain(g, this.dest)));
    this.play(s, t0, t0 + (b.buf.duration - b.skip) / r, b.skip);
    return this;
  }
}

/* -------------------------------------------------------------------- sfx */

// Building blocks
const thud = (v, f, d, g, t = 0) => v.tone({ f, to: 0.35, time: d * 0.6, d, g, t });
const tick = (v, f, g, t = 0, d = 0.02) => v.noise({ f, q: 1.2, d, g, t });
const metal = (v, f, d, g, t = 0) => v
  .tone({ f: [f, f * 2.76, f * 5.4], d: d * 0.6, g: g * 0.35, t })
  .tone({ f: f * 1.48, fm: [1.414, 3.2, d * 0.5], d, g: g * 0.6, t });
const glass = (v, n, lo, hi, spread, g) => {
  for (let i = 0; i < n; i++) v.tone({ f: rand(lo, hi), d: rand(0.08, 0.4), g: g * rand(0.4, 1), t: Math.pow(Math.random(), 1.6) * spread });
};
const debris = (v, n, from, to, g) => {
  for (let i = 0; i < n; i++) v.noise({ f: rand(500, 3800), q: 3, d: rand(0.03, 0.09), g: g * rand(0.3, 1), t: rand(from, to) });
};
const blast = (v, size, g) => {
  tick(v, 3200, g * 0.8, 0, 0.03);
  v.tone({ f: 130, to: 0.2, time: size * 0.5, d: size, g: g * 0.9 });
  v.noise({ dark: 1, ft: 'lowpass', f: 3200, to: 0.03, a: 0.004, d: size * 1.3, g, drive: 3 });
  v.noise({ f: 900, to: 0.25, q: 0.6, d: size * 0.5, g: g * 0.5 });
};

// g level, r reverb send, j random pitch spread, go(v) adds the layers
const SFX = {
  // chapter four: a jet push, a burst of steam, one second of the countdown, a tank filling
  jet: (v) => v.noise({ ft: 'lowpass', f: 2600, to: 0.18, a: 0.02, h: 0.12, d: 0.75, g: 0.5 }).noise({ dark: true, f: 300, a: 0.01, d: 0.8, g: 0.6 }).tone({ type: 'sawtooth', f: 90, to: 1.9, time: 0.3, a: 0.02, d: 0.55, g: 0.12, lp: 700 }),
  steam: (v) => v.noise({ ft: 'highpass', f: 1900, a: 0.03, h: 0.5, d: 1.1, g: 0.3 }).noise({ f: 800, to: 0.5, a: 0.05, h: 0.3, d: 1.2, g: 0.22 }),
  tick: (v) => v.tone({ f: 988, d: 0.16, g: 0.16 }).tone({ f: 494, d: 0.3, g: 0.14 }),
  ignite: (v) => v.noise({ dark: true, f: 240, a: 0.25, h: 1.2, d: 3.2, g: 1, drive: 2 }).noise({ ft: 'lowpass', f: 900, a: 0.4, h: 1, d: 3, g: 0.5 }).tone({ f: 38, to: 0.7, a: 0.1, h: 1, d: 3, g: 0.6 }),
  bladeOn: { g: 0.6, r: 0.25, go(v) {
    v.noise({ f: 900, to: 5, q: 1.2, a: 0.02, d: 0.35, g: 0.5, time: 0.3 });
    v.tone({ type: 'sawtooth', f: [92, 138.5], to: 1.35, time: 0.3, det: 9, a: 0.03, h: 0.15, d: 0.5, g: 0.3, lp: 500, lpTo: 6, lpTime: 0.25 });
    v.tone({ f: 1480, to: 1.6, time: 0.3, fm: [3.01, 2, 0.3], d: 0.4, g: 0.1 });
  } },
  bladeOff: { g: 0.5, r: 0.25, go(v) {
    v.noise({ f: 3600, to: 0.12, q: 1.2, d: 0.35, g: 0.4, time: 0.35 });
    v.tone({ type: 'sawtooth', f: [124, 186], to: 0.35, time: 0.4, det: 9, h: 0.05, d: 0.45, g: 0.26, lp: 2600, lpTo: 0.12, lpTime: 0.35 });
  } },
  deflect: { g: 0.9, r: 0.35, j: 0.08, go(v) {
    tick(v, 4200, 0.9, 0, 0.03);
    v.tone({ f: 1250, to: 0.5, time: 0.25, fm: [2.76, 4, 0.1], d: 0.45, g: 0.35 });
    v.noise({ f: 5200, to: 0.3, q: 2, d: 0.28, g: 0.6 });
    thud(v, 150, 0.14, 0.6);
  } },
  slash: { g: 0.8, r: 0.18, j: 0.08, go(v) {
    v.noise({ f: 2600, to: 0.35, q: 1.1, a: 0.005, d: 0.24, g: 0.75, drive: 3 });
    v.noise({ f: 6400, to: 0.5, q: 3, d: 0.32, g: 0.35 });
    v.tone({ type: 'sawtooth', f: [138, 207], to: 0.6, d: 0.22, g: 0.3, lp: 3200, lpTo: 0.15 });
  } },
  swing: { g: 0.5, r: 0.1, j: 0.1, go(v) {
    v.tone({ type: 'sawtooth', f: [118, 177], to: 1.55, time: 0.12, det: 10, a: 0.06, d: 0.22, g: 0.4, lp: 900, lpTo: 2.6, lpTime: 0.1 });
    v.noise({ f: 1400, to: 2.2, q: 1, a: 0.06, d: 0.2, g: 0.4 });
  } },
  step: { g: 0.5, r: 0.08, j: 0.08, go(v) {
    thud(v, 105, 0.16, 0.8);
    v.noise({ ft: 'lowpass', f: 700, to: 0.3, d: 0.09, g: 0.5 });
    v.tone({ f: 310, fm: [1.41, 2, 0.04], d: 0.07, g: 0.12, t: 0.015 });
  } },
  punch: { g: 0.75, r: 0.12, j: 0.07, go(v) {
    tick(v, 2400, 0.6);
    thud(v, 190, 0.18, 0.9);
    v.noise({ f: 800, to: 0.4, d: 0.11, g: 0.6 });
    v.tone({ f: 420, fm: [1.41, 2.5, 0.06], d: 0.12, g: 0.16 });
  } },
  punchHeavy: { g: 0.95, r: 0.25, j: 0.05, go(v) {
    tick(v, 2000, 0.8, 0, 0.03);
    v.tone({ f: 150, to: 0.22, time: 0.25, d: 0.45, g: 1 });
    v.noise({ dark: 1, ft: 'lowpass', f: 2200, to: 0.1, d: 0.35, g: 0.9, drive: 3 });
    metal(v, 210, 0.5, 0.4, 0.008);
  } },
  shot: { g: 0.5, r: 0.14, j: 0.05, go(v) {
    tick(v, 5000, 0.5, 0, 0.012);
    v.tone({ type: 'sawtooth', f: 1500, to: 0.12, time: 0.12, d: 0.16, g: 0.4, lp: 5000, lpTo: 0.2 });
    v.tone({ f: 760, to: 0.2, fm: [2.5, 3, 0.07], d: 0.14, g: 0.4 });
    thud(v, 160, 0.1, 0.5);
  } },
  shotHit: { g: 0.5, r: 0.12, j: 0.1, go(v) {
    tick(v, 3600, 0.7, 0, 0.03);
    v.tone({ f: 950, to: 0.5, fm: [1.73, 3, 0.05], d: 0.13, g: 0.3 });
    v.noise({ ft: 'highpass', f: 4000, d: 0.14, g: 0.18, t: 0.02 });
  } },
  clang: { g: 0.6, r: 0.35, j: 0.08, go(v) {
    tick(v, 4200, 0.6);
    metal(v, 330, 1.0, 0.7);
    thud(v, 170, 0.12, 0.4);
  } },
  grab: { g: 0.6, r: 0.25, j: 0.04, go(v) {
    v.tone({ f: [110, 165], to: 1.9, a: 0.18, d: 0.3, g: 0.5, fm: [0.5, 1.2, 0.45] });
    v.noise({ f: 500, to: 5, q: 2.5, a: 0.2, d: 0.2, g: 0.35 });
    tick(v, 1800, 0.35, 0.2);
  } },
  throw: { g: 0.75, r: 0.25, j: 0.05, go(v) {
    v.noise({ f: 1900, to: 0.18, q: 1.1, a: 0.03, d: 0.4, g: 0.8 });
    v.tone({ f: 320, to: 0.2, fm: [0.5, 1.5, 0.3], d: 0.35, g: 0.5 });
    thud(v, 130, 0.25, 0.7);
  } },
  dash: { g: 0.6, r: 0.18, j: 0.06, go(v) {
    v.noise({ f: 600, to: 5, q: 1, a: 0.05, d: 0.28, g: 0.7, time: 0.15 });
    v.tone({ type: 'sawtooth', f: 90, to: 2.2, time: 0.15, a: 0.01, d: 0.26, g: 0.3, lp: 900 });
    thud(v, 110, 0.14, 0.5);
  } },
  slam: { g: 1, r: 0.4, j: 0.04, go(v) {
    blast(v, 0.8, 0.85);
    metal(v, 120, 0.7, 0.35, 0.01);
    debris(v, 5, 0.12, 0.6, 0.25);
  } },
  hurt: { g: 0.7, r: 0.15, j: 0.06, go(v) {
    thud(v, 210, 0.2, 0.7);
    v.tone({ type: 'sawtooth', f: [233, 247], to: 0.5, d: 0.28, g: 0.3, lp: 1800, drive: 3 });
    v.noise({ f: 2600, q: 2, d: 0.12, g: 0.4 });
    tick(v, 5200, 0.3, 0.09);
  } },
  enemyShot: { g: 0.5, r: 0.25, j: 0.07, go(v) {
    v.tone({ f: 620, to: 0.35, fm: [3.03, 4, 0.2], d: 0.3, g: 0.4 });
    v.tone({ type: 'square', f: 155, to: 0.5, d: 0.22, g: 0.2, lp: 1400 });
    glass(v, 2, 2600, 4200, 0.05, 0.12);
  } },
  explode: { g: 0.9, r: 0.35, j: 0.08, go(v) { blast(v, 0.9, 0.9); debris(v, 5, 0.15, 0.8, 0.22); } },
  explodeBig: { g: 1.1, r: 0.55, j: 0.05, go(v) {
    blast(v, 1.9, 1);
    v.tone({ f: 52, to: 0.55, a: 0.02, d: 2.2, g: 0.7 });
    v.noise({ dark: 1, ft: 'lowpass', f: 420, to: 0.3, a: 0.25, d: 2.2, g: 0.7 });
    debris(v, 8, 0.2, 1.6, 0.25);
  } },
  shatter: { g: 0.7, r: 0.4, j: 0.06, go(v) {
    v.noise({ ft: 'highpass', f: 3000, d: 0.16, g: 0.7 });
    v.tone({ f: 1250, fm: [2.76, 4, 0.1], d: 0.3, g: 0.3 });
    thud(v, 180, 0.12, 0.45);
    glass(v, 9, 1900, 7200, 0.55, 0.2);
  } },
  crystal: { g: 0.6, r: 0.6, j: 0.04, go(v) {
    v.noise({ f: 6000, to: 0.12, q: 2, a: 0.5, d: 0.8, g: 0.3 });
    v.tone({ f: [587, 880, 1319], to: 0.5, a: 0.25, d: 1.1, g: 0.14, wob: [7, 25] });
    for (let i = 0; i < 8; i++) v.tone({ f: 4200 * Math.pow(0.84, i) * rand(0.96, 1.04), d: 0.3, g: 0.13, t: i * 0.09 });
  } },
  boot: { g: 0.8, r: 0.35, j: 0.01, go(v) {
    tick(v, 1800, 0.6); tick(v, 2600, 0.5, 0.16); tick(v, 1500, 0.5, 0.42);
    v.tone({ f: 38, to: 2, a: 0.6, h: 1.5, d: 0.9, g: 0.7, time: 2.4 });
    v.tone({ type: 'sawtooth', f: [73.4, 73.4, 110], det: 8, a: 1.2, h: 1, d: 0.8, g: 0.3, lp: 120, lpTo: 22, lpTime: 2.5 });
    v.tone({ f: 180, to: 5.5, time: 2.3, a: 0.9, h: 1.2, d: 0.4, g: 0.1, fm: [1.01, 0.6, 2.4] });
    [[0.8, 587], [1.05, 698], [1.3, 880]].forEach(([t, f]) => v.tone({ type: 'triangle', f, h: 0.05, d: 0.12, g: 0.13, t }));
    v.noise({ f: 300, to: 12, a: 1.9, d: 0.3, g: 0.25, swell: 1, t: 0.3 });
    thud(v, 140, 0.6, 0.9, 2.45);
    v.tone({ type: 'triangle', f: [293.7, 440, 587.3], d: 0.9, g: 0.2, t: 2.45 });
  } },
  spark: { g: 0.4, r: 0.15, j: 0.15, go(v) {
    for (let i = 0; i < 5; i++) v.noise({ ft: 'highpass', f: rand(2500, 6000), d: rand(0.01, 0.04), g: rand(0.3, 0.8), t: i * rand(0.015, 0.04) });
    v.tone({ type: 'square', f: 120, wob: [55, 900], d: 0.12, g: 0.18, lp: 4500 });
  } },
  door: { g: 1.1, r: 0.5, j: 0.03, go(v) {
    blast(v, 1.4, 1);
    metal(v, 95, 1.6, 0.6, 0.01);
    metal(v, 174, 0.6, 0.35, 0.55);
    metal(v, 142, 0.7, 0.28, 0.9);
    v.noise({ f: 1400, q: 0.7, a: 0.05, d: 0.9, g: 0.3, t: 0.1 });
    debris(v, 6, 0.3, 1.4, 0.25);
  } },
  roar: { g: 1, r: 0.55, j: 0.05, go(v) {
    v.tone({ type: 'sawtooth', f: [68, 71, 102], to: 0.62, time: 1.9, wob: [23, 130], a: 0.14, h: 0.8, d: 1, g: 1, form: [260, 620, 1250], fq: 2.5, drive: 5 });
    v.noise({ f: 750, to: 0.45, q: 0.9, a: 0.12, h: 0.6, d: 1, g: 0.5, drive: 3 });
    v.tone({ f: 48, to: 0.7, a: 0.1, h: 0.8, d: 1, g: 0.7 });
    v.tone({ f: 410, to: 0.4, fm: [0.27, 1.5, 1.6], a: 0.25, d: 1.5, g: 0.16 });
  } },
  horn: { g: 0.8, r: 0.6, j: 0.01, go(v) {                 // a truck's air horn
    v.tone({ type: 'sawtooth', f: [185, 233, 277, 370], det: 6, a: 0.05, h: 0.85, d: 0.35, g: 0.3, lp: 1900, form: [520, 900], fq: 1.2, drive: 2 });
    v.noise({ f: 1400, q: 0.6, a: 0.04, h: 0.8, d: 0.3, g: 0.05 });
  } },
  stomp: { g: 1, r: 0.35, j: 0.05, go(v) {
    v.tone({ f: 85, to: 0.35, time: 0.3, d: 0.7, g: 1 });
    v.noise({ dark: 1, ft: 'lowpass', f: 1300, to: 0.1, d: 0.5, g: 0.9, drive: 2 });
    metal(v, 88, 0.6, 0.3, 0.02);
    debris(v, 3, 0.1, 0.35, 0.2);
  } },
  warn: { g: 0.45, r: 0.15, j: 0.005, go(v) {
    for (const t of [0, 0.13]) v.tone({ type: 'square', f: [932, 1319], h: 0.05, d: 0.06, g: 0.25, lp: 3200, t });
  } },
  catch: { g: 0.95, r: 0.6, j: 0.02, go(v) {
    v.noise({ f: 4500, to: 0.06, q: 1.4, a: 0.01, d: 0.7, g: 0.6 });
    v.tone({ f: 220, to: 0.17, time: 0.9, d: 1.5, g: 0.9 });
    v.tone({ f: [587, 880], a: 0.08, d: 1.3, g: 0.14, wob: [5, 12] });
    metal(v, 260, 0.9, 0.3, 0.02);
  } },
  still: { g: 0.9, r: 0.7, j: 0.01, go(v) {
    v.tone({ f: [49, 51.9, 73.4], to: 0.92, time: 2.4, a: 0.35, h: 0.9, d: 1.6, g: 0.5 });
    v.noise({ f: 420, to: 0.35, q: 1.2, a: 0.5, d: 1.6, g: 0.16 });
    v.tone({ type: 'sawtooth', f: [98, 103.8], to: 0.94, a: 0.5, h: 0.6, d: 1.3, g: 0.07, lp: 500 });
  } },
  lampOn: { g: 0.5, r: 0.3, j: 0.05, go(v) {
    tick(v, 1700, 0.8); tick(v, 3500, 0.5, 0.07);
    v.tone({ type: 'sawtooth', f: [120, 240], a: 0.02, h: 0.15, d: 0.45, g: 0.16, lp: 1600, t: 0.07 });
    v.tone({ f: 1175, a: 0.03, d: 0.6, g: 0.1, t: 0.09 });
  } },
  upgrade: { g: 0.7, r: 0.5, j: 0, go(v) {
    v.noise({ f: 400, to: 14, a: 1.1, d: 0.5, g: 0.22, swell: 1 });
    [50, 57, 62, 64, 66, 69, 74].forEach((m, i) => v.tone({ type: 'triangle', f: hz(m), a: 0.01, d: 0.8, g: 0.2, t: i * 0.15 }));
    v.tone({ type: 'sawtooth', f: [58, 62, 65, 70].map(hz), det: 7, a: 0.25, h: 0.35, d: 0.5, g: 0.14, lp: 500, lpTo: 4 });
    v.tone({ type: 'sawtooth', f: [50, 57, 62, 66, 69].map(hz), det: 7, a: 0.03, h: 0.5, d: 1, g: 0.2, lp: 3800, lpTo: 0.2, t: 1.05 });
    thud(v, 130, 0.8, 0.8, 1.05);
    v.tone({ f: hz(86), fm: [3.5, 1.2, 0.3], d: 1.2, g: 0.09, t: 1.07 });
  } },
  heal: { g: 0.5, r: 0.5, j: 0, go(v) {
    [62, 65, 69, 74].forEach((m, i) => v.tone({ f: [hz(m), hz(m + 12)], a: 0.04, d: 0.6, g: 0.18, t: i * 0.08 }));
    v.noise({ f: 2500, to: 2, q: 2, a: 0.25, d: 0.5, g: 0.1 });
  } },
  click: { g: 0.4, r: 0.05, j: 0.02, go(v) { tick(v, 3000, 0.5, 0, 0.012); v.tone({ f: 880, to: 0.6, d: 0.06, g: 0.4 }); } },
  hover: { g: 0.2, r: 0.05, j: 0.02, go(v) { v.tone({ f: 1319, a: 0.004, d: 0.05, g: 0.4 }); } },
  node: { g: 0.45, r: 0.5, j: 0.003, go(v) {
    v.tone({ f: 587.3, a: 0.005, d: 1, g: 0.4 });
    v.tone({ f: 1174.7, fm: [2, 0.8, 0.25], d: 0.6, g: 0.16 });
    v.tone({ f: 1760, d: 0.35, g: 0.07, t: 0.03 });
  } },
  whoosh: { g: 0.55, r: 0.15, j: 0.1, go(v) {
    v.noise({ f: 500, to: 4, q: 1.2, a: 0.13, d: 0.25, g: 0.8 });
    v.noise({ dark: 1, ft: 'lowpass', f: 500, a: 0.1, d: 0.22, g: 0.5 });
  } },
  white: { g: 1, r: 0.7, j: 0, go(v) {
    v.noise({ f: 250, to: 26, a: 1.15, d: 0.08, g: 0.6, swell: 1 });
    v.tone({ type: 'sawtooth', f: [146.8, 220, 293.7], det: 10, to: 4, time: 1.15, a: 1.15, d: 0.06, g: 0.25, lp: 400, lpTo: 18, lpTime: 1.15, swell: 1 });
    v.tone({ f: 110, to: 0.25, time: 0.6, d: 1.4, g: 1, t: 1.2 });
    v.noise({ ft: 'lowpass', f: 9000, to: 0.03, d: 1.3, g: 0.7, t: 1.2 });
    v.tone({ f: [587.3, 880, 1174.7], a: 0.02, d: 1.6, g: 0.16, t: 1.2 });
  } },
  line: { g: 0.12, r: 0.05, j: 0.06, go(v) { v.tone({ f: 1050, to: 0.8, d: 0.03, g: 0.4 }); } },
  fail: { g: 0.75, r: 0.5, j: 0, go(v) {
    v.tone({ type: 'sawtooth', f: [146.8, 174.6, 220], to: 0.5, time: 1.7, a: 0.02, h: 0.3, d: 1.5, g: 0.3, lp: 2000, lpTo: 0.08 });
    v.tone({ f: 520, to: 0.07, time: 1.3, fm: [1.01, 1, 1.2], d: 1.3, g: 0.14 });
    thud(v, 95, 1, 0.9);
    thud(v, 75, 0.9, 0.6, 0.5);
  } },
};

// Recorded version of an effect, used as soon as its file is ready.
// g level, r reverb send, dip how far the music steps back (0..1), go(v) optional extra layers.
const REAL = {
  step: { g: 0.9, r: 0.07, go(v) { v.sample('servo', 0.16, 0.05, rand(0.8, 0.95)); } },
  punch: { g: 1, r: 0.1, dip: 0.25 },
  punchHeavy: { g: 1.1, r: 0.2, dip: 0.45 },
  shot: { g: 1.05, r: 0.13, dip: 0.15 },
  shotHit: { g: 0.9, r: 0.12 },
  clang: { g: 0.95, r: 0.22 },
  grab: { g: 0.95, r: 0.2, dip: 0.2, go(v) { v.tone({ f: [110, 165], to: 1.9, a: 0.18, d: 0.3, g: 0.14, fm: [0.5, 1.2, 0.45] }); } },
  throw: { g: 1, r: 0.2, dip: 0.3 },
  dash: { g: 0.95, r: 0.15, dip: 0.2 },
  slam: { g: 1.15, r: 0.3, dip: 0.55 },
  hurt: { g: 1, r: 0.12, dip: 0.35 },
  enemyShot: { g: 0.95, r: 0.2 },
  explode: { g: 1.05, r: 0.28, dip: 0.45 },
  explodeBig: { g: 1.2, r: 0.35, dip: 0.65 },
  shatter: { g: 0.9, r: 0.3, dip: 0.2 },
  crystal: { g: 0.9, r: 0.5, go(v) {
    v.tone({ f: [587, 880, 1319], to: 0.5, a: 0.25, d: 1.1, g: 0.07, wob: [7, 25] });
    for (let i = 0; i < 8; i++) v.tone({ f: 4200 * Math.pow(0.84, i) * rand(0.96, 1.04), d: 0.3, g: 0.05, t: i * 0.09 });
  } },
  boot: { g: 1, r: 0.3, dip: 0.3, go(v) {
    v.tone({ f: 38, to: 2, a: 0.6, h: 1.5, d: 0.9, g: 0.3, time: 2.4 });
    v.tone({ type: 'sawtooth', f: [73.4, 73.4, 110], det: 8, a: 1.2, h: 1, d: 0.8, g: 0.1, lp: 120, lpTo: 16, lpTime: 2.5 });
    v.tone({ type: 'triangle', f: [293.7, 440, 587.3], d: 0.9, g: 0.08, t: 2.45 });
  } },
  spark: { g: 0.75, r: 0.12 },
  door: { g: 1.2, r: 0.4, dip: 0.6 },
  roar: { g: 1.1, r: 0.45, dip: 0.55 },
  stomp: { g: 1.1, r: 0.3, dip: 0.35 },
  catch: { g: 1.05, r: 0.45, dip: 0.5, go(v) {
    v.noise({ f: 4500, to: 0.06, q: 1.4, a: 0.01, d: 0.7, g: 0.2 });
    v.tone({ f: [587, 880], a: 0.08, d: 1.3, g: 0.08, wob: [5, 12] });
  } },
  lampOn: { g: 0.7, r: 0.3, go(v) { v.tone({ type: 'sawtooth', f: [120, 240], a: 0.02, h: 0.15, d: 0.45, g: 0.08, lp: 1400, t: 0.05 }); } },
  click: { g: 0.45, r: 0.03, go(v) { v.tone({ f: 880, to: 0.6, d: 0.05, g: 0.12 }); } },
  whoosh: { g: 0.9, r: 0.12, go(v) { v.sample('servo', 0.3, 0.01, rand(0.95, 1.1)); } },
  fail: { g: 1, r: 0.4, dip: 0.5, go(v) {
    v.tone({ type: 'sawtooth', f: [146.8, 174.6, 220], to: 0.5, time: 1.7, a: 0.02, h: 0.3, d: 1.5, g: 0.12, lp: 1600, lpTo: 0.08 });
  } },
};
// Synthesised effects that only gain a recorded layer
const EXTRA = {
  upgrade: (v) => { for (const [t, g] of [[0, 0.5], [0.42, 0.4], [0.84, 0.5]]) v.sample('ratchet', g, t); v.sample('punchHeavy', 0.3, 1.05, 0.8); },
  white: (v) => v.sample('explodeBig', 0.3, 1.2, 0.8),
};

// Music steps back at once and returns while the tail rings.
function dipMusic(amount, hold) {
  const p = musicDip.gain, now = ctx.currentTime;
  p.cancelScheduledValues(now);
  p.setTargetAtTime(MUSIC_LEVEL * (1 - amount), now, 0.012);
  p.setTargetAtTime(MUSIC_LEVEL, now + hold, 0.22);
}

function makeRoom() {
  if (live.length < MAX_VOICES) return;
  const now = ctx.currentTime;
  let worst = 0, score = Infinity;
  live.forEach((e, i) => {                              // quiet and nearly finished goes first
    const s = e.vol * Math.max(0, (e.end - now) / Math.max(0.05, e.end - e.t));
    if (s < score) { score = s; worst = i; }
  });
  const e = live.splice(worst, 1)[0];
  e.v.root.gain.setTargetAtTime(0, now, 0.008);
  e.v.stop(now + 0.04);
}

function playSfx(name, { vol = 1, pan = 0, pitch = 1 } = {}) {
  const S = SFX[name];
  if (!S || !ctx || ctx.state !== 'running') return;
  const real = bank[name] ? REAL[name] : null, D = real || S;
  const now = ctx.currentTime, loud = clamp(num(vol, 1), 0, 2), level = D.g * loud;
  if (level < 0.004 || now - (lastAt[name] || -1) < 0.022) return;
  lastAt[name] = now;
  makeRoom();

  const j = real ? 0.04 : S.j;
  const p = clamp(num(pitch, 1), 0.1, 6) * (1 + rand(-j, j)) * (1 - 0.15 * slowV);
  const root = gain(level);
  const v = new Voice(root, now + 0.003, p);
  v.root = v.add(root);
  let out = root;
  const x = clamp(num(pan, 0), -1, 1);
  if (x && ctx.createStereoPanner) {
    out = v.add(ctx.createStereoPanner());
    out.pan.value = x;
    root.connect(out);
  }
  out.connect(fxBus);
  const send = v.add(gain(D.r, fxSend));
  out.connect(send);

  const e = { v, vol: level, t: now, end: now };
  v.onfree = () => { const i = live.indexOf(e); if (i >= 0) live.splice(i, 1); };
  try {
    if (real) {
      v.sample(name);
      if (real.go) real.go(v);
      if (real.dip && loud > 0.3) dipMusic(real.dip * Math.min(1, loud), 0.1 + real.dip * 0.5);
    } else {
      S.go(v);
      if (EXTRA[name]) EXTRA[name](v);
    }
  } catch (err) { v.stop(now); v.free(); return; }
  e.end = v.end;
  live.push(e);
}

/* ------------------------------------------------------------------ loops */

// Small kit for endless beds: everything added is stopped and released together.
function bed() {
  const nodes = [], srcs = [];
  const B = {
    out: gain(0, loopBus), nodes, srcs,
    keep(n) { nodes.push(n); return n; },
    gain(v, to) { return B.keep(gain(v, to)); },
    filter(type, f, q, to) { const b = B.keep(biquad(type, f, q)); b.connect(to); return b; },
    osc(type, f, to) {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = f; o.connect(to); o.start();
      srcs.push(o); return B.keep(o);
    },
    lfo(f, depth, param) { return B.osc('sine', f, B.gain(depth, param)); },
    noise(buf, to) {
      const s = ctx.createBufferSource();
      s.buffer = buf; s.loop = true; s.connect(to); s.start(0, Math.random());
      srcs.push(s); return B.keep(s);
    },
    sample(name, to, rate = 1) {                        // seamless part of a loop file, random start
      const { buf } = bank[name][0], s = ctx.createBufferSource(), L = LOOP_LEN[name];
      s.buffer = buf; s.loop = true; s.loopStart = 0.1; s.loopEnd = 0.1 + L;
      s.playbackRate.value = rate; s.connect(to); s.start(0, 0.1 + Math.random() * L * 0.9);
      srcs.push(s); return B.keep(s);
    },
    set() {},
  };
  nodes.push(B.out);
  return B;
}

const LOOPS = {
  rumble(B) {                                           // big engines, felt more than heard
    const lp = B.filter('lowpass', 130, 0.8, B.gain(1.5, B.out)), cr = B.filter('bandpass', 420, 0.5, B.gain(0.35, B.out));
    B.noise(brown, lp); B.noise(brown, cr); B.lfo(7.3, 25, lp.frequency); B.lfo(11, 120, cr.frequency);
    B.set = (v) => { glide(lp.frequency, 70 + 130 * v, 0.3); glide(cr.frequency, 220 + 420 * v, 0.3); };
  },
  jets(B) {                                             // the small jets on my back
    const lp = B.filter('lowpass', 1400, 0.7, B.gain(0.26, B.out)); B.noise(white, lp); B.lfo(23, 260, lp.frequency); B.noise(brown, B.filter('lowpass', 240, 0.7, B.gain(0.5, B.out)));
    B.set = (v) => glide(lp.frequency, 700 + 1500 * v, 0.08);
  },
  engine(B) {                                           // electric motor: two whines that climb with the speed, and the road under it
    const lp = B.filter('lowpass', 1500, 1, B.gain(0.1, B.out)), a = B.osc('sawtooth', 120, lp), b = B.osc('triangle', 241, B.gain(0.11, B.out)), c = B.osc('sine', 720, B.gain(0.018, B.out));
    B.lfo(5.3, 7, b.detune);
    const rd = B.filter('lowpass', 300, 0.6, B.gain(0.3, B.out));
    B.noise(brown, rd);
    B.set = (v) => { glide(a.frequency, 62 + 120 * v, 0.15); glide(b.frequency, 125 + 290 * v, 0.15); glide(c.frequency, 380 + 1050 * v, 0.15); glide(rd.frequency, 160 + 520 * v, 0.2); };
  },
  wind(B) {                                             // air rushing past
    const bp = B.filter('bandpass', 700, 0.7, B.gain(0.3, B.out));
    B.lfo(0.31, 160, bp.frequency);
    B.noise(white, bp);
    B.set = (v) => glide(bp.frequency, 380 + 900 * v, 0.2);
  },
  hover(B) {                                            // drone rotors: buzzy pair with fast tremble
    const am = B.gain(0.1, B.out);
    B.lfo(31, 0.04, am.gain);
    const lp = B.filter('lowpass', 900, 1, am);
    const a = B.osc('sawtooth', 138, lp), b = B.osc('sawtooth', 140.3, lp);
    B.noise(white, B.filter('bandpass', 2400, 1, B.gain(0.02, B.out)));
    B.set = (v) => { glide(a.frequency, 120 + 50 * v, 0.2); glide(b.frequency, 122 + 51 * v, 0.2); };
  },
  servo(B) {                                            // walking motors: whine that surges with each stride
    const am = B.gain(0.07, B.out);
    const stride = B.lfo(3, 0.05, am.gain);
    const bp = B.filter('bandpass', 700, 2, am);
    const a = B.osc('square', 110, bp), b = B.osc('sawtooth', 331, bp);
    B.lfo(3.1, 45, a.detune); B.lfo(3.1, 60, b.detune);
    B.noise(brown, B.filter('lowpass', 260, 0.7, B.gain(0.16, B.out)));
    B.set = (v) => {
      glide(a.frequency, 85 + 60 * v, 0.1); glide(b.frequency, 250 + 190 * v, 0.1);
      glide(stride.frequency, 2 + 2 * v, 0.1);
    };
  },
  breath(B) {                                           // slow breathing inside a helmet, in and out
    const a = B.gain(0.05, B.out), b = B.gain(0.05, B.out);
    B.lfo(0.21, 0.05, a.gain); B.lfo(0.21, -0.045, b.gain);
    const i = B.filter('bandpass', 1250, 1.1, a), o = B.filter('bandpass', 620, 0.9, b);
    B.noise(white, i); B.noise(white, o); B.lfo(0.21, 240, i.frequency);
    B.noise(brown, B.filter('lowpass', 95, 0.7, B.gain(0.16, B.out)));
  },
  rain(B) {
    const g = B.gain(0.1, B.out);
    B.noise(white, B.filter('highpass', 1800, 0.5, B.filter('lowpass', 7500, 0.5, g)));
    B.lfo(0.13, 0.025, g.gain);
    B.noise(brown, B.filter('lowpass', 420, 0.6, B.gain(0.18, B.out)));
  },
  hum(B) {                                              // The Stillness: beating low fifth with a sour semitone
    const lp = B.filter('lowpass', 210, 3, B.gain(0.3, B.out));
    B.lfo(0.11, 90, lp.frequency);
    B.osc('sawtooth', 36.7, lp); B.osc('sawtooth', 37.1, lp); B.osc('sawtooth', 55.2, lp);
    const eb = B.gain(0.012, B.out);
    B.osc('sine', 622.2, eb); B.lfo(0.23, 0.01, eb.gain);
    B.osc('sine', 73.4, B.gain(0.12, B.out));
  },
  beam(B) {                                             // mind force: pure fifths, shimmer, moving air
    const g = B.gain(0.13, B.out);
    const a = B.osc('sine', 220, g), b = B.osc('sine', 330.7, g);
    const mod = B.gain(90, a.frequency);
    mod.connect(b.frequency);
    B.osc('sine', 55, mod);
    B.lfo(6.5, 0.035, g.gain);
    const bp = B.filter('bandpass', 1500, 4, B.gain(0.12, B.out));
    B.lfo(0.7, 600, bp.frequency);
    B.noise(white, bp);
    B.set = (v) => { glide(a.frequency, 175 + 70 * v, 0.15); glide(b.frequency, 263 + 106 * v, 0.15); glide(mod.gain, 40 + 90 * v, 0.15); };
  },
};

// Recorded versions of the beds: [file, build]
const REAL_LOOPS = {
  hover: ['hoverLoop', (B) => {
    const am = B.gain(0.5, B.out);
    B.lfo(31, 0.16, am.gain);
    const s = B.sample('hoverLoop', am);
    B.set = (v) => glide(s.playbackRate, 0.85 + 0.4 * v, 0.2);
  }],
  servo: ['servoLoop', (B) => {                         // real motor, surging with each stride
    const am = B.gain(0.34, B.out);
    const stride = B.lfo(3, 0.2, am.gain);
    const s = B.sample('servoLoop', am);
    B.set = (v) => { glide(s.playbackRate, 0.8 + 0.6 * v, 0.12); glide(stride.frequency, 2 + 2 * v, 0.1); };
  }],
  rain: ['rainLoop', (B) => { B.sample('rainLoop', B.gain(1, B.out)); }],
  hum: ['humLoop', (B) => {                             // recorded machine hum under the sour synth chord
    const g = B.gain(0.55, B.out);
    B.lfo(0.17, 0.15, g.gain);
    B.sample('humLoop', g);
    const lp = B.filter('lowpass', 210, 3, B.gain(0.14, B.out));
    B.lfo(0.11, 90, lp.frequency);
    B.osc('sawtooth', 36.7, lp); B.osc('sawtooth', 37.1, lp); B.osc('sawtooth', 55.2, lp);
    const eb = B.gain(0.008, B.out);
    B.osc('sine', 622.2, eb); B.lfo(0.23, 0.006, eb.gain);
  }],
};

// A recording arrived: a bed that is already playing crosses over to it.
function refreshLoops(file) {
  for (const k in REAL_LOOPS) {
    const L = loops[k];
    if (REAL_LOOPS[k][0] !== file || !L || !L.node) continue;
    const old = L.node;
    L.node = null; L.idleAt = 0;
    glide(old.out.gain, 0, 0.3);
    for (const s of old.srcs) s.stop(ctx.currentTime + 2);
    setTimeout(() => { for (const n of old.nodes) n.disconnect(); }, 2500);
    applyLoop(k);
  }
}

function applyLoop(name) {
  const L = loops[name];
  if (!ctx || !L) return;
  if (!L.node) {
    if (L.level <= 0) return;
    const B = bed();
    const R = REAL_LOOPS[name];
    if (R && bank[R[0]]) R[1](B); else LOOPS[name](B);
    L.node = B; L.sent = -1;
  }
  if (Math.abs(L.level - L.sent) < 0.01 && !(L.level === 0 && L.sent !== 0)) return;
  L.sent = L.level;
  glide(L.node.out.gain, L.level, 0.12);
  if (L.level > 0) L.node.set(L.level);
  L.idleAt = L.level > 0 ? 0 : ctx.currentTime + 2;
}

function sweepLoops(now) {                              // release beds silent for 2 s
  for (const k in loops) {
    const L = loops[k];
    if (L.node && L.idleAt && now > L.idleAt) {
      const B = L.node;
      L.node = null; L.idleAt = 0;
      for (const s of B.srcs) { try { s.stop(); } catch (e) { /* ended */ } }
      for (const n of B.nodes) n.disconnect();
    }
  }
}

/* ------------------------------------------------------------ instruments */

// T = track: dry (straight), wet (adds reverb), pump (sidechained), echo (tempo delay)
const V = (bus, t) => new Voice(bus, t);

const kick = (T, t, g = 0.8) => {
  V(T.dry, t).tone({ f: 150, to: 0.3, time: 0.09, d: 0.28, g }).noise({ f: 3000, d: 0.012, g: g * 0.3 });
  T.pump.gain.setValueAtTime(0.22, t);
  T.pump.gain.setTargetAtTime(1, t + 0.03, 0.075);
};
const snare = (T, t, g = 0.4) => V(T.wet, t)
  .noise({ f: 1900, q: 0.6, d: 0.17, g }).tone({ f: 200, to: 0.6, d: 0.1, g: g * 0.7 });
const hat = (T, t, g = 0.08, d = 0.04) => V(T.dry, t).noise({ ft: 'highpass', f: 7500, d, g });
const tom = (T, t, m, g = 0.5) => V(T.wet, t)
  .tone({ f: hz(m) * 1.5, to: 0.62, time: 0.1, d: 0.35, g }).noise({ ft: 'lowpass', f: 900, d: 0.05, g: g * 0.5 });
const boom = (T, t, g = 0.7) => V(T.wet, t)
  .tone({ f: 75, to: 0.45, time: 0.6, d: 1.8, g }).noise({ dark: 1, ft: 'lowpass', f: 500, to: 0.2, d: 1.2, g: g * 0.6 });
const bass = (T, t, m, d, g, cut = 700) => V(T.pump, t)
  .tone({ type: 'sawtooth', f: [hz(m), hz(m)], det: 6, a: 0.004, h: d * 0.5, d: d * 0.5, g, lp: cut, lpTo: 0.35, q: 4 });
const sub = (T, t, m, d, g) => V(T.pump, t).tone({ f: hz(m), a: 0.02, h: d * 0.6, d: d * 0.4, g });
const pluck = (bus, t, m, g, d = 0.25, cut = 2600) => V(bus, t)
  .tone({ type: 'sawtooth', f: hz(m), d, g, lp: cut, lpTo: 0.2, q: 2 });
const bell = (bus, t, m, g, d = 1.8) => V(bus, t).tone({ f: hz(m), fm: [3.01, 1.1, 0.35], a: 0.004, d, g });
const pad = (T, t, ms, dur, g, cut = 900, type = 'sawtooth') => V(T.wet, t)
  .tone({ type, f: ms.map(hz), det: 7, a: dur * 0.35, h: dur * 0.35, d: dur * 0.55, g, lp: cut, q: 0.7 });
const choir = (T, t, ms, dur, g) => V(T.wet, t)
  .tone({ type: 'sawtooth', f: ms.map(hz), det: 9, wob: [4.7, 9], a: dur * 0.25, h: dur * 0.5, d: dur * 0.4, g: g * 2.2, form: [420, 860, 2400], fq: 5 });
const brass = (T, t, ms, dur, g, cut = 2200) => V(T.wet, t)
  .tone({ type: 'sawtooth', f: ms.map(hz), det: 8, a: 0.025, h: dur * 0.5, d: dur * 0.6, g, lp: cut, lpTo: 0.3, q: 1.2, drive: 2 });
const rise = (T, t, dur, g) => V(T.wet, t).noise({ f: 400, to: 14, q: 1.2, a: dur, d: 0.05, g, swell: 1 });

/* ------------------------------------------------------------------ music */

// Chords in and around D minor: bass note + close voicing
const C = {
  Dm: { b: 38, n: [57, 62, 65] }, Dm9: { b: 38, n: [57, 64, 65] }, Bb: { b: 34, n: [58, 62, 65] },
  Bb7: { b: 34, n: [57, 62, 65] }, Cc: { b: 36, n: [55, 60, 64] }, F: { b: 41, n: [57, 60, 65] },
  Gm: { b: 31, n: [55, 58, 62] }, A: { b: 33, n: [57, 61, 64] }, As: { b: 33, n: [57, 62, 64] },
  Eb: { b: 39, n: [55, 58, 63] },
};

// The "mind" motif and its answers, [step, midi]; the whole score borrows from it
const MOTIF = [
  [[0, 62], [3, 64], [6, 69], [12, 65]],
  [[0, 62], [3, 64], [6, 72], [12, 70]],
  [[0, 69], [4, 67], [10, 64]],
  [[0, 65], [6, 64], [8, 62]],
];

const TRACKS = {
  // Sparse, cold, wide
  title: { bpm: 60, g: 0.9, echo: 0.75, fade: 0.6, play(s, t, T) {
    const bar = s >> 4, k = s & 15;
    const ch = [C.Dm9, C.Dm, C.Bb7, C.Gm, C.Dm9, C.F, C.Gm, C.As][bar & 7];
    if (k === 0) {
      pad(T, t, [ch.b, ch.b + 12, ...ch.n], 4.2, 0.13, 500 + 350 * ((bar >> 2) & 1));
      if (!(bar & 1)) boom(T, t, 0.35);
      if ((bar & 7) === 6) rise(T, t, 7.5, 0.05);
    }
    if (bar >= 1 && (bar % 3) !== 2) {
      for (const [q, m] of MOTIF[(bar + (bar >> 3)) & 3]) if (q === k) bell(T.echo, t, m + 12, 0.1, 2.4);
    } else if (k === 8 && Math.random() < 0.6) bell(T.echo, t, pick([81, 86, 88, 89]), 0.04, 2.5);
  } },

  // Orbit: long low chords, one bell far away, much room
  space: { bpm: 52, g: 0.95, echo: 0.75, fade: 1.2, play(s, t, T) {
    const bar = s >> 4, k = s & 15, ch = [C.Dm9, C.Bb7, C.Gm, C.Dm9, C.F, C.Bb7, C.Gm, C.As][bar & 7];
    if (k === 0) { pad(T, t, [ch.b, ch.b + 12, ch.n[0], ch.n[2]], 6.2, 0.12, 360 + 260 * ((bar >> 1) & 1)); sub(T, t, ch.b, 3.4, 0.2); if ((bar & 3) === 2) choir(T, t, ch.n.map((m) => m + 12), 5, 0.018); }
    if (bar >= 2 && bar % 4 !== 3) { for (const [q, m] of MOTIF[(bar >> 1) & 3]) if (q === k && (bar & 1)) bell(T.echo, t, m + 12, 0.055, 3.4); }
    else if (k === 6 && Math.random() < 0.5) bell(T.echo, t, pick([81, 86, 88, 93]), 0.028, 3);
  } },

  // Inside the link: floating arpeggio, no drums
  signal: { bpm: 84, g: 0.85, echo: 0.75, fade: 0.5, play(s, t, T) {
    const bar = s >> 4, k = s & 15;
    const ch = [C.Dm9, C.Bb7, C.F, C.Cc, C.Gm, C.Bb7, C.Dm9, C.As][(bar >> 1) & 7];
    const sec = (bar >> 2) & 3;
    if (k === 0) {
      sub(T, t, ch.b, 2.4, 0.22);
      if (!(bar & 1)) pad(T, t, ch.n.map((m) => m + 12), 5.4, 0.07, 1500, 'triangle');
    }
    const ladder = [...ch.n, ch.n[0] + 12, ch.n[1] + 12, ch.n[2] + 12, ch.n[0] + 24];
    const order = [[0, 2, 4, 1, 3, 5, 2, 6], [6, 4, 5, 2, 3, 1, 4, 0], [0, 3, 1, 4, 2, 5, 3, 6], [2, 5, 1, 6, 0, 4, 3, 5]][sec];
    const sparse = sec === 2 && (k % 4) !== 0;
    if (!(k & 1) && !(sparse && Math.random() < 0.5)) {
      V(T.echo, t).tone({ type: 'triangle', f: hz(ladder[order[(k >> 1)]] + 12), a: 0.006, d: 0.45, g: 0.09 * (k % 8 ? 0.8 : 1.15) });
    }
    if (sec === 3) for (const [q, m] of MOTIF[bar & 3]) if (q === k) bell(T.wet, t, m + 12, 0.09);
  } },

  // Night work: warm, quiet, a little mechanical
  garage: { bpm: 72, g: 0.85, echo: 0.75, fade: 0.55, play(s, t, T) {
    const bar = s >> 4, k = s & 15;
    const ch = [C.Dm, C.Dm, C.Bb7, C.F, C.Gm, C.Dm, C.Bb7, C.Cc][bar & 7];
    const busy = (bar >> 3) & 1;
    if (k === 0) { pad(T, t, [ch.b + 12, ...ch.n], 3.4, 0.1, 650); sub(T, t, ch.b, 1.2, 0.25); }
    if (k === 10 || (busy && k === 6)) sub(T, t, ch.b, 0.35, 0.17);
    if (busy && (k === 4 || k === 12)) hat(T, t, 0.035, 0.05);
    if (k === 7 && bar % 2) V(T.wet, t).tone({ f: 1480, fm: [1.41, 2, 0.05], d: 0.15, g: 0.03 });
    const phrase = [[0, 2], [3, 1], [8, 0], [11, 2]];
    if (bar % 4 !== 3) {
      for (const [q, i] of phrase) if (q === k && Math.random() < 0.8) pluck(T.echo, t, ch.n[(i + bar) % 3] + 12, 0.08, 0.5, 1500);
    } else for (const [q, m] of MOTIF[(bar >> 2) & 3]) if (q === k) bell(T.echo, t, m, 0.09, 1.6);
  } },

  // Tense pulse
  street: { bpm: 96, g: 0.9, echo: 0, fade: 0.4, play(s, t, T) {
    const bar = s >> 4, k = s & 15, b8 = bar & 7, sec = (bar >> 3) & 3;
    const root = [38, 38, 38, 39, 38, 38, 34, 33][b8];
    const open = 260 + 240 * (0.5 - 0.5 * Math.cos((s / 128) * Math.PI * 2)) + sec * 60;
    if (k !== 15 && !(sec === 2 && k % 4 === 3)) bass(T, t, root + (k === 6 || k === 14 ? 12 : 0), 0.13, k % 4 ? 0.17 : 0.27, open);
    if (k === 0 || (k === 3 && sec !== 2)) kick(T, t, k ? 0.35 : 0.6);
    if (k === 10 && sec & 1) kick(T, t, 0.4);
    if (sec > 0 && k % 4 === 2) hat(T, t, 0.045);
    if (sec === 3 && k & 1) hat(T, t, 0.022, 0.025);
    if (k === 12 && bar & 1) snare(T, t, 0.1);
    if (k === 0 && !(bar & 1)) {
      const ch = [C.Dm, C.Eb, C.Dm9, C.Bb7][(bar >> 1) & 3];
      pad(T, t, ch.n, 5, 0.085, 700 + sec * 150);
    }
    if (b8 === 3 && k === 8) brass(T, t, [51, 57], 0.9, 0.07, 900);     // tritone, far away
    if (b8 === 7 && k >= 10 && !(k & 1)) tom(T, t, 50 - (k - 10), 0.28);
    if (sec === 1 || sec === 3) for (const [q, m] of MOTIF[(bar >> 1) & 3]) if (q === k && !(bar & 1)) bell(T.wet, t, m, 0.07, 1.4);
  } },

  // Driving, 32-bar form: drive / arp / break + build / full
  fight: { bpm: 124, g: 0.85, echo: 0, fade: 0.2, play(s, t, T) {
    const bar = (s >> 4) & 31, k = s & 15;
    const ch = [C.Dm, C.Dm, C.Bb, C.Cc, C.Dm, C.F, C.Gm, C.A][(bar >> 1) & 7];
    const brk = bar >= 16 && bar < 20, build = bar >= 20 && bar < 24, full = bar >= 24;
    const fill = (bar & 7) === 7 && k >= 8;
    if (s === 0 || (full && bar === 24 && k === 0)) boom(T, t, 0.8);

    if (!brk && !fill && (k % 4 === 0 || (bar & 1 && k === 14))) kick(T, t, k % 4 ? 0.5 : 0.75);
    if (brk && k === 0) kick(T, t, 0.7);
    if (!brk && (k === 4 || k === 12)) snare(T, t, 0.36);
    if (build && bar === 23 && k < 8 && !(k & 1)) snare(T, t, 0.14 + k * 0.025);
    if (!brk) hat(T, t, k % 4 === 2 ? 0.085 : 0.03, k % 4 === 2 ? 0.07 : 0.025);

    const toms = brk || build ? [0, 3, 6, 8, 11, 14] : [6, 7, 14];
    if (fill) tom(T, t, 52 - (k - 8) * 1.6, 0.34);
    else if (toms.includes(k) && (brk || build || bar & 1)) tom(T, t, k < 8 ? 45 : 41, 0.34);

    if (!brk || k < 8) {
      const oct = [0, 0, 12, 0, 0, 12, 0, 0, 0, 12, 0, 0, 12, 0, 7, 12][k];
      if (k % 4) bass(T, t, ch.b + oct, 0.11, 0.23, full ? 1300 : 800 + 300 * Math.sin(s / 20));
      else sub(T, t, ch.b, 0.2, 0.3);
    }
    if (bar >= 8 && !brk) {
      const L = [...ch.n, ch.n[0] + 12, ch.n[1] + 12, ch.n[2] + 12];
      const i = bar & 1 ? [5, 4, 2, 3, 1, 0, 2, 4][k & 7] : [0, 2, 3, 1, 4, 3, 5, 2][k & 7];
      pluck(T.wet, t, L[i] + 12, k % 4 ? 0.05 : 0.07, 0.14, build ? 900 + (bar - 20) * 700 + k * 40 : 2800);
    }
    if (k === 0 && !(bar & 1)) pad(T, t, ch.n, 4, 0.08, brk ? 700 : 1300);
    if (!brk && !build && bar & 1 && (k === 0 || k === 3 || k === 6)) brass(T, t, [ch.b + 12, ...ch.n], 0.14, 0.075);
    if (full) for (const [q, m] of MOTIF[bar & 3]) if (q === k) brass(T, t, [m, m + 12], 0.35, 0.085, 3200);
    if (bar === 22 && k === 0) rise(T, t, 3.7, 0.16);
  } },

  // Night Road: a straight motor beat, a rolling bass and long chords over it
  road: { bpm: 116, g: 0.88, echo: 0.75, fade: 0.3, play(s, t, T) {
    const bar = (s >> 4) & 31, k = s & 15, sec = bar >> 3;
    const ch = [C.Dm, C.Dm, C.Bb, C.Bb, C.F, C.F, C.Cc, C.Gm][bar & 7], full = sec === 1 || sec === 3, thin = sec === 2 && bar < 20;
    if (!thin && k % 4 === 0) kick(T, t, k ? 0.6 : 0.75);
    if (!thin && (k === 4 || k === 12)) snare(T, t, full ? 0.32 : 0.2);
    if (k % 4 === 2) hat(T, t, full ? 0.075 : 0.045, 0.06); else if (full) hat(T, t, 0.022, 0.025);
    const oct = [0, 0, 12, 0, 0, 12, 0, 12][k & 7];
    bass(T, t, ch.b + oct, 0.12, k % 4 ? 0.2 : 0.26, 480 + 420 * (0.5 - 0.5 * Math.cos(s / 64 * Math.PI)) + (full ? 350 : 0));
    if (k === 0) pad(T, t, ch.n, 2.4, 0.085, full ? 1700 : 950);
    const L = [...ch.n, ch.n[0] + 12, ch.n[1] + 12, ch.n[2] + 12];
    if (!(k & 1) && sec > 0) pluck(T.echo, t, L[[0, 2, 4, 3, 5, 3, 4, 1][k >> 1]] + 12, k % 8 ? 0.045 : 0.065, 0.2, full ? 3000 : 1700);
    if (full && !(bar & 1)) for (const [q, m] of MOTIF[(bar >> 1) & 3]) if (q === k) { bell(T.echo, t, m + 12, 0.09, 1.5); brass(T, t, [m], 0.5, 0.05, 2400); }
    if ((bar & 7) === 7 && k >= 10) tom(T, t, 52 - (k - 10) * 2, 0.3);
    if (bar === 7 && k === 0) rise(T, t, 2, 0.12);
    if (bar === 23 && k === 0) rise(T, t, 2, 0.14);
  } },

  // Heavy, half-time weight, flat-second riff, choir over it
  boss: { bpm: 108, g: 0.88, echo: 0, fade: 0.2, play(s, t, T) {
    const bar = (s >> 4) & 15, k = s & 15, b4 = bar & 3, hi = bar >= 8;
    const ch = [C.Dm, C.Eb, C.Dm, C.Bb, C.Gm, C.Eb, C.Bb, C.A][(bar >> 1) & 7];
    if (k === 0 && !(bar & 3)) boom(T, t, 0.85);
    const kicks = bar & 1 ? [0, 3, 6, 10, 11] : [0, 3, 10];
    if (kicks.includes(k)) kick(T, t, k ? 0.65 : 0.9);
    if (k === 8) snare(T, t, 0.5);
    if (k === 15 && b4 === 1) snare(T, t, 0.2);
    if (k % 4 === 2 || hi) hat(T, t, k % 4 === 2 ? 0.07 : 0.025, 0.05);
    if (b4 === 3 && k >= 8) tom(T, t, [50, 50, 47, 47, 43, 43, 38, 38][k - 8], 0.45);
    else if ([4, 7, 12, 14].includes(k)) tom(T, t, k > 8 ? 38 : 41, 0.34);

    const riff = [0, null, 0, 0, null, 0, 1, null, 0, null, 0, 0, 3, null, 1, 0][k];
    if (riff !== null) bass(T, t, ch.b + riff, 0.14, 0.3, hi ? 1400 : 900);
    if (k === 0) sub(T, t, ch.b, 1.4, 0.26);

    const stabs = [[0, 6], [0, 3, 6], [0, 6, 12], [0]][b4];
    if (stabs.includes(k)) brass(T, t, [ch.b + 12, ...ch.n, ch.n[0] + 12], k ? 0.22 : 0.45, 0.12, hi ? 3000 : 2000);
    if (k === 0 && !(bar & 1)) choir(T, t, [ch.b + 12, ch.n[0], ch.n[1], ch.n[2]], 4.3, hi ? 0.15 : 0.11);
    if (hi) for (const [q, m] of MOTIF[b4]) if (q === k) brass(T, t, [m - 12, m], 0.5, 0.09, 2600);
    if (bar === 7 && k === 0) rise(T, t, 2.1, 0.16);
    if (hi && !(k & 1)) pluck(T.wet, t, ch.n[(k >> 1) % 3] + 24, 0.035, 0.12, 3000);
  } },

  // Warm and hopeful: relative major, motif resolves upward
  win: { bpm: 88, g: 0.95, echo: 0.75, fade: 0.5, play(s, t, T) {
    const bar = (s >> 4) & 15, k = s & 15;
    const ch = [C.Bb, C.F, C.Cc, C.Dm, C.Bb, C.Cc, C.F, C.F][bar & 7];
    const grow = s < 64 ? 0 : bar >= 8 ? 2 : 1;
    if (k === 0) {
      pad(T, t, [ch.b + 12, ...ch.n, ch.n[0] + 12], 2.9, 0.12, 1100 + grow * 400);
      sub(T, t, ch.b, 2.2, 0.26);
      if (bar === 0) boom(T, t, 0.4);
    }
    if (!(k & 1)) {
      const L = [...ch.n, ch.n[0] + 12, ch.n[1] + 12];
      pluck(T.echo, t, L[[0, 2, 3, 4, 3, 2, 1, 2][k >> 1]] + 12, k % 8 ? 0.05 : 0.07, 0.4, 1900);
    }
    if (grow && (k === 0 || k === 8 || (k === 10 && bar & 1))) kick(T, t, 0.42);
    if (grow === 2 && (k === 4 || k === 12)) snare(T, t, 0.13);
    if (grow === 2 && k % 4 === 2) hat(T, t, 0.035, 0.05);
    const tune = [
      [[0, 65], [6, 67], [8, 70]], [[0, 69], [8, 65], [12, 67]], [[0, 67], [6, 64], [8, 67], [12, 72]], [[0, 69], [8, 65]],
      [[0, 65], [6, 67], [8, 74]], [[0, 72], [6, 70], [8, 67]], [[0, 69], [8, 72]], [[0, 77]],
    ][bar & 7];
    if (grow) {
      for (const [q, m] of tune) {
        if (q !== k) continue;
        bell(T.echo, t, m + 12, 0.1, 1.5);
        if (grow === 2) brass(T, t, [m], 0.8, 0.08, 1500);
      }
    }
  } },
};

function makeTrack(name, t0) {
  const D = TRACKS[name], T = { name, D, step: 0, sd: 60 / D.bpm / 4, t0, next: t0, stopAt: Infinity, nodes: [] };
  const mk = (v, to) => { const g = gain(v, to); T.nodes.push(g); return g; };
  T.out = mk(0, musicBus);
  T.send = mk(0, musicSend);
  T.dry = mk(1, T.out);
  T.pump = mk(1, T.out);
  T.wet = mk(1, T.out); T.wet.connect(T.send);
  T.echo = T.wet;
  if (D.echo) {                                         // tempo-synced feedback delay
    T.echo = mk(1, T.wet);
    const dl = ctx.createDelay(1.5), lp = biquad('lowpass', 2600, 0.5), fb = mk(0.42, dl);
    dl.delayTime.value = Math.min(1.4, (60 / D.bpm) * D.echo);
    T.echo.connect(dl); dl.connect(lp); lp.connect(fb); lp.connect(mk(0.5, T.wet));
    T.nodes.push(dl, lp);
  }
  T.out.gain.setTargetAtTime(D.g, t0, D.fade);
  T.send.gain.setTargetAtTime(D.g * 0.32, t0, D.fade);
  return T;
}

const dropTrack = (T) => { for (const n of T.nodes) n.disconnect(); };

function switchMusic() {
  if (!ctx) return;
  const now = ctx.currentTime;
  let at = now + 0.06;
  if (cur) {
    if (cur.t0 > now) {                                 // replaced before it was heard
      at = cur.t0;
      dropTrack(cur);
    } else {
      const wait = (n) => cur.next + ((n - (cur.step % n)) % n) * cur.sd;
      at = wait(16);                                    // next bar, or next beat when the bar is far
      if (at - now > 2) at = wait(4);
      at = Math.max(at, now + 0.03);
      cur.stopAt = at - 0.01;
      cur.deadAt = at + 3;
      cur.out.gain.setTargetAtTime(0, at, 0.45);
      cur.send.gain.setTargetAtTime(0, at, 0.45);
      fading.push(cur);
    }
    cur = null;
  }
  if (TRACKS[wanted]) cur = makeTrack(wanted, at);
}

function runTrack(T, now) {
  let guard = 0;
  while (T.next < now + LOOK && T.next < T.stopAt && guard++ < 4000) {
    const s = T.step++, t = T.next;
    T.next += T.sd;
    if (t < now - 0.1) continue;                        // after a stall: skip, never burst
    try { T.D.play(s, Math.max(t, now + 0.004), T); } catch (e) { /* lose one step only */ }
  }
}

/* ------------------------------------------------------------- public API */

export const audio = {
  volume,

  start: safe(() => {
    if (failed) return;
    if (!ctx) {
      try { build(); } catch (e) { failed = true; ctx = null; return; }
      if (!ctx) return;
      const b = ctx.createBufferSource();               // unlocks iOS
      b.buffer = ctx.createBuffer(1, 1, 22050);
      b.connect(ctx.destination);
      b.start(0);
      switchMusic();
      for (const k in loops) applyLoop(k);
      loadBank();
      if (slowV) slowLP.frequency.value = 20000 * Math.pow(0.024, slowV);
    }
    if (ctx.state !== 'running') {
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => {});
    }
  }),

  tick: safe(() => {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (const T of fading) runTrack(T, now);
    if (fading.length && fading.some((T) => now > T.deadAt)) {
      fading = fading.filter((T) => { if (now <= T.deadAt) return true; dropTrack(T); return false; });
    }
    if (cur) runTrack(cur, now);
    sweepLoops(now);
  }),

  music: safe((state) => {
    const s = TRACKS[state] ? state : 'off';
    if (s === wanted) return;
    wanted = s;
    switchMusic();
  }),

  sfx: safe(playSfx),

  loop: safe((name, level) => {
    if (!LOOPS[name]) return;
    const L = loops[name] || (loops[name] = { level: 0, sent: -1, node: null, idleAt: 0 });
    L.level = clamp(num(level, 0), 0, 1);
    applyLoop(name);
  }),

  setVolume: safe((k, v) => {
    if (!(k in volume)) return;
    volume[k] = clamp(num(v, volume[k]), 0, 1);
    if (!ctx) return;
    if (k === 'master') glide(master.gain, volume.master);
    if (k === 'fx') { glide(fxBus.gain, volume.fx); glide(fxSend.gain, volume.fx); }
    if (k === 'music') {
      glide(musicBus.gain, volume.music);
      glide(musicSend.gain, volume.music);
    }
  }),

  muffle: safe((v) => {                                 // 0 air, 1 hardly anything
    muffled = clamp(num(v, 0), 0, 1);
    if (ctx) glide(fxLP.frequency, 20000 * Math.pow(0.02, muffled), 0.25);
  }),

  duck: safe((seconds = 1) => {
    if (!ctx) return;
    const now = ctx.currentTime;
    duckEnd = Math.max(duckEnd, now + clamp(num(seconds, 1), 0.1, 20));
    for (const [p, full] of [[musicDuck.gain, 1], [musicSend.gain, volume.music]]) {
      p.cancelScheduledValues(now);
      p.setTargetAtTime(full * 0.22, now, 0.04);
      p.setTargetAtTime(full, duckEnd, 0.35);
    }
  }),

  slow: safe((v) => {
    const x = clamp(num(v, 0), 0, 1);
    if (Math.abs(x - slowV) < 0.01 && !(x === 0 && slowV !== 0)) return;
    slowV = x;
    if (ctx) glide(slowLP.frequency, 20000 * Math.pow(0.024, x), 0.06);   // 20 kHz .. ~480 Hz
  }),
};

export default audio;
