/* Rolln Cup — the rules, as code. The page AND the server run this very same file.
   Each contest is a small simulation at 30 steps a second. A player only ever sends what they pressed; the server plays those
   presses through the same rules and works out the score itself, so a made-up score can't be sent.
   Only + - * / and integer maths in here: Math.sin and friends differ between browsers and would make the two sides disagree. */
export const TPS = 30, NEED = 1000000, WINNERS = 3;
export const JOIN_MS = 15 * 6e4, GAP_MS = 6e4, INTRO_MS = 20000, OUTRO_MS = 12000;
/* fewer players than this when entries close: entries stay open for another ten minutes, as often as it takes (ext = all the extra time so far) */
export const MIN_PLAYERS = 8, EXTRA_MS = 10 * 6e4;
/* once in extra time the host may start with fewer: this many at least, and entries close this soon */
export const HOST_MIN = 2, HOST_MS = 30000;
export const EVENTS = [
  { id: 'storm', name: 'Coconut Storm', secs: 75, how: 'Grab pearls while coconuts rain down. The shadow shows where one lands. Slip through the gaps in the barrel walls.', tip: 'Every 5 pearls without a hit raise your multiplier, up to x5. A hit costs 25 points and the multiplier.', keys: 'Hold and point where to run, or use WASD.' },
  { id: 'range', name: 'Cannon Range', secs: 75, how: 'Fire coconuts at the moving buoys. They take time to land, so aim ahead. Far ones take longer and pay more.', tip: 'Hits in a row pay up to double. A miss ends the streak and costs 5. Black mines cost 40.', keys: 'Point and click to fire.' },
  { id: 'reef', name: 'Reef Run', secs: 75, how: 'Surf through the buoy gates. You keep speeding up and the gates keep shrinking.', tip: 'Gates in a row pay up to double, dead centre pays extra. Rocks slow you down and cost 15.', keys: 'Point left or right to steer, or use A and D.' },
  { id: 'stack', name: 'Castle Stack', secs: 75, how: 'Drop each sand block on the tower. Whatever hangs over is cut off. Every level moves faster.', tip: 'Perfect drops pay double and three in a row make the block grow back. Miss the tower and it falls down.', keys: 'Click anywhere, or press space, to drop.' },
];
export const PLAY_MS = EVENTS.reduce((a, e) => a + INTRO_MS + e.secs * 1000 + OUTRO_MS, 0);
/* from = the explanation starts, a..b = playing, end = the next one begins */
export const schedule = (start) => { let t = start; return EVENTS.map((e) => { const o = { from: t, a: t + INTRO_MS, b: t + INTRO_MS + e.secs * 1000 }; t = o.end = o.b + OUTRO_MS; return o; }); };
export const phaseAt = (openAt, now, ext = 0) => { const c = openAt + JOIN_MS + ext; return now < openAt ? 'soon' : now < c ? 'open' : now < c + GAP_MS ? 'gap' : now < c + GAP_MS + PLAY_MS ? 'live' : 'done'; };

