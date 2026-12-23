/* Rolln Cup — the tournament. One Cup object keeps the clock, the entries and the table; eight Heat objects share the players
   between them, play everybody's presses through the rules in isle/cup.js and report the scores. A run never touches another run,
   so it makes no difference how many people take part.
   Settings (wrangler.toml): CUP_ID (a new name = a new tournament), CUP_OPEN (when entries open, ISO time; empty = no date yet,
   pages say "coming soon"). The names and wallets of the top three are shown to everyone at the end and stay up until
   CUP_ID changes; nobody else's wallet is ever shown. */
import { TPS, NEED, WINNERS, TBA, JOIN_MS, GAP_MS, MIN_PLAYERS, EXTRA_MS, HOST_MIN, HOST_MS, PLAY_MS, EVENTS, schedule, phaseAt, Run, okLog } from '../../isle/cup.js';
import { balances, nodeCheck } from './holders.js';
import { Judge, why, count, human, humanCheck } from './judge.js';
import { cleanChat } from './island.js';
export const HEATS = 8;
const LATE = 3 * TPS, GRACE = 3500, cupId = (env) => env.CUP_ID || 'cup-1';
const main = (env) => env.CUP.get(env.CUP.idFromName(cupId(env))), post = (o) => ({ method: 'POST', body: JSON.stringify(o) });
let chk = null, chkAt = 0;
let snap = null, snapAt = 0;

export async function cup(req, env, p, acc, wrap) {
  if (p === '/cup' && req.method === 'GET') { if (!snap || Date.now() - snapAt > 900) { snapAt = Date.now(); snap = await (await main(env).fetch('https://c/state')).text(); } const o = JSON.parse(snap); o.now = Date.now(); return wrap(Response.json(o)); }
  /* a health check for the host: is the human check set up right, can wallets be looked up? Says nothing about anybody */
  if (p === '/cup/check' && req.method === 'GET') { if (!chk || Date.now() - chkAt > 30000) { chkAt = Date.now(); const [h, n] = await Promise.all([humanCheck(env), nodeCheck(env)]); chk = JSON.stringify({ human: h, nodes: n }); } return wrap(new Response(chk || '{}', { headers: { 'Content-Type': 'application/json' } })); }
  const w = p.match(/^\/cup\/ws\/([0-7])$/); if (w) return req.headers.get('Upgrade') === 'websocket' ? env.HEAT.get(env.HEAT.idFromName(cupId(env) + ':' + w[1])).fetch(new Request(req, { headers: new Headers([...req.headers, ['x-heat', w[1]]]) })) : new Response('expected a websocket', { status: 426 });
  if (req.method !== 'POST' || !/^\/cup\/(me|join|remove|all|start|dev)$/.test(p)) return new Response('not found', { status: 404 });
  const body = await req.text(); if (body.length > 5000) return new Response('too big', { status: 413 }); let b; try { b = JSON.parse(body) || {}; } catch (e) { b = {}; }
  if (p === '/cup/dev') return env.DEV ? wrap(await main(env).fetch('https://c/dev', post(b))) : new Response('not found', { status: 404 });
  const r = await acc().fetch('https://a/cup', post({ token: b.token, wallet: b.wallet, sig: b.sig })), a = await r.json(); if (!a.me) return wrap(Response.json(a, { status: r.status }));
  return wrap(await main(env).fetch('https://c' + p.slice(4), post({ me: a.me, wallet: a.wallet, id: b.id, human: b.human, ip: req.headers.get('CF-Connecting-IP') || '', ...(env.DEV ? { coins: b.coins } : {}) })));
}

