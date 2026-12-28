/* MIND VS HANDS: one match, seen from this computer. LocalGame = practice against bots, OnlineGame = the room on the server.
   Both speak the same language to main.js:
     g.me, g.foe      me and the enemy that matters most right now (a team match has up to five: g.foes)
                      entities {id,name,kind,body,arms,trk,tape,alive,hp,score,flip,roll,trick,trickK,scoped}
     g.clock()        seconds, the time base of the weapon state          g.tick(dt)   once per frame, calls main's onEvent(e)
     g.phase          'count' | 'live' | 'pause' | 'over'                 g.left, g.goal, g.mode, g.drones
     g.fired(rec)     my bullet has left the barrel (rec = {s,snap,h,p,scopeK,...})
     g.hit(rec, h)    a bullet this computer decides about has reached somebody        g.out()   I fell into the sea */
import * as P from './phys.js';
import * as Q from './rules.js';
import { Tricks, judge } from './tricks.js';
import { Bot } from './bots.js';

export const entity = (id, name, kind, team = 0, chair = 'zach', bot = false) => ({ id, team, name, kind, chair /* 'zach' | 'billy': which wheelchair a Mind sits in */, bot, body: P.newBody(kind), arms: Q.newArms(), trk: new Tricks(), tape: new Q.Tape(6), alive: false, hp: 100, score: 0, tagouts: 0, flip: 0, roll: 0, trick: '', trickK: 0, scoped: false, behind: false, sprint: false, lastH: 0, stepD: 0, fireT: 9 });

