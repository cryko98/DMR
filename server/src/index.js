/* DMR: Last Man Rolln — room server. One Durable Object per room code: it keeps the member list,
   picks a host, and relays game messages between the (at most 10) players of that room. */
import { island, Accounts, Island } from './island.js';
import { Cup, Heat } from './cup.js';
import { duel, Duel } from './duel.js';
import { kart, Kart } from './kart.js';
export { Accounts, Island, Cup, Heat, Duel, Kart };
const MAX_ROOMS = 5, ROOM_TTL = 180000, MAX_PLAYERS = 10, MAX_BYTES = 8192, MAX_MSGS_PER_SEC = 40, SILENT_MS = 12000, AWAY_MS = 30000;
const ORIGINS = [/^https:\/\/(www\.)?deadmanrolln\.fun$/, /^https:\/\/dmr-[a-z0-9-]+\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const BAD = ['fuck', 'shit', 'nigg', 'fag', 'cunt', 'bitch', 'rape', 'hitler', 'nazi', 'kike', 'retard', 'whore', 'slut', 'dick', 'cock', 'pussy'];
const cleanName = (s) => { let n = String(s || '').replace(/[^A-Za-z0-9_ .\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); const l = n.toLowerCase().replace(/[^a-z]/g, ''); if (!n || BAD.some((b) => l.includes(b))) n = 'Roller' + Math.floor(100 + Math.random() * 900); return n; };

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = url.pathname.match(/^\/room\/([A-Z0-9]{4,6})$/);
    const origin0 = req.headers.get('Origin') || '', cors = ORIGINS.some((r) => r.test(origin0)) ? { 'Access-Control-Allow-Origin': origin0, Vary: 'Origin' } : {};
    if (url.pathname.startsWith('/island/')) return island(req, env, url, cors);
    if (url.pathname.startsWith('/duel/')) return duel(req, env, url, cors);
    if (url.pathname.startsWith('/kart/')) return kart(req, env, url, cors);
    if (url.pathname === '/rooms') { /* the open rooms, for the menu */ const list = await (await env.REGISTRY.get(env.REGISTRY.idFromName('all')).fetch('https://reg/list')).text(); return new Response(list, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } }); }
    if (!m) return new Response('DMR rooms: ok', { status: 200 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected a websocket', { status: 426 });
    const origin = req.headers.get('Origin') || '';
    if (!ORIGINS.some((r) => r.test(origin))) return new Response('forbidden', { status: 403 });
    /* at most MAX_ROOMS rooms are open at a time: the registry hands out the slots */
    const reg = env.REGISTRY.get(env.REGISTRY.idFromName('all')), ok = await (await reg.fetch('https://reg/claim?code=' + m[1])).json();
    if (!ok.ok) { const pair = new WebSocketPair(); pair[1].accept(); pair[1].send(JSON.stringify({ t: 'busy', max: MAX_ROOMS })); pair[1].close(4003, 'all rooms busy'); return new Response(null, { status: 101, webSocket: pair[0] }); }
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(new Request(req, { headers: new Headers([...req.headers, ['x-room', m[1]]]) }));
  },
};

/* which rooms are open right now. A room renews its slot once a minute while it has players and gives it
   back when the last one leaves; a slot nobody renewed for three minutes counts as free. */
export class Registry {
  constructor() { this.rooms = new Map(); }
  async fetch(req) {
    const url = new URL(req.url), code = url.searchParams.get('code'), now = Date.now();
    for (const [k, r] of this.rooms) if (now - r.t > ROOM_TTL) this.rooms.delete(k);
    if (url.pathname === '/list') return Response.json({ max: MAX_ROOMS, rooms: [...this.rooms].filter(([, r]) => r.n > 0).map(([c, r]) => ({ code: c, n: r.n, phase: r.phase, host: r.host })) });
    if (url.pathname === '/release') { this.rooms.delete(code); return Response.json({ ok: true }); }
    const old = this.rooms.get(code); if (!old && this.rooms.size >= MAX_ROOMS) return Response.json({ ok: false });
    const q = url.searchParams, r = old || { n: 0, phase: 'lobby', host: '' }; r.t = now; if (q.has('n')) { r.n = +q.get('n') || 0; r.phase = q.get('phase') === 'match' ? 'match' : 'lobby'; r.host = (q.get('host') || '').slice(0, 16); }
    this.rooms.set(code, r); return Response.json({ ok: true, open: this.rooms.size });
  }
}

