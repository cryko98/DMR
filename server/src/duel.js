/* MIND VS HANDS - online duels. One Durable Object per room (two teams of one to five, up to ten people watching) and one more,
   named "#rooms", that keeps the list of rooms. The match itself is duel/rules.js, the same file local practice uses;
   this object feeds it the clock, checks what the players claim and tells everybody what happened.
   Nothing about a person is stored: names live in memory only, the room list holds codes, first names and numbers. */
import * as R from '../../duel/rules.js';
import { GUNS, SEA, ray, clear, inside, ground, newShot, stepShot } from '../../duel/phys.js';
import { BOUNDS } from '../../duel/deck.js';
import { Tricks, judge } from '../../duel/tricks.js';
import { PROTO, STATE_BYTES, LAG_MAX, GUN_IDS, EXTRA_MS, Track, readState, turn } from '../../duel/net.js';

const MAX_ROOMS = 20, MAX_WATCH = 10, MAX_JSON = 1200, BACK_MS = 20000, AWAY_MS = 30000, SILENT_MS = 12000, IDLE_MS = 600000, RENEW_MS = 60000, ROOM_TTL = 150000, HOLD_MS = 8000, TICK_MS = 50, RESUME_MS = 3000, MAX_PAUSES = 3, SEATS = R.MAX_TEAM * 2, START_MS = 30000;
const BOTS = ['Rusty', 'Gizmo', 'Turbo', 'Pixel', 'Comet', 'Bolt', 'Nova', 'Echo', 'Sprocket', 'Dash'], LEVELS = ['rookie', 'pro', 'legend'];
const sizeOf = (v) => Math.max(1, Math.min(R.MAX_TEAM, Math.round(+v) || 1));
const EXTRA = 5, RATE = 70, BURST = 210; // messages a second, and how many may come at once after a network hiccup
const CODE = /^[A-Z0-9]{4}$/, ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ZNAME = 'DeadManRolln';
const BAD = ['fuck', 'shit', 'nigg', 'fag', 'cunt', 'bitch', 'rape', 'hitler', 'nazi', 'kike', 'retard', 'whore', 'slut', 'dick', 'cock', 'pussy'];
const flat = (s) => s.toLowerCase().replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/[^a-z]/g, '');
const likeZach = (n) => { const f = flat(n).replace(/i/g, 'l'); return /deadman|rolln$|mcmanus|^zach/.test(f); };
const cleanName = (s) => { const n = String(s || '').replace(/[^A-Za-z0-9_ .\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16), f = flat(n); return !n || BAD.some((b) => f.includes(b)) ? 'Player' + Math.floor(100 + Math.random() * 900) : n; };
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((v) => v.toString(16).padStart(2, '0')).join('');
const fin = (v) => typeof v === 'number' && Number.isFinite(v), vec = (a) => Array.isArray(a) && a.length === 3 && a.every((v) => fin(v) && Math.abs(v) < 5000);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), r2 = (v) => Math.round(v * 100) / 100;

/* ------------------------------------------------ the door (called by index.js) */
export async function duel(req, env, url, cors) {
  const dir = (path) => env.DUEL.get(env.DUEL.idFromName('#rooms')).fetch('https://dir' + path), p = url.pathname.slice(5), head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors };
  if (p === '/rooms') return new Response(await (await dir('/list')).text(), { headers: head });
  if (!cors['Access-Control-Allow-Origin']) return new Response('forbidden', { status: 403 });
  /* who is asking: only used in memory to stop one computer from filling all the rooms */
  const who = /^(localhost|127\.0\.0\.1)$/.test(url.hostname) ? '' : encodeURIComponent(req.headers.get('CF-Connecting-IP') || '');
  if (p === '/quick') { const r = await dir('/quick?who=' + who + '&size=' + sizeOf(url.searchParams.get('size'))); return new Response(await r.text(), { status: r.status, headers: head }); }
  const m = p.match(/^\/room\/([A-Z0-9]{4})$/); if (!m) return new Response('not found', { status: 404, headers: head });
  if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected a websocket', { status: 426 });
  const ok = await (await dir('/claim?code=' + m[1] + '&who=' + who)).json();
  if (!ok.ok) { const pair = new WebSocketPair(); pair[1].accept(); pair[1].send(JSON.stringify({ t: 'error', why: 'busy' })); pair[1].close(4003, 'all rooms busy'); return new Response(null, { status: 101, webSocket: pair[0] }); }
  const h = new Headers(req.headers); h.set('x-room', m[1]); h.set('x-pub', ok.pub ? '1' : ''); return env.DUEL.get(env.DUEL.idFromName(m[1])).fetch(new Request(req, { headers: h }));
}

export class Duel {
  constructor(state, env) {
    this.state = state; this.env = env;
    /* as a room */
    this.t0 = Date.now(); this.code = ''; this.pub = false; this.mode = 'duel'; this.phase = 'lobby'; this.seats = Array(SEATS).fill(null); this.size = 1; this.fill = false; this.level = 'pro'; this.runner = 0; this.startAt = 0; this.startT = null; this.batch = []; this.bus = null; this.watch = new Set(); this.conns = new Set(); this.host = 0; this.m = null; this.shots = new Map();
    this.beat = null; this.slow = null; this.last = 0; this.goAt = 0; this.t0m = 0; this.renewed = 0; this.busyAt = Date.now(); this.hpAt = 0;
  }
  async fetch(req) { const u = new URL(req.url); return u.hostname === 'dir' ? this.dir(u) : this.enter(req); }

