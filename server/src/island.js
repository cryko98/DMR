/* Rolln Island — sign-in (email code or Solana wallet signature), profiles, and the one shared world.
   Secrets (never in the repo): ZACH_EMAIL, optional ZACH_WALLET, ZACH_KEY (his private link, 32+ characters), PEPPER.
   Email addresses are not stored: an account is keyed by a peppered hash of the address. */
import { SPOTS, SEATED, CHESTS, DRINKS, FISH, TRACKS, MAX_PLAYERS, CASTLE_STEPS, CASTLE_LIFE, HALF_X, Z0, Z1, BALL0, DOCK, height, cleanLook, randomLook, ZACH_LOOK } from '../../isle/shared.js';
import { cup } from './cup.js';

const ZNAME = 'DeadManRolln', SESSION_MS = 30 * 864e5;
const enc = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rndHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const mailId = (env, mail) => sha((env.PEPPER || 'rolln-island') + '|' + mail).then((h) => 'e:' + h);
const normMail = (s) => String(s || '').trim().toLowerCase();
const okMail = (s) => s.length < 120 && /^[^\s@"<>]+@[^\s@"<>]+\.[a-z]{2,}$/.test(s);
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function un58(s) { const out = [0]; for (const ch of s) { let c = B58.indexOf(ch); if (c < 0) return null; for (let i = 0; i < out.length; i++) { c += out[i] * 58; out[i] = c & 255; c >>= 8; } while (c) { out.push(c & 255); c >>= 8; } } for (const ch of s) { if (ch !== '1') break; out.push(0); } return new Uint8Array(out.reverse()); }
const okWallet = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && (un58(s) || []).length === 32;

const BAD = ['fuck', 'shit', 'nigg', 'fag', 'cunt', 'bitch', 'rape', 'hitler', 'nazi', 'kike', 'retard', 'whore', 'slut', 'pussy'];
const flat = (s) => s.toLowerCase().replace(/0/g, 'o').replace(/[1!|]/g, 'l').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/[^a-z]/g, '');
/* somebody who plays with a Neuralink gets more time for the bite and in the two-player games: Zach, and whoever plays as Billy */
const slow = (c) => c.zach || c.look?.who === 1;
/* nobody but Zach may look like Zach */
const fakeZach = (n) => { const f = flat(n).replace(/i/g, 'l'); return /deadman|rolln$|mcmanus|^zach/.test(f) || /deadmanro/.test(f); };
/* what may be said in a chat: no links, no slurs. '' = not allowed */
export function cleanChat(t) { const s = String(t || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120); return !s || /https?:|www\.|\.(com|io|xyz|fun|gg|me)\b/i.test(s) ? '' : s.replace(/[A-Za-z0-9@$!*]+/g, (w) => (BAD.some((b) => flat(w).includes(b)) ? '***' : w)); }
const cleanName = (s) => String(s || '').replace(/[^A-Za-z0-9_ .\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const NA = ['Sunny', 'Salty', 'Coral', 'Breezy', 'Lucky', 'Sandy', 'Golden', 'Mango', 'Tidal', 'Coco'], NB = ['Conch', 'Turtle', 'Pelican', 'Snapper', 'Sailor', 'Surfer', 'Parrot', 'Dolphin', 'Crab', 'Captain'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const guest = () => pick(NA) + pick(NB) + Math.floor(10 + Math.random() * 90);

export async function island(req, env, url, cors) {
  const world = () => env.ISLAND.get(env.ISLAND.idFromName('main')), acc = () => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('all'));
  const p = url.pathname.slice(7);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST, GET', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '86400' } });
  const wrap = async (r) => new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } });
  if (p === '/status') return wrap(await world().fetch('https://w/status'));
  if (!cors['Access-Control-Allow-Origin']) return new Response('forbidden', { status: 403 });
  if (p === '/cup' || p.startsWith('/cup/')) return cup(req, env, p, acc, wrap);
  if (p === '/ws') return req.headers.get('Upgrade') === 'websocket' ? world().fetch(req) : new Response('expected a websocket', { status: 426 });
  if (req.method === 'POST' && /^\/(email|key|nonce|wallet|link|me|out|profile|save|load)$/.test(p)) {
    const body = await req.text(); if (body.length > (p === '/save' ? 9000 : 3000)) return new Response('too big', { status: 413 });
    const r = await acc().fetch('https://a' + p, { method: 'POST', body, headers: { 'x-ip': req.headers.get('CF-Connecting-IP') || 'local', 'x-host': new URL(req.headers.get('Origin')).host } });
    if (p === '/profile' && r.ok) { const t = await r.text(); await world().fetch('https://w/profile', { method: 'POST', body: t }); return new Response(t, { headers: { 'Content-Type': 'application/json', ...cors } }); }
    return wrap(r);
  }
  return new Response('not found', { status: 404 });
}

