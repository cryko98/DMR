/* MIND VS HANDS - online duels: the wire format (shared with server/src/duel.js) and the client.
   No import side effects, so the Worker and the Node tests load this very file.

   WIRE FORMAT. Everything that happens 30 times a second is binary (little endian), the rest is small JSON.
   All times are "room time": whole milliseconds on the server's clock since the room was opened.
     STATE 44 bytes, client -> server -> everybody else (the server only stamps byte 1)
       0 u8  1            1 u8  player slot     2 u8  epoch (a new one at every spawn / correction; old ones are ignored)
       3 u8  gun index    4 u16 sequence        6 u16 flags (see F)
       8 u32 time         12 f32x3 position     24 i16x3 velocity * 256
      30 u16 heading (full turn = 65536)        32 i16 pitch * 10000      34 u8 trick index  35 u8 trick progress * 255
      36 i16 roll * 5000                        38 i16 flip * 5000 (both: trick rotation so far)
      40 u16 face (chair / hips heading, 65536)  42 u8 scope progress * 255                    43 u8 not used
     PING  9 bytes: u8 2, f64 client time.   PONG 17 bytes: u8 3, f64 client time, f64 room time. */
export const STATE_BYTES = 44, PROTO = 2;
export const GUN_IDS = ['longhorn', 'dmr', 'rattler'];
export const TRICK_IDS = ['', '360', '540', '720', 'backflip', 'frontflip', 'barrel', 'drift', 'taunt', 'behind', '1080', 'spin'];
export const F = { ground: 1, crouch: 2, scoped: 4, sprint: 8, dash: 16, grapple: 32, hover: 64, fire: 128, reload: 256, away: 512, slide: 1024, behind: 2048, wall: 4096, mantle: 8192 };
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), num = (v) => (Number.isFinite(v) ? v : 0);
/* shortest way round from angle a to angle b */
export const turn = (a, b) => { const d = (b - a) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };

export function packState(s, slot = 0) {
  const b = new ArrayBuffer(STATE_BYTES), v = new DataView(b), i16 = (o, x) => v.setInt16(o, clamp(Math.round(num(x)), -32768, 32767), true);
  v.setUint8(0, 1); v.setUint8(1, slot); v.setUint8(2, s.epoch & 255); v.setUint8(3, Math.max(0, typeof s.gun === 'string' ? GUN_IDS.indexOf(s.gun) : s.gun | 0));
  v.setUint16(4, s.seq & 65535, true); let f = 0; for (const k in F) if (s[k]) f |= F[k]; v.setUint16(6, f, true); v.setUint32(8, Math.max(0, Math.round(num(s.t))), true);
  for (let i = 0; i < 3; i++) { v.setFloat32(12 + i * 4, num(s.p[i]), true); i16(24 + i * 2, s.v ? s.v[i] * 256 : 0); }
  const ang = (x) => Math.round((((num(x) % TAU) + TAU) % TAU) / TAU * 65536) & 65535; v.setUint16(30, ang(s.h), true); v.setUint16(40, ang(s.face === undefined ? s.h : s.face), true); i16(32, s.pitch * 1e4);
  v.setUint8(34, Math.max(0, typeof s.trick === 'string' ? TRICK_IDS.indexOf(s.trick) : s.trick | 0)); v.setUint8(35, clamp(Math.round(num(s.trickK) * 255), 0, 255)); i16(36, s.roll * 5e3); i16(38, s.flip * 5e3); v.setUint8(42, clamp(Math.round(num(s.scopeK) * 255), 0, 255));
  return b;
}
/* null when the bytes are not a sane state */
export function readState(buf) {
  if (!(buf instanceof ArrayBuffer) || buf.byteLength !== STATE_BYTES) return null; const v = new DataView(buf); if (v.getUint8(0) !== 1) return null;
  const p = [v.getFloat32(12, true), v.getFloat32(16, true), v.getFloat32(20, true)]; if (!p.every((x) => Number.isFinite(x) && Math.abs(x) < 5000)) return null;
  const f = v.getUint16(6, true), g = v.getUint8(3); if (g >= GUN_IDS.length) return null;
  const s = { slot: v.getUint8(1), epoch: v.getUint8(2), gun: GUN_IDS[g], seq: v.getUint16(4, true), t: v.getUint32(8, true), p, v: [v.getInt16(24, true) / 256, v.getInt16(26, true) / 256, v.getInt16(28, true) / 256], h: v.getUint16(30, true) / 65536 * TAU, pitch: v.getInt16(32, true) / 1e4, trick: TRICK_IDS[v.getUint8(34)] || '', trickK: v.getUint8(35) / 255, roll: v.getInt16(36, true) / 5e3, flip: v.getInt16(38, true) / 5e3, face: v.getUint16(40, true) / 65536 * TAU, scopeK: v.getUint8(42) / 255 };
  for (const k in F) s[k] = !!(f & F[k]); return s;
}