  /* ================================================ the list of rooms ("#rooms" only) */
  async dir(u) {
    if (!this.rooms) { this.asks = new Map(); const got = await this.state.storage.list({ prefix: 'r:' }); if (!this.rooms) { this.rooms = new Map(); for (const [k, r] of got) this.rooms.set(k.slice(2), r); } }
    const q = u.searchParams, code = q.get('code') || '', who = q.get('who') || '', now = Date.now(), L = this.rooms, put = (c, r) => { L.set(c, r); this.state.storage.put('r:' + c, r); }, del = (c) => { if (L.delete(c)) this.state.storage.delete('r:' + c); };
    for (const [c, r] of L) if (now - r.t > ROOM_TTL) del(c);
    if (u.pathname === '/list') return Response.json({ max: MAX_ROOMS, open: L.size, rooms: [...L].filter(([, r]) => r.pub && r.n > 0).map(([c, r]) => ({ code: c, host: r.host, mode: r.mode, phase: r.phase, n: r.n, max: (r.size || 1) * 2 })) });
    if (!CODE.test(code) && u.pathname !== '/quick') return Response.json({ ok: false });
    if (u.pathname === '/release') { del(code); return Response.json({ ok: true }); }
    if (u.pathname === '/update') { const r = L.get(code) || { n: 0 }, n = +q.get('n') || 0; put(code, { t: now, n, phase: q.get('phase') || 'lobby', mode: q.get('mode') || 'duel', size: sizeOf(q.get('size')), host: (q.get('host') || '').slice(0, 16), pub: q.get('pub') === '1', hold: (r.hold || []).slice(Math.max(0, n - r.n)) }); return Response.json({ ok: true }); }
    /* the same computer opening room after room: at most 6 new ones in ten minutes */
    const may = () => { if (!who) return true; if (this.asks.size > 2000) this.asks.clear(); const a = (this.asks.get(who) || []).filter((t) => now - t < 600000); if (a.length >= 6) return false; a.push(now); this.asks.set(who, a); return true; };
    const fresh = (pub, size = 1) => ({ size, t: now, n: 0, phase: 'lobby', mode: 'duel', host: '', pub, hold: [now + HOLD_MS] });
    if (u.pathname === '/claim') { const old = L.get(code); if (old) return Response.json({ ok: true, pub: old.pub }); if (L.size >= MAX_ROOMS || !may()) return Response.json({ ok: false }); put(code, fresh(false)); return Response.json({ ok: true, pub: false }); }
    if (u.pathname === '/quick') {
      /* somebody who was just sent here counts as a player until the seat is really taken */
      /* a room of the wanted size first, then any other team match; a running team match takes people too. The fullest one wins */
      const size = sizeOf(q.get('size')), free = [...L].filter(([, r]) => r.pub && ((r.size || 1) > 1) === (size > 1) && (r.phase === 'lobby' || size > 1) && r.n + r.hold.filter((t) => t > now).length < (r.size || 1) * 2).sort(([, a], [, b]) => (b.size === size) - (a.size === size) || b.n - a.n);
      for (const [c, r] of free) { const hold = r.hold.filter((t) => t > now); put(c, { ...r, hold: [...hold, now + HOLD_MS] }); return Response.json({ code: c }); }
      if (L.size >= MAX_ROOMS || !may()) return Response.json({ err: 'busy' }, { status: 503 });
      let c; do { c = [...crypto.getRandomValues(new Uint8Array(4))].map((v) => ABC[v % ABC.length]).join(''); } while (L.has(c)); put(c, fresh(true, size)); return Response.json({ code: c });
    }
    return Response.json({ ok: false }, { status: 404 });
  }
  /* tell the list how this room is doing */
  report(path = '/update') {
    if (!this.code) return; this.renewed = Date.now(); const h = this.seat(this.host), q = new URLSearchParams({ code: this.code, n: this.humans().length, phase: this.phase === 'lobby' ? 'lobby' : 'match', mode: this.mode, size: this.size, host: h ? h.name : '', pub: this.pub ? '1' : '' });
    if (!this.list) this.list = this.env.DUEL.get(this.env.DUEL.idFromName('#rooms')); /* one stub: calls arrive in order */ this.list.fetch('https://dir' + path + '?' + q).catch(() => { this.list = null; });
  }