/* one step of input in a single number: x and y 0..1023, b = pressed */
export const pack = (x, y, b) => Math.max(0, Math.min(1023, Math.round(x))) + Math.max(0, Math.min(1023, Math.round(y))) * 1024 + (b ? 1048576 : 0);
export const IDLE = pack(512, 512, 0), MAXV = 2097151;
const hash = (a, b, c = 0) => { let h = (a ^ Math.imul(b + 1, 0x9E3779B1) ^ Math.imul(c + 7, 0x85EBCA6B)) | 0; h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); h = Math.imul(h ^ (h >>> 12), 0x297A2D39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => (v < a ? a : v > b ? b : v), D = 1 / TPS;
const less = (s, n) => { s.score = Math.max(0, s.score - n); };

/* ---- 1. Coconut Storm ---- */
export const STORM = { W: 12, H: 8, SPEED: 6.6, PICK: 0.95, BOOM: 1.35, BAR: 0.95 };
const storm = {
  init: (seed) => { const s = { seed, score: 0, x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, stun: 0, inv: 0, combo: 0, mult: 1, hits: 0, got: 0, pearls: [], gold: null, nuts: [], bars: [], acc: 0, kn: 0, kb: 0, nextBar: 10 * TPS, fx: [] }; for (let i = 0; i < 3; i++) s.pearls.push(storm.pearl(s, i, 0)); return s; },
  pearl(s, i, k) { let x = 0, z = 0; for (let j = 0; j < 6; j++) { x = (hash(s.seed, 100 + i, k * 8 + j) * 2 - 1) * (STORM.W - 1); z = (hash(s.seed, 200 + i, k * 8 + j) * 2 - 1) * (STORM.H - 1); const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz > 25) break; } return { x, z, k }; },
  step(s, v, n) {
    const W = STORM.W, H = STORM.H, t = n / (75 * TPS), b = v >= 1048576; s.px = s.x; s.pz = s.z; let wx = 0, wz = 0;
    if (s.stun > 0) s.stun--; else if (b) { const dx = ((v % 1024) / 1023 * 2 - 1) * W - s.x, dz = ((Math.floor(v / 1024) % 1024) / 1023 * 2 - 1) * H - s.z, L = Math.sqrt(dx * dx + dz * dz); if (L > 0.12) { const q = Math.min(1, L / 0.7) * STORM.SPEED / L; wx = dx * q; wz = dz * q; } }
    if (s.inv > 0) s.inv--; s.vx += (wx - s.vx) * 0.34; s.vz += (wz - s.vz) * 0.34; s.x = cl(s.x + s.vx * D, -W, W); s.z = cl(s.z + s.vz * D, -H, H);
    const near = (o, r) => { const dx = o.x - s.x, dz = o.z - s.z; return dx * dx + dz * dz < r * r; }, hit = (k) => { if (s.inv > 0) return; s.stun = 28; s.inv = 62; s.combo = 0; s.mult = 1; s.hits++; less(s, 25); s.fx.push(['hit', s.x, s.z, k]); };
    const take = (p, pts, k) => { s.combo++; s.got++; s.mult = Math.min(5, 1 + Math.floor(s.combo / 5)); s.score += pts * s.mult; s.fx.push([k, p.x, p.z, pts * s.mult]); };
    for (let i = 0; i < 3; i++) if (!s.stun && near(s.pearls[i], STORM.PICK)) { take(s.pearls[i], 7, 'pearl'); s.pearls[i] = storm.pearl(s, i, s.pearls[i].k + 1); }
    if (n % (9 * TPS) === 6 * TPS) { const k = Math.floor(n / (9 * TPS)); s.gold = { x: (hash(s.seed, 300, k) * 2 - 1) * (W - 1), z: (hash(s.seed, 301, k) * 2 - 1) * (H - 1), end: n + Math.round(4.2 * TPS) }; s.fx.push(['gold+', s.gold.x, s.gold.z]); }
    if (s.gold) { if (!s.stun && near(s.gold, STORM.PICK)) { take(s.gold, 28, 'gold'); s.gold = null; } else if (n > s.gold.end) s.gold = null; }
    s.acc += (1.5 + 5.3 * t) * D; while (s.acc >= 1) { s.acc--; const k = s.kn++, fuse = Math.round(lerp(35, 24, t)); let x, z; if (k % 3 === 2) { x = s.x + s.vx * 0.75 + (hash(s.seed, 401, k) * 2 - 1) * 1.3; z = s.z + s.vz * 0.75 + (hash(s.seed, 402, k) * 2 - 1) * 1.3; } else { x = (hash(s.seed, 403, k) * 2 - 1) * W; z = (hash(s.seed, 404, k) * 2 - 1) * H; } s.nuts.push({ k, x: cl(x, -W, W), z: cl(z, -H, H), t: fuse, fuse }); }
    for (let i = s.nuts.length; i--;) { const o = s.nuts[i]; if (--o.t <= 0) { s.fx.push(['boom', o.x, o.z]); if (near(o, STORM.BOOM)) hit('nut'); s.nuts.splice(i, 1); } }
    if (n === s.nextBar) { const k = s.kb++, side = Math.floor(hash(s.seed, 500, k) * 4), long = side < 2 ? W : H, cross = side < 2 ? H : W, gap = lerp(3.7, 2.7, t); s.bars.push({ k, ax: side < 2 ? 0 : 1, dir: side % 2 ? 1 : -1, p: (side % 2 ? -1 : 1) * (long + 3.5), v: lerp(5.2, 8.4, t), c: (hash(s.seed, 501, k) * 2 - 1) * (cross - gap / 2 - 0.4), gap }); s.nextBar = n + Math.round(lerp(8.5, 4.6, t) * TPS); s.fx.push(['bar', side]); }
    for (let i = s.bars.length; i--;) { const o = s.bars[i], a = o.ax ? s.z : s.x, c = o.ax ? s.x : s.z; o.p += o.dir * o.v * D; if (Math.abs(a - o.p) < STORM.BAR && Math.abs(c - o.c) > o.gap / 2 - 0.3) hit('bar'); if (o.dir * o.p > (o.ax ? H : W) + 4) s.bars.splice(i, 1); }
  },
};