/* A track = the last seconds of one player, sorted by the time the sender measured them. Used by the client to
   draw the other player and by the server to rewind to what a shooter saw: the same maths on both sides. */
export const EXTRA_MS = 100;
export class Track {
  constructor(keepMs = 1500) { this.keep = keepMs; this.a = []; }
  clear() { this.a.length = 0; }
  get last() { return this.a[this.a.length - 1] || null; }
  add(s) { const a = this.a; let i = a.length; while (i && a[i - 1].t > s.t) i--; if (i && a[i - 1].t === s.t) return false; a.splice(i, 0, s); const old = a[a.length - 1].t - this.keep; while (a.length > 2 && a[1].t < old) a.shift(); return true; }
  /* where the player was at time t. out.age > 0: guessed past the newest sample */
  at(t, out = {}) {
    const a = this.a, n = a.length; if (!n) return null; let i = n - 1; while (i > 0 && a[i].t > t) i--;
    const A = a[i], B = a[i + 1]; out.s = A; out.age = 0; out.p = out.p || [0, 0, 0]; out.v = out.v || [0, 0, 0];
    if (!B || t <= A.t) {
      const dt = B || t <= A.t ? 0 : Math.min(t - A.t, EXTRA_MS) / 1000; out.age = Math.max(0, t - A.t);
      for (let k = 0; k < 3; k++) { out.v[k] = A.v[k]; out.p[k] = A.p[k] + A.v[k] * dt; } if (A.ground && out.p[1] < A.p[1]) out.p[1] = A.p[1];
      out.h = A.h; out.pitch = A.pitch; out.roll = A.roll; out.flip = A.flip; out.face = A.face; out.trickK = A.trickK; return out;
    }
    const D = B.t - A.t, u = (t - A.t) / D, u2 = u * u, u3 = u2 * u, d = D / 1000, smooth = D < 150 && A.epoch === B.epoch;
    if (A.epoch !== B.epoch) { for (let k = 0; k < 3; k++) { out.p[k] = A.p[k]; out.v[k] = A.v[k]; } out.h = A.h; out.pitch = A.pitch; out.roll = A.roll; out.flip = A.flip; out.face = A.face; out.trickK = A.trickK; return out; }
    for (let k = 0; k < 3; k++) {
      const p0 = A.p[k], p1 = B.p[k], m = (p1 - p0) / d; let v0 = A.v[k], v1 = B.v[k];
      /* a landing or a wall between the samples: the curve would overshoot, a straight line does not */
      const curve = smooth && Math.abs((v0 + v1) / 2 - m) < 2.5; if (!curve) v0 = v1 = m;
      out.p[k] = curve ? (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * d * v0 + (3 * u2 - 2 * u3) * p1 + (u3 - u2) * d * v1 : p0 + (p1 - p0) * u; out.v[k] = v0 + (v1 - v0) * u;
    }
    out.h = A.h + turn(A.h, B.h) * u; out.pitch = A.pitch + (B.pitch - A.pitch) * u; out.face = A.face + turn(A.face, B.face) * u; out.roll = A.roll + (Math.abs(B.roll - A.roll) < 3 ? (B.roll - A.roll) * u : 0); out.flip = A.flip + (Math.abs(B.flip - A.flip) < 3 ? (B.flip - A.flip) * u : 0); out.trickK = A.trick === B.trick && B.trickK >= A.trickK ? A.trickK + (B.trickK - A.trickK) * u : A.trickK; if (u > .5) out.s = B; return out;
  }
}

/* The picture of one remote player: adaptive delay, no pops. */
const BUF_MIN = 70, BUF_MAX = 120; export const LAG_MAX = 250;
class Remote {
  constructor() { this.track = new Track(); this.late = []; this.delay = 130; this.goal = 130; this.shown = -1; this.err = [0, 0, 0]; this.eh = 0; this.raw = {}; this.old = {}; this.out = { p: [0, 0, 0], v: [0, 0, 0] }; this.epoch = -1; this.was = [0, 0, 0]; this.wasH = 0; this.at = 0; this.has = false; }
  add(s, now) {
    if (this.epoch !== s.epoch) { if (this.epoch >= 0 && ((s.epoch - this.epoch) & 255) > 128) return; this.epoch = s.epoch; this.track.clear(); this.has = false; }
    if (!this.track.add(s)) return; const L = this.late; L.push(clamp(now - s.t, -50, 1500)); if (L.length > 90) L.shift(); if (L.length === 1) this.delay = this.goal = clamp(L[0] + 85, 80, LAG_MAX);
    if (L.length < 6) return; const o = [...L].sort((a, b) => a - b), base = o[Math.floor(o.length * .05)], p95 = o[Math.min(o.length - 1, Math.floor(o.length * .95))];
    /* network time + one sample + the usual jitter; the jitter part stays between 70 and 120 ms */
    this.goal = clamp(base + clamp(p95 - base + 42, BUF_MIN, BUF_MAX), 40, LAG_MAX); 
  }
  view(now) {
    const T = this.track; if (!T.a.length) return null; const dt = this.at ? clamp(now - this.at, 0, 250) : 0; this.at = now;
    /* the delay changes slowly (at most 6 % faster or slower), nobody notices */
    const dd = this.goal - this.delay; this.delay = Math.abs(dd) > 300 ? this.goal : this.delay + clamp(dd, -dt * .06, dt * .06);
    let rt = now - this.delay; if (this.shown > 0 && rt < this.shown && this.shown - rt < 300) rt = this.shown; const r = T.at(rt, this.raw), E = this.err, o = this.out;
    if (this.has) {
      /* new data changed what we believed about the previous frame: that difference is hidden and melts away */
      const q = T.at(this.shown, this.old); let big = 0; for (let k = 0; k < 3; k++) { E[k] += this.was[k] - q.p[k]; big += E[k] * E[k]; } this.eh += turn(q.h, this.wasH);
      if (big > 9) { E[0] = E[1] = E[2] = 0; this.eh = 0; } const m = Math.exp(-dt / 70); for (let k = 0; k < 3; k++) E[k] *= m; this.eh *= m;
    } else { E[0] = E[1] = E[2] = 0; this.eh = 0; this.has = true; }
    for (let k = 0; k < 3; k++) { this.was[k] = r.p[k]; o.p[k] = r.p[k] + E[k]; o.v[k] = r.v[k]; } this.wasH = r.h; this.shown = rt;
    const s = r.s; o.h = r.h + this.eh; o.pitch = r.pitch; o.roll = r.roll; o.flip = r.flip; o.face = r.face; o.trick = s.trick; o.trickK = r.trickK; o.gun = s.gun; o.scopeK = s.scopeK; o.epoch = s.epoch; for (const k in F) o[k] = s[k]; o.t = rt; o.stale = r.age > 1000; o.age = r.age; return o;
  }
}

export const newCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const LIVE = 'wss://dmr-rooms.dmr-rooms.workers.dev';
function findServer() {
  if (typeof location === 'undefined') return 'ws://localhost:8787'; if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return LIVE;
  const s = new URLSearchParams(location.search).get('srv') || ''; return /^wss?:\/\/[\w.:-]+$/.test(s) ? s : `ws://${location.hostname}:8787`;
}
/* why a socket was closed for good (no automatic return) */
const FINAL = { 4001: 'full', 4003: 'busy', 4002: 'too fast', 4004: 'idle', 4005: 'bad data', 4006: 'replaced', 4007: 'left', 4009: 'old version' };
export const BACK_MS = 20000, SEND_MS = 1000 / 30;

export class Net {
  /* opt: {quiet} = one of several players of this page (a bot): leaves the stored seat and the tab alone. Tests only: {url, socket(url) -> WebSocket, now()} */
  constructor(opt = {}) { this.o = opt; this.fns = new Map(); this.wall = opt.now || (() => performance.now()); this.reset(); }
  reset() {
    this.ws = null; this.status = 'off'; this.code = ''; this.id = -1; this.spectator = false; this.players = []; this.watchers = 0; this.phase = 'lobby'; this.opts = null; this.match = null; this.pub = false; this.size = 1; this.fill = false; this.level = 'pro'; this.runner = 0; this.startAt = 0; this.ts = [0, 0]; this.ping = 0; this.jitter = 0;
    this.off = 0; this.offGoal = null; this.syncs = []; this.rem = new Map(); this.epoch = 0; this.seq = 0; this.n = 0; this.lastSend = -1e9; this.lastState = null; this.me = null; this.token = ''; this.lostAt = 0; this.tries = 0; this.shots = new Map(); clearInterval(this.beat); clearTimeout(this.again); if (this.late) this.late.forEach(clearTimeout); this.late = new Set();
  }
  /* events: status, room, count, start, pause, resume, spawn, corr, shot, tag, deny, fall, sudden, hp, fx, end, away, ping, error, closed */
  on(e, f) { if (!this.fns.has(e)) this.fns.set(e, new Set()); this.fns.get(e).add(f); return () => this.fns.get(e).delete(f); }
  emit(e, ...a) { for (const f of this.fns.get(e) || []) try { f(...a); } catch (x) { console.error('net ' + e, x); } }
  setStatus(s, why) { this.status = s; this.emit('status', s, why); }
  get server() { return this.o.url || findServer(); }
  get enemy() { const me = this.self; return this.players.find((p) => p.id !== this.id && (!me || p.team !== me.team)) || null; }
  get self() { return this.players.find((p) => p.id === this.id) || null; }
  get online() { return this.status === 'on'; }
  /* room time now, in ms */
  time() { return this.wall() + this.off; }