  /* ================================================ people coming and going */
  now() { return Date.now() - this.t0; }
  people() { return this.seats.filter(Boolean); }
  humans() { return this.seats.filter((p) => p && !p.bot); }
  bots() { return this.seats.filter((p) => p && p.bot); }
  seat(id) { return this.seats[id - 1] || null; }
  /* the enemies, and the one a 1v1 is about */
  foes(p) { return this.people().filter((o) => o.team !== p.team); }
  other(p) { return this.foes(p)[0] || null; }
  count(t) { return this.people().filter((p) => p.team === t).length; }
  get running() { return this.phase === 'live' || this.phase === 'count' || this.phase === 'pause'; }
  send(c, o) { if (!c) return; try { c.ws.send(typeof o === 'string' || o instanceof ArrayBuffer ? o : JSON.stringify(o)); } catch (e) { /* closing */ } }
  all(o, except) { const s = o instanceof ArrayBuffer ? o : JSON.stringify(o); for (const p of this.seats) if (p && p.c && p.c !== except) this.send(p.c, s); for (const c of this.watch) if (c !== except) this.send(c, s); }
  close(c, code, why) { try { c.ws.close(code, why); } catch (e) { /* gone */ } this.gone(c); }
  enter(req) {
    this.code = req.headers.get('x-room') || this.code; if (!this.conns.size && !this.people().length) this.pub = req.headers.get('x-pub') === '1';
    const pair = new WebSocketPair(), ws = pair[1]; ws.accept(); try { ws.binaryType = 'arraybuffer'; } catch (e) { /* older runtime: it is already the default */ }
    const c = { ws, p: null, watch: false, tokens: BURST, at: Date.now(), born: Date.now(), seen: Date.now(), bad: 0, open: true, hello: false }; if (this.conns.size >= MAX_WATCH + SEATS + 4) { ws.close(4001, 'full'); return new Response(null, { status: 101, webSocket: pair[0] }); }
    this.conns.add(c); ws.addEventListener('message', (e) => { try { this.message(c, e.data); } catch (x) { console.error('duel message', x && x.stack); if (++c.bad > 20) this.close(c, 4005, 'bad data'); } });
    const bye = () => this.gone(c); ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    if (!this.slow) this.slow = setInterval(() => { try { this.sweep(); } catch (x) { console.error('duel sweep', x && x.stack); } }, 2000); return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async hello(c, m) {
    if (c.hello) return; c.hello = true; if (m.v !== PROTO) return this.close(c, 4009, 'old version');
    if (m.bot) return this.botIn(c, m);
    let name = cleanName(m.name); if (likeZach(name)) { let zach = false; if (typeof m.acct === 'string' && /^[0-9a-f]{64}$/.test(m.acct)) try { const r = await (await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('all')).fetch('https://a/me', { method: 'POST', body: JSON.stringify({ token: m.acct }) })).json(); zach = !!(r.me && r.me.zach); } catch (e) { zach = false; } name = zach ? ZNAME : 'Player' + Math.floor(100 + Math.random() * 900); }
    if (!c.open) return; let p = typeof m.tok === 'string' && m.tok.length === 32 ? this.humans().find((s) => s.tok === m.tok) : null;
    if (p) { if (p.c) { const old = p.c; p.c = null; old.p = null; this.close(old, 4006, 'opened somewhere else'); } p.c = c; c.p = p; p.lostAt = 0; p.away = false; if (this.size > 1 && this.running) R.back(this.m, p.id); }
    else if (!m.watch && this.room4(m) && (this.size > 1 || !this.running)) {
      const n0 = this.count(0), n1 = this.count(1), k = m.kind === 'link' ? 'link' : 'hands', same = (t) => this.people().filter((p) => p.team === t && p.kind === k).length, h = this.seat(this.host); if (this.phase === 'end') { this.phase = 'lobby'; this.m = null; }
      let team; if (this.fill) { /* friends start on the same team, one click changes that. The new one takes the seat of a bot */ const t = h ? h.team : 0, room = (q) => this.humans().filter((s) => s.team === q).length < this.size; team = room(t) ? t : 1 - t; if (this.count(team) >= this.size) this.evict(this.bots().filter((s) => s.team === team).pop()); }
      else /* even teams first, then the same number of Minds on both */ team = n0 !== n1 ? +(n1 < n0) : same(0) !== same(1) ? +(same(1) < same(0)) : k === 'link' ? 0 : 1;
      p = this.sit(c, { team, name, kind: k, chair: m.chair === 'billy' ? 'billy' : 'zach', assist: !!m.assist }); if (this.size === 1) for (const o of this.people()) o.ready = false; if (!this.seat(this.host)) this.host = p.id;
    } else { if (!m.watch) return this.close(c, 4001, 'full'); if (this.watch.size >= MAX_WATCH) return this.close(c, 4001, 'full'); c.watch = true; this.watch.add(c); }
    this.busyAt = Date.now(); this.lead(); this.welcome(c, p); if (p && this.phase === 'pause') this.resume();
  }
  welcome(c, p) {
    this.send(c, { t: 'welcome', id: p ? p.id : 0, watch: !p, tok: p ? p.tok : '', now: this.now(), epoch: p ? p.epoch : 0, spawns: this.phase === 'lobby' || this.phase === 'end' ? [] : this.people().filter((s) => s.spawn && this.m && R.playerOf(this.m, s.id)?.alive).map((s) => s.spawn), ...this.view() });
    this.check(); this.lobby(c); this.report();
  }
  /* a new player on the first free seat, also into a running team match */
  sit(c, o) {
    const i = this.seats.indexOf(null), p = { id: i + 1, bot: false, chair: 'zach', ...o, tok: rnd(16), c, ready: false, away: false, awayAt: 0, lostAt: 0, pauses: 0, wins: 0, epoch: 0, hist: new Track(9000), bad: 0, badAt: 0, q: [], lastN: 0, lastAt: -1e9, outAt: 0, spawn: null, fxN: 0 };
    this.seats[i] = p; c.p = p; if (this.running) R.joinMatch(this.m, { id: p.id, name: p.name, kind: p.kind, team: p.team }); return p;
  }

