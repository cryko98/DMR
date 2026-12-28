/* ROLLN GP online. One Durable Object per room (up to eight people, computer karts in the free places) and one more, named "#rooms", that keeps
   the list of rooms. Everybody drives their own kart; this object keeps the clock, hands out the items, checks the numbers and decides the
   order at the finish, so all screens show the same race. One of the players also drives the computer karts; when that player is gone,
   the next one takes over. Nothing about a person is stored: names live in memory only, the room list holds codes, first names and numbers. */
import { PROTO, LEN, LAPS, SEATS, BACK_MS, COUNT_MS, LAST_MS, BOT0, LEVELS, BOX_AT, BOX_ROW, BOX_MS, KINDS, unpack } from '../../gp/net.js';

const MAX_ROOMS = 8, MAX_BYTES = 1200, RATE = 60, BURST = 180, SILENT_MS = 12000, IDLE_MS = 600000, RENEW_MS = 60000, ROOM_TTL = 150000, HOLD_MS = 8000, START_MS = 20000, STALL_MS = 1500, FASTEST = 46; /* m/s, a little above a kart with all boosts */
const CODE = /^[A-Z0-9]{4}$/, ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ZNAME = 'DeadManRolln';
const BAD = ['fuck', 'shit', 'nigg', 'fag', 'cunt', 'bitch', 'rape', 'hitler', 'nazi', 'kike', 'retard', 'whore', 'slut', 'dick', 'cock', 'pussy'];
const flat = (s) => s.toLowerCase().replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/[^a-z]/g, '');
const likeZach = (n) => { const f = flat(n).replace(/i/g, 'l'); return /deadman|rolln$|mcmanus|^zach/.test(f); };
const guest = () => 'Player' + Math.floor(100 + Math.random() * 900);
const cleanName = (s) => { const n = String(s || '').replace(/[^A-Za-z0-9_ .\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16), f = flat(n); return !n || BAD.some((b) => f.includes(b)) ? guest() : n; };
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((v) => v.toString(16).padStart(2, '0')).join('');
const fin = (v) => typeof v === 'number' && Number.isFinite(v), mix = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const modeOf = (m) => (['link', 'kb', 'touch'].includes(m) ? m : 'kb'), chairOf = (c) => (c === 'billy' ? 'billy' : 'zach');

/* ------------------------------------------------ the door (called by index.js) */
export async function kart(req, env, url, cors) {
  const dir = (path) => env.KART.get(env.KART.idFromName('#rooms')).fetch('https://dir' + path), p = url.pathname.slice(5), head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors };
  if (p === '/rooms') return new Response(await (await dir('/list')).text(), { headers: head });
  if (!cors['Access-Control-Allow-Origin']) return new Response('forbidden', { status: 403 });
  /* who is asking: only used in memory to stop one computer from filling all the rooms */
  const who = /^(localhost|127\.0\.0\.1)$/.test(url.hostname) ? '' : encodeURIComponent(req.headers.get('CF-Connecting-IP') || '');
  if (p === '/quick') { const r = await dir('/quick?who=' + who); return new Response(await r.text(), { status: r.status, headers: head }); }
  const m = p.match(/^\/room\/([A-Z0-9]{4})$/); if (!m) return new Response('not found', { status: 404, headers: head });
  if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected a websocket', { status: 426 });
  const ok = await (await dir('/claim?code=' + m[1] + '&who=' + who)).json();
  if (!ok.ok) { const pair = new WebSocketPair(); pair[1].accept(); pair[1].close(4003, 'all rooms busy'); return new Response(null, { status: 101, webSocket: pair[0] }); }
  const h = new Headers(req.headers); h.set('x-room', m[1]); return env.KART.get(env.KART.idFromName(m[1])).fetch(new Request(req, { headers: h }));
}

export class Kart {
  constructor(state, env) { this.state = state; this.env = env; this.t0 = Date.now(); this.code = ''; this.conns = new Set(); this.clean(); }
  clean() { this.seats = Array(SEATS).fill(null); this.host = 0; this.sim = 0; this.phase = 'lobby'; this.pub = true; this.fill = true; this.diff = 'normal'; this.startAt = 0; this.race = null; this.no = 0; this.res = null; this.set = ''; this.simAt = 0; this.busyAt = Date.now(); this.renewed = 0; }
  async fetch(req) { const u = new URL(req.url); return u.hostname === 'dir' ? this.dir(u) : this.enter(req); }