  /* resolves with the welcome message, rejects with Error(reason): full, busy, failed, old version */
  /* tok: only for a quiet one, the seat it takes over */
  join(code, me = {}, tok = '') {
    this.leave(true); this.code = cleanCode(code); this.me = { name: String(me.name || '').slice(0, 24), kind: me.kind === 'link' ? 'link' : 'hands', chair: me.chair === 'billy' ? 'billy' : 'zach', assist: me.assist === undefined ? me.kind === 'link' : !!me.assist, watch: !!me.watch, size: clamp(me.size | 0, 1, 5), acct: String(me.account || '').slice(0, 64), ...(me.bot ? { bot: true, own: me.own } : {}) };
    if (this.code.length !== 4) return Promise.reject(new Error('bad code')); if (this.o.quiet) this.token = tok; else try { this.token = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('duel:' + this.code)) || ''; } catch (e) { /* private mode */ }
    if (!this.o.quiet) this.watchTab(); return new Promise((ok, no) => { this.wait = { ok, no }; this.setStatus('connecting'); this.open(); });
  }
  async quick(me = {}, tries = 2) {
    let code = ''; try { const r = await fetch(this.server.replace(/^ws/, 'http') + '/duel/quick?size=' + clamp(me.size | 0, 1, 5), { cache: 'no-store', ...(this.o.fetch || {}) }); if (r.status === 503) throw new Error('busy'); code = (await r.json()).code; } catch (e) { throw new Error(e.message === 'busy' ? 'busy' : 'failed'); }
    try { return await this.join(code, me); } catch (e) { if (e.message === 'full' && tries > 0) return this.quick(me, tries - 1); throw e; }
  }
  /* the open public rooms, for the menu: {max, open, rooms:[{code,host,mode,phase,n}]} or null */
  async rooms() { try { const r = await fetch(this.server.replace(/^ws/, 'http') + '/duel/rooms', { cache: 'no-store', ...(this.o.fetch || {}) }); return r.ok ? await r.json() : null; } catch (e) { return null; } }
  open() {
    const url = `${this.server}/duel/room/${this.code}`; let ws; try { ws = this.o.socket ? this.o.socket(url) : new WebSocket(url); } catch (e) { this.closed(null, { code: 0 }); return; }
    ws.binaryType = 'arraybuffer'; this.ws = ws; ws.onopen = () => { if (this.ws !== ws) return; ws.send(JSON.stringify({ t: 'hello', v: PROTO, ...this.me, tok: this.token })); this.syncs = []; for (let i = 0; i < 6; i++) this.later(() => this.pingNow(), i * 90); };
    ws.onmessage = (e) => { if (this.ws === ws) this.got(e.data); }; ws.onerror = () => {}; ws.onclose = (e) => this.closed(ws, e);
    clearInterval(this.beat); let k = 0; this.beat = setInterval(() => { if (++k % 4 === 0) this.pingNow(); /* a hidden tab draws no frames: keep the seat warm */ if (this.lastState && this.phase === 'live' && this.wall() - this.lastSend > 400) this.sendState({ ...this.lastState, v: [0, 0, 0], away: true }, true); }, 500);
  }
  later(f, ms) { const h = setTimeout(() => { this.late.delete(h); f(); }, ms); this.late.add(h); return h; }
  send(o) { const w = this.ws; if (!w || w.readyState !== 1) return false; w.send(typeof o === 'string' || o instanceof ArrayBuffer ? o : JSON.stringify(o)); return true; }
  leave(quiet) { const w = this.ws, was = this.status !== 'off'; if (w) { this.ws = null; try { if (w.readyState === 1) w.send('{"t":"leave"}'); w.close(); } catch (e) { /* gone */ } } this.forget(); this.reset(); if (was && !quiet) { this.setStatus('off'); this.emit('closed', 'left'); } }
  forget() { if (!this.o.quiet) try { if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('duel:' + this.code); } catch (e) { /* private mode */ } }
  closed(ws, e) {
    if (ws && this.ws !== ws) return; this.ws = null; clearInterval(this.beat); const why = FINAL[e.code], now = this.wall(); const seated = this.token && this.id >= 0 && !this.wait;
    if (!why && seated && (!this.lostAt || now - this.lostAt < BACK_MS)) { if (!this.lostAt) { this.lostAt = now; this.tries = 0; } this.setStatus('reconnecting', Math.max(0, BACK_MS - (now - this.lostAt))); this.again = setTimeout(() => this.open(), Math.min(2000, 250 * 2 ** this.tries++)); return; }
    const reason = why || (this.wait ? 'failed' : 'lost'), w = this.wait; this.wait = null; if (why !== 'replaced') this.forget(); this.reset(); this.setStatus('off', reason); if (w) w.no(new Error(reason)); else this.emit('closed', reason);
  }
  watchTab() { if (this.tab || typeof document === 'undefined') return; this.tab = true; document.addEventListener('visibilitychange', () => { if (this.online) this.send({ t: 'away', v: document.hidden }); }); }