  /* ================================================ bots: "Teams with bots" in a private room */
  /* The browser of one person, the runner, plays them, each over a connection of its own. It proves with its secret that it is the runner; what the bots do is checked like everything else */
  botIn(c, m) {
    const r = this.seat(this.runner); if (!this.fill || !r || !r.c || typeof m.own !== 'string' || m.own !== r.tok) return this.close(c, 4001, 'full'); let p = typeof m.tok === 'string' && m.tok.length === 32 ? this.bots().find((s) => s.tok === m.tok) : null;
    if (p) { if (p.c) { const old = p.c; p.c = null; old.p = null; this.close(old, 4006, 'opened somewhere else'); } p.c = c; c.p = p; p.lostAt = 0; if (this.running) R.back(this.m, p.id); }
    else { if (this.people().length >= this.size * 2) return this.close(c, 4001, 'full'); const id = this.seats.indexOf(null); p = this.sit(c, { team: +(this.count(1) < this.count(0)), name: 'Bot ' + BOTS[id], kind: 'hands', assist: false, bot: true }); }
    this.welcome(c, p);
  }
  /* a bot gives up its seat at once: a person needs it */
  evict(b) { if (!b) return; const c = b.c; b.c = null; if (c) { c.p = null; this.close(c, 4007, 'seat taken'); } if (this.m) R.leaveMatch(this.m, b.id); this.seats[b.id - 1] = null; }
  /* who plays the bots: whoever does it now, then the host, then anybody whose page is open. A change hands over the seats, the score stays */
  lead() {
    if (!this.fill) { this.runner = 0; return; } const ok = (p) => p && !p.bot && p.c, L = [this.seat(this.runner), this.seat(this.host), ...this.humans()].filter(ok), r = L.find((p) => !p.away) || L[0]; if (!r || r.id === this.runner) return; this.runner = r.id;
    for (const b of this.bots()) { const c = b.c; b.c = null; b.lostAt = Date.now(); if (c) { c.p = null; this.close(c, 4006, 'played by somebody else now'); } if (this.running) R.park(this.m, b.id); } this.send(r.c, { t: 'bots', seats: this.bots().map((b) => [b.id, b.tok]) });
  }
  /* is there a seat? The first one in an empty room says how big the teams are */
  room4(m) { if (!this.people().length) this.size = sizeOf(m.size); return (this.fill ? this.humans() : this.people()).length < this.size * 2; }
  /* everybody ready: go. In a team match a sleeper does not hold up the rest: with a ready player on both sides it starts after half a minute */
  check() {
    const P = this.people().filter((p) => p.c), ok = (this.phase === 'lobby' || this.phase === 'end') && [0, 1].every((t) => P.some((p) => p.team === t && (p.ready || p.bot))) && P.some((p) => p.ready) && (!this.fill || P.length >= this.size * 2); if (ok && P.every((p) => p.ready || p.bot)) { this.wait(0); this.begin(); return true; }
    this.wait(ok && this.size > 1 ? START_MS : 0); return false;
  }
  wait(ms) { if (!ms) { clearTimeout(this.startT); this.startT = null; this.startAt = 0; } else if (!this.startT) { this.startAt = this.now() + ms; this.startT = setTimeout(() => { this.wait(0); const P = this.people().filter((p) => p.c); if ((this.phase === 'lobby' || this.phase === 'end') && [0, 1].every((t) => P.some((p) => p.team === t))) this.begin(); }, ms); } }
  view() {
    const m = this.m; return { phase: this.phase, opts: { mode: this.mode, size: this.size, fill: this.fill, level: this.level }, runner: this.runner, startAt: this.startAt, pub: this.pub, host: this.host, watchers: this.watch.size, match: m && this.phase !== 'lobby' ? this.match() : null,
      players: this.people().map((p) => { const s = m && R.playerOf(m, p.id); return { id: p.id, team: p.team, name: p.name, kind: p.kind, chair: p.chair, bot: p.bot, assist: p.assist, ready: p.ready || p.bot, on: !!p.c, away: p.away, wins: p.wins, ...(s ? this.points(s) : { alive: true, hp: 100, score: 0, tagouts: 0, trick: 0, best: 0, bestTags: [] }) }; }) };
  }
  points(s) { return { alive: s.alive, hp: Math.round(s.hp), score: s.score, tagouts: s.tagouts, falls: s.falls, trick: s.trick, best: s.best, bestTags: s.bestTags, shots: s.shots, hits: s.hits, streak: s.streak }; }
  /* t0 = the room time at which match time was 0 (drones and the clock follow from it) */
  match() { const m = this.m; return { mode: m.mode, sudden: m.phase === 'sudden', goAt: this.goAt, t0: Math.round(this.now() - m.t * 1000), t: r2(m.t), left: m.left === Infinity ? -1 : r2(m.phase === 'sudden' ? m.sudden : m.left), goal: m.goal, ts: this.ts(), drones: m.drones.map((d) => ({ id: d.id, loop: d.loop, off: d.off, alive: d.alive })) }; }
  ts() { return [R.total(this.m, 0), R.total(this.m, 1)]; }
  sc() { return this.m.players.map((s) => [s.id, this.points(s)]); }
  lobby(except) { this.all({ t: 'room', ...this.view() }, except); }
  gone(c) {
    if (!c.open) return; c.open = false; this.conns.delete(c); if (this.watch.delete(c)) this.lobby();
    const p = c.p; if (p && p.c === c) { p.c = null; p.ready = false; if (!p.bot /* its seat waits for the next runner */ && (c.left || p.pauses >= MAX_PAUSES)) this.unseat(p, 'left'); else { p.lostAt = Date.now(); if (this.size > 1) { if (this.running) { p.pauses++; R.park(this.m, p.id); } this.lead(); this.check() || this.lobby(); } else if (this.phase === 'live' || this.phase === 'count') { p.pauses++; this.pause(p); } else this.lobby(); } }
    if (!this.conns.size && !this.people().length) this.shut();
  }
  unseat(p, why) {
    if (this.size > 1) return this.unteam(p, why); const run = this.running, o = this.other(p); if (run && o) this.finish(o.id, why, p.id); this.seats[p.id - 1] = null; if (this.host === p.id) this.host = o ? o.id : 0;
    if (!run || !o) { this.phase = 'lobby'; this.m = null; this.stopBeat(); } if (o) o.ready = false; this.lobby(); this.report(); if (!this.conns.size && !this.people().length) this.shut();
  }
  /* one less in a team match: the others play on, unless a whole team is gone */
  unteam(p, why) {
    if (!p.bot && this.humans().length < 2) for (const b of this.bots()) this.evict(b); /* bots never play alone */
    const run = this.running, o = this.other(p), last = this.count(p.team) < 2; if (run && last && o && !p.bot) this.finish((R.star(this.m, o.team) || o).id, why, p.id); if (this.m) R.leaveMatch(this.m, p.id);
    this.seats[p.id - 1] = null; if (this.host === p.id) { const q = this.humans(); this.host = (q.find((s) => s.c) || q[0] || { id: 0 }).id; } this.lead();
    if (!this.people().length || (run && last && !o)) { this.phase = 'lobby'; this.m = null; this.stopBeat(); } this.check() || this.lobby(); this.report(); if (!this.conns.size && !this.people().length) this.shut();
  }
  /* nobody left: no timer stays behind, the object can be put to sleep and costs nothing */
  shut() { this.wait(0); this.stopBeat(); clearInterval(this.slow); this.slow = null; this.phase = 'lobby'; this.m = null; this.seats = Array(SEATS).fill(null); this.shots.clear(); this.host = 0; this.mode = 'duel'; this.size = 1; this.fill = false; this.level = 'pro'; this.runner = 0; this.report('/release'); this.code = ''; }
  sweep() {
    const now = Date.now(); for (const c of [...this.conns]) { if (now - c.seen > SILENT_MS) this.close(c, 4008, 'silent'); else if (!c.hello && now - c.born > 5000) this.close(c, 4005, 'no hello'); }
    for (const p of this.people()) { if (p.lostAt && now - p.lostAt > BACK_MS) this.unseat(p, 'left'); else if (p.away && this.phase === 'live' && now - p.awayAt > AWAY_MS) { if (this.size > 1) { if (p.c) { p.c.left = true; this.close(p.c, 4004, 'idle'); } continue; } const o = this.other(p); if (o) this.finish(o.id, 'away', p.id); } }
    if (this.phase !== 'live' && this.phase !== 'count' && now - this.busyAt > IDLE_MS) for (const c of [...this.conns]) { c.left = true; this.close(c, 4004, 'idle'); }
    if (this.conns.size && now - this.renewed > RENEW_MS) this.report(); if (!this.conns.size && !this.people().length && this.slow) this.shut();
  }

