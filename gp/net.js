/* Rolln GP online: what goes over the wire (shared with server/src/kart.js) and the client.
   No import side effects, so the Worker and the Node tests load this very file.

   Everything is small JSON. All times are "room time": whole milliseconds on the server's clock since the room was opened.
   A racer is a person (id 1 to 8, the seat) or a computer kart (id 11 to 17).
     {t:'s', a:[time, x, z, heading, speed, steer, progress, flags]}   my own kart, about 14 times a second; the others get it with i = my id
     {t:'b', l:[[id, time, x, z, ...], ...]}                           the computer karts, sent by the player who runs them
   progress = metres driven since the first crossing of the start line (negative on the grid). */
export const PROTO = 1, LEN = 1265.149, LAPS = 3, SEATS = 8, SEND_MS = 70, BACK_MS = 20000, COUNT_MS = 4500, LAST_MS = 60000, BOT0 = 11;
export const LEVELS = ['easy', 'normal', 'hard'], KINDS = ['nitro', 'shield', 'wave', 'rocket'];
export const BOX_AT = [0.1, 0.34, 0.58, 0.83], BOX_ROW = 4, BOX_MS = 3500; /* item boxes: rows of four, back after 3.5 s */
export const F = { boost: 1, shield: 2, spin: 4, left: 8, right: 16, auto: 32 };
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), fin = (v) => typeof v === 'number' && Number.isFinite(v);
const turn = (a, b) => { const d = (b - a) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;

export const pack = (t, r, flags) => [Math.round(t), r2(r.x), r2(r.z), r3(r.h), r2(r.v), r2(r.steer), r2(r.prog), flags];
/* null when these are not the numbers of a kart on this track */
export function unpack(a) {
  if (!Array.isArray(a) || a.length !== 8 || !a.every(fin)) return null; const [t, x, z, h, v, steer, prog, f] = a;
  if (t < 0 || Math.abs(x) > 260 || Math.abs(z) > 260 || Math.abs(h) > 7 || Math.abs(v) > 60 || Math.abs(steer) > 1.5 || prog < -LEN - 60 || prog > LEN * (LAPS + 9) || !Number.isInteger(f) || f < 0 || f > 63) return null;
  return { t, x, z, h, v, steer, prog, f };
}

/* the last second of one kart. at() gives where it was; `ahead` = how old that is, the game drives it on along the road from there */
export class Track {
  constructor() { this.a = []; this.late = 60; }
  clear() { this.a.length = 0; }
  get last() { return this.a[this.a.length - 1] || null; }
  add(s, now) { const a = this.a, l = this.last; if (l && s.t <= l.t) return false; this.late += (clamp(now - s.t, 0, 400) - this.late) * 0.08; a.push(s); while (a.length > 2 && a[1].t < s.t - 1000) a.shift(); return true; }
  at(now, out) {
    const a = this.a, n = a.length; if (!n) return null; const rt = now - clamp(this.late + 80, 120, 260); let i = n - 1; while (i > 0 && a[i].t > rt) i--;
    const A = a[i], B = a[i + 1], u = B ? clamp((rt - A.t) / (B.t - A.t), 0, 1) : 0, mix = (k) => (B ? A[k] + (B[k] - A[k]) * u : A[k]);
    for (const k of ['x', 'z', 'v', 'steer', 'prog']) out[k] = mix(k); out.h = B ? A.h + turn(A.h, B.h) * u : A.h; out.f = u > 0.5 && B ? B.f : A.f; out.ahead = now - (A.t + (B ? (B.t - A.t) * u : 0)); return out;
  }
}

export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LIVE = 'wss://dmr-rooms.dmr-rooms.workers.dev';
export const newCode = () => Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
/* on this computer: port 8787, or another one with ?srv=8792 */
function findServer() {
  if (typeof location === 'undefined') return 'ws://localhost:8787'; if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return LIVE;
  const s = new URLSearchParams(location.search).get('srv') || ''; return `ws://${location.hostname}:${/^\d{2,5}$/.test(s) ? s : 8787}`;
}
/* why a socket was closed for good (no automatic return) */
const FINAL = { 4001: 'full', 4002: 'too fast', 4003: 'busy', 4004: 'idle', 4005: 'bad data', 4006: 'replaced', 4009: 'old version' };
const keep = { get(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }, set(k, v) { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch (e) { /* private mode */ } } };

export class Net {
  /* opt (tests only): {url, socket(url), headers} */
  constructor(opt = {}) { this.o = opt; this.fns = {}; this.reset(); }
  reset() { clearInterval(this.beat); clearTimeout(this.again); this.ws = null; this.status = 'off'; this.code = ''; this.id = 0; this.tok = ''; this.room = null; this.off = 0; this.goal = null; this.syncs = []; this.lostAt = 0; this.tries = 0; this.me = null; this.wait = null; this.slewAt = 0; }
  /* events: status, room, and every message by its name (go, s, b, box, nobox, use, hit, fin, end, left, sim) */
  on(k, f) { this.fns[k] = f; return this; }
  emit(k, ...a) { const f = this.fns[k]; if (f) try { f(...a); } catch (e) { console.error('kart net ' + k, e); } }
  get url() { return this.o.url || findServer(); }
  get http() { return this.url.replace(/^ws/, 'http'); }
  get online() { return this.status === 'on'; }
  get in() { return this.status === 'on' || this.status === 'back'; }
  get self() { return this.room && this.room.players.find((p) => p.id === this.id) || null; }
  get host() { return !!this.room && this.room.host === this.id; }
  get sim() { return !!this.room && this.room.sim === this.id; }
  /* room time now. Small corrections of the clock are spread out so nothing jumps */
  time() { const w = performance.now(); if (this.goal !== null) { const d = this.goal - this.off, m = clamp(w - this.slewAt, 0, 1000) * 0.05; this.off = Math.abs(d) > 400 ? this.goal : this.off + clamp(d, -m, m); } this.slewAt = w; return w + this.off; }
  async rooms() { try { const r = await fetch(this.http + '/kart/rooms', { cache: 'no-store', headers: this.o.headers }); return r.ok ? await r.json() : null; } catch (e) { return null; } }
  async quick(me) { let r; try { r = await fetch(this.http + '/kart/quick', { cache: 'no-store', headers: this.o.headers }); } catch (e) { throw new Error('failed'); } if (r.status === 503) throw new Error('busy'); if (!r.ok) throw new Error('failed'); return this.join((await r.json()).code, me); }
  /* resolves with the welcome message, rejects with Error(reason) */
  join(code, me) {
    this.leave(); this.code = cleanCode(code); if (this.code.length !== 4) return Promise.reject(new Error('bad code')); this.me = { name: String(me.name || '').slice(0, 24), mode: me.mode, chair: me.chair === 'billy' ? 'billy' : 'zach', acct: String(me.acct || '').slice(0, 64) }; this.tok = keep.get('kart:' + this.code);
    return new Promise((ok, no) => { this.wait = { ok, no }; this.set('join'); this.open(); });
  }
  set(s, why) { this.status = s; this.emit('status', s, why); }
  open() {
    const u = `${this.url}/kart/room/${this.code}`; let ws; try { ws = this.o.socket ? this.o.socket(u) : new WebSocket(u); } catch (e) { return this.closed(null, 0); } this.ws = ws;
    ws.onopen = () => { if (this.ws !== ws) return; ws.send(JSON.stringify({ t: 'hello', v: PROTO, ...this.me, tok: this.tok })); this.syncs = []; for (let i = 0; i < 5; i++) setTimeout(() => this.ping(), 80 * i); };
    ws.onmessage = (e) => { if (this.ws === ws) this.got(e.data); }; ws.onerror = () => {}; ws.onclose = (e) => this.closed(ws, e.code); clearInterval(this.beat); this.beat = setInterval(() => this.ping(), 2000);
  }
  ping() { this.send({ t: 'p', c: Math.round(performance.now()) }); }
  send(o) { const w = this.ws; if (!w || w.readyState !== 1) return false; w.send(JSON.stringify(o)); return true; }
  got(d) {
    let m; try { m = JSON.parse(d); } catch (e) { return; } if (!m || typeof m.t !== 'string') return;
    if (m.t === 'p') { const w = performance.now(), rtt = w - m.c, S = this.syncs; S.push([rtt, m.s + rtt / 2 - w]); if (S.length > 8) S.shift(); this.goal = S.reduce((a, b) => (b[0] < a[0] ? b : a))[1]; return; }
    if (m.t === 'welcome') { const again = this.id === m.id && !this.wait; this.id = m.id; this.tok = m.tok; keep.set('kart:' + this.code, m.tok); this.lostAt = 0; this.tries = 0; if (this.goal === null || !again) { this.goal = this.off = m.now - performance.now(); } this.room = m.room; this.set('on'); const w = this.wait; this.wait = null; this.emit('welcome', m, again); this.emit('room', m.room); if (w) w.ok(m); return; }
    if (m.t === 'room') this.room = m.room; else if (m.t === 'sim' && this.room) this.room.sim = m.id; this.emit(m.t, m.t === 'room' ? m.room : m);
  }
  closed(ws, code) {
    if (ws && this.ws !== ws) return; this.ws = null; const why = FINAL[code], now = performance.now();
    if (!why && this.id && !this.wait && (!this.lostAt || now - this.lostAt < BACK_MS)) { if (!this.lostAt) { this.lostAt = now; this.set('back'); } this.again = setTimeout(() => this.open(), Math.min(2000, 250 * 2 ** this.tries++)); return; }
    const w = this.wait, r = why || (w ? 'failed' : 'lost'); if (why !== 'replaced') keep.set('kart:' + this.code, ''); this.reset(); if (w) { this.set('off', ''); w.no(new Error(r)); } else this.set('off', r);
  }
  leave() { const w = this.ws; if (this.code && this.status !== 'off') keep.set('kart:' + this.code, ''); this.ws = null; if (w) try { if (w.readyState === 1) w.send('{"t":"leave"}'); w.close(); } catch (e) { /* gone */ } const x = this.wait; this.reset(); if (x) x.no(new Error('left')); }
}