  /* ================================================ the list of rooms ("#rooms" only) */
  async dir(u) {
    if (!this.rooms) { this.asks = new Map(); const got = await this.state.storage.list({ prefix: 'r:' }); if (!this.rooms) { this.rooms = new Map(); for (const [k, r] of got) this.rooms.set(k.slice(2), r); } }
    const q = u.searchParams, code = q.get('code') || '', who = q.get('who') || '', now = Date.now(), L = this.rooms, put = (c, r) => { L.set(c, r); this.state.storage.put('r:' + c, r); }, del = (c) => { if (L.delete(c)) this.state.storage.delete('r:' + c); };
    for (const [c, r] of L) if (now - r.t > ROOM_TTL) del(c);
    if (u.pathname === '/list') return Response.json({ max: MAX_ROOMS, open: L.size, rooms: [...L].filter(([, r]) => r.pub && r.n > 0 && !r.lost).map(([c, r]) => ({ code: c, host: r.host, phase: r.phase, n: r.n, max: SEATS, fill: r.fill !== false })) });
    /* the same computer opening room after room: at most 6 new ones in ten minutes */
    const may = () => { if (!who) return true; if (this.asks.size > 2000) this.asks.clear(); const a = (this.asks.get(who) || []).filter((t) => now - t < 600000); if (a.length >= 6) return false; a.push(now); this.asks.set(who, a); return true; }, fresh = () => ({ t: now, n: 0, phase: 'lobby', host: '', pub: true, hold: [now + HOLD_MS] });
    if (u.pathname === '/quick') {
      /* somebody who was just sent here counts as a player until the seat is really taken */
      const free = [...L].filter(([, r]) => r.pub && !r.lost && r.phase !== 'race' && r.n + r.hold.filter((t) => t > now).length < SEATS).sort(([, a], [, b]) => b.n - a.n)[0];
      if (free) { const [c, r] = free; put(c, { ...r, hold: [...r.hold.filter((t) => t > now), now + HOLD_MS] }); return Response.json({ code: c }); }
      if (L.size >= MAX_ROOMS || !may()) return Response.json({ err: 'busy' }, { status: 503 });
      let c; do { c = [...crypto.getRandomValues(new Uint8Array(4))].map((v) => ABC[v % ABC.length]).join(''); } while (L.has(c)); put(c, fresh()); return Response.json({ code: c });
    }
    if (!CODE.test(code)) return Response.json({ ok: false });
    if (u.pathname === '/claim') { if (L.has(code)) return Response.json({ ok: true }); if (L.size >= MAX_ROOMS || !may()) return Response.json({ ok: false }); put(code, fresh()); return Response.json({ ok: true }); }
    if (u.pathname === '/release') { del(code); return Response.json({ ok: true }); }
    if (u.pathname === '/update') { const r = L.get(code) || { n: 0, hold: [] }, n = +q.get('n') || 0; put(code, { t: now, n, phase: q.get('phase') === 'race' ? 'race' : 'lobby', host: (q.get('host') || '').slice(0, 16), pub: q.get('pub') === '1', fill: q.get('fill') === '1', lost: q.get('lost') === '1', hold: r.hold.slice(Math.max(0, n - r.n)) }); return Response.json({ ok: true }); }
    return Response.json({ ok: false }, { status: 404 });
  }
  /* tell the list how this room is doing */
  report(path = '/update') {
    if (!this.code) return; this.renewed = Date.now(); const h = this.seat(this.host), q = new URLSearchParams({ code: this.code, n: this.people().length, phase: this.racing ? 'race' : 'lobby', host: h ? h.name : '', pub: this.pub ? '1' : '', fill: this.fill ? '1' : '', lost: this.people().some((p) => p.c) ? '' : '1' }); /* lost = nobody in it has a connection right now: not offered to others */
    if (!this.list) this.list = this.env.KART.get(this.env.KART.idFromName('#rooms')); /* one stub: calls arrive in order */ this.list.fetch('https://dir' + path + '?' + q).catch(() => { this.list = null; });
  }