  /* ================================================ messages */
  message(c, d) {
    const now = Date.now(); if (!c.open) return; c.tokens = Math.min(BURST, c.tokens + (now - c.at) / 1000 * RATE); c.at = now; if (--c.tokens < 0) return this.close(c, 4002, 'too fast'); c.seen = now; const p = c.p;
    const junk = () => { if (++c.bad > 20) this.close(c, 4005, 'bad data'); };
    if (typeof d !== 'string') {
      if (!(d instanceof ArrayBuffer)) return junk();
      if (d.byteLength === 9) { const v = new DataView(d); if (v.getUint8(0) !== 2) return junk(); const b = new ArrayBuffer(17), w = new DataView(b); w.setUint8(0, 3); w.setFloat64(1, v.getFloat64(1, true), true); w.setFloat64(9, this.now(), true); return this.send(c, b); }
      if (d.byteLength !== STATE_BYTES) return junk(); if (!p) return c.watch ? junk() : undefined; const s = readState(d); return s ? this.pose(p, s, d) : junk();
    }
    if (d.length > MAX_JSON) return junk(); let m; try { m = JSON.parse(d); } catch (e) { return junk(); } if (!m || typeof m !== 'object' || typeof m.t !== 'string') return junk();
    if (m.t === 'hello') { this.hello(c, m).catch((e) => console.error('duel hello', e && e.stack)); return; } if (m.t === 'leave') { c.left = true; return this.close(c, 1000, 'bye'); } if (!p || (p.bot && /^(opts|ready|away|forfeit)$/.test(m.t))) return;
    switch (m.t) {
      case 'shot': case 'hit': case 'swap': case 'reload': /* one queue: a reload must not overtake the shot before it */ if (p.q.length < 40) p.q.push({ m, till: this.now() + 90 }); return this.drain(p);
      case 'fx': { if (typeof m.k !== 'string' || !/^[a-z]{2,12}$/.test(m.k) || !Array.isArray(m.a) || m.a.length > 6 || !m.a.every(fin)) return junk(); return this.all({ t: 'fx', id: p.id, k: m.k, a: m.a }, c); }
      case 'out': if (this.phase === 'live') { this.advance(); R.fall(this.m, p.id); this.tell(); } return;
      case 'away': p.away = !!m.v; p.awayAt = now; this.all({ t: 'away', id: p.id, v: p.away }); if (this.fill && this.size > 1) { const r = this.runner; this.lead(); if (r !== this.runner) this.lobby(); } return;
      case 'forfeit': { if (this.size > 1) return; /* he leaves, his team plays on */ const o = this.other(p); if (this.m && o && ['live', 'count', 'pause'].includes(this.phase)) this.finish(o.id, 'forfeit', p.id); return; }
      case 'ready': this.busyAt = now; if (this.phase !== 'lobby' && this.phase !== 'end') return; p.ready = !!m.v; this.check() || this.lobby(); return;
      case 'opts': {
        this.busyAt = now; if (this.phase !== 'lobby' && this.phase !== 'end') return; let ch = false;
        if (p.id === this.host) { if ((m.mode === 'duel' || m.mode === 'trick') && m.mode !== this.mode) { this.mode = m.mode; ch = true; } if (typeof m.pub === 'boolean') this.pub = m.pub && !this.fill;
          if (typeof m.fill === 'boolean' && m.fill !== this.fill && !(m.fill && this.pub)) { this.fill = m.fill; ch = true; for (const b of this.bots()) this.evict(b); if (m.fill && this.size === 1 && m.size === undefined) m.size = 2; } if (LEVELS.includes(m.level) && m.level !== this.level) { this.level = m.level; ch = true; }
          if (m.size !== undefined) { const z = sizeOf(m.size); if (z !== this.size && this.humans().length <= z * 2) { this.size = z; ch = true; for (const b of this.bots()) this.evict(b); if (z === 1) this.fill = false; for (const t of [0, 1]) while (this.count(t) > z) this.people().filter((s) => s.team === t).pop().team = 1 - t; } } }
        if ((m.team === 0 || m.team === 1) && m.team !== p.team) { const b = this.fill && this.bots().find((s) => s.team === m.team); if (b && this.count(m.team) >= this.size) { b.team = p.team; p.team = m.team; } else if (this.count(m.team) < this.size) p.team = m.team; else if (this.size === 1) { const o = this.other(p); p.team = m.team; if (o) o.team = 1 - m.team; } }
        if (m.kind === 'hands' || m.kind === 'link') { if (p.kind !== m.kind) ch = true; p.kind = m.kind; } if (m.chair === 'zach' || m.chair === 'billy') p.chair = m.chair; if (typeof m.assist === 'boolean') { if (p.assist !== m.assist) ch = true; p.assist = m.assist; } if (typeof m.name === 'string' && p.name !== ZNAME) { const n = cleanName(m.name); if (!likeZach(n)) p.name = n; }
        /* the other one agreed to something else: ask again */
        if (ch) for (const s of this.people()) if (this.size === 1 || m.mode || m.size || m.fill !== undefined) s.ready = false; this.lead(); this.check() || this.lobby(); this.report(); return;
      }
      default: junk();
    }
  }