  /* ---- clock: best third of the last pings, median; small changes are slid in ---- */
  pingNow() { if (!this.ws || this.ws.readyState !== 1) return; const b = new ArrayBuffer(9), v = new DataView(b); v.setUint8(0, 2); v.setFloat64(1, this.wall(), true); this.ws.send(b); }
  pong(v) {
    const now = this.wall(), c = v.getFloat64(1, true), rtt = now - c; if (!(rtt >= 0 && rtt < 5000)) return; const S = this.syncs; S.push({ rtt, off: v.getFloat64(9, true) - (c + rtt / 2) }); if (S.length > 15) S.shift();
    const o = [...S].sort((a, b) => a.rtt - b.rtt); this.ping = Math.round(o[o.length >> 1].rtt); this.jitter = Math.round(o[Math.floor(o.length * .9)].rtt - o[0].rtt);
    const g = o.slice(0, Math.max(1, Math.ceil(o.length / 3))).map((x) => x.off).sort((a, b) => a - b), m = g[g.length >> 1];
    if (this.offGoal === null || Math.abs(m - this.off) > 120) this.off = m; else this.off += clamp(m - this.off, -4, 4); this.offGoal = m; this.emit('ping', this.ping);
  }

  /* ---- sending ---- */
  /* call it every frame; it sends at most 30 a second (force = right now). s = {p,v,h,pitch,ground,crouch,gun,scoped,trick,trickK,roll,sprint,...} */
  sendState(s, force) {
    this.lastState = s; const now = this.wall(); if (this.spectator || !this.online || this.phase !== 'live' || this.offGoal === null || (!force && now - this.lastSend < SEND_MS - 2)) return false;
    this.lastSend = !force && now - this.lastSend < SEND_MS * 1.5 ? this.lastSend + SEND_MS : now; s.epoch = this.epoch; s.seq = this.seq = (this.seq + 1) & 65535; s.t = this.time(); return this.send(packState(s));
  }
  /* the same from a phys.js body: x = {gun, scoped, scopeK, trick, trickK, flip, roll, behind, sprint, fire, reload}. Short events (wall kick, shot) are kept until
     the next packet leaves, and the rope of the grapple is announced by itself (fx 'grapple' [x,y,z] / 'unhook') */
  sendBody(b, x = {}, force) {
    const s = this.st || (this.st = { p: [0, 0, 0], v: [0, 0, 0] }), L = this.latch || (this.latch = {}); for (let i = 0; i < 3; i++) { s.p[i] = b.p[i]; s.v[i] = b.v[i]; }
    if (b.ev & 512) L.wall = 1; if (x.fire) L.fire = 1; s.h = b.h; s.pitch = b.pitch; s.face = b.face; s.ground = b.ground; s.crouch = b.crouch; s.slide = b.slide; s.hover = b.hover; s.grapple = b.hook === 2; s.dash = b.dashT > 0; s.mantle = b.mantle > 0;
    s.gun = x.gun; s.scoped = x.scoped; s.scopeK = x.scopeK; s.trick = x.trick; s.trickK = x.trickK; s.flip = x.flip; s.roll = x.roll; s.behind = x.behind; s.sprint = x.sprint; s.reload = x.reload; s.away = false; s.wall = !!L.wall; s.fire = !!L.fire;
    if ((b.hook > 0) !== !!this.rope) { this.rope = b.hook > 0; if (this.phase === 'live') this.sendFx(this.rope ? 'grapple' : 'unhook', this.rope ? b.hp : []); }
    if (!this.sendState(s, force)) return false; L.wall = L.fire = 0; return true;
  }
  /* o = the eye (phys.newShot starts there), d = direction, h/pitch = view (optional), gun = id. hit (when already known) = {id, part, p, ms} with ms = flight time.
     state = own state at this very moment (recommended), returns the shot number */
  sendShot({ o, d, gun, hit, trick, scoped, h, pitch, state }) {
    if (state) this.sendState(state, true); const n = ++this.n, t = Math.round(this.time()), rt = this.shownTime(); this.shots.set(n, t); if (this.shots.size > 40) this.shots.delete(this.shots.keys().next().value);
    const m = { t: 'shot', n, at: t, rt, o: o.map(r3), d: d.map(r5), gun, sc: scoped ? 1 : 0 }; if (h !== undefined) { m.h = r5(h); m.pitch = r5(pitch); } if (trick) m.trick = Math.round(+trick.score || +trick || 0); if (hit) m.hit = this.hitMsg(hit); this.send(m); return n;
  }
  /* the simulated bullet of shot n reached somebody. id: player id or 'd3' for drone 3 */
  sendHit(n, hit) { this.send({ t: 'hit', n, hit: this.hitMsg({ ...hit, ms: hit.ms === undefined ? this.time() - (this.shots.get(n) || this.time()) : hit.ms }) }); }
  hitMsg(h) { const r = typeof h.id === 'number' ? this.rem.get(h.id) : null; return { id: h.id, part: String(h.part || ''), p: Array.from(h.p, r3), ms: Math.round(h.ms || 0), rt: this.shownTime(h.id), tp: h.tp ? h.tp.map(r3) : r && r.has ? r.out.p.map(r3) : undefined, ag: r && r.out.age > 0 ? Math.round(r.out.age) : undefined }; }
  /* which moment of the other player is on the screen right now */
  shownTime(id) { const e = this.enemy, r = this.rem.get(typeof id === 'number' ? id : e ? e.id : -1); return Math.round(r && r.has ? Math.max(r.shown, this.time() - LAG_MAX) : this.time()); }
  sendSwap(gun, at = this.time()) { this.send({ t: 'swap', gun, at: Math.round(at) }); }
  /* fell into the sea */
  sendOut() { this.send({ t: 'out' }); }
  sendReload(gun, at = this.time()) { this.send({ t: 'reload', gun, at: Math.round(at) }); }
  /* swap / reload: at = the net.time() that was used for the local weapon state (rules.swapArms / reloadArms), so both sides agree to the millisecond */
  /* purely for the eyes and ears of the other player: 'reload','grapple','taunt','inspect','jet'...; a = up to 6 numbers */
  sendFx(k, a = []) { this.send({ t: 'fx', k, a: a.slice(0, 6).map(r3) }); }
  ready(v = true) { this.send({ t: 'ready', v: !!v }); }
  rematch(v = true) { this.ready(v); }
  /* {mode, pub, size, fill, level} (first player only; fill = bots in every empty seat), {name, kind, chair, assist, team} (yourself) */
  options(o) { for (const k of ['kind', 'chair', 'assist', 'name']) if (o[k] !== undefined && this.me) this.me[k] = o[k]; this.send({ t: 'opts', ...o }); }
  forfeit() { this.send({ t: 'forfeit' }); }

