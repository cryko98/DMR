/* MIND VS HANDS: computer players in an online room ("Teams with bots"). The server names one person whose browser runs them (net.runner). Every bot is a
   network player of its own, with its own connection, so the server checks its steps and shots exactly like those of a person. When that person leaves,
   the server parks the bots and hands their seats to the next one ('bots' message), who goes on playing them with the same score. */
import { Net } from './net.js';
import { OnlineGame, entity } from './session.js';
import { Bot } from './bots.js';
import * as P from './phys.js';
import * as Q from './rules.js';

const now = () => performance.now(), NOBODY = { ...entity('nobody', '', 'hands'), alive: false };
class Player {
  constructor(boss, tok = '') {
    this.boss = boss; this.old = !!tok; this.seated = false; this.dead = false; this.g = null; this.shots = []; this.foe = null; this.pickT = 0; this.last = now(); this.rand = P.rng((Math.random() * 1e9) | 0); this.brain(); const n = this.net = boss.make(), ensure = () => { if (!this.g || this.g.over) { this.g?.leave(); this.shots.length = 0; this.g = new OnlineGame(n, (e) => this.heard(e)); } };
    n.on('spawn', ensure); n.on('count', ensure); n.on('closed', () => this.end()); n.join(boss.net.code, { bot: true, own: boss.net.token, kind: 'hands', assist: false, size: boss.net.size }, tok).then(() => { this.seated = true; if (n.phase === 'live' || n.phase === 'count') ensure(); }).catch(() => this.end());
  }
  brain() { this.level = this.boss.net.level; this.bot = new Bot(this.level, (Math.random() * 1e6) | 0); this.bot.tricky = this.boss.net.opts?.mode === 'trick'; }
  end(bye) { if (this.dead) return; this.dead = true; this.g?.leave(); this.g = null; if (bye) this.net.leave(true); const L = this.boss.list, i = L.indexOf(this); if (i >= 0) L.splice(i, 1); if (!bye) this.boss.rest = now() + 800; }
  /* a bot only knows what it sees and hears */
  heard(e) {
    const g = this.g; if (!g) return; const me = g.me, who = (id) => g.all.find((x) => x.id === id); if (e.e === 'spawn' && e.id === 'me') { this.bot.reset(e.h); me.trk.reset(); this.shots.length = 0; } else if (e.e === 'corr') this.bot.reset(me.body.h);
    else if (e.e === 'shot') { const x = who(e.id); if (x && x.team !== me.team) this.bot.hear(x.body.p, me.body, 90); } else if ((e.e === 'hurt' || e.e === 'tagout') && e.id === 'me') { const x = who(e.by); if (x) this.bot.hurt(x.body.p, me.body); }
  }
  /* the nearest enemy in sight, or else the one it is after already: changing its mind all the time would keep it from getting anywhere */
  aim(me) { const b = me.body, eye = P.eyeOf(b, [0, 0, 0]), far = (f) => Math.hypot(f.body.p[0] - b.p[0], f.body.p[1] - b.p[1], f.body.p[2] - b.p[2]), F = this.g.foes.filter((f) => f.alive).sort((x, y) => far(x) - far(y)); return F.find((f) => P.clear(eye, [f.body.p[0], f.body.p[1] + f.body.tall * .66, f.body.p[2]])) || (F.includes(this.foe) && this.foe) || F[0] || null; }
  tick() {
    const n = now(), dt = Math.min(.05, (n - this.last) / 1000); this.last = n; const g = this.g; if (!g || g.over || dt <= 0) return; if (this.level !== this.boss.net.level) this.brain(); g.tick(dt); const me = g.me, b = me.body, a = me.arms, t = g.clock(); if (g.phase !== 'live' || !me.alive) return;
    if ((this.pickT -= dt) <= 0 || !this.foe?.alive || !g.all.includes(this.foe)) { this.pickT = .4; this.foe = this.aim(me); } const f = this.foe || NOBODY, w = this.bot.think({ body: b, arms: a, t, drones: g.mode === 'duel' ? undefined : g.drones }, { body: f.body, alive: f.alive }, dt);
    if (w.swap) g.swap(w.swap); if (w.reload && g.reload()) g.fx('reload'); Q.tickArms(a, t, dt, w.scope && !a.reload); b.h = w.h; b.pitch = w.pitch; b.scoped = me.scoped = a.scopeK > .5; me.sprint = w.inp.sprint; P.step(b, w.inp, dt); if (b.ev) { const k = b.ev & (P.EV.JUMP | P.EV.JET | P.EV.LAND | P.EV.DASH | P.EV.SLIDE | P.EV.WALL | P.EV.MANTLE); if (k) g.fx('ev', [k, Math.abs(b.landHit || 0)]); } if (b.out) { g.out(); return; }
    me.flip = w.dflip ? me.flip + w.dflip : b.ground ? 0 : me.flip; me.roll = w.droll ? me.roll + w.droll : b.ground ? 0 : me.roll; const x = { gun: a.gun, scoped: me.scoped, scopeK: a.scopeK, sprint: me.sprint, reload: !!a.reload, flip: me.flip, roll: me.roll, behind: w.behind, trick: w.trick || undefined };
    if (w.fire && Q.fireArms(a, t)) { const o = P.eyeOf(b, [0, 0, 0]), d = [...P.aimDir(w.h, w.pitch, P.spreadOf(a.gun, b, a.scopeK), this.rand, [0, 0, 0])], r = { s: P.newShot(o, d, a.gun, 'me'), d, h: w.h, p: w.pitch }; g.send({ ...x, fire: true }, true); g.fired(r); this.shots.push(r); } else g.send(x);
    if (!this.shots.length) return; const T = g.foes.map((e) => ({ id: e.id, body: e.body, alive: e.alive })); if (g.mode !== 'duel') for (const d of g.drones) if (d.alive) T.push(d);
    for (let k = this.shots.length - 1; k >= 0; k--) { const r = this.shots[k]; for (let i = 0; i < 6 && !r.s.dead; i++) { const h = P.stepShot(r.s, i ? 0 : dt, T); if (!h) break; if (h.kind !== 'world') g.hit(r, h); } r.s.marks.length = 0; if (r.s.dead || r.s.t > 3) this.shots.splice(k, 1); }
  }
}
export class RoomBots {
  /* make: tests hand in a Net with a socket of their own */
  constructor(net, make = () => new Net({ quiet: true })) {
    this.net = net; this.make = make; this.list = []; this.rest = 0; net.on('room', () => this.sync()); net.on('bots', (m) => { this.clear(); net.runner = net.id; for (const [, tok] of m.seats || []) this.list.push(new Player(this, tok)); });
    this.beat = setInterval(() => { for (const b of [...this.list]) try { b.tick(); } catch (e) { if (!this.said) console.error('bot', e); this.said = true; } }, 16); this.slow = setInterval(() => this.sync(), 1000); for (const t of [this.beat, this.slow]) t.unref?.();
  }
  /* a short break of the own connection is no reason to send them away, they come back by themselves too */
  sync() {
    const n = this.net; if (n.status === 'reconnecting') return; if (!n.online || !n.fill || n.spectator || n.runner !== n.id) return this.clear(); if (now() < this.rest) return;
    const free = n.size * 2 - n.players.length - this.list.filter((b) => !b.seated && !b.old).length; for (let i = 0; i < free; i++) this.list.push(new Player(this));
  }
  clear() { for (const b of [...this.list]) b.end(true); }
  stop() { this.clear(); clearInterval(this.beat); clearInterval(this.slow); }
}