  /* ================================================ the match */
  startBeat() { this.last = Date.now(); if (!this.bus && this.size > 1) this.bus = setInterval(() => this.flush(), 30); if (!this.beat) this.beat = setInterval(() => { try { this.advance(); this.tell(); for (const p of this.people()) this.drain(p); } catch (x) { console.error('duel beat', x && x.stack); } }, TICK_MS); }
  stopBeat() { clearInterval(this.beat); this.beat = null; clearInterval(this.bus); this.bus = null; this.batch.length = 0; }
  /* with many players all positions of the last 30 ms travel in one message: ten people would otherwise get 270 a second each */
  flush() { const L = this.batch; if (!L.length) return; const b = new Uint8Array(L.length * STATE_BYTES); L.forEach((s, i) => b.set(new Uint8Array(s), i * STATE_BYTES)); L.length = 0; this.all(b.buffer); }
  begin() {
    const s = new Uint32Array(1); crypto.getRandomValues(s); for (const p of this.people()) if (!p.c) { this.seats[p.id - 1] = null; if (this.host === p.id) this.host = this.humans().find((q) => q.c).id; } for (const p of this.people()) { p.ready = false; p.pauses = 0; } this.shots.clear();
    this.m = R.newMatch(this.mode, this.people().map((p) => ({ id: p.id, name: p.name, kind: p.kind, team: p.team })), s[0], Math.max(this.count(0), this.count(1))); this.phase = 'count'; this.goAt = this.now() + R.COUNTDOWN * 1000; this.tell(); this.all({ t: 'count', goAt: this.goAt, match: this.match() }); this.lobby(); this.report(); this.startBeat();
  }
  /* moves the match clock to now */
  advance() {
    const now = Date.now(); let dt = (now - this.last) / 1000; this.last = now; const m = this.m; if (!m || (this.phase !== 'live' && this.phase !== 'count')) return;
    if (this.phase === 'count' && m.phase !== 'count') { /* coming back from a pause: the match stands still until goAt */ if (this.now() < this.goAt) return; this.phase = 'live'; this.all({ t: 'start', match: this.match() }); return; }
    if (this.phase === 'count') { m.count = Math.max(0, (this.goAt - this.now()) / 1000); dt = m.count > 0 ? 0 : 1e-3; } R.tickMatch(m, dt, (id) => { const p = this.seat(id), l = p && p.hist.last; return l ? l.p : p && p.spawn ? p.spawn.p : null; });
  }
  /* what happened in the rules goes out to everybody */
  tell() {
    const m = this.m; if (!m) return; for (const e of R.takeEvents(m)) {
      if (e.e === 'spawn') { const p = this.seat(e.id); if (!p) continue; p.epoch = (p.epoch + 1) & 255; p.hist.clear(); p.outAt = 0; p.bad = 0; p.spawn = { t: 'spawn', id: e.id, p: e.p, h: e.h, epoch: p.epoch, hp: 100, shield: R.SHIELD }; this.all(p.spawn); }
      else if (e.e === 'go') { this.phase = 'live'; this.all({ t: 'start', match: this.match() }); }
      else if (e.e === 'fall') { const p = this.seat(e.id); if (p) p.outAt = this.now(); this.all({ t: 'fall', id: e.id, by: e.by || 0, back: this.now() + R.RESPAWN * 1000, ts: this.ts(), sc: this.sc() }); }
      else if (e.e === 'sudden') this.all({ t: 'sudden', match: this.match() });
      else if (e.e === 'over') this.over(e);
    }
    /* health coming back, five times a second at most */
    const now = Date.now(); if (now - this.hpAt > 200) { this.hpAt = now; for (const s of m.players) { const h = Math.round(s.hp); if (s.alive && s.sent !== undefined && h > s.sent) this.all({ t: 'hp', id: s.id, hp: h }); s.sent = h; } }
  }
  over(e, extra = {}) { this.stopBeat(); this.phase = 'end'; if (this.m.winTeam >= 0) for (const p of this.people()) if (p.team === this.m.winTeam) p.wins++; this.busyAt = Date.now(); for (const p of this.people()) p.ready = false; this.all({ t: 'end', winner: e.winner || 0, team: this.m.winTeam, ts: this.ts(), draw: !!e.draw, why: e.why, ...extra, sc: this.sc(), final: this.m.final, wins: this.people().map((p) => [p.id, p.wins]) }); this.lobby(); this.report(); }
  /* the match ends for a reason outside the rules: somebody left, gave up or fell asleep */
  finish(winner, why, who) { const m = this.m; if (!m || m.phase === 'over') return; m.phase = 'over'; m.winner = winner; m.winTeam = R.playerOf(m, winner)?.team ?? -1; R.takeEvents(m); this.over({ winner, why }, { who }); }
  pause(p) { this.advance(); this.tell(); if (this.phase !== 'live' && this.phase !== 'count') return this.lobby(); this.phase = 'pause'; this.stopBeat(); for (const s of this.people()) s.q.length = 0; this.all({ t: 'pause', id: p.id, ms: BACK_MS }); this.lobby(); }
  /* everybody is back: both start from a fresh place after a short countdown, the score stays */
  resume() {
    if (this.people().length < 2 || !this.people().every((p) => p.c)) return; const m = this.m; this.phase = 'count'; this.goAt = this.now() + RESUME_MS; this.last = Date.now(); this.shots.clear();
    if (m.phase !== 'count') { for (const s of m.players) { s.alive = false; s.respawn = 0; } R.tickMatch(m, 0, () => null); } this.tell(); this.all({ t: 'resume', goAt: this.goAt, match: this.match() }); this.lobby(); this.startBeat();
  }

  /* ================================================ where the players are */
  pose(p, s, raw) {
    if (this.phase !== 'live' || s.epoch !== p.epoch) return; const m = this.m, me = R.playerOf(m, p.id), now = this.now(); if (!me || !me.alive || s.t > now + 80 || s.t < now - 1500) return;
    const why = this.cannot(p, s, now); if (why) {
      /* one odd sample is dropped; a few in a row and the player is put back */
      if (now - p.badAt > 1500) p.bad = 0; p.badAt = now; if (++p.bad < 4) return; p.bad = 0; const l = p.hist.last, at = l ? l.p : p.spawn.p; p.epoch = (p.epoch + 1) & 255; p.hist.clear(); this.all({ t: 'corr', id: p.id, p: at, h: l ? l.h : p.spawn.h, epoch: p.epoch, why }); p.spawn = { ...p.spawn, p: at, epoch: p.epoch }; return;
    }
    if (!p.hist.add(s)) return; new DataView(raw).setUint8(1, p.id); if (this.bus) this.batch.push(raw); else this.all(raw, p.c);
    const a = me.arms; if (s.gun !== a.gun && s.t > p.lastAt && s.t / 1000 > a.ready) R.swapArms(a, s.gun, s.t / 1000 - .034);
    if (p.q.length) this.drain(p); if (s.p[1] < SEA - .3) { this.advance(); R.fall(m, p.id); this.tell(); }
  }
  /* '' or why this place is impossible. Generous: only things the physics can never do */
  cannot(p, s, now) {
    const q = s.p, B = BOUNDS; if (q[0] < B.x0 - 1 || q[0] > B.x1 + 1 || q[2] < B.z0 - 1 || q[2] > B.z1 + 1 || q[1] > B.y1 + 1 || q[1] < SEA - 6) return 'bounds';
    const l = p.hist.last, from = l || { p: p.spawn.p, t: s.t, grapple: false }; if (!l && dist(from.p, q) > 3) return 'spawn'; if (!l) return '';
    if (s.t <= l.t) { /* overtaken on the way: only check it against its neighbour */ return dist(l.p, q) > 1 + (l.t - s.t) * .04 ? 'speed' : ''; }
    const flat2 = (a) => Math.hypot(q[0] - a[0], q[2] - a[2]), dt = (s.t - l.t) / 1000, fast = s.grapple || l.grapple ? 27 : 19; if (flat2(l.p) > .5 + fast * dt || q[1] - l.p[1] > .7 + 20 * dt || l.p[1] - q[1] > .7 + 36 * dt) return 'speed';
    /* over a longer time nobody keeps that up */
    const a = p.hist.a; let k = a.length - 1, rope = s.grapple, mid = null; while (k > 0 && s.t - a[k].t < 1200) { rope = rope || a[k].grapple; k--; if (!mid && s.t - a[k].t >= 300) { mid = a[k]; const d = (s.t - mid.t) / 1000; if (d < .5 && flat2(mid.p) > .8 + (rope ? 27 : 17) * d) return 'speed'; } } const D = (s.t - a[k].t) / 1000; if (D > 1 && D < 2 && flat2(a[k].p) > 1 + (rope ? 24 : 13.5) * D) return 'speed';
    /* hanging in the air without a rope */
    let up = a.length - 1; while (up > 0 && !a[up].ground && !a[up].grapple && !a[up].mantle) up--; if (!s.ground && !s.grapple && s.t - a[up].t > 4500) return 'flying';
    if (s.ground) { const g = ground(q[0], q[2], q[1] + .1, .6); if (q[1] - g > 1) return 'floor'; }
    if (inside({ p: q, tall: s.crouch || s.mantle ? 1 : 1.5 }, .15) && !s.mantle) return 'wall'; if (dt < .12) { const A = [l.p[0], l.p[1] + .8, l.p[2]], C = [q[0], q[1] + .8, q[2]]; if (dist(A, C) > .05 && !clear(A, C)) return 'wall'; } return '';
  }