export class Cup {
  constructor(state, env) {
    this.state = state; this.env = env; this.kv = state.storage; this.db = state.storage.sql; this.ent = new Map(); this.byAcc = new Map(); this.busy = new Map(); this.rows = []; this.rank = new Map(); this.sorted = 0; this.saved = 0; this.said = []; this.sayN = 0; this.room = { v: 0, list: [], n: 0 }; this.roomAt = 0; this.zachAt = 0;
    this.db.exec('CREATE TABLE IF NOT EXISTS ent(id INTEGER PRIMARY KEY AUTOINCREMENT, acc TEXT UNIQUE, wallet TEXT UNIQUE, name TEXT, look TEXT, coins REAL, at INT, out INT DEFAULT 0, ip TEXT)');
    try { this.db.exec('ALTER TABLE ent ADD COLUMN dev TEXT'); } catch (e) { /* has it already */ }
    state.blockConcurrencyWhile(() => this.load());
  }
  async load() {
    this.ent.clear(); this.byAcc.clear(); this.openAt = await this.kv.get('openAt'); this.ext = await this.kv.get('ext') || 0; this.go = await this.kv.get('go') || 0; this.seeds = await this.kv.get('seeds'); this.final = await this.kv.get('final') || null; const sc = new Map(await this.kv.get('scores') || []);
    const set = Date.parse(this.env.CUP_OPEN || '') || TBA; if (!this.openAt) { this.openAt = set; this.seeds = [...crypto.getRandomValues(new Int32Array(EVENTS.length))]; await this.kv.put({ openAt: this.openAt, seeds: this.seeds }); }
    if (!this.dev && set !== this.openAt && !this.final && !(await this.kv.get('checked'))) { this.openAt = set; this.ext = this.go = 0; await this.kv.put({ openAt: set, ext: 0, go: 0 }); }
    for (const e of this.db.exec('SELECT * FROM ent').toArray()) this.keep({ ...e, look: JSON.parse(e.look), s: (sc.get(e.id) || [EVENTS.map(() => 0)])[0], f: (sc.get(e.id) || [0, 0])[1] || 0, fake: this.env.DEV && e.coins === 2e6 ? 2e6 : 0 }); this.sort(true); await this.plan();
  }
  keep(e) { this.ent.set(e.id, e); this.byAcc.set(e.acc, e); }
  get closeAt() { return this.openAt + JOIN_MS + this.ext; } get startAt() { return this.closeAt + GAP_MS; } get endAt() { return this.startAt + PLAY_MS; }
  /* the two moments when every wallet is looked at again: when entries close, and before the winners are named */
  async plan() { if (this.openAt >= TBA) return this.kv.deleteAlarm(); const now = Date.now(), t = !(await this.kv.get('checked')) ? now < this.closeAt - 4500 ? this.closeAt - 4000 : this.closeAt + 1000 : !this.final ? this.endAt + 6000 : 0; if (t) await this.kv.setAlarm(Math.max(now + 500, t)); }
  /* too few players: ten more minutes to enter, and the lobby is told */
  async longer() {
    if (this.go) return false; /* the host said start */
    const n = [...this.ent.values()].filter((e) => !e.out).length; if (n >= MIN_PLAYERS) return false; do this.ext += EXTRA_MS; while (this.closeAt <= Date.now()); await this.kv.put('ext', this.ext);
    const at = new Date(this.startAt).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }); this.said.push([++this.sayN, -1, 'Rolln Cup', 0, `${n} ${n === 1 ? 'player' : 'players'} so far. The cup needs at least ${MIN_PLAYERS} to start, so entries stay open for 10 more minutes. New start: ${at} ET. There is no player limit, bring your friends!`]); return true;
  }
  async alarm() {
    const now = Date.now(); if (now >= this.closeAt - 4500 && now < this.closeAt && !(await this.kv.get('checked'))) await this.longer();
    else if (now >= this.closeAt && !(await this.kv.get('checked'))) { await this.kv.put('checked', 1); const l = [...this.ent.values()].filter((e) => !e.out), b = await this.look(l); for (const e of l) { const v = b.get(e.wallet); if (v !== null && v < NEED) this.out(e, v); } this.sort(true); /* still time to turn back if that left too few */ if (Date.now() < this.startAt - 12000 && await this.longer()) await this.kv.delete('checked'); }
    else if (now >= this.endAt + 4000 && !this.final) {
      const tries = (await this.kv.get('tries') || 0) + 1; await this.kv.put('tries', tries); this.sort(true); const win = []; let sure = true;
      for (let i = 0; i < this.rows.length && win.length < WINNERS && sure; i += 10) { const l = this.rows.slice(i, i + 10).filter((e) => this.sum(e) > 0), b = await this.look(l); for (const e of l) { if (win.length >= WINNERS) break; const v = b.get(e.wallet); if (v === null && tries < 20) { sure = false; break; } if (v !== null && v < NEED) this.out(e, v); else win.push({ id: e.id, name: e.name, look: e.look, score: this.sum(e), wallet: e.wallet, coins: v, f: e.f, ip: e.ip }); } }
      if (sure) { this.final = win; await this.kv.put('final', win); this.sort(true); await this.save(); } else { await this.kv.setAlarm(now + 15000); return; }
    } await this.plan();
  }
  look(l) { const fake = new Map(l.filter((e) => this.env.DEV && e.fake).map((e) => [e.wallet, e.fake])); return balances(this.env, l.map((e) => e.wallet).filter((w) => !fake.has(w)), NEED).then((m) => { for (const [k, v] of fake) m.set(k, v); return m; }); }
  /* 1 = too few coins, 2 = played by a script, 3 = removed by the host */
  out(e, v, k = 1) { e.out = k; e.coins = v; this.db.exec('UPDATE ent SET out=?, coins=? WHERE id=?', k, v, e.id); }
  /* who is in the lobby right now: everyone counted, sixty of them drawn */
  lobby() { const now = Date.now(); if (now - this.roomAt < 900) return; this.roomAt = now; const l = [...this.ent.values()].filter((e) => !e.out && now - (e.seen || 0) < 5000), r = { n: l.length, zach: now - this.zachAt < 5000, list: l.slice(0, 60).map((e) => [e.id, e.name, e.look]) }, k = JSON.stringify(r); if (k !== this.roomK) { this.roomK = k; this.room = { v: this.room.v + 1, ...r }; } }
  sum(e) { return e.s.reduce((a, b) => a + b, 0); }
  sort(force) { const now = Date.now(); if (!force && now - this.sorted < 700) return; this.sorted = now; this.rows = [...this.ent.values()].filter((e) => !e.out).sort((a, b) => this.sum(b) - this.sum(a) || b.s[3] - a.s[3] || a.id - b.id); this.rank.clear(); this.rows.forEach((e, i) => this.rank.set(e.id, i + 1)); this.head = this.rows.slice(0, 20).map((e) => [e.id, e.name, e.id % HEATS, ...e.s]); }
  async save() { this.saved = Date.now(); const l = [...this.ent.values()].filter((e) => this.sum(e) || e.f).map((e) => [e.id, [e.s, e.f]]); await this.kv.put('scores', l); }
  pub(e) { return e && { id: e.id, heat: e.id % HEATS, out: e.out || 0, rank: this.rank.get(e.id) || 0, score: this.sum(e), s: e.s, wallet: e.wallet.slice(0, 4) + '…' + e.wallet.slice(-4) }; }
  async fetch(req) {
    const path = new URL(req.url).pathname, now = Date.now(), ph = phaseAt(this.openAt, now, this.ext); let b = {}; if (req.method === 'POST') try { b = await req.json(); } catch (e) { b = {}; } const err = (e, s = 400) => Response.json({ err: e }, { status: s });
    if (path === '/state') { this.sort(); return Response.json({ now, openAt: this.openAt, ext: this.ext, go: this.go, phase: ph, n: this.rows.length, top: this.head, site: (this.env.TURNSTILE_SECRET && this.env.TURNSTILE_KEY) || '', final: this.final && this.final.map((w) => ({ id: w.id, name: w.name, look: w.look, score: w.score, wallet: w.wallet })) }); }
    if (path === '/plan') return Response.json({ openAt: this.openAt, ext: this.ext, seeds: this.seeds });
    if (path === '/me') { /* once the courses open an entry belongs to the browser that started playing: nobody else can take over */ const e = this.byAcc.get(b.me.id); if (b.dev && e && (ph === 'gap' || ph === 'live')) { if (e.dev && e.dev !== b.dev) return Response.json({ locked: 1 }); if (b.play && !e.dev) { e.dev = b.dev; this.db.exec('UPDATE ent SET dev=? WHERE id=?', e.dev, e.id); } } else if (b.play && e?.dev && ph === 'live') return Response.json({ locked: 1 }); }
    if (path === '/me') return Response.json({ zach: b.me.zach, in: this.pub(this.byAcc.get(b.me.id)) || null, ...(b.me.zach && this.final ? { notes: this.final.map((w) => { const twin = w.ip && [...this.ent.values()].find((e) => e.id !== w.id && e.ip === w.ip); return [...why(w.f || 0).map((n) => `Machine-like play in ${n}`), ...(twin ? [`Same internet connection as ${twin.name}`] : []), ...(w.coins === null ? ['The wallet balance could not be checked at the end'] : [])]; }) } : {}) });
    if (path === '/all') { /* everybody still in, for the host's list */ if (!b.me.zach) return err('nope', 403); this.sort(); return Response.json({ rows: this.rows.map((e) => [e.id, e.name, e.id % HEATS, ...e.s]) }); }
    if (path === '/start') { /* too few players even in extra time: the host may start anyway. Entries close in half a minute, then the usual last minute */
      if (!b.me.zach) return err('nope', 403); if (this.go) return Response.json({ ok: 1 }); if (ph !== 'open' || !this.ext) return err('closed'); const n = [...this.ent.values()].filter((e) => !e.out).length; if (n < HOST_MIN) return err('few');
      this.go = 1; this.ext = Math.min(this.ext, now + HOST_MS - this.openAt - JOIN_MS); await this.kv.put({ go: 1, ext: this.ext }); this.said.push([++this.sayN, -1, 'Rolln Cup', 0, `DeadManRolln is starting the cup with ${n} players. Entries close in ${HOST_MS / 1000} seconds. Get ready!`]); await this.plan(); return Response.json({ ok: 1 });
    }
    if (path === '/remove') { /* the host takes a winner off the podium; the next in line moves up */ if (!b.me.zach) return err('nope', 403); const e = this.ent.get(b.id); if (!this.final || !e || !this.final.some((w) => w.id === b.id)) return err('nope'); this.out(e, e.coins, 3); this.final = null; await this.kv.delete(['final', 'tries']); this.sort(true); await this.kv.setAlarm(now + 200); return Response.json({ ok: 1 }); }
    if (path === '/who') { const e = this.ent.get(b.id); return Response.json(e ? { name: e.name, look: e.look } : {}); }
    if (path === '/join') {
      const me = b.me, old = this.byAcc.get(me.id); if (me.zach) return err('zach'); if (old) return Response.json({ in: this.pub(old) }); if (ph !== 'open') return err(ph === 'soon' ? 'early' : 'closed'); if (!b.wallet) return err('need_wallet');
      if (!(await human(this.env, b.human))) return err('human'); if (this.db.exec('SELECT id FROM ent WHERE wallet=?', b.wallet).toArray().length) return err('wallet_used'); if (now - (this.busy.get(me.id) || 0) < 3000) return err('slow', 429); if (this.busy.size > 5000) this.busy.clear(); this.busy.set(me.id, now);
      const fake = this.env.DEV && typeof b.coins === 'number' ? b.coins : 0, v = fake || (await balances(this.env, [b.wallet], NEED)).get(b.wallet); if (v === null) return err('no_node', 503);  if (v < NEED) return Response.json({ err: 'poor', coins: Math.floor(v) }, { status: 400 });
      if (this.byAcc.has(me.id)) return Response.json({ in: this.pub(this.byAcc.get(me.id)) }); if (phaseAt(this.openAt, Date.now(), this.ext) !== 'open') return err('closed');
      /* only a fingerprint of the address is kept, to spot one person with several wallets */ const ip = b.ip ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(this.seeds.join() + b.ip)))].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('') : '';
      let id; try { id = this.db.exec('INSERT INTO ent(acc,wallet,name,look,coins,at,ip) VALUES(?,?,?,?,?,?,?) RETURNING id', me.id, b.wallet, me.name, JSON.stringify(me.look), v, now, ip).toArray()[0].id; } catch (e) { return err('wallet_used'); }
      const e = { id, acc: me.id, wallet: b.wallet, name: me.name, look: me.look, coins: v, at: now, out: 0, fake, ip, f: 0, s: EVENTS.map(() => 0) }; this.keep(e); this.sort(true); return Response.json({ in: this.pub(e) });
    }
    if (path === '/report') { /* from a heat, once a second */
      for (const [id, v, odd] of b.d) { const e = this.ent.get(id); if (e && Number.isInteger(v)) e.s[b.ev] = v; if (e && odd && b.final) { e.f |= 1 << b.ev; if (count(e.f) > 1 && !e.out) this.out(e, e.coins, 2); } } this.sort(b.final); if (b.final || b.d.length && now - this.saved > 10000) await this.save(); for (const id of b.lob || []) { const e = this.ent.get(id); if (e) e.seen = now; } if (b.zach) this.zachAt = now; for (const q of b.say || []) this.said.push([++this.sayN, ...q]); if (this.said.length > 80) this.said.splice(0, this.said.length - 80); this.lobby(); const r = {}; for (const id of b.ids) r[id] = this.rank.get(id) || 0; return Response.json({ top: this.head, n: this.rows.length, rank: r, sayN: this.sayN, say: this.said.filter((q) => q[0] > (b.cur || 0)), ...(b.room !== this.room.v ? { room: this.room } : {}) });
    }
    if (path === '/dev' && this.env.DEV) { /* local tests only: move the clock, or start over */ this.dev = true;  if (b.reset) { this.db.exec('DELETE FROM ent'); this.said = []; await this.kv.delete(['openAt', 'ext', 'go', 'seeds', 'scores', 'final', 'checked', 'tries']); await this.kv.deleteAlarm(); await this.load(); } if (typeof b.open === 'number') { this.openAt = now + b.open; this.ext = this.go = 0; await this.kv.put({ openAt: this.openAt, ext: 0, go: 0 }); await this.kv.delete('checked'); await this.plan(); } return Response.json({ openAt: this.openAt, ext: this.ext, phase: phaseAt(this.openAt, Date.now(), this.ext), final: this.final, out: [...this.ent.values()].filter((e) => e.out).length }); }
    return err('nope', 404);
  }
}