  /* ================================================ people coming and going */
  now() { return Date.now() - this.t0; }
  people() { return this.seats.filter(Boolean); }
  seat(id) { return this.seats[id - 1] || null; }
  get racing() { return this.phase === 'race'; }
  send(c, o) { if (c) try { c.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { /* closing */ } }
  all(o, except) { const s = JSON.stringify(o); for (const p of this.seats) if (p && p.c && p.c !== except) this.send(p.c, s); }
  tell() { this.all({ t: 'room', room: this.view() }); }
  close(c, code, why) { try { c.ws.close(code, why); } catch (e) { /* gone */ } this.gone(c); }
  view() { return { code: this.code, phase: this.phase, no: this.no, host: this.host, sim: this.sim, pub: this.pub, fill: this.fill, diff: this.diff, startAt: this.startAt, res: this.phase === 'end' ? this.res : null, players: this.people().map((p) => ({ id: p.id, name: p.name, mode: p.mode, chair: p.chair, ready: p.ready, on: !!p.c, away: p.away, wins: p.wins, in: !!(this.race && this.race.ents.has(p.id)) })) }; }
  enter(req) {
    this.code = req.headers.get('x-room') || this.code; const pair = new WebSocketPair(), ws = pair[1]; ws.accept(); const c = { ws, p: null, tokens: BURST, at: Date.now(), born: Date.now(), seen: Date.now(), bad: 0, open: true, hello: false }, out = new Response(null, { status: 101, webSocket: pair[0] });
    if (this.conns.size >= SEATS + 6) { ws.close(4001, 'full'); return out; } this.conns.add(c);
    ws.addEventListener('message', (e) => { try { this.message(c, e.data); } catch (x) { console.error('kart message', x && x.stack); this.junk(c); } }); const bye = () => this.gone(c); ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    if (!this.slow) this.slow = setInterval(() => { try { this.sweep(); } catch (x) { console.error('kart sweep', x && x.stack); } }, 500); return out;
  }
  async hello(c, m) {
    if (c.hello) return; c.hello = true; if (m.v !== PROTO) return this.close(c, 4009, 'old version');
    let name = cleanName(m.name); if (likeZach(name)) name = (await this.isZach(m.acct)) ? ZNAME : guest(); if (!c.open) return;
    let p = typeof m.tok === 'string' && m.tok.length === 32 ? this.people().find((s) => s.tok === m.tok) : null;
    if (p) { if (p.c) { const old = p.c; p.c = null; old.p = null; this.close(old, 4006, 'opened somewhere else'); } p.c = c; p.lostAt = 0; p.away = false; }
    else {
      const i = this.seats.indexOf(null); if (i < 0) return this.close(c, 4001, 'full');
      p = { id: i + 1, name, mode: modeOf(m.mode), chair: chairOf(m.chair), tok: rnd(16), c, ready: false, away: false, lostAt: 0, wins: 0, stall: 0 }; this.seats[i] = p; if (!this.seat(this.host)) this.host = p.id;
    }
    c.p = p; this.busyAt = Date.now(); this.pickSim(); this.send(c, { t: 'welcome', id: p.id, tok: p.tok, now: this.now(), room: this.view(), race: this.racing ? this.raceFor(p) : null }); this.tell(); this.check(); this.report();
  }
  async isZach(tok) { if (typeof tok !== 'string' || !/^[0-9a-f]{64}$/.test(tok)) return false; try { const r = await (await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('all')).fetch('https://a/me', { method: 'POST', body: JSON.stringify({ token: tok }) })).json(); return !!(r.me && r.me.zach); } catch (e) { return false; } }
  gone(c) {
    if (!c.open) return; c.open = false; this.conns.delete(c); const p = c.p;
    if (p && p.c === c) { p.c = null; p.ready = false; if (c.left) this.unseat(p); else { p.lostAt = Date.now(); this.pickSim(); this.tell(); this.check(); this.report(); } }
    /* everybody lost at once: the object may be put to sleep before the seats run out, so an alarm gives the room back */
    if (!this.conns.size && this.people().length) { this.state.storage.put('code', this.code); this.state.storage.setAlarm(Date.now() + BACK_MS + 1500); }
    if (!this.conns.size && !this.people().length) this.shut();
  }
  async alarm() { if (this.conns.size) return; const code = this.code || (await this.state.storage.get('code')); if (this.conns.size || !code) return; this.code = code; this.shut(); }
  unseat(p) {
    this.seats[p.id - 1] = null; const E = this.race && this.race.ents; if (E && E.delete(p.id)) { this.all({ t: 'left', id: p.id }); } const q = this.people(); if (this.host === p.id) this.host = (q.find((s) => s.c) || q[0] || { id: 0 }).id;
    if (this.racing && !q.some((s) => E.has(s.id))) { this.phase = 'lobby'; this.race = null; } else if (this.racing) this.over(); this.pickSim(); this.tell(); this.check(); this.report();
  }
  /* who drives the computer karts: somebody in the race whose page is in front and answers. Changes at once when that player is gone */
  pickSim() {
    const now = Date.now(), good = (p) => p && p.c && !p.away && (!this.racing || this.race.ents.has(p.id)), cur = this.seat(this.sim); if (good(cur) && now - cur.stall > 10000) return;
    const P = this.people().filter((p) => p.c && (!this.racing || this.race.ents.has(p.id))), n = P.find((p) => good(p) && now - p.stall > 10000) || P.find(good) || (cur && cur.c ? cur : P[0]), id = n ? n.id : 0; if (id === this.sim) return;
    this.sim = id; this.simAt = now; if (this.racing) this.all({ t: 'sim', id, l: this.bots() }); else this.all({ t: 'sim', id, l: [] });
  }
  /* nobody left: no timer stays behind, the object can be put to sleep and costs nothing */
  shut() { clearInterval(this.slow); this.slow = null; this.report('/release'); this.clean(); this.code = ''; }
  sweep() {
    const now = Date.now(), T = this.now(); for (const c of [...this.conns]) { if (now - c.seen > SILENT_MS) this.close(c, 4008, 'silent'); else if (!c.hello && now - c.born > 5000) this.close(c, 4005, 'no hello'); }
    for (const p of this.people()) if (p.lostAt && now - p.lostAt > BACK_MS) this.unseat(p);
    if (this.racing) {
      const R = this.race, s = this.seat(this.sim); if (T > R.goAt && now - this.simAt > STALL_MS && [...R.ents.values()].some((e) => e.bot && !e.done)) { if (s) s.stall = now; this.simAt = now; this.pickSim(); }
      for (const [n, k] of R.shots) if (T - k.at > 6500) R.shots.delete(n); if (R.till && T >= R.till) this.finish();
    } else { if (this.startAt && T >= this.startAt) this.begin(); if (now - this.busyAt > IDLE_MS) for (const c of [...this.conns]) { c.left = true; this.close(c, 4004, 'idle'); } }
    if (this.conns.size && now - this.renewed > RENEW_MS) this.report(); if (!this.conns.size && !this.people().length && this.slow) this.shut();
  }