  /* ================================================ shots */
  arms(p, at) { if (this.phase !== 'live' || !fin(at) || Math.abs(this.now() - at) > 1500) return null; const s = R.playerOf(this.m, p.id); if (!s) return null; R.tickArms(s.arms, at / 1000 + .05, 0, false); return s.arms; }
  /* shots and hits wait (at most 90 ms) until the matching positions have arrived */
  drain(p) {
    while (p.q.length) {
      const { m, till } = p.q[0], now = this.now(); if (now < till && this.phase === 'live') { if (m.t === 'shot' && fin(m.at)) { const l = p.hist.last; if (!l || l.t < m.at - 5) return; } if (m.t === 'hit' && m.hit && fin(m.hit.rt) && fin(m.hit.id)) { const o = this.seat(m.hit.id), l = o && o.hist.last; if (l && l.t < m.hit.rt - EXTRA) return; } }
      p.q.shift(); if (m.t === 'shot') this.shot(p, m); else if (m.t === 'hit') this.hit(p, m.n, m.hit); else { const s = this.arms(p, m.at); if (s && m.t === 'reload') R.reloadArms(s, m.at / 1000); else if (s && GUN_IDS.includes(m.gun)) R.swapArms(s, m.gun, m.at / 1000); }
    }
  }
  /* the true magazine goes along only when a shot (not just its hit) was refused */
  deny(p, n, why, shot) { const s = shot && this.m && R.playerOf(this.m, p.id); this.send(p.c, { t: 'deny', n: n | 0, why, ammo: s ? { ...s.arms.ammo } : null }); }
  shot(p, m) {
    const no = (w) => this.deny(p, m.n, w, true); if (!fin(m.at) || !Number.isInteger(m.n) || m.n <= 0 || m.n > 1e9 || !vec(m.o) || !vec(m.d) || !GUN_IDS.includes(m.gun)) return no('bad'); if (this.phase !== 'live') return no('phase'); this.advance(); this.tell(); if (this.phase !== 'live') return no('phase');
    const now = this.now(), M = this.m, me = R.playerOf(M, p.id), t = m.at / 1000, g = GUNS[m.gun]; if (m.at > now + 80 || m.at < now - 1200 || m.n <= p.lastN || m.at <= p.lastAt) return no('time');
    /* two bullets that cross in the air both count: he fired before he could know */
    if (!me.alive && !(p.outAt && m.at <= p.outAt)) return no('out');
    const a = me.arms; R.tickArms(a, t + .05, 0, false); if (a.gun !== m.gun) return no('gun'); if (a.reload) return no('reload'); if (a.ammo[a.gun] <= 0) return no('empty'); if (t < a.ready - .035) return no('swap'); if (t < a.next - .025) return no('rate');
    const b = p.hist.at(m.at, {}); if (!b) return no('where'); const body = { kind: p.kind, p: b.p, v: b.v, h: b.h, pitch: b.pitch, crouch: b.s.crouch, ground: b.s.ground };
    /* the eye goes smoothly from standing to crouching, both heights are fine */
    const l = Math.hypot(...m.d); if (Math.abs(l - 1) > .01) return no('direction'); const o = m.o, d = m.d.map((v) => v / l), s = { o, d }; if (fin(m.h) && fin(m.pitch) && Math.abs(turn(m.h, b.h)) < .3) { s.h = m.h; s.pitch = m.pitch; }
    const slack = .45 + Math.hypot(...b.v) * .02; let bad = R.checkShot(s, body, m.gun, slack); if (bad === 'origin') bad = R.checkShot(s, { ...body, crouch: !body.crouch }, m.gun, slack); if (bad) return no(bad); const mid = [b.p[0], b.p[1] + .9, b.p[2]]; if (dist(mid, o) > .05 && !clear(mid, o)) return no('wall');
    p.lastN = m.n; p.lastAt = m.at; a.ammo[a.gun]--; a.next = Math.max(t, a.next) + g.fireDt; R.noteShot(M, p.id);
    const S = { n: m.n, by: p.id, at: m.at, o, d, gun: m.gun, hits: [], left: M.left, snap: this.tricks(p, m.at) }; this.shots.set(p.id + ':' + m.n, S); if (this.shots.size > 60) this.shots.delete(this.shots.keys().next().value);
    this.all({ t: 'shot', id: p.id, n: m.n, gun: m.gun, o, d, at: m.at }, p.c); if (m.hit) this.hit(p, m.n, m.hit);
  }
  /* what he did in the air, worked out from the positions the server received - not from what the client says */
  tricks(p, at) {
    const T = new Tricks(), a = p.hist.a, b = { kind: p.kind, p: [0, 0, 0], v: [0, 0, 0], h: 0, ground: true, takeY: 0, takeP: [0, 0, 0], hook: 0, slide: false, hover: false, ev: 0 }; let A = null, e = this.foes(p).filter((o) => o.hist.last).sort((x, y) => dist(x.hist.last.p, a.length ? a[a.length - 1].p : [0, 0, 0]) - dist(y.hist.last.p, a.length ? a[a.length - 1].p : [0, 0, 0]))[0] || null, foe = {};
    for (const s of a) {
      if (s.t > at + 2) break; b.p = s.p; b.h = s.h; b.v = s.v; if (!s.ground && (!A || A.ground)) { b.takeP = A ? A.p : s.p; b.takeY = b.takeP[1]; } b.ground = s.ground; b.hook = s.grapple ? 2 : 0; b.slide = s.slide; b.hover = s.hover; b.ev = s.wall ? 512 : 0;
      if (A) { const part = (x, y) => (Math.abs(y - x) < 3 ? (y === 0 && Math.abs(x) > .3 ? (Math.abs(x) > 4.5 ? Math.sign(x) * Math.PI * 2 - x : 0) : y - x) : 0), f = e && e.hist.at(s.t, foe); T.feed(b, { dh: turn(A.h, s.h), dt: Math.max(.001, (s.t - A.t) / 1000), scoped: s.scoped, weaponSwap: s.gun !== A.gun, dflip: part(A.flip, s.flip), droll: part(A.roll, s.roll), behind: s.behind, enemy: f ? f.p : null }); } A = s;
    }
    return A ? T.snap(b) : T.snap({ ...b, p: p.spawn.p, takeP: p.spawn.p, takeY: p.spawn.p[1] });
  }
  hit(p, n, h) {
    const no = (w) => this.deny(p, n, w), S = this.shots.get(p.id + ':' + n); if (!S) return no('no shot'); if (this.phase !== 'live') return no('phase'); if (!h || typeof h !== 'object' || !vec(h.p) || !fin(h.ms) || !fin(h.rt) || h.ms < 0 || h.ms > 2600) return no('bad');
    if (S.hits.includes(h.id) || S.hits.length >= (GUNS[S.gun].pierce || 1)) return no('twice'); const M = this.m, T = S.at + h.ms; if (T > this.now() + 100) return no('time'); let r = null, tp = null, th = 0;
    if (typeof h.id === 'string') {
      const d = M.drones.find((x) => x.id === h.id); if (!d || !d.alive) return no('gone'); const tm = M.t - (this.now() - T) / 1000; for (const off of [0, -.03, .03, -.07, .07]) { const q = R.dronePos(d, tm + off, [0, 0, 0]); r = this.fly(S, { id: d.id, drone: true, p: q, r: d.r + .03 }, h.ms); if (r) { tp = q; break; } }
      if (!r) return no('miss');
    } else {
      const o = this.seat(h.id); if (!o || o.team === p.team) return no('bad'); const you = R.playerOf(M, o.id); if (!you || !you.alive) return no('gone'); const lag = T - h.rt; if (lag < -30 || lag > LAG_MAX + 40) return no('lag');
      /* the clock goes back to what the shooter had on his screen */
      const b = o.hist.at(h.rt, {}); if (!b || h.rt < o.hist.a[0].t - 60) return no('gone'); const v = Math.hypot(...b.v), tol = Math.min(.6, .16 + v * .035), body = (q) => ({ id: o.id, body: { kind: o.kind, p: q, h: b.h, face: b.face, crouch: b.s.crouch } }), H = b.p.slice(), tryAt = [];
      if (vec(h.tp) && dist(h.tp, H) <= tol) tryAt.push(h.tp);
      /* a late packet: his screen showed a guess (at most 100 ms ahead of the newest position he had). The same guess is made here; it only counts
         when it agrees with the claim and stays within 60 cm of the truth */
      else if (vec(h.tp) && fin(h.ag) && h.ag > 0 && h.ag <= 150) { const a = o.hist.a; let i = a.length - 1; while (i > 0 && a[i].t > h.rt - h.ag + 2) i--; const A = a[i], s = Math.min(h.ag, EXTRA_MS) / 1000, X = A.p.map((q, k) => q + A.v[k] * s); if (A.ground && X[1] < A.p[1]) X[1] = A.p[1]; if (Math.abs(A.t - (h.rt - h.ag)) < 20 && dist(X, h.tp) <= tol && dist(h.tp, H) <= .6) tryAt.push(h.tp); }
      tryAt.push(H);
      const sx = -S.d[2], sz = S.d[0], sl = Math.hypot(sx, sz) || 1, base = tryAt[0]; for (const [u, w] of [[.06, 0], [-.06, 0], [0, .06], [0, -.06]]) tryAt.push([base[0] + sx / sl * u, base[1] + w, base[2] + sz / sl * u]);
      for (const q of tryAt) { r = this.fly(S, body(q), h.ms); if (r) { tp = q; break; } } if (!r) return no('miss'); th = b.h;
    }
    this.advance(); this.tell(); if (this.phase !== 'live') return no('phase'); S.hits.push(h.id); r.dist = r2(r.dist);
    const res = R.applyHit(M, p.id, r, S.gun, () => judge({ snap: S.snap, hit: r, gun: S.gun, left: S.left, nth: S.hits.length })); if (res.blocked) return no('shield'); if (!res.dmg && !res.out) return no('gone');
    const you = r.kind === 'player' ? R.playerOf(M, r.id) : null; if (you && res.out) this.seat(r.id).outAt = this.now(); const ev = M.ev.find((x) => x.e === 'tagout' && x.id === r.id);
    this.all({ t: 'tag', n, by: p.id, id: r.id, part: r.part, gun: S.gun, dmg: res.dmg, hp: you ? Math.max(0, Math.round(you.hp)) : 0, out: res.out, score: res.score, tags: res.tags, streak: ev ? ev.streak : 0, first: !!(ev && ev.first), final: !!(ev && ev.final), o: S.o, d: S.d, p: r.p.map(r2), at: S.at, ms: Math.round(r.t * 1000), rt: h.rt, tp: tp.map(r2), th: r2(th), dist: r.dist, walls: r.walls, bounces: r.bounces, back: res.out ? this.now() + (you ? R.RESPAWN : R.DRONE_BACK) * 1000 : 0, ts: this.ts(), sc: this.sc() }); if (you) you.sent = Math.round(you.hp); this.tell();
  }
  /* flies the bullet again through the real world against one target. The flight time must agree with the claim */
  fly(S, target, ms) { const s = newShot(S.o, S.d, S.gun, S.by); for (let i = 0; i < 200 && !s.dead && s.t * 1000 < ms + 90; i++) { const r = stepShot(s, 1 / 60, [target]); if (r) return r.kind === 'world' || Math.abs(r.t * 1000 - ms) > 90 ? null : r; } return null; }
}