export class LocalGame {
  constructor({ mode, level, name, kind, chair }, onEvent) {
    this.online = false; this.say = onEvent; this.mode = level === 'range' ? 'practice' : mode; this.level = level; this.t = 0; const foeKind = kind === 'link' ? 'hands' : 'link', seats = [{ id: 'me', name, kind }]; if (level !== 'range') seats.push({ id: 'bot', name: `${level[0].toUpperCase()}${level.slice(1)} bot`, kind: foeKind, tough: false });
    this.m = Q.newMatch(this.mode, seats, (Math.random() * 1e9) | 0); this.me = entity('me', name, kind, 0, chair); this.foe = seats[1] ? entity('bot', seats[1].name, foeKind, 1) : null; this.rand = P.rng((Math.random() * 1e9) | 0);
    this.all = this.foe ? [this.me, this.foe] : [this.me]; for (const e of this.all) e.arms = Q.playerOf(this.m, e.id).arms; if (this.foe) { this.bot = new Bot(level, (Math.random() * 1e6) | 0); this.bot.tricky = this.mode !== 'duel'; } this.sync();
  }
  clock() { return this.t; }
  get teams() { return false; } get foes() { return this.foe ? [this.foe] : []; }
  get phase() { return this.m.phase === 'sudden' ? 'live' : this.m.phase; } get left() { return this.m.phase === 'sudden' ? this.m.sudden : this.m.left; } get goal() { return this.m.goal; } get drones() { return this.m.drones; } get sudden() { return this.m.phase === 'sudden'; }
  canPlay(e = this.me) { return Q.canPlay(this.m, Q.playerOf(this.m, e.id)); }
  sync() { for (const e of this.all) { const p = Q.playerOf(this.m, e.id); e.alive = p.alive; e.hp = p.hp; e.score = p.score; e.tagouts = p.tagouts; e.stat = p; e.arms = p.arms; e.respawn = p.respawn; } }
  tick(dt) {
    this.t += dt; Q.tickMatch(this.m, dt, (id) => (id === 'me' ? this.me : this.foe)?.body.p); this.flush(); if (this.foe && this.phase === 'live') this.runBot(dt); this.sync();
  }
  flush() { for (const e of Q.takeEvents(this.m)) { this.sync(); if (e.e === 'spawn' && e.id === 'bot') { P.placeBody(this.foe.body, e.p, e.h); this.bot.reset(e.h); this.foe.trk.reset(); this.foe.tape.clear(); this.foe.lastH = e.h; this.foe.flip = this.foe.roll = 0; } if ((e.e === 'hurt' || e.e === 'tagout') && e.id === 'bot' && this.foe) this.bot.hurt(this.me.body.p, this.foe.body); this.say(e); } }
  runBot(dt) {
    const f = this.foe, b = f.body, a = f.arms; if (!f.alive) return; const w = this.bot.think({ body: b, arms: a, t: this.t, drones: this.m.drones }, { body: this.me.body, alive: this.me.alive }, dt);
    if (w.swap) Q.swapArms(a, w.swap, this.t); if (w.reload && Q.reloadArms(a, this.t)) this.say({ e: 'fx', id: 'bot', k: 'reload' }); Q.tickArms(a, this.t, dt, w.scope); b.h = w.h; b.pitch = w.pitch; b.scoped = f.scoped = a.scopeK > .5; P.step(b, w.inp, dt);
    f.flip = w.dflip ? f.flip + w.dflip : b.ground ? 0 : f.flip; f.roll = w.droll ? f.roll + w.droll : b.ground ? 0 : f.roll; f.behind = w.behind; f.trick = w.trick || ''; f.sprint = w.inp.sprint; f.trk.feed(b, { dh: P.wrap(w.h - f.lastH), dt, scoped: f.scoped, weaponSwap: !!w.swap, dflip: w.dflip, droll: w.droll, behind: w.behind, enemy: this.me.body.p }); f.lastH = w.h;
    if (b.out) { Q.fall(this.m, 'bot'); this.flush(); return; }
    if (w.fire && this.canPlay(f) && Q.fireArms(a, this.t)) { Q.noteShot(this.m, 'bot'); const o = P.eyeOf(b, [0, 0, 0]), d = P.aimDir(w.h, w.pitch, P.spreadOf(a.gun, b, a.scopeK), this.rand); this.say({ e: 'shot', id: 'bot', gun: a.gun, o, d, snap: f.trk.snap(b), own: true }); }
  }
  fired(r) { Q.noteShot(this.m, 'me'); if (this.foe) this.bot.hear(this.me.body.p, this.foe.body, 90); }
  hit(r, h) { const x = Q.applyHit(this.m, r.who.id, h, r.s.gun, () => judge({ snap: r.snap, hit: h, gun: r.s.gun, left: this.m.left === Infinity ? undefined : this.m.left, nth: r.s.tags })); this.shotOf = r; this.flush(); this.sync(); return x; }
  out() { Q.fall(this.m, 'me'); this.flush(); this.sync(); }
  reload() { return Q.reloadArms(this.me.arms, this.t); } swap(id) { return Q.swapArms(this.me.arms, id, this.t); } send() {} fx() {} leave() {}
}