/* ---- 2. Cannon Range: x = across, y = how far out ---- */
export const RANGE = { W: 15, D0: 9, D1: 36, RELOAD: 13 };
export const flight = (d) => Math.round(11 + (d - RANGE.D0) * 0.8);
const range = {
  init: (seed) => ({ seed, score: 0, list: [], shots: [], acc: 0.6, k: 0, cool: 0, was: 0, streak: 0, hits: 0, fired: 0, ax: 0, ad: 20, ks: 0, fx: [] }),
  step(s, v, n) {
    const t = n / (75 * TPS), b = v >= 1048576 ? 1 : 0; s.ax = ((v % 1024) / 1023 * 2 - 1) * RANGE.W; s.ad = RANGE.D0 + (Math.floor(v / 1024) % 1024) / 1023 * (RANGE.D1 - RANGE.D0); if (s.cool > 0) s.cool--;
    if (b && !s.was && s.cool === 0) { const f = flight(s.ad); s.shots.push({ k: s.ks++, x: s.ax, d: s.ad, t: f, f }); s.cool = RANGE.RELOAD; s.fired++; s.fx.push(['fire', s.ax, s.ad]); } s.was = b;
    s.acc += lerp(0.95, 1.6, t) * D; if (s.acc >= 1) { s.acc--; const k = s.k++, h = (i) => hash(s.seed, 600 + i, k), u = h(0), kind = u < 0.58 ? 0 : u < 0.78 ? 1 : 2, dir = h(1) < 0.5 ? 1 : -1; s.list.push({ k, kind, dir, x: -dir * (RANGE.W + 3), d: RANGE.D0 + 2 + h(2) * (RANGE.D1 - RANGE.D0 - 4), v: lerp(3, 6, t) * (0.8 + h(3) * 0.5) * (kind === 1 ? 1.55 : 1), r: kind === 1 ? 0.95 : 1.2, w: h(4) < 0.2 + t * 0.6 ? 1.2 + h(5) * 2 : 0, wp: 40 + Math.floor(h(6) * 40), ph: Math.floor(h(7) * 80), y: 0, a: 0 }); }
    for (let i = s.list.length; i--;) { const o = s.list[i]; o.a++; o.x += o.dir * o.v * D; if (o.w) { /* weaving in and out */ const q = ((o.a + o.ph) % (o.wp * 2)) / o.wp, tri = q < 1 ? q * 2 - 1 : 3 - q * 2; o.y = o.w * tri * (1.5 - 0.5 * tri * tri); } if (o.dir * o.x > RANGE.W + 3.5) s.list.splice(i, 1); }
    for (let i = s.shots.length; i--;) { const q = s.shots[i]; if (--q.t > 0) continue; s.shots.splice(i, 1); let best = -1, bd = 1e9; s.list.forEach((o, j) => { const dx = o.x - q.x, dy = o.d + o.y - q.d, r = o.r + 0.3, e = (dx * dx + dy * dy) / (r * r); if (e < 1 && e < bd) { bd = e; best = j; } });
      if (best < 0) { s.streak = 0; less(s, 5); s.fx.push(['miss', q.x, q.d]); continue; } const o = s.list[best]; s.list.splice(best, 1); if (o.kind === 2) { s.streak = 0; less(s, 40); s.fx.push(['mine', q.x, q.d]); continue; }
      const pts = Math.round(((o.kind === 1 ? 29 : 12) + (q.d - RANGE.D0) * 0.35) * (1 + Math.min(10, s.streak) / 10)); s.streak++; s.hits++; s.score += pts; s.fx.push([o.kind ? 'gold' : 'hit', q.x, q.d, pts]); }
  },
};