  /* ================================================ messages */
  junk(c) { if (++c.bad > 20) this.close(c, 4005, 'bad data'); }
  message(c, d) {
    const now = Date.now(); if (!c.open) return; c.tokens = Math.min(BURST, c.tokens + (now - c.at) / 1000 * RATE); c.at = now; if (--c.tokens < 0) return this.close(c, 4002, 'too fast'); c.seen = now;
    if (typeof d !== 'string' || d.length > MAX_BYTES) return this.junk(c); let m; try { m = JSON.parse(d); } catch (e) { return this.junk(c); } if (!m || typeof m !== 'object' || typeof m.t !== 'string') return this.junk(c);
    if (m.t === 'p') return fin(m.c) ? this.send(c, { t: 'p', c: m.c, s: this.now() }) : this.junk(c);
    if (m.t === 'hello') { this.hello(c, m).catch((e) => console.error('kart hello', e && e.stack)); return; } if (m.t === 'leave') { c.left = true; return this.close(c, 1000, 'bye'); } const p = c.p; if (!p) return;
    switch (m.t) {
      case 's': { const s = unpack(m.a); if (!s) return this.junk(c); const e = this.mine(p, p.id); if (e && this.pose(e, s)) this.all({ t: 's', i: p.id, a: m.a }, c); return; }
      case 'b': {
        if (!Array.isArray(m.l) || m.l.length > SEATS) return this.junk(c); if (!this.racing || p.id !== this.sim) return; const l = [];
        for (const a of m.l) { const s = Array.isArray(a) && unpack(a.slice(1)); if (!s) return this.junk(c); const e = this.mine(p, a[0]); if (e && e.bot && this.pose(e, s)) l.push(a); } if (l.length) { this.simAt = now; this.all({ t: 'b', l }, c); } return;
      }
      case 'box': return this.box(c, p, m); case 'use': return this.use(c, p, m); case 'hit': return this.hit(c, p, m); case 'fin': return this.cross(c, p, m);
      case 'away': if (p.away === !!m.v) return; p.away = !!m.v; this.pickSim(); this.tell(); return;
      case 'ready': this.busyAt = now; if (this.racing) return; p.ready = !!m.v; this.check(); this.tell(); return;
      case 'opts': {
        this.busyAt = now; if (typeof m.chair === 'string') p.chair = chairOf(m.chair); if (typeof m.mode === 'string') p.mode = modeOf(m.mode); if (typeof m.name === 'string' && p.name !== ZNAME) { const n = cleanName(m.name); if (!likeZach(n)) p.name = n; }
        if (p.id === this.host) { if (typeof m.pub === 'boolean') this.pub = m.pub; if (!this.racing) { if (typeof m.fill === 'boolean') this.fill = m.fill; if (LEVELS.includes(m.diff)) this.diff = m.diff; } } this.check(); this.tell(); this.report(); return;
      }
      default: this.junk(c);
    }
  }
  /* without computer karts a race needs a second person */
  get need() { return this.fill ? 1 : 2; }
  /* everybody ready: go. A sleeper does not hold up the rest: 20 seconds after the first click it starts anyway */
  check() { if (this.racing) return; const P = this.people().filter((p) => p.c), n = P.filter((p) => p.ready).length; if (n && n === P.length && n >= this.need) return this.begin(); const was = this.startAt; if (!n || P.length < this.need || P.length < 2) this.startAt = 0; else if (!this.startAt) this.startAt = this.now() + START_MS; if (was !== this.startAt) this.tell(); }