export class OnlineGame {
  constructor(net, onEvent) {
    this.online = true; this.net = net; this.say = onEvent; this.off = []; const S = net.self; this.watch = net.spectator; this.me = entity(this.watch ? -5 : net.id, S?.name || '', S?.kind || 'hands', S?.team || 0, S?.chair); const list = net.players; this.foe = null; this.all = [this.me]; this.over = null; this.lastCount = 9; this.drones = [];
    if (this.watch) { this.all = list.map((p) => this.make(p)); this.seen = this.all[0] || null; } else for (const p of list) if (p.id !== net.id) this.all.push(this.make(p)); this.pick();
    const on = (n, f) => this.off.push(net.on(n, f)); on('room', () => this.people());
    on('start', (m) => { this.setDrones(); this.say({ e: 'go' }); }); on('count', () => { this.over = null; this.lastCount = 9; this.setDrones(); }); on('resume', () => { this.lastCount = 9; this.say({ e: 'resume' }); }); on('pause', (m) => this.say({ e: 'pause', ms: m.ms }));
    on('spawn', (m) => { const e = this.by(m.id); if (!e) return; e.alive = true; e.hp = m.hp; e.arms = Q.newArms(); P.placeBody(e.body, m.p, m.h); e.lastH = m.h; e.trk.reset(); e.tape.clear(); e.shieldT = m.shield; this.say({ e: 'spawn', id: this.me.id === m.id ? 'me' : m.id, p: m.p, h: m.h }); });
    on('corr', (m) => { P.placeBody(this.me.body, m.p, m.h); this.say({ e: 'corr' }); }); on('hp', (m) => { const e = this.by(m.id); if (e) e.hp = m.hp; }); on('sudden', () => this.say({ e: 'sudden' }));
    on('shot', (m) => this.say({ e: 'shot', id: m.id, gun: m.gun, o: m.o, d: m.d, own: false })); on('fx', (m) => this.say({ e: 'fx', id: m.id, k: m.k, a: m.a })); on('deny', (m) => { if (m.ammo) Object.assign(this.me.arms.ammo, m.ammo); this.say({ e: 'deny', why: m.why }); });
    on('fall', (m) => { const e = this.by(m.id); if (e) { e.alive = false; e.back = m.back; } this.say({ e: 'fall', id: this.k(m.id), by: this.k(m.by) }); });
    on('tag', (m) => { if (typeof m.id === 'string') { const d = this.drones.find((x) => x.id === m.id); if (d) { d.alive = false; d.back = m.back; } this.say({ e: 'drone', by: this.k(m.by), id: m.id, p: m.p, score: m.score, tags: m.tags }); return; } const e = this.by(m.id); if (e) { e.hp = m.hp; if (m.out) { e.alive = false; e.back = m.back; } } this.say({ ...m, e: m.out ? 'tagout' : 'hurt', by: this.k(m.by), id: this.k(m.id) }); });
    on('end', (m) => { this.over = m; this.say({ e: 'over', winner: this.k(m.winner), team: m.team, draw: m.draw, why: m.why, final: m.final }); }); this.setDrones(); this.sync();
  }
  /* somebody who may already be on the deck */
  make(p) { const e = entity(p.id, p.name, p.kind, p.team || 0, p.chair, !!p.bot); e.alive = p.alive !== false && p.on !== false && this.net.phase !== 'count'; e.hp = p.hp ?? 100; return e; }
  get teams() { return this.net.size > 1; } get myTeam() { return this.watch ? 0 : this.me.team; } get foes() { return this.all.filter((e) => e.team !== this.myTeam); } get mates() { return this.all.filter((e) => e !== this.me && e.team === this.myTeam); } total(t) { return this.net.ts[t] || 0; }
  /* the enemy the rest of the game looks at: the nearest one on the deck */
  pick() { const F = this.foes, a = this.watch ? null : this.me.body.p; let b = null, bd = 1e9; for (const e of F) { const d = (e.alive ? 0 : 1e4) + (a ? Math.hypot(e.body.p[0] - a[0], e.body.p[1] - a[1], e.body.p[2] - a[2]) : 0); if (d < bd) { bd = d; b = e; } } this.foe = b; }
  /* a team match goes on while people come, lose the connection and leave */
  people() {
    if (!this.teams || this.over || !['live', 'count'].includes(this.net.phase)) return; const L = this.net.players, bye = (e) => { this.all.splice(this.all.indexOf(e), 1); this.say({ e: 'left', id: e.id, who: e }); };
    /* the same seat, but somebody else: a person took over from a bot, or a bot from a person */ for (const p of L) { const e = this.by(p.id); if (e && (e !== this.me || this.watch) && (e.bot !== !!p.bot || e.kind !== p.kind || e.chair !== (p.chair || 'zach'))) bye(e); }
    for (const p of L) { if (p.id === this.net.id && !this.watch) { this.me.team = p.team; continue; } const e = this.by(p.id); if (!e) { const n = this.make(p); this.all.push(n); this.say({ e: 'join', id: n.id }); } else if (p.on === false && e.alive) { e.alive = false; e.back = 0; this.say({ e: 'lost', id: e.id }); } }
    for (const e of [...this.all]) if ((e !== this.me || this.watch) && !L.some((p) => p.id === e.id)) bye(e); this.pick();
  }
  k(id) { return id === this.me.id ? 'me' : id; } by(id) { return this.all.find((e) => e.id === id); }
  setDrones() { this.drones = (this.net.match?.drones || []).map((d) => ({ ...d, drone: true, p: [0, 0, 0], r: Q.DRONE_R, back: 0 })); }
  clock() { return this.net.time() / 1000; }
  get phase() { return this.over ? 'over' : this.net.phase; } get left() { return this.net.timeLeft(); } get goal() { return this.net.match?.goal || 0; } get mode() { return this.net.match?.mode || 'duel'; } get sudden() { return !!this.net.match?.sudden; }
  canPlay() { return this.phase === 'live' && this.me.alive; }
  sync() { for (const e of this.all) { const p = this.net.players.find((x) => x.id === e.id); if (!p) continue; e.name = p.name; e.score = p.score || 0; e.tagouts = p.tagouts || 0; e.stat = p; e.away = p.away; e.respawn = e.alive ? 0 : Math.max(0, ((e.back || 0) - this.net.time()) / 1000); } }
  tick(dt) {
    const N = this.net, now = N.time(); if (this.phase === 'count' && N.match?.goAt) { const n = Math.ceil((N.match.goAt - now) / 1000); if (n < this.lastCount && n > 0) { this.lastCount = n; this.say({ e: 'count', n }); } }
    if (this.mode !== 'duel' && this.phase === 'live') for (const d of this.drones) { Q.dronePos(d, N.matchTime(), d.p); if (!d.alive && d.back && now >= d.back) d.alive = true; }
    for (const e of this.all) { if (e === this.me && !this.watch) continue; const r = N.remote(undefined, e.id), b = e.body; if (!r) continue; for (let i = 0; i < 3; i++) { b.p[i] = b.rp[i] = r.p[i]; b.v[i] = r.v[i]; } b.h = r.h; b.pitch = r.pitch; b.face = r.face ?? r.h; b.wasGround = b.ground; b.ground = !!r.ground; b.crouch = !!r.crouch; b.tall = P.HEIGHT[e.kind][b.crouch ? 'crouch' : 'stand']; b.eye = P.EYE[e.kind][b.crouch ? 'crouch' : 'stand']; b.slide = !!r.slide; b.hover = !!r.hover; b.hook = r.grapple ? 2 : 0; e.scoped = !!r.scoped; e.arms.scopeK = r.scopeK || 0; e.arms.gun = r.gun || 'longhorn'; e.flip = r.flip || 0; e.roll = r.roll || 0; e.behind = !!r.behind; e.trick = r.trick || ''; e.trickK = r.trickK; e.sprint = !!r.sprint; e.stale = r.stale; }
    this.sync(); this.pick();
  }
  fired(r) { const e = this.me; r.n = this.net.sendShot({ o: r.s.o, d: r.d, gun: r.s.gun, scoped: e.scoped, h: r.h, pitch: r.p }); }
  hit(r, h) { if (r.n) this.net.sendHit(r.n, { id: h.id === 'me' ? this.me.id : h.id, part: h.part, p: h.p, ms: r.s.t * 1000 }); return null; }
  out() { if (this.me.alive) { this.me.alive = false; this.net.sendOut(); } }
  reload() { const t = this.clock(); if (!Q.reloadArms(this.me.arms, t)) return false; this.net.sendReload(this.me.arms.gun, t * 1000); return true; }
  swap(id) { const t = this.clock(); if (!Q.swapArms(this.me.arms, id, t)) return false; this.net.sendSwap(id, t * 1000); return true; }
  send(x, now) { if (!this.watch && this.me.alive && this.phase === 'live') this.net.sendBody(this.me.body, x, now); } fx(k, a) { this.net.sendFx(k, a); }
  leave() { this.off.forEach((f) => f()); this.off.length = 0; }
}