export class Accounts {
  constructor(state, env) {
    this.env = env; this.db = state.storage.sql; this.ips = new Map();
    this.db.exec(`CREATE TABLE IF NOT EXISTS acc(id TEXT PRIMARY KEY, name TEXT, nkey TEXT UNIQUE, look TEXT, fresh INT, made INT, shells INT DEFAULT 0, fish INT DEFAULT 0, best REAL DEFAULT 0, bestf TEXT DEFAULT '');
      CREATE TABLE IF NOT EXISTS ses(h TEXT PRIMARY KEY, acc TEXT, exp INT);
      CREATE TABLE IF NOT EXISTS nonce(w TEXT PRIMARY KEY, msg TEXT, exp INT);
      CREATE TABLE IF NOT EXISTS lnk(h TEXT PRIMARY KEY, wallet TEXT);
      CREATE TABLE IF NOT EXISTS sav(acc TEXT PRIMARY KEY, data TEXT, at INT);`);
  }
  one(q, ...a) { return this.db.exec(q, ...a).toArray()[0]; }
  limit(ip, cost, max) { const now = Date.now(), r = this.ips.get(ip); if (this.ips.size > 5000) this.ips.clear(); if (!r || now > r.t) { this.ips.set(ip, { t: now + 600000, n: cost }); return true; } r.n += cost; return r.n <= max; }
  async isZach(id) { const e = this.env; return !!((e.ZACH_EMAIL && id === await mailId(e, normMail(e.ZACH_EMAIL))) || (e.ZACH_WALLET && id === 'w:' + e.ZACH_WALLET)); }
  async view(id) {
    const a = this.one('SELECT * FROM acc WHERE id=?', id); if (!a) return null; const zach = await this.isZach(id);
    return { id, name: zach ? ZNAME : a.name, zach, look: cleanLook(JSON.parse(a.look)), fresh: !!a.fresh, shells: a.shells, fish: a.fish, best: a.best, bestf: a.bestf };
  }
  async login(id) {
    if (!this.one('SELECT id FROM acc WHERE id=?', id)) {
      const zach = await this.isZach(id); let n = zach ? ZNAME : guest(); while (this.one('SELECT id FROM acc WHERE nkey=?', n.toLowerCase())) n = guest();
      this.db.exec('INSERT INTO acc(id,name,nkey,look,fresh,made) VALUES(?,?,?,?,1,?)', id, n, n.toLowerCase(), JSON.stringify(zach ? ZACH_LOOK : randomLook()), Date.now());
    }
    const token = rndHex(32); this.db.exec('DELETE FROM ses WHERE exp<?', Date.now()); if (Date.now() - (this.swept || 0) > 36e5) { this.swept = Date.now(); this.db.exec('DELETE FROM lnk WHERE h NOT IN (SELECT h FROM ses)'); } this.db.exec('INSERT INTO ses(h,acc,exp) VALUES(?,?,?)', await sha(token), id, Date.now() + SESSION_MS);
    return Response.json({ ok: 1, token, me: await this.view(id) });
  }
  async who(token) { const s = typeof token === 'string' && token.length === 64 ? this.one('SELECT acc FROM ses WHERE h=? AND exp>?', await sha(token), Date.now()) : null; return s ? this.view(s.acc) : null; }
  /* the wallet connected to this sign-in. It belongs to the browser that signed for it, not to the account: an email address alone opens an account, so it must never bring somebody's wallet along */
  async walletOf(token, me) { const s = this.one('SELECT wallet FROM lnk WHERE h=?', await sha(token)); return s?.wallet || (me.id.startsWith('w:') ? me.id.slice(2) : ''); }
  /* the wallet that signed the message we handed out, or an error */
  async proof(b) {
    if (!okWallet(String(b.wallet)) || !/^[0-9a-f]{128}$/.test(String(b.sig))) return { err: 'bad_wallet' }; const n = this.one('SELECT * FROM nonce WHERE w=?', b.wallet); if (!n || n.exp < Date.now()) return { err: 'expired' };
    this.db.exec('DELETE FROM nonce WHERE w=?', b.wallet); let good = false;
    try { const k = await crypto.subtle.importKey('raw', un58(b.wallet), { name: 'Ed25519' }, false, ['verify']); good = await crypto.subtle.verify('Ed25519', k, Uint8Array.from(b.sig.match(/../g), (h) => parseInt(h, 16)), enc.encode(n.msg)); } catch (e) { good = false; } return good ? { wallet: b.wallet } : { err: 'bad_sig' };
  }
  async fetch(req) {
    const path = new URL(req.url).pathname, ip = req.headers.get('x-ip') || '', env = this.env, now = Date.now(); let b; try { b = await req.json(); } catch (e) { b = {}; } if (!b || typeof b !== 'object') b = {};
    const err = (e, s = 400) => Response.json({ err: e }, { status: s });
    if (path === '/email') {
      const mail = normMail(b.email); if (!okMail(mail)) return err('bad_email');
      if (!this.limit(ip, 1, 60)) return err('slow', 429); const id = await mailId(env, mail);
      return this.login(id); /* no code to type: the address alone opens the account */
    }
    if (path === '/key') { /* his private link, /island#key=…: signs him in with nothing to type */
      if (!this.limit(ip, 5, 60)) return err('slow', 429); const k = String(env.ZACH_KEY || ''); if (k.length < 32 || !env.ZACH_EMAIL || await sha(String(b.key || '')) !== await sha(k)) return err('bad_link', 401);
      return this.login(await mailId(env, normMail(env.ZACH_EMAIL)));
    }
    if (path === '/nonce') {
      if (!okWallet(String(b.wallet))) return err('bad_wallet'); if (!this.limit(ip, 1, 60)) return err('slow', 429);
      const msg = `${req.headers.get('x-host')} — sign in to Rolln Island\n\nWallet: ${b.wallet}\nCode: ${rndHex(12)}\n\nThis only proves the wallet is yours. It is not a transaction and it costs nothing.`;
      this.db.exec('DELETE FROM nonce WHERE exp<?', now); this.db.exec('INSERT OR REPLACE INTO nonce VALUES(?,?,?)', b.wallet, msg, now + 300000); return Response.json({ msg });
    }
    if (path === '/wallet') { const r = await this.proof(b); return r.err ? err(r.err, r.err === 'bad_sig' ? 401 : 400) : this.login('w:' + r.wallet); }
    if (path === '/stat') { /* only the world object calls this one */
      this.db.exec('UPDATE acc SET shells=shells+?, fish=fish+? WHERE id=?', b.shells | 0, b.fish | 0, b.id); if (b.best > 0) this.db.exec('UPDATE acc SET best=?, bestf=? WHERE id=? AND best<?', b.best, b.bestf, b.id, b.best); return Response.json({ ok: 1 });
    }
    if (path === '/top') { const rows = this.db.exec('SELECT id,name,best,bestf FROM acc WHERE best>0 ORDER BY best DESC LIMIT 5').toArray(), out = []; for (const r of rows) out.push({ name: await this.isZach(r.id) ? ZNAME : r.name, best: r.best, f: r.bestf }); return Response.json(out); }
    const me = await this.who(b.token); if (!me) return err('signed_out', 401);
    if (path === '/me') return Response.json({ me });
    if (path === '/cup') { /* the tournament asks: who is this, and which wallet have they proven to be theirs? */ if (b.wallet) { const r = await this.proof(b); return r.err ? err(r.err) : Response.json({ me, wallet: r.wallet }); } return Response.json({ me, wallet: await this.walletOf(b.token, me) }); }
    if (path === '/link') { /* connect any wallet to this sign-in, at any time; off = forget it; neither = just ask */
      if (b.off) this.db.exec('DELETE FROM lnk WHERE h=?', await sha(b.token)); else if (b.wallet) { if (me.zach) return err('zach'); const r = await this.proof(b); if (r.err) return err(r.err); this.db.exec('INSERT OR REPLACE INTO lnk(h,wallet) VALUES(?,?)', await sha(b.token), r.wallet); }
      const w = await this.walletOf(b.token, me); return Response.json({ wallet: w && w.slice(0, 4) + '…' + w.slice(-4), own: me.id === 'w:' + w });
    }
    /* Rolln Texas: one save per profile, the newest one wins */
    if (path === '/load') { const r = this.one('SELECT data FROM sav WHERE acc=?', me.id); return Response.json({ data: r ? r.data : null }); }
    if (path === '/save') {
      if (!this.limit(ip + '#save', 1, 600)) return err('slow', 429); const d = String(b.data || ''); if (d.length > 6000) return err('too_big'); let o; try { o = JSON.parse(d); } catch (e) { return err('bad_save'); } if (!o || o.v !== 1 || !Number.isFinite(o.at)) return err('bad_save');
      const at = Math.min(o.at, now + 60000), old = this.one('SELECT at FROM sav WHERE acc=?', me.id); if (old && old.at > at) return Response.json({ ok: 1, old: 1 }); this.db.exec('INSERT OR REPLACE INTO sav(acc,data,at) VALUES(?,?,?)', me.id, d, at); return Response.json({ ok: 1 });
    }
    if (path === '/out') { this.db.exec('DELETE FROM ses WHERE h=?', await sha(b.token)); return Response.json({ ok: 1 }); }
    if (path === '/profile') {
      let name = me.name; if (!me.zach) {
        name = cleanName(b.name); const f = flat(name); if (name.length < 2) return err('name_short'); if (BAD.some((w) => f.includes(w))) return err('name_bad'); if (fakeZach(name)) return err('name_zach');
        const o = this.one('SELECT id FROM acc WHERE nkey=?', name.toLowerCase()); if (o && o.id !== me.id) return err('name_taken');
      }
      this.db.exec('UPDATE acc SET name=?, nkey=?, look=?, fresh=0 WHERE id=?', name, name.toLowerCase(), JSON.stringify(cleanLook(b.look, me.look)), me.id); return Response.json({ me: await this.view(me.id) });
    }
    return err('nope', 404);
  }
}