  /* ================================================ the race */
  begin() {
    this.startAt = 0; for (const p of this.people()) { p.ready = false; if (!p.c) this.seats[p.id - 1] = null; } const P = this.people(); if (P.length < this.need) return this.tell(); if (!this.seat(this.host)) this.host = P[0].id;
    /* the running score belongs to these people: with somebody new it starts again */ const set = P.map((p) => p.tok).sort().join(); if (set !== this.set) { this.set = set; for (const p of P) p.wins = 0; }
    /* computer karts in front, then the people; after the first race the winner starts last */
    const last = this.res ? this.res.map((r) => r.id) : [], at = (p) => { const i = last.indexOf(p.id); return i < 0 ? 99 : i; }, who = mix([...P]).sort((a, b) => at(b) - at(a)), bots = this.fill ? mix([0, 1, 2, 3, 4, 5, 6]).slice(0, SEATS - P.length).map((k) => BOT0 + k) : [];
    this.no++; this.res = null; this.phase = 'race'; this.race = { goAt: this.now() + COUNT_MS, order: [...bots, ...who.map((p) => p.id)], bots: mix([...bots]), diff: this.diff, link: P.some((p) => p.mode === 'link'), boxes: Array(BOX_AT.length * BOX_ROW).fill(-1e9), ents: new Map(), shots: new Map(), till: 0, first: 0 };
    this.race.order.forEach((id) => this.race.ents.set(id, { id, bot: id >= BOT0, name: '', last: null, item: null, done: false, time: 0, bad: 0 })); for (const p of P) this.race.ents.get(p.id).name = p.name;
    this.sim = 0; this.pickSim(); this.simAt = Date.now() + COUNT_MS; this.all({ t: 'go', no: this.no, ...this.raceFor(null) }); this.tell(); this.report();
  }
  /* the whole race for somebody who starts or comes back */
  raceFor(p) { const R = this.race, T = this.now(), e = p && R.ents.get(p.id); return { goAt: R.goAt, order: R.order.filter((id) => R.ents.has(id)), bots: R.bots, diff: R.diff, link: R.link, till: R.till, boxes: R.boxes.map((t) => Math.max(0, Math.round(t + BOX_MS - T))), fins: [...R.ents.values()].filter((x) => x.done).map((x) => [x.id, x.time]), last: [...R.ents.values()].filter((x) => x.last && !(p && x.id === p.id)).map((x) => [x.id, ...this.raw(x.last)]), me: e && e.last ? this.raw(e.last) : null, item: e ? e.item : null }; }
  raw(s) { return [s.t, s.x, s.z, s.h, s.v, s.steer, s.prog, s.f]; }
  bots() { return [...this.race.ents.values()].filter((e) => e.bot).map((e) => ({ id: e.id, item: e.item, last: e.last ? this.raw(e.last) : null })); }
  /* the kart `id` if this player speaks for it: the own one, or a computer kart for the player who runs them */
  mine(p, id) { if (!this.racing) return null; const e = this.race.ents.get(id); return e && (id === p.id || (e.bot && p.id === this.sim)) ? e : null; }
  /* only things a kart can do count: no jumps, no time travel. A dropped sample does no harm, the allowance grows until it fits again */
  pose(e, s) {
    const T = this.now(), R = this.race; if (s.t > T + 200 || s.t < T - 2000) return false; const l = e.last;
    if (!l) { if (s.prog > 5 + Math.max(0, s.t - R.goAt) / 1000 * FASTEST) return false; }
    else { if (s.t <= l.t) return false; const dt = (s.t - l.t) / 1000; if (Math.abs(s.prog - l.prog) > 9 + FASTEST * dt || Math.hypot(s.x - l.x, s.z - l.z) > 17 + FASTEST * dt || s.prog > 5 + Math.max(0, s.t - R.goAt) / 1000 * FASTEST) return false; }
    e.last = s; return true;
  }
  ranks() { return [...this.race.ents.values()].sort((a, b) => (a.done && b.done ? a.time - b.time : a.done ? -1 : b.done ? 1 : (b.last ? b.last.prog : -1e9) - (a.last ? a.last.prog : -1e9))); }
  /* the further behind, the stronger. The places are stretched, so with two racers the leader defends and the one behind gets nitro and rockets;
     a rocket reaches 170 m, further back only speed helps */
  roll(e) {
    const L = this.ranks(), i = L.indexOf(e), p = L.length > 1 ? 1 + Math.round(i * 7 / (L.length - 1)) : 1, x = Math.random(); if (i > 0 && L[i - 1].last && L[i - 1].last.prog - e.last.prog > 160) return x < 0.8 ? 'nitro' : 'shield';
    return p <= 2 ? (x < 0.42 ? 'shield' : x < 0.75 ? 'wave' : 'nitro') : p <= 5 ? (x < 0.34 ? 'nitro' : x < 0.7 ? 'rocket' : x < 0.85 ? 'shield' : 'wave') : x < 0.45 ? 'nitro' : x < 0.9 ? 'rocket' : 'wave';
  }
  /* an item box. Two karts that touch it at the same moment both get something: neither could know */
  box(c, p, m) {
    if (!Number.isInteger(m.i) || m.i < 0 || m.i >= BOX_AT.length * BOX_ROW) return this.junk(c); const e = this.mine(p, m.id); if (!e) return; const T = this.now(), R = this.race, no = () => this.send(c, { t: 'nobox', id: m.id, i: m.i }); if (e.item || e.done || !e.last || T < R.goAt) return no();
    const d = Math.abs((((e.last.prog - BOX_AT[Math.floor(m.i / BOX_ROW)] * LEN) % LEN) + LEN * 1.5) % LEN - LEN / 2), ago = T - R.boxes[m.i]; if (d > 30 || (ago > 450 && ago < BOX_MS - 250)) return no();
    if (ago > 450) R.boxes[m.i] = T; e.item = this.roll(e); this.all({ t: 'box', i: m.i, id: e.id, k: e.item });
  }
  use(c, p, m) {
    if (!KINDS.includes(m.k) || !Number.isInteger(m.n) || !fin(m.at) || !fin(m.x) || !fin(m.z) || !fin(m.prog) || !fin(m.lat) || Math.abs(m.lat) > 20) return this.junk(c); const e = this.mine(p, m.id), T = this.now(); if (!e || e.item !== m.k || e.done || !e.last || Math.abs(m.at - T) > 2000 || this.race.shots.has(m.n)) return;
    if (Math.abs(m.prog - e.last.prog) > 60 || Math.hypot(m.x - e.last.x, m.z - e.last.z) > 60) return; e.item = null; const at = Math.min(T, m.at), to = Number.isInteger(m.to) && this.race.ents.has(m.to) ? m.to : 0; if (m.k === 'wave' || m.k === 'rocket') this.race.shots.set(m.n, { k: m.k, by: e.id, at, x: m.x, z: m.z, got: new Set() });
    this.all({ t: 'use', id: e.id, k: m.k, n: m.n, at, x: m.x, z: m.z, prog: m.prog, lat: m.lat, to }, c);
  }
  /* the one who was hit says so (and whether the shield took it): nobody is spun out by a rocket they had already dodged on their own screen */
  hit(c, p, m) {
    if (!Number.isInteger(m.n) || !['hit', 'shield', 'none'].includes(m.e)) return this.junk(c); const e = this.mine(p, m.id), k = this.racing && this.race.shots.get(m.n); if (!e || !k || k.by === e.id || k.got.has(e.id) || (k.k === 'rocket' && k.got.size) || this.now() - k.at > (k.k === 'rocket' ? 6500 : 2500)) return;
    k.got.add(e.id); this.all({ t: 'hit', id: e.id, by: k.by, n: m.n, e: m.e }, c);
  }
  /* over the line. The order at the finish is decided here, by the time each kart crossed it */
  cross(c, p, m) {
    if (!fin(m.at)) return this.junk(c); const e = this.mine(p, m.id), R = this.race, T = this.now(); if (!e) return; if (e.done) return this.send(c, { t: 'fin', id: e.id, time: e.time, till: R.till });
    const at = Math.max(e.last ? e.last.t - 400 : 0, Math.min(T, m.at)), D = LEN * LAPS; if (at < T - 25000 || !e.last || e.last.prog < D - 80 || (at - R.goAt) / 1000 < D / FASTEST) return; e.done = true; e.item = null; e.time = Math.round(at - R.goAt) / 1000;
    if (!e.bot) { if (!R.first) { R.first = T; R.till = T + LAST_MS; } this.over(); } this.all({ t: 'fin', id: e.id, time: e.time, till: R.till });
  }
  /* all people are in: a moment to see it, then the results */
  over() { const R = this.race; if ([...R.ents.values()].every((x) => x.bot || x.done)) R.till = Math.min(R.till || 1e15, this.now() + 3800); }
  finish() {
    const T = this.now(), R = this.race, L = this.ranks(), w = L.find((e) => !e.bot && e.done); if (w && this.seat(w.id)) this.seat(w.id).wins++; this.res = L.map((e) => ({ id: e.id, name: e.name, time: e.done ? e.time : 0, est: !e.done && e.bot ? Math.round((T - R.goAt + Math.max(0, LEN * LAPS - (e.last ? e.last.prog : 0)) / 26 * 1000)) / 1000 : 0, wins: !e.bot && this.seat(e.id) ? this.seat(e.id).wins : 0 }));
    this.phase = 'end'; this.race = null; this.busyAt = Date.now(); for (const p of this.people()) p.ready = false; this.all({ t: 'end', no: this.no, res: this.res }); this.tell(); this.report();
  }
}