  /* ---- receiving ---- */
  /* the other player as he should be drawn now, or null. The object is reused every call */
  remote(now, id) { const e = id === undefined ? this.enemy : { id }; const r = e && this.rem.get(e.id); if (!r) return null; const o = r.view(now === undefined ? this.time() : now), p = this.players.find((x) => x.id === e.id); if (o) { o.id = e.id; o.kind = p ? p.kind : 'hands'; o.alive = !p || p.alive !== false; } return o; }
  got(d) {
    if (d instanceof ArrayBuffer) { const v = new DataView(d), k = d.byteLength ? v.getUint8(0) : 0; if (k === 3 && d.byteLength === 17) this.pong(v); else if (k === 1) for (let o = 0; o + STATE_BYTES <= d.byteLength; o += STATE_BYTES) { /* a team match sends several players in one message */ const s = readState(d.byteLength === STATE_BYTES ? d : d.slice(o, o + STATE_BYTES)); if (s && s.slot !== this.id) { let r = this.rem.get(s.slot); if (!r) this.rem.set(s.slot, r = new Remote()); r.add(s, this.time()); } } return; }
    let m; try { m = JSON.parse(d); } catch (e) { return; } if (!m || typeof m !== 'object') return; if (m.ts) this.ts = m.ts;
    switch (m.t) {
      case 'welcome': {
        this.id = m.id; this.spectator = !!m.watch; this.token = m.tok || ''; if (this.offGoal === null) this.off = m.now - this.wall(); try { if (this.token && !this.o.quiet && typeof sessionStorage !== 'undefined') sessionStorage.setItem('duel:' + this.code, this.token); } catch (e) { /* private mode */ }
        const back = !!this.lostAt, ran = this.phase === 'live' || this.phase === 'count' || this.phase === 'pause'; this.lostAt = 0; this.tries = 0; this.rem.clear(); this.room(m); if (m.epoch !== undefined) this.epoch = m.epoch; this.setStatus('on', back ? 'back' : ''); const w = this.wait; this.wait = null; if (w) w.ok(m); for (const s of m.spawns || []) this.spawned(s); /* the server was restarted under a running match: it is gone */ if (back && ran && m.phase === 'lobby') this.emit('end', { t: 'end', winner: 0, draw: true, why: 'restart', sc: [], final: null, wins: [] }); if (!this.o.quiet && typeof document !== 'undefined' && document.hidden) this.send({ t: 'away', v: true }); this.emit('room', this); break;
      }
      case 'room': this.room(m); this.emit('room', this); break;
      case 'count': this.phase = 'count'; this.match = m.match || this.match; this.emit('count', m); break;
      case 'start': this.phase = 'live'; this.match = { ...this.match, ...m.match }; this.emit('start', m); break;
      case 'pause': this.phase = 'pause'; this.emit('pause', m); break;
      case 'resume': this.phase = 'count'; this.match = m.match; this.emit('resume', m); break;
      case 'spawn': this.spawned(m); break;
      /* the server did not believe a position: go back there (only meant for m.id) */
      case 'corr': this.moved(m); if (m.id === this.id) this.emit('corr', m); break;
      case 'fall': { const p = this.players.find((x) => x.id === m.id); if (p) p.alive = false; this.score(m.sc); this.emit('fall', m); break; }
      case 'hp': { const p = this.players.find((x) => x.id === m.id); if (p) p.hp = m.hp; this.emit('hp', m); break; }
      case 'sudden': this.match = m.match; this.emit('sudden', m); break;
      /* shown when the drawn picture of the shooter reaches the moment he fired */
      case 'shot': { const r = this.rem.get(m.id), w = r && r.has ? clamp(m.at - (this.time() - r.delay), 0, LAG_MAX) : 0; this.held = Math.max(this.held || 0, this.wall() + w); this.later(() => this.emit('shot', m), w); break; }
      case 'tag': { const w = m.by !== this.id ? clamp((this.held || 0) - this.wall(), 0, LAG_MAX) : 0, f = () => { const p = this.players.find((x) => x.id === m.id); if (p) { p.hp = m.hp; if (m.out) p.alive = false; } if (m.sc) this.score(m.sc); this.emit('tag', m); }; if (w > 1) this.later(f, w); else f(); break; }
      /* after the last shot has been seen */
      case 'end': { this.phase = 'end'; this.score(m.sc); this.later(() => this.emit('end', m), clamp((this.held || 0) - this.wall(), 0, LAG_MAX) + 1); break; }
      default: if (/^(deny|fx|away|error|bots)$/.test(m.t)) this.emit(m.t, m);
    }
  }
  moved(m) { if (m.id === this.id) { this.epoch = m.epoch; this.lastState = null; } else { const r = this.rem.get(m.id); if (r) { r.track.clear(); r.has = false; r.epoch = -1; } } }
  spawned(m) { const p = this.players.find((x) => x.id === m.id); if (p) { p.alive = true; p.hp = m.hp; } this.moved(m); this.emit('spawn', m); }
  /* match time in seconds right now (drones: rules.dronePos(d, net.matchTime(), out)) and seconds left */
  matchTime() { return this.match && this.phase === 'live' ? Math.max(0, (this.time() - this.match.t0) / 1000) : this.match ? this.match.t : 0; }
  timeLeft() { const m = this.match; return !m || m.left < 0 ? Infinity : Math.max(0, m.left - (this.matchTime() - m.t)); }
  score(sc) { if (!sc) return; if (sc.ts) this.ts = sc.ts; for (const [id, s] of sc) { const p = this.players.find((x) => x.id === id); if (p) Object.assign(p, s); } }
  room(m) { this.players = m.players; this.watchers = m.watchers | 0; this.phase = m.phase; this.opts = m.opts; this.host = m.host; this.pub = !!m.pub; this.match = m.match || null; this.size = m.opts?.size || 1; this.fill = !!m.opts?.fill; this.level = m.opts?.level || 'pro'; this.runner = m.runner || 0; this.startAt = m.startAt || 0; if (m.match?.ts) this.ts = m.match.ts; for (const id of this.rem.keys()) if (!this.players.some((p) => p.id === id)) this.rem.delete(id); }
}
const r3 = (v) => Math.round(num(v) * 1000) / 1000, r5 = (v) => Math.round(num(v) * 1e5) / 1e5;
export const net = new Net();