export class Room {
  constructor(state, env) { this.env = env; this.code = ''; this.touched = Date.now(); this.clients = new Map(); this.next = 1; this.host = 0; this.phase = 'lobby'; this.opts = null; }
  list() { return [...this.clients.values()].map((c) => ({ id: c.id, name: c.name, mode: c.mode, skin: c.skin, chair: c.chair, in: c.in })); }
  send(c, o) { try { c.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { /* closing */ } }
  all(o, except) { const s = JSON.stringify(o); for (const c of this.clients.values()) if (c !== except && c.ready) this.send(c, s); }
  /* DeadManRolln (skin 0) is one of a kind: when the host plays him, everyone else is moved to a rival. Billy (skin 0 too, in his own chair) is somebody else */
  oneHero() {
    const h = this.clients.get(this.host); if (this.phase !== 'lobby' || !h || !h.ready || h.skin !== 0 || h.chair !== 'zach') return;
    for (const c of this.clients.values()) if (c !== h && c.ready && c.skin === 0 && c.mode === 'kb') { c.skin = 1; this.all({ t: 'join', id: c.id, name: c.name, mode: c.mode, skin: c.skin, chair: c.chair, in: c.in }); }
  }
  pickHost() {
    /* a team match should be run by a page that knows about teams: such a client goes first, even before an old one that is host already */
    const team = this.phase === 'match' && this.opts && this.opts.play === 'team', fit = (c) => c.in && !c.afk && !c.out && c.knows;
    const cur = this.clients.get(this.host); if (cur && cur.ready && !cur.afk && !(team && !cur.knows && [...this.clients.values()].some((c) => c.ready && fit(c)))) return;
    const pool = [...this.clients.values()].filter((c) => c.ready), inMatch = pool.filter((c) => c.in);
    const from = this.phase === 'match' && inMatch.length ? inMatch : pool, next = (team && from.find(fit)) || from.find((c) => !c.afk) || (cur && cur.ready ? cur : from[0]);
    const id = next ? next.id : 0; if (id !== this.host) { this.host = id; this.all({ t: 'host', id }); this.oneHero(); }
  }
  reg(path) { if (!this.code) return; this.touched = Date.now(); const r = this.env.REGISTRY.get(this.env.REGISTRY.idFromName('all')); const h = this.clients.get(this.host), n = [...this.clients.values()].filter((c) => c.ready).length; r.fetch('https://reg/' + path + '?code=' + this.code + '&n=' + n + '&phase=' + this.phase + '&host=' + encodeURIComponent(h ? h.name : '')).catch(() => {}); }
  async fetch(req) {
    this.code = req.headers.get('x-room') || this.code;
    const pair = new WebSocketPair(), ws = pair[1]; ws.accept();
    if (this.clients.size >= MAX_PLAYERS) { ws.send(JSON.stringify({ t: 'full' })); ws.close(4001, 'room full'); return new Response(null, { status: 101, webSocket: pair[0] }); }
    const c = { ws, id: this.next++, name: '', mode: '', skin: 0, chair: 'zach', in: false, ready: false, afk: false, n: 0, sec: 0, last: 0, afkT: 0, out: false }; this.clients.set(c.id, c);
    ws.addEventListener('message', (e) => this.onMessage(c, e.data));
    const bye = () => this.onClose(c); ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  onMessage(c, data) {
    if (typeof data !== 'string' || data.length > MAX_BYTES) return;
    const sec = Math.floor(Date.now() / 1000); if (sec !== c.sec) { c.sec = sec; c.n = 0; } if (++c.n > MAX_MSGS_PER_SEC) { try { c.ws.close(4002, 'too fast'); } catch (e) { /* gone */ } return; }
    if (Date.now() - this.touched > 60000) this.reg('claim');
    let m; try { m = JSON.parse(data); } catch (e) { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      c.name = cleanName(m.name); c.mode = ['link', 'kb', 'touch', 'mind'].includes(m.mode) ? m.mode : 'kb'; c.skin = c.mode === 'kb' && [1, 2, 3].includes(m.skin) ? m.skin : 0; /* characters are a Keyboard + Mouse choice */
      c.chair = m.chair === 'billy' && c.mode === 'link' ? 'billy' : 'zach'; /* the two Neuralink characters; clients that do not know the field are Zach */
      c.knows = 'chair' in m; /* pages from before the team match do not send the field */
      if (!c.ready) { c.ready = true; if (!this.clients.get(this.host)) this.host = c.id; this.send(c, { t: 'welcome', id: c.id, host: this.host, phase: this.phase, opts: this.opts, name: c.name, players: this.list() }); }
      { const h = this.clients.get(this.host); if (this.phase === 'lobby' && h && h !== c && h.ready && h.skin === 0 && h.chair === 'zach' && c.skin === 0 && c.mode === 'kb') c.skin = 1; }
      this.all({ t: 'join', id: c.id, name: c.name, mode: c.mode, skin: c.skin, chair: c.chair, in: c.in }); this.pickHost(); this.oneHero(); this.reg('claim'); return;
    }
    if (!c.ready) return;
    this.sweep();
    if (m.t === 's') { if (!c.in) return; c.last = Date.now(); m.i = c.id; const s = JSON.stringify(m); for (const o of this.clients.values()) if (o !== c && o.in) this.send(o, s); return; }
    if (m.t === 'start') {
      if (c.id !== this.host || this.phase !== 'lobby') return;
      /* play: 'duel' = exactly two people and no bots, 'team' = all people together against the bots, 'ffa' = everyone for themselves */
      const n = [...this.clients.values()].filter((o) => o.ready).length, play = m.play === 'team' || (m.play === 'duel' && n === 2) ? m.play : 'ffa';
      this.phase = 'match'; this.opts = { seed: (m.seed >>> 0) || 1, fill: play === 'team' || (play === 'ffa' && (!!m.fill || m.play === 'duel')), play, diff: ['easy', 'normal', 'hard'].includes(m.diff) ? m.diff : 'normal' };
      { const now = Date.now(); for (const o of this.clients.values()) { o.in = o.ready; o.out = false; o.last = now; o.afkT = now; } }
      this.all({ t: 'start', ...this.opts, players: this.list() }); this.reg('claim'); return;
    }
    if (m.t === 'end') { if (c.id !== this.host || this.phase !== 'match') return; this.endMatch(); return; }
    if (m.t === 'afk') { c.afk = !!m.v; c.afkT = Date.now(); this.pickHost(); return; }
  }
  /* a player who went silent, or whose tab has been in the background too long, is out of the match: everyone counts them as eliminated */
  sweep() {
    const now = Date.now(); if (this.phase !== 'match' || now - (this.swept || 0) < 1000) return; this.swept = now;
    for (const o of this.clients.values()) if (o.in && !o.out && (now - o.last > SILENT_MS || (o.afk && now - o.afkT > AWAY_MS))) { o.out = true; this.all({ t: 'out', id: o.id }); }
  }
  endMatch() { this.phase = 'lobby'; for (const o of this.clients.values()) o.in = false; this.all({ t: 'end' }); this.reg('claim'); }
  onClose(c) {
    if (!this.clients.delete(c.id)) return;
    if (c.ready) this.all({ t: 'leave', id: c.id });
    if (this.phase === 'match' && ![...this.clients.values()].some((o) => o.in)) this.endMatch();
    if (!this.clients.size) { this.phase = 'lobby'; this.host = 0; this.opts = null; this.reg('release'); } else { this.pickHost(); this.reg('claim'); }
  }
}