const r2 = (v) => Math.round(v * 100) / 100, num = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v : null);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const GAMES = new Set(['rps', 'ttt']), DUO = new Set(['rps', 'ttt', 'five', 'dance', 'cheers', 'hug']);
export class Island {
  constructor(state, env) {
    this.env = env; this.cl = new Map(); this.next = 1; this.timer = 0; this.castles = new Map(); this.track = 0; this.trackAt = Date.now(); this.works = 0; this.ball = { ...BALL0, vx: 0, vz: 0, at: 0 }; this.chest = null; this.chestAt = 0; this.top = []; this.prize = new Map(); this.dirty = new Set();
  }
  acc(path, o) { return this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('all')).fetch('https://a' + path, { method: 'POST', body: JSON.stringify(o) }).then((r) => r.json()).catch(() => null); }
  live() { return [...this.cl.values()].filter((c) => c.ready); }
  send(c, o) { try { c.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { /* closing */ } }
  all(o, except) { const s = JSON.stringify(o); for (const c of this.cl.values()) if (c.ready && c !== except) this.send(c, s); }
  pub(c) { return { id: c.id, name: c.name, zach: c.zach, look: c.look, x: r2(c.x), z: r2(c.z), f: r2(c.f), spot: c.spot, boat: c.boat, drink: c.drink, dt: c.drink >= 0 ? Math.max(0, c.drinkEnd - Date.now()) : 0, dance: c.dance }; }
  castleList() { return [...this.castles].map(([i, k]) => [i, k.n, k.by]); }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === '/status') { const l = this.live(); return Response.json({ n: l.length, max: MAX_PLAYERS, zach: l.some((c) => c.zach) }); }
    if (path === '/profile') { const { me } = await req.json(); for (const c of this.live()) if (c.acc === me.id) { c.name = me.name; c.look = me.look; this.all({ t: 'look', id: c.id, name: c.name, look: c.look }); } return Response.json({ ok: 1 }); }
    const pair = new WebSocketPair(), ws = pair[1]; ws.accept();
    const c = { ws, id: this.next++, ready: false, n: 0, sec: 0, x: 0, z: 0, f: 0, mv: 0, spot: -1, boat: false, drink: -1, drinkEnd: 0, dance: 0, seen: Date.now(), fish: null, chatT: 0, last: {} }; this.cl.set(c.id, c);
    ws.addEventListener('message', (e) => { this.onMessage(c, e.data).catch(() => {}); }); const bye = () => this.gone(c); ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    if (!this.timer) this.timer = setInterval(() => this.tick(), 100);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  drop(c, why) { this.send(c, { t: 'bye', why }); try { c.ws.close(4000, why); } catch (e) { /* gone */ } this.gone(c); }
  gone(c) {
    if (!this.cl.delete(c.id)) return; this.unpair(c, 'left'); if (c.ready) this.all({ t: 'left', id: c.id });
    if (!this.cl.size && this.timer) { clearInterval(this.timer); this.timer = 0; }
  }
  tick() {
    const now = Date.now(); if (this.dirty.size) { const d = []; for (const c of this.dirty) if (c.ready) d.push([c.id, r2(c.x), r2(c.z), r2(c.f), c.mv]); this.dirty.clear(); if (d.length) this.all({ t: 'p', d }); }
    for (const c of this.cl.values()) {
      if (now - c.seen > (c.ready ? 40000 : 10000)) { this.drop(c, 'idle'); continue; }
      const g = c.pair; if (g && g.a === c) { if (dist(g.a, g.b) > 7) this.unpair(c, 'far'); else if (now > g.end) { if (g.k === 'rps' && (g.va || g.vb)) this.rps(g); else this.unpair(c, 'time'); } }
      if (c.drink >= 0 && now > c.drinkEnd) { c.drink = -1; this.all({ t: 'drink', id: c.id, d: -1 }); }
      if (c.fish && !c.fish.bit && now > c.fish.at) { c.fish.bit = now; this.send(c, { t: 'bite', ms: slow(c) ? 10000 : 3500 }); this.all({ t: 'splash', id: c.id }); }
      if (c.fish && c.fish.bit && now > c.fish.bit + (slow(c) ? 11000 : 4200)) { c.fish = null; this.send(c, { t: 'lost' }); this.all({ t: 'line', id: c.id, v: 0 }); }
    }
    if (now - (this.slow || 0) < 1000) return; this.slow = now;
    for (const [i, k] of this.castles) if (now > k.end) { this.castles.delete(i); this.all({ t: 'castle', i, n: 0, by: [] }); }
    if (!this.chest && this.live().length && now > this.chestAt) { const p = pick(CHESTS); this.chest = { x: p[0], z: p[1] }; this.all({ t: 'chest', c: this.chest }); }
    if (now - this.trackAt > 210000) { this.track = (this.track + 1) % TRACKS.length; this.trackAt = now; this.all({ t: 'track', i: this.track, by: '' }); }
  }
  shells(c, n, extra = {}) { c.shells += n; this.send(c, { t: 'shells', n: c.shells, add: n }); this.acc('/stat', { id: c.acc, shells: n, ...extra }); }
  cool(c, k, ms) { const now = Date.now(); if (now - (c.last[k] || 0) < ms) return false; c.last[k] = now; return true; }
  /* ---- two players together: k = rps | ttt | five | dance | cheers | hug ---- */
  unpair(c, why) { const g = c.pair; if (!g) return; for (const p of [g.a, g.b]) p.pair = null; this.all({ t: 'end', a: g.a.id, b: g.b.id, why }); }
  begin(k, a, b) {
    if (!GAMES.has(k)) { this.all({ t: 'duo', k, a: a.id, b: b.id }); if (k === 'dance') a.dance = b.dance = 1; return; }
    const g = { k, a, b, sa: 0, sb: 0, va: 0, vb: 0, end: Date.now() + (k === 'ttt' ? (slow(a) || slow(b) ? 90000 : 45000) : slow(a) || slow(b) ? 25000 : 15000), board: Array(9).fill(0), turn: 1 }; a.pair = b.pair = g; this.all({ t: 'game', k, a: a.id, b: b.id });
  }
  rps(g) { /* both have picked (or time ran out): 1 rock, 2 paper, 3 scissors */
    const any = () => 1 + Math.floor(Math.random() * 3); g.va ||= any(); g.vb ||= any(); const w = g.va === g.vb ? 0 : (g.va - g.vb + 3) % 3 === 1 ? 1 : 2; if (w === 1) g.sa++; if (w === 2) g.sb++;
    const done = g.sa === 2 || g.sb === 2; this.all({ t: 'rps', a: g.a.id, b: g.b.id, va: g.va, vb: g.vb, w, sa: g.sa, sb: g.sb, done }); g.va = g.vb = 0; g.end = Date.now() + (slow(g.a) || slow(g.b) ? 25000 : 15000) + 2500; if (done) this.won(g, g.sa === 2 ? g.a : g.b);
  }
  won(g, c) { g.a.pair = g.b.pair = null; if (c) { const k = g.a.acc + g.b.acc, now = Date.now(); if (now - (this.prize.get(k) || 0) > 60000) { this.prize.set(k, now); this.shells(c, 5); } } }
  ttt(g, i) { const v = g.turn; g.board[i] = v; g.turn = 3 - v; g.end = Date.now() + (slow(g.a) || slow(g.b) ? 90000 : 45000); const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]].find((l) => l.every((q) => g.board[q] === v)), done = L ? v : g.board.every(Boolean) ? 3 : 0; this.all({ t: 'ttt', a: g.a.id, b: g.b.id, board: g.board, turn: g.turn, done, line: L || null }); if (done) this.won(g, done === 1 ? g.a : done === 2 ? g.b : null); }
  leaveSpot(c) { if (c.fish) { c.fish = null; this.all({ t: 'line', id: c.id, v: 0 }); } if (c.spot >= 0) { c.spot = -1; this.all({ t: 'spot', id: c.id, s: -1 }); } }
  async onMessage(c, data) {
    if (typeof data !== 'string' || data.length > 1000) return; const now = Date.now(), sec = Math.floor(now / 1000); if (sec !== c.sec) { c.sec = sec; c.n = 0; } if (++c.n > 40) return this.drop(c, 'fast');
    let m; try { m = JSON.parse(data); } catch (e) { return; } if (!m || typeof m !== 'object') return; c.seen = now;
    if (m.t === 'hello') {
      if (c.ready || c.asked) return; c.asked = true; const r = await this.acc('/me', { token: m.token }); if (!r || !r.me) return this.drop(c, 'signed_out'); const me = r.me;
      for (const o of this.live()) if (o.acc === me.id) this.drop(o, 'elsewhere');
      if (this.live().length >= MAX_PLAYERS && !me.zach) return this.drop(c, 'full'); if (!this.cl.has(c.id)) return;
      const a = Math.random() * 6.28, q = 3 + Math.random() * 3; Object.assign(c, { acc: me.id, name: me.name, zach: me.zach, look: me.look, shells: me.shells, x: Math.sin(a) * q, z: 6 + Math.cos(a) * q, f: 0, ready: true, moved: now });
      if (Array.isArray(m.at)) { /* back after a lost line or an update: same place as before */ const x = num(m.at[0], -HALF_X, HALF_X), z = num(m.at[1], Z0, Z1), f = num(m.at[2], -10, 10); if (x !== null && z !== null && f !== null) Object.assign(c, { x, z, f }); }
      if (!this.topAt || now - this.topAt > 60000) { this.topAt = now; this.top = await this.acc('/top', {}) || []; }
      this.send(c, { t: 'hi', id: c.id, now, me: this.pub(c), shells: c.shells, players: this.live().filter((o) => o !== c).map((o) => this.pub(o)), castles: this.castleList(), track: this.track, ball: { ...this.ball, ago: now - this.ball.at }, chest: this.chest, top: this.top });
      this.all({ t: 'join', p: this.pub(c) }, c); return;
    }
    if (!c.ready) return;
    switch (m.t) {
      case 'm': {
        const x = num(m.x, -HALF_X, HALF_X), z = num(m.z, Z0, Z1), f = num(m.f, -10, 10); if (x === null || z === null || f === null) return;
        const dt = Math.min(1.5, (now - c.moved) / 1000), far = Math.hypot(x - c.x, z - c.z); if (far > 1.6 + dt * (c.boat ? 17 : 11)) { this.send(c, { t: 'fix', x: r2(c.x), z: r2(c.z) }); return; }
        c.moved = now; if (far > 0.35) { if (c.spot >= 0) this.leaveSpot(c); if (c.dance) c.dance = 0; } c.x = x; c.z = z; c.f = f; c.mv = m.v ? 1 : 0; this.dirty.add(c); return;
      }
      case 'ping': this.send(c, { t: 'pong' }); return;
      case 'chat': { if (!this.cool(c, 'chat', 900)) return; const s = cleanChat(m.s); if (!s) return this.send(c, { t: 'no', why: 'link' }); this.all({ t: 'chat', id: c.id, s }); return; }
      case 'emo': { const e = num(m.e, 0, 7); if (e === null || !this.cool(c, 'emo', 500)) return; c.dance = e === 1 ? 1 : 0; this.all({ t: 'emo', id: c.id, e: Math.floor(e) }); return; }
      case 'ask': { const o = this.cl.get(m.to); if (!o || !o.ready || o === c || !DUO.has(m.k) || dist(o, c) > 6 || c.boat || o.boat || !this.cool(c, 'ask', 1200)) return; if (c.pair || o.pair) return this.send(c, { t: 'no', why: 'busy' }); c.ask = { to: o.id, k: m.k, at: now }; this.send(o, { t: 'asked', id: c.id, k: m.k, s: o.zach ? 45 : 20 }); this.send(c, { t: 'asking', id: o.id, k: m.k }); return; }
      case 'ans': { const o = this.cl.get(m.id); if (!o || !o.ready || !o.ask || o.ask.to !== c.id || now - o.ask.at > (slow(c) ? 47000 : 22000)) return; const k = o.ask.k; o.ask = null; if (!m.ok) return this.send(o, { t: 'no', why: 'declined' }); if (c.pair || o.pair || dist(o, c) > 7) return this.send(c, { t: 'no', why: 'busy' }); this.begin(k, o, c); return; }
      case 'pick': { const g = c.pair; if (!g || g.k !== 'rps') return; const v = num(m.v, 1, 3); if (v === null) return; const k = g.a === c ? 'va' : 'vb'; if (g[k]) return; g[k] = Math.floor(v); this.all({ t: 'ready', id: c.id }); if (g.va && g.vb) this.rps(g); return; }
      case 'mark': { const g = c.pair; if (!g || g.k !== 'ttt' || (g.turn === 1 ? g.a : g.b) !== c) return; const i = num(m.i, 0, 8); if (i === null || g.board[Math.floor(i)]) return; this.ttt(g, Math.floor(i)); return; }
      case 'quit': this.unpair(c, 'quit'); return;
      case 'sit': { const s = SPOTS[m.s]; if (!s || !SEATED.has(s.kind) || c.boat || dist(s, c) > 3.5) return; if (this.live().some((o) => o !== c && o.spot === s.id)) return this.send(c, { t: 'no', why: 'taken' }); if (c.spot >= 0) this.leaveSpot(c); c.spot = s.id; c.x = s.x; c.z = s.z; c.f = s.f; c.mv = 0; c.moved = now; this.all({ t: 'spot', id: c.id, s: s.id }); return; }
      case 'stand': this.leaveSpot(c); return;
      case 'cast': { const s = SPOTS[c.spot]; if (!s || s.kind !== 'fish' || c.fish || !this.cool(c, 'cast', 800)) return; c.fish = { at: now + 2200 + Math.random() * 5000, bit: 0 }; this.all({ t: 'line', id: c.id, v: 1 }); return; }
      case 'reel': {
        if (!c.fish) return; const bit = c.fish.bit; c.fish = null; this.all({ t: 'line', id: c.id, v: 0 }); if (!bit) return this.send(c, { t: 'lost', early: 1 });
        let r = Math.random() * FISH.reduce((a, f) => a + f.w, 0), i = 0; while (i < FISH.length - 1 && (r -= FISH[i].w) > 0) i++; const f = FISH[i], kg = r2(f.kg[0] + (f.kg[1] - f.kg[0]) * Math.pow(Math.random(), 1.8));
        this.all({ t: 'catch', id: c.id, f: i, kg }); this.shells(c, f.s, { fish: 1, best: kg, bestf: f.name });
        if (kg > (this.top.length < 5 ? 0 : this.top[this.top.length - 1].best) && f.id !== 'boot') { const o = this.top.find((t) => t.name === c.name); if (!o || o.best < kg) { this.top = [...this.top.filter((t) => t !== o), { name: c.name, best: kg, f: f.name }].sort((a, b) => b.best - a.best).slice(0, 5); this.all({ t: 'top', top: this.top }); } } return;
      }
      case 'castle': {
        const s = SPOTS[m.s]; if (!s || s.kind !== 'sand' || dist(s, c) > 3.5 || !this.cool(c, 'castle', 650)) return; const k = this.castles.get(s.id) || { n: 0, by: [] }; if (k.n >= CASTLE_STEPS) return;
        k.n++; k.end = now + CASTLE_LIFE; if (!k.by.includes(c.name) && k.by.length < 3) k.by.push(c.name); this.castles.set(s.id, k); this.all({ t: 'castle', i: s.id, n: k.n, by: k.by, id: c.id }); this.shells(c, k.n === CASTLE_STEPS ? 6 : 1); return;
      }
      case 'drink': { const d = num(m.d, 0, DRINKS.length - 1); if (d === null || !SPOTS.some((s) => s.kind === 'bar' && dist(s, c) < 4) || !this.cool(c, 'drink', 1500)) return; c.drink = Math.floor(d); c.drinkEnd = now + 60000; this.all({ t: 'drink', id: c.id, d: c.drink, ms: 60000 }); return; }
      case 'track': { if (!SPOTS.some((s) => s.kind === 'dj' && dist(s, c) < 4) || now - this.trackAt < 4000) return; this.track = (this.track + 1) % TRACKS.length; this.trackAt = now; this.all({ t: 'track', i: this.track, by: c.name }); return; }
      case 'works': { if (!SPOTS.some((s) => s.kind === 'works' && dist(s, c) < 4)) return; if (now - this.works < 20000) return this.send(c, { t: 'no', why: 'works' }); this.works = now; this.all({ t: 'works', seed: Math.floor(Math.random() * 1e9), by: c.name }); return; }
      case 'feed': { if (!SPOTS.some((s) => s.kind === 'pigs' && dist(s, c) < 4) || !this.cool(c, 'feed', 6000)) return; this.all({ t: 'feed', id: c.id }); this.shells(c, 1); return; }
      case 'boat': {
        if (m.v) { const s = SPOTS[m.s]; if (!s || s.kind !== 'boat' || dist(s, c) > 4 || c.boat) return; this.leaveSpot(c); c.boat = true; c.x = s.x; c.z = 1.8; } else { if (!c.boat) return; c.boat = false; c.x = DOCK.x + 1 + Math.random() * 3; c.z = DOCK.z; }
        c.f = m.v ? 0 : -1.57; c.mv = 0; c.moved = now; this.all({ t: 'boat', id: c.id, v: c.boat, x: r2(c.x), z: r2(c.z), f: c.f }); return;
      }
      case 'dig': { if (!this.chest || dist(this.chest, c) > 3.2) return; const at = this.chest, n = 15 + Math.floor(Math.random() * 20); this.chest = null; this.chestAt = now + 60000 + Math.random() * 60000; this.all({ t: 'dug', id: c.id, n, x: at.x, z: at.z }); this.shells(c, n); return; }
      case 'ball': { const x = num(m.x, -HALF_X, HALF_X), z = num(m.z, Z0, Z1), vx = num(m.vx, -14, 14), vz = num(m.vz, -14, 14); if (x === null || z === null || vx === null || vz === null || Math.hypot(x - c.x, z - c.z) > 3.5 || height(x, z) < -0.2 || !this.cool(c, 'ball', 180)) return; this.ball = { x, z, vx, vz, at: now }; this.all({ t: 'ball', x, z, vx, vz, id: c.id }); return; }
    }
  }
}