export class Heat {
  constructor(state, env) { this.env = env; this.cl = new Set(); this.runs = new Map(); this.ev = -1; this.timer = 0; this.plan = null; this.look = new Map(); this.done = -1; this.jd = new Map(); this.say = []; this.cur = 0; this.said = []; this.room = { v: 0, list: [], n: 0 }; }
  send(c, o) { try { c.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { /* closing */ } }
  async getPlan() { const p = await (await main(this.env).fetch('https://c/plan')).json(); this.plan = { ...p, sch: schedule(p.openAt + JOIN_MS + GAP_MS + (p.ext || 0)) }; this.planAt = Date.now(); }
  async fetch(req) {
    this.no = +req.headers.get('x-heat') || 0; const pair = new WebSocketPair(), ws = pair[1]; ws.accept(); const c = { ws, ent: 0, zach: false, ready: false, watch: 0, seen: Date.now(), sec: 0, n: 0 }; this.cl.add(c);
    ws.addEventListener('message', (e) => { this.on(c, e.data).catch(() => {}); }); const bye = () => { if (this.cl.delete(c) && c.zach) this.eyes(c.watch, 0); }; ws.addEventListener('close', bye); ws.addEventListener('error', bye); if (!this.timer) this.timer = setInterval(() => this.tick().catch(() => {}), 500); return new Response(null, { status: 101, webSocket: pair[0] });
  }
  eyes(id, v) { for (const o of this.cl) if (o.ent === id && id) this.send(o, { t: 'zach', v }); }
  runMsg(id) { const r = this.runs.get(id), w = this.look.get(id) || {}; return { t: 'run', id, name: w.name, look: w.look, ev: r ? r.ev : -1, seed: r ? r.seed : 0, log: r ? r.log : [], at: r ? this.plan.sch[r.ev].a : 0 }; }
  start(c) { if (!c.ent || this.ev < 0 || this.done === this.ev) return null; let r = this.runs.get(c.ent); if (!r) { r = new Run(this.ev, this.plan.seeds[this.ev]); this.runs.set(c.ent, r); for (const o of this.cl) if (o.watch === c.ent) this.send(o, this.runMsg(c.ent)); } r.idle(Math.floor((Date.now() - this.plan.sch[this.ev].a) / 1000 * TPS) - LATE); this.send(c, { t: 'go', ev: this.ev, seed: r.seed, at: this.plan.sch[this.ev].a, now: Date.now(), log: r.log }); return r; }
  async tick() {
    const now = Date.now(); for (const c of this.cl) if (now - c.seen > 40000) { try { c.ws.close(4000, 'idle'); } catch (e) { /* gone */ } this.cl.delete(c); }
    if (!this.cl.size && !this.runs.size) { clearInterval(this.timer); this.timer = 0; return; } if (!this.plan || now - this.planAt > 20000 && this.ev < 0) await this.getPlan();
    const S = this.plan.sch, e = S.findIndex((q) => now >= q.a - 2000 && now < q.b + GRACE); if (e !== this.ev && e >= 0) { this.ev = e; this.runs.clear(); this.jd.clear(); for (const c of this.cl) if (c.ready) this.start(c); }
    if (this.half = !this.half) return; if (this.wait) return; this.wait = true;
    try {
      const over = this.ev >= 0 && this.done !== this.ev && now > S[this.ev].b + GRACE - 700; if (over) for (const r of this.runs.values()) r.idle(r.total);
      const ids = [...this.cl].map((c) => c.ent).filter(Boolean), d = this.ev >= 0 && this.done !== this.ev ? [...this.runs].map(([id, r]) => [id, r.s.score, this.jd.get(id)?.odd ? 1 : 0]) : []; if (over) { this.done = this.ev; }
      const live = now > this.plan.openAt - 5000 && now < S[S.length - 1].end + 15000; if (!live && now - (this.lazy || 0) < 4000) return; this.lazy = now;
      const say = this.say, lob = [...this.cl].filter((c) => c.lobby); this.say = []; const r = await (await main(this.env).fetch('https://c/report', post({ ev: Math.max(0, this.ev), d, ids, final: over, say, cur: this.cur, room: this.room.v, lob: lob.map((c) => c.ent).filter(Boolean), zach: lob.some((c) => c.zach) }))).json();
      if (r.sayN < this.cur) this.said = []; this.cur = r.sayN; this.said.push(...r.say); if (this.said.length > 40) this.said.splice(0, this.said.length - 40); if (r.room) this.room = r.room; for (const c of lob) { if (r.room) this.send(c, { t: 'room', ...r.room }); if (r.say.length) this.send(c, { t: 'said', l: r.say }); } const T = JSON.stringify(r.top); for (const c of this.cl) if (c.ready) this.send(c, `{"t":"top","n":${r.n},"rank":${r.rank[c.ent] || 0},"top":${T}}`);
      if (this.done === this.ev && this.ev >= 0 && now > S[this.ev].b + GRACE + 1500) { this.runs.clear(); this.ev = -1; }
    } finally { this.wait = false; }
  }
  async on(c, data) {
    if (typeof data !== 'string' || data.length > 6000) return; const now = Date.now(), sec = Math.floor(now / 1000); if (sec !== c.sec) { c.sec = sec; c.n = 0; } if (++c.n > 15) { try { c.ws.close(4002, 'fast'); } catch (e) { /* gone */ } return; } c.seen = now;
    let m; try { m = JSON.parse(data); } catch (e) { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      if (c.asked) return; c.asked = true; if (!this.plan || this.env.DEV && this.ev < 0) await this.getPlan(); const a = await (await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('all')).fetch('https://a/cup', post({ token: m.token }))).json(); if (!a.me) { this.send(c, { t: 'bye', why: 'signed_out' }); return c.ws.close(4000, 'signed_out'); } c.zach = a.me.zach;
      const dev = !m.eye && typeof m.dev === 'string' && /^[\w-]{8,64}$/.test(m.dev) ? m.dev : '', my = await (await main(this.env).fetch('https://c/me', post({ me: a.me, dev, play: !m.eye && !m.lobby }))).json(), e = my.in; if (my.locked) { this.send(c, { t: 'bye', why: 'locked' }); return c.ws.close(4000, 'locked'); } if (e && !e.out && e.heat === this.no && !m.eye) { for (const o of this.cl) if (o.ent === e.id) { this.send(o, { t: 'bye', why: 'elsewhere' }); o.ent = 0; o.ready = false; try { o.ws.close(4000, 'elsewhere'); } catch (x) { /* gone */ } } c.ent = e.id; this.look.set(e.id, { name: a.me.name, look: a.me.look }); }
      if (m.lobby) { if (!c.ent && !c.zach) return c.ws.close(4000, 'not_in'); c.lobby = true; c.name = a.me.name; } c.ready = true; if (c.lobby) { this.send(c, { t: 'room', ...this.room }); this.send(c, { t: 'said', l: this.said.filter((q) => q[4]), old: 1 }); } this.send(c, { t: 'hi', now: Date.now(), openAt: this.plan.openAt, ent: c.ent }); this.start(c); for (const o of this.cl) if (o.zach && c.ent && o.watch === c.ent) this.eyes(c.ent, 1); return;
    }
    if (!c.ready) return; if (m.t === 'ping') return this.send(c, { t: 'pong', now });
    if (m.t === 'say' || m.t === 'move') { if (!c.lobby || now - (c.sayT || 0) < 1000 || this.say.length > 40) return; const s = m.t === 'say' ? cleanChat(m.s) : '', k = Number.isInteger(m.e) && m.e >= 0 && m.e < 8 ? m.e : 0; if (m.t === 'say' && !s) return this.send(c, { t: 'no' }); c.sayT = now; this.say.push([c.zach ? 0 : c.ent, c.name, k, s]); return; }
    if (m.t === 'watch') { const id = Number.isInteger(m.id) ? m.id : 0; if (c.zach) { this.eyes(c.watch, 0); this.eyes(id, 1); } c.watch = id; if (id && !this.look.has(id)) this.look.set(id, await (await main(this.env).fetch('https://c/who', post({ id }))).json()); if (id) this.send(c, this.runMsg(id)); return; }
    if (m.t === 'in') { /* the next steps of this player's run */
      const r = this.runs.get(c.ent); if (!r || m.ev !== r.ev || this.done === r.ev) return; const at = (now - this.plan.sch[r.ev].a) / 1000 * TPS, again = () => this.send(c, { t: 'go', ev: r.ev, seed: r.seed, at: this.plan.sch[r.ev].a, now: Date.now(), log: r.log }); const n = okLog(m.l, 400);
      if (!n || m.k !== r.n || r.n + n > at + 20) { if (now - (c.fix || 0) > 700) { c.fix = now; r.idle(Math.floor(at - LATE)); again(); } return; } /* out of step, or ahead of the clock */
      if (r.n < at - LATE - 15) { r.idle(Math.floor(at - LATE)); for (const o of this.cl) if (o.watch === c.ent) this.send(o, this.runMsg(c.ent)); return again(); } /* time can't be stopped: what is more than five seconds old is gone */
      let J = this.jd.get(c.ent); if (!J) this.jd.set(c.ent, J = new Judge(r.ev)); for (let i = 0; i < m.l.length; i += 2) for (let k = 0; k < m.l[i + 1]; k++) { const v = m.l[i]; J.before(r.s, v); r.step(v); J.after(r.s, v); r.s.fx.length = 0; } const s = JSON.stringify({ t: 'in', id: c.ent, k: m.k, l: m.l }); for (const o of this.cl) if (o.watch === c.ent) this.send(o, s);
    }
  }
}