/* ---- 3. Reef Run ---- */
export const REEF = { W: 9, FIRST: 55, GAP: 34 };
export const gateAt = (seed, k) => { let c = 0; for (let i = Math.max(0, k - 5); i <= k; i++) { /* a few back is enough to know which side we came from */ const h = hash(seed, 700, i), sd = hash(seed, 701, i) < 0.5 ? -1 : 1, m = 3 + h * 5.2; c = i === Math.max(0, k - 5) ? (h * 2 - 1) * 6 : Math.abs(c + sd * m) > 7 ? c - sd * m : c + sd * m; c = cl(c, -7, 7); } return { k, s: REEF.FIRST + k * REEF.GAP, c, r: Math.max(1.3, 2.3 - k * 0.022) }; };
const reef = {
  init: (seed) => ({ seed, score: 0, x: 0, px: 0, vx: 0, s: 0, ps: 0, v: 13, streak: 0, best: 0, pass: 0, stun: 0, crash: 0, g: 0, gates: [gateAt(seed, 0), gateAt(seed, 1)], rocks: [], kr: 0, fx: [] }),
  rock(s, k) { const a = s.gates.find((g) => g.k === k) || gateAt(s.seed, k), b = gateAt(s.seed, k + 1), out = [], mid = lerp(a.c, b.c, 0.5); if (hash(s.seed, 720, k) < 0.3 + Math.min(0.55, k * 0.012)) out.push({ s: a.s + REEF.GAP / 2, x: cl(mid + (hash(s.seed, 721, k) * 2 - 1) * 1.6, -8.5, 8.5), r: 1.05 }); if (hash(s.seed, 722, k) < 0.6) out.push({ s: a.s + REEF.GAP * (0.35 + hash(s.seed, 723, k) * 0.4), x: (hash(s.seed, 724, k) * 2 - 1) * 8.5, r: 1.05 }); return out; },
  step(s, v, n) {
    const t = n / (75 * TPS), top = lerp(17, 35, t), tx = ((v % 1024) / 1023 * 2 - 1) * REEF.W; s.px = s.x; s.ps = s.s; if (s.stun > 0) s.stun--;
    const want = s.stun ? 0 : cl((tx - s.x) * 5, -15, 15); s.vx += (want - s.vx) * 0.17; s.x = cl(s.x + s.vx * D, -REEF.W, REEF.W); s.v += (top - s.v) * 0.02; s.s += s.v * D;
    while (s.gates[s.gates.length - 1].s < s.s + 150) s.gates.push(gateAt(s.seed, s.gates[s.gates.length - 1].k + 1)); while (REEF.FIRST + s.kr * REEF.GAP < s.s + 130) s.rocks.push(...reef.rock(s, s.kr++));
    for (const g of s.gates) if (g.s > s.ps && g.s <= s.s) { const q = Math.abs(s.x - g.c); if (q < g.r) { const mid = q < 0.45, pts = Math.round((17 + (mid ? 8 : 0)) * (1 + Math.min(10, s.streak) / 10)); s.streak++; s.pass++; s.best = Math.max(s.best, s.streak); s.score += pts; g.ok = 1; s.fx.push([mid ? 'mid' : 'gate', g.c, g.s, pts]); } else { s.streak = 0; g.ok = -1; s.fx.push(['miss', s.x, g.s]); } }
    for (const o of s.rocks) if (!o.hit && Math.abs(o.s - s.s) < 1.1 && Math.abs(o.x - s.x) < o.r + 0.32) { o.hit = 1; s.v *= 0.4; s.stun = 11; s.streak = 0; s.crash++; less(s, 15); s.fx.push(['rock', s.x, o.s]); }
    while (s.gates.length > 2 && s.gates[0].s < s.s - 14) s.gates.shift(); while (s.rocks.length && s.rocks[0].s < s.s - 26) s.rocks.shift();
  },
};

/* ---- 4. Castle Stack: y of the input says how far into the step the press came, so timing is exact ---- */
export const STACK = { SIZE: 4, SWING: 5.4, PERFECT: 0.17 };
const stack = {
  init: (seed) => { const s = { seed, score: 0, lv: 0, tw: 0, ax: 0, p: 0, dir: 1, v: 0, x: 0, z: 0, w: STACK.SIZE, d: STACK.SIZE, perf: 0, best: 0, wait: 0, was: 0, top: [], fx: [] }; stack.next(s); return s; },
  next(s) { s.ax = s.lv % 2; const k = s.tw * 200 + s.lv; s.dir = hash(s.seed, 800, k) < 0.5 ? 1 : -1; s.p = -s.dir * STACK.SWING; s.v = Math.min(17, 5 + s.lv * 0.44) * (s.lv > 5 ? 0.85 + hash(s.seed, 801, k) * 0.35 : 1); },
  step(s, v) {
    const b = v >= 1048576 ? 1 : 0, press = b && !s.was; s.was = b; if (s.wait > 0) { s.wait--; return; }
    if (press) {
      const at = s.p + s.dir * s.v * D * ((Math.floor(v / 1024) % 1024) / 1024), off = at - 0, size = s.ax ? s.d : s.w, a = Math.abs(off), x = s.ax ? s.x : s.x + at, z = s.ax ? s.z + at : s.z;
      if (a >= size) { s.fx.push(['fall', x, z, s.lv, s.w, s.d]); s.lv = 0; s.tw++; s.perf = 0; s.x = s.z = 0; s.w = s.d = STACK.SIZE; s.top = []; s.wait = 48; stack.next(s); return; }
      let pts = 4 + Math.min(26, s.lv) * 0.22; if (a <= STACK.PERFECT) { s.perf++; pts *= 2; if (s.perf >= 3) { s.w = Math.min(STACK.SIZE, s.w + 0.22); s.d = Math.min(STACK.SIZE, s.d + 0.22); } s.fx.push(['perfect', s.x, s.z, Math.round(pts)]); }
      else { s.perf = 0; const cut = size - a; if (s.ax) { s.d = cut; s.z += off / 2; } else { s.w = cut; s.x += off / 2; } s.fx.push(['drop', s.x, s.z, Math.round(pts), s.ax, off, a]); }
      s.score += Math.round(pts); s.top.push({ x: s.x, z: s.z, w: s.w, d: s.d, lv: s.lv }); if (s.top.length > 40) s.top.shift(); s.lv++; s.best = Math.max(s.best, s.lv); s.wait = 5; stack.next(s); return;
    }
    s.p += s.dir * s.v * D; if (s.p > STACK.SWING) { s.p = STACK.SWING * 2 - s.p; s.dir = -1; } else if (s.p < -STACK.SWING) { s.p = -STACK.SWING * 2 - s.p; s.dir = 1; }
  },
};

const SIMS = [storm, range, reef, stack];
/* one player's try at one contest. log = [input, how many steps, input, how many steps…] */
export class Run {
  constructor(ev, seed) { this.ev = ev; this.seed = seed | 0; this.total = EVENTS[ev].secs * TPS; this.n = 0; this.log = []; this.s = SIMS[ev].init(this.seed); }
  step(v) { if (this.n >= this.total) return; const l = this.log; if (l.length && l[l.length - 2] === v) l[l.length - 1]++; else l.push(v, 1); SIMS[this.ev].step(this.s, v, this.n); this.n++; }
  idle(to) { while (this.n < to && this.n < this.total) { this.step(IDLE); this.s.fx.length = 0; } }
  static play(ev, seed, log) { const r = new Run(ev, seed); for (let i = 0; i < log.length; i += 2) for (let k = 0; k < log[i + 1]; k++) { r.step(log[i]); r.s.fx.length = 0; } return r; }
}
export const packLog = (list) => { const o = []; for (const v of list) if (o.length && o[o.length - 2] === v) o[o.length - 1]++; else o.push(v, 1); return o; };
/* a log that came over the network: whole numbers in range, and never more steps than allowed */
export const okLog = (l, max) => { if (!Array.isArray(l) || l.length % 2 || l.length > max * 2) return 0; let n = 0; for (let i = 0; i < l.length; i += 2) { if (!Number.isInteger(l[i]) || l[i] < 0 || l[i] > MAXV || !Number.isInteger(l[i + 1]) || l[i + 1] < 1) return 0; n += l[i + 1]; if (n > max) return 0; } return n; };

/* what first, second and third place get, in $DMR. DeadManRolln sends it by hand after the tournament */
export const PRIZES = [1500000, 900000, 600000];
/* the opening time while no date has been set: far in the future, so entries stay closed and pages say "coming soon" */
export const TBA = 4e12;
