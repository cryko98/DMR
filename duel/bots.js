// Computer players. PURE and seeded. They play by the same rules as people: they only know what they can see
// (inside their field of view, nothing solid in between) or hear, they react late, their hands shake and they get kicked by the gun.
import { NAV } from './deck.js';
import { GUNS, MOVE, HEIGHT, SEA, rng, eyeOf, clear, wrap, ground, fits, newInput } from './phys.js';
import { Nav, push, usable } from './nav.js';
import { newStunt, stepStunt } from './tricks.js';

/**
 * react: seconds until a newly seen enemy is noticed; lag: how old the picture is that it aims at; turn: rad/s;
 * rest: a pause after every shot; shake: aim error in rad; settle: extra error right after spotting somebody; hold: wait before the trigger; tol: how exact it wants to be;
 * lead: how well it leads a runner (1 = perfect); trick: chance of a trick shot; press: how eagerly it moves on the enemy.
 */
export const LEVELS = {
  rookie: { react: 1.5, lag: 0.34, turn: 1.7, shake: 0.036, settle: 0.12, hold: 0.95, rest: 2.6, tol: 2.6, lead: 0.1, trick: 0, press: 0.15, strafe: 0.12, hop: 0, fov: 0.65, pistol: 0, name: 'Rookie' },
  pro: { react: 0.7, lag: 0.2, turn: 4, shake: 0.0165, settle: 0.055, hold: 0.42, rest: 1.1, tol: 1.6, lead: 0.4, trick: 0.05, press: 0.4, strafe: 0.45, hop: 0.07, fov: 1, pistol: 9, name: 'Pro' },
  legend: { react: 0.36, lag: 0.13, turn: 7.5, shake: 0.0078, settle: 0.028, hold: 0.18, rest: 0.3, tol: 1, lead: 0.8, trick: 0.24, press: 0.75, strafe: 1, hop: 0.24, fov: 1.05, pistol: 12, name: 'Legend' },
};
const V = NAV.n, TAU = Math.PI * 2, A = [0, 0, 0], E = [0, 0, 0], C = [0, 0, 0];
const dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2), flat = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2);
const PAST = 40;   // remembered pictures of the enemy

export class Bot {
  /** level: 'rookie' | 'pro' | 'legend' */
  constructor(level = 'pro', seed = 1) {
    this.level = LEVELS[level] ? level : 'pro'; this.L = LEVELS[this.level]; this.rand = rng(seed * 7919 + 13); this.nav = new Nav();
    this.out = { inp: newInput(), h: 0, pitch: 0, fire: false, scope: false, reload: false, swap: '', dflip: 0, droll: 0, trick: '', behind: false };
    this.tricky = false;                 // true: tries trick shots far more often (trick mode)
    this.dr = { p: [0, 0, 0], v: [0, 0, 0], tall: 0.02, ground: false, h: 0 }; this.drId = ''; this.drT = 0; this.wasDrone = false;
    this.past = new Float64Array(PAST * 7); this.st = { dh: 0, dflip: 0, droll: 0, k: 0 }; this.seen = new Float32Array(V.length); this.reset(0);
  }
  /** Call at every spawn with the heading of the body. */
  reset(h = 0) {
    this.t = 0; this.h = h; this.pitch = 0; this.vh = this.vp = 0; this.eh = this.ep = 0; this.vis = false; this.visT = 0; this.lostT = 99; this.look = 0; this.know = false; this.k = [0, 0, 0]; this.kv = [0, 0, 0]; this.kAge = 99;
    this.pi = 0; this.pn = 0; this.holdT = 0; this.plan = 'hunt'; this.planT = 0; this.side = 1; this.sideT = 0; this.stunt = null; this.spin = 0; this.stuntWait = 2 + this.rand() * 3; this.kick = 0; this.gun = ''; this.gunT = 0; this.scanT = 0; this.scan = 0; this.fireT = 9; this.jumpHeld = false; this.boltT = 0; this.restT = 0; this.nav.stop(); this.crouchT = 0;
    this.main = this.rand() < 0.72 ? 'longhorn' : 'dmr'; this.wantScope = false; this.flown = false; this.stuckT = 0; this.px = 1e9;
  }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.rand() * 0.9999)) * Math.cos(TAU * this.rand()); }
  /** A sound at p (shot, jets, landing): loud = metres it carries. The bot learns roughly where it was. */
  hear(p, self, loud = 60) { const d = dist(p, self.p); if (d > loud || this.vis) return; const e = 1 + d * 0.07; for (let i = 0; i < 3; i++) this.k[i] = p[i] + (i === 1 ? 0 : this.gauss() * e); this.kv.fill(0); this.know = true; this.kAge = Math.min(this.kAge, 0.6); if (this.lostT > 4) this.planT = 0; }
  /** The bot was hit: it flinches and knows the direction it came from. */
  hurt(from, self) { this.eh += this.gauss() * 0.02; this.ep += Math.abs(this.gauss()) * 0.02; this.hear(from, self, 400); this.planT = 0; }

  /** Can it see the enemy now? Field of view and a free line to head, chest or hips. */
  sight(b, e) {
    eyeOf(b, A); const dx = e.p[0] - A[0], dz = e.p[2] - A[2], d = Math.sqrt(dx * dx + dz * dz), off = Math.abs(wrap(Math.atan2(dx, dz) - this.h)); this.aimY = 0;
    if (off > (this.wantScope && this.scoped ? 0.5 : this.L.fov) && !(d < 5 && this.vis)) return false; E[0] = e.p[0]; E[2] = e.p[2];
    for (const k of [0.68, 0.92, 0.4]) { E[1] = e.p[1] + e.tall * k; if (clear(A, E)) { this.aimY = k; return true; } } return false;
  }
  /** Trick mode: when no player is in view it goes for the closest drone it can see. */
  drone(b, list, dt) {
    this.drT -= dt; const q = this.dr; let d = this.drId && list.find(x => x.id === this.drId);
    if (!d || !d.alive || this.drT <= 0) { // look for one, a few times a second
      this.drT = d && d.alive && this.raw ? 2 : 0.4; let best = 85; d = null; eyeOf(b, A);
      for (const x of list) { if (!x.alive) continue; const l = dist(x.p, A); if (l < best && Math.abs(wrap(Math.atan2(x.p[0] - A[0], x.p[2] - A[2]) - this.h)) < 1.3 && clear(A, x.p)) { best = l; d = x; } }
      if ((d ? d.id : '') !== this.drId) { this.drId = d ? d.id : ''; this.pn = 0; this.visT = 0; if (d) for (let i = 0; i < 3; i++) { q.p[i] = d.p[i]; q.v[i] = 0; } }
    }
    if (!d) return null; for (let i = 0; i < 3; i++) { const v = (d.p[i] - q.p[i]) / dt; if (Math.abs(v) < 30) q.v[i] += (v - q.v[i]) * 0.3; q.p[i] = d.p[i]; } return q;
  }
  /**
   * self = {body, arms (rules.newArms), t, drones?: match.drones}, enemy = {body, alive} or null. Give out.h / out.pitch to the body, out.inp to step().
   * out = {inp, h, pitch, fire, scope, reload, swap: gun id or '', dflip, droll, trick: id while a stunt runs}
   */
  think(self, enemy, dt) {
    const b = self.body, L = this.L, o = this.out, arms = self.arms; let e = enemy && enemy.alive !== false ? enemy.body : null;
    if (self.drones && self.drones.length && !this.stunt) { // a player in view comes first
      const see = e && (this.wasDrone ? this.sight(b, e) : this.raw || (this.know && this.kAge < 1)), q = see ? null : this.drone(b, self.drones, dt); if (q) e = q; if (!!q !== this.wasDrone) { this.wasDrone = !!q; this.pn = 0; this.visT = 0; this.vis = this.raw = false; this.know = false; this.look = 0; }
    } else if (this.wasDrone && this.stunt) e = this.dr; this.t += dt; this.scoped = arms.scopeK > 0.5;
    o.fire = o.reload = false; o.swap = ''; o.dflip = o.droll = 0; o.trick = ''; o.inp.jump = o.inp.crouch = o.inp.dash = o.inp.grapple = false; o.inp.gp = null; this.fireT += dt; this.planT -= dt; this.kAge += dt; this.stuntWait -= dt;
    // ---- eyes
    this.look -= dt; if (this.look <= 0) { this.look = 0.05; this.raw = !!e && this.sight(b, e); }
    if (this.raw && e) { this.visT += dt; const p = this.past, i = this.pi * 7; p[i] = this.t; p[i + 1] = e.p[0]; p[i + 2] = e.p[1] + e.tall * this.aimY; p[i + 3] = e.p[2]; p[i + 4] = e.v[0]; p[i + 5] = e.ground ? 0 : e.v[1]; p[i + 6] = e.v[2]; this.pi = (this.pi + 1) % PAST; if (this.pn < PAST) this.pn++; }
    else { this.visT = Math.max(0, this.visT - dt * 2.5); }
    if (!e) { this.know = false; this.vis = false; this.visT = 0; }
    const was = this.vis; this.vis = !!e && this.raw && this.visT > L.react * (this.kAge < 1.5 ? 0.6 : 1); this.lostT = this.vis ? 0 : this.lostT + dt;
    if (this.vis) { if (!was) { this.settle = 1; this.holdT = 0; this.planT = Math.min(this.planT, 0.1); } this.know = true; this.kAge = 0; for (let i = 0; i < 3; i++) { this.k[i] = e.p[i]; this.kv[i] = e.v[i]; } }
    if (this.know && this.kAge > 9) this.know = false;

    // ---- where to look: the picture is a little old and is carried on by its speed
    let th = this.h, tp = 0, d = 30, w = 0.01, rate = 0; eyeOf(b, A);
    if (this.vis || (was && this.lostT < 0.25)) {
      const p = this.past; let j = (this.pi - 1 + PAST) % PAST; for (let n = 1; n < this.pn && p[j * 7] > this.t - L.lag; n++) j = (j - 1 + PAST) % PAST; const i = j * 7, g = GUNS[arms.gun];
      d = Math.sqrt((p[i + 1] - A[0]) ** 2 + (p[i + 2] - A[1]) ** 2 + (p[i + 3] - A[2]) ** 2); const ahead = Math.min(0.3, this.t - p[i]) * (0.4 + 0.6 * L.lead) + d / g.vel * L.lead;
      const x = p[i + 1] + p[i + 4] * ahead - A[0], z = p[i + 3] + p[i + 6] * ahead - A[2], y = p[i + 2] + p[i + 5] * ahead * 0.8 - A[1] + 4.905 * (d / g.vel) ** 2; const f = Math.sqrt(x * x + z * z) || 0.01;
      th = Math.atan2(x, z); tp = Math.atan2(y, f); w = 0.24 / d; const rx = p[i + 4] - b.v[0], rz = p[i + 6] - b.v[2]; rate = Math.abs(rx * z - rz * x) / (f * f);
    } else if (this.know && this.kAge < 5) { const x = this.k[0] - A[0], z = this.k[2] - A[2], f = Math.sqrt(x * x + z * z) || 0.01; th = Math.atan2(x, z); tp = Math.max(-0.7, Math.min(0.7, Math.atan2(this.k[1] + 1.1 - A[1], f))); }
    else { // looks around on the way
      this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 0.7 + this.rand() * 1.3; this.scan = (this.rand() - 0.5) * 1.9; } th = (this.nav.on ? this.nav.faceH : this.h0 ?? this.h) + this.scan; tp = -0.03; if (!this.nav.on) this.h0 = this.h0 ?? this.h;
    }
    // ---- hands: slowly wandering error, larger for fast targets and right after spotting them
    this.settle = Math.max(0, (this.settle || 0) - dt * 1.5); const sig = this.vis ? L.shake * (1 + rate * 1.6 + (b.ground ? 0 : 0.5) + Math.min(1, Math.sqrt(b.v[0] ** 2 + b.v[2] ** 2) / 7) * 0.45) + L.settle * this.settle : 0.012, tau = 0.32, q = Math.sqrt(2 * dt / tau) * sig;
    this.eh += -this.eh * dt / tau + this.gauss() * q; this.ep += -this.ep * dt / tau + this.gauss() * q * 0.7;
    const gh = wrap(th + this.eh - this.h), gp = tp + this.ep - this.pitch, k = this.vis ? L.turn * 2.1 : 5, cap = this.vis ? L.turn : 4.2;
    let wh = Math.max(-cap, Math.min(cap, gh * k)), wp = Math.max(-cap, Math.min(cap, gp * k)); if (this.vis && rate > 0.02) wh += Math.sign(wrap(th - this.h)) * Math.min(rate, 1) * L.lead * 0.5;
    const acc = cap * 14 * dt; this.vh += Math.max(-acc, Math.min(acc, wh - this.vh)); this.vp += Math.max(-acc, Math.min(acc, wp - this.vp)); this.h = wrap(this.h + this.vh * dt); this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + this.vp * dt)); if (this.vis || this.nav.on) this.h0 = undefined;

    // ---- gun
    const g = GUNS[arms.gun], close = this.vis && d < L.pistol; this.gunT -= dt;
    let want = this.main; if (close && arms.ammo.rattler > 0) want = 'rattler'; else if (arms.ammo[this.main] === 0 && this.vis && L.pistol && d < 24 && arms.ammo.rattler > 0) want = 'rattler'; if (want !== arms.gun && this.gunT <= 0 && !this.stunt) { o.swap = want; this.gunT = 1.4; }
    if (!arms.reload && arms.ammo[arms.gun] === 0) o.reload = true; else if (!this.vis && this.lostT > 1.2 && arms.ammo[arms.gun] <= g.mag * 0.4) o.reload = true;
    this.wantScope = this.vis ? d > 11 || this.L.pistol === 0 && d > 6 : this.know && this.kAge < 1.2 && this.scoped; o.scope = this.wantScope && !arms.reload;

    // ---- trick shot: jump, spin once round and fire at the end of it
    const sniper = arms.gun === 'longhorn' && arms.ammo.longhorn > 0 && !arms.reload && self.t >= arms.next - 0.4;
    if (!this.stunt && this.vis && sniper && this.stuntWait <= 0 && b.ground && d < 60 && d > 5 && this.nav.status !== 'leap') {
      this.stuntWait = 3 + this.rand() * 5; const high = b.p[1] > this.k[1] + 2.5; if (this.rand() < L.trick * (high ? 2.2 : 1) * (this.tricky ? 3 : 1)) { const r = this.rand(), id = r < 0.55 ? '360' : r < 0.7 && this.level === 'legend' ? '720' : r < 0.85 ? 'backflip' : '360'; this.stunt = newStunt(id, this.rand() < 0.5 ? 1 : -1); this.spin = 0; this.flown = false; this.nav.stop(); this.jumpT = 0; this.shot = false; }
    }
    // ---- feet
    this.feet(b, e, d, dt, o.inp, arms);
    if (this.stunt) this.doStunt(b, dt, o, arms, self);
    else if (this.vis) { // trigger
      const off = Math.sqrt((wrap(th - this.h) * Math.cos(tp)) ** 2 + (tp - this.pitch) ** 2), ready = self.t >= arms.next && self.t >= arms.ready && !arms.reload && arms.ammo[arms.gun] > 0, clearView = o.scope ? arms.scopeK >= 0.86 : true, tol = Math.max(w * L.tol, o.scope ? 0.0015 : g.hip * 0.7);
      this.holdT = off < tol * 1.6 && clearView ? this.holdT + dt : Math.max(0, this.holdT - dt * 2);
      if (ready && clearView && this.restT <= 0 && off < tol && this.holdT > L.hold * (arms.gun === 'longhorn' ? 1 : 0.6)) { o.fire = true; }
    }
    o.h = wrap(this.h + this.spin); o.pitch = this.pitch;      // the kick comes after the shot
    this.restT -= dt; if (o.fire) { this.restT = L.rest * (0.8 + this.rand() * 0.5); this.fireT = 0; this.holdT = 0; this.pitch += g.kick * (0.5 + this.rand() * 0.4); this.h += g.kickSide * (this.rand() - 0.5) * 2; this.eh += this.gauss() * L.shake * 0.8; if (arms.gun === 'longhorn') this.planT = Math.min(this.planT, 0.15); }
    return o;
  }
  doStunt(b, dt, o, arms, self) {
    const s = this.stunt; this.jumpT += dt; o.scope = false;
    if (!this.flown) { o.inp.jump = this.jumpT < 0.05; if (!b.ground) this.flown = true; else if (this.jumpT > 0.4) { this.stunt = null; this.spin = 0; } if (!this.flown) return; }
    if (this.jumpT > 0.34 && b.jumps < 1 && !this.dbl) { o.inp.jump = true; this.dbl = true; }
    if (s.on) { stepStunt(s, dt, this.st); this.spin += this.st.dh; o.dflip = this.st.dflip; o.droll = this.st.droll; o.trick = s.id; if (this.st.k > 0.55 && this.level === 'legend') o.scope = true; }
    else { this.spin = 0; if (this.level === 'legend') o.scope = true; }
    const ready = self.t >= arms.next && self.t >= arms.ready && !arms.reload && arms.ammo[arms.gun] > 0, end = !s.on;
    if (end && ready && !this.shot && this.vis && (!o.scope || arms.scopeK > 0.86)) { o.fire = true; this.shot = true; }
    if (!s.on && (this.shot || b.ground)) { this.stunt = null; this.spin = 0; this.dbl = false; this.planT = 0; }
  }

  // ---------------------------------------------------------------- moving
  feet(b, e, d, dt, inp, arms) {
    this.crouchT -= dt; const L = this.L, nav = this.nav; if (this.stunt) { inp.mx = inp.mz = 0; if (!b.ground) push(b, b.v[0], b.v[2], inp); return; }
    if (nav.status === 'leap') { nav.drive(b, dt, inp); return; }
    const hurtOrEmpty = arms.reload > 0 || arms.ammo[arms.gun] === 0;
    if (this.planT <= 0) {
      this.planT = 1.6 + this.rand() * 2.2; const seesUs = this.know && this.kAge < 3;
      if (seesUs && hurtOrEmpty) { this.plan = 'hide'; this.go(b, this.spot(b, 'hide')); this.planT = 2; }
      else if (this.vis) { this.plan = 'fight'; if (this.rand() < 0.45 * L.press) this.go(b, this.spot(b, 'post')); else nav.stop(); }
      else if (this.know) { this.plan = 'hunt'; if (this.rand() < L.press || this.lostT > 3) this.go(b, this.spot(b, this.lostT > 2.5 ? 'push' : 'post')); else nav.stop(); this.planT = 2.5 + this.rand() * 2; }
      else { this.plan = 'roam'; if (!nav.on) this.go(b, this.spot(b, 'roam')); this.planT = 1; }
    }
    if (nav.on) { nav.fast = !this.vis && L.press > 0.5; nav.drive(b, dt, inp); if (this.vis && this.wantScope && nav.status === 'roll') { inp.mx *= 0.62; inp.mz *= 0.62; } this.extra(b, inp, dt); return; }
    inp.mx = inp.mz = 0; inp.sprint = false;
    if (this.vis || (this.know && this.kAge < 1)) { // side to side, never into a wall or over the edge
      this.sideT -= dt; if (this.sideT <= 0) { this.sideT = 0.35 + this.rand() * 0.75; this.side = this.rand() < 0.2 ? 0 : this.side > 0 ? -1 : 1; if (this.rand() > L.strafe) this.side = 0; }
      if (this.side) { const s = Math.sin(this.h), c = Math.cos(this.h), x = -c * this.side, z = s * this.side; if (this.safe(b, x, z)) { inp.mx = this.side; inp.sprint = !this.scoped; } else { this.side = -this.side; this.sideT = 0.3; } }
      this.extra(b, inp, dt);
    }
  }
  // now and then a hop, a slide or a duck
  extra(b, inp, dt) {
    const L = this.L; if (b.ground && this.vis && this.rand() < L.hop * dt * 1.6 && this.nav.status !== 'leap') { const l = Math.sqrt(b.v[0] ** 2 + b.v[2] ** 2) || 1; if (this.safe(b, b.v[0] / l, b.v[2] / l, 3.5)) { if (this.rand() < 0.6) inp.jump = true; else this.crouchT = 0.3 + this.rand() * 0.6; } }
    if (this.crouchT > 0 && b.ground) inp.crouch = true;
  }
  safe(b, x, z, far = 1.6) { const y = b.p[1]; for (let r = 0.6; r <= far; r += 0.5) { const g = ground(b.p[0] + x * r, b.p[2] + z * r, y, 0.32); if (g < y - 0.6) return false; } return fits(b.p[0] + x * 0.5, y + 0.02, b.p[2] + z * 0.5, b.tall); }
  go(b, p) { if (p) this.nav.goTo(p, b); }
  /** Pick a route point: post = sees the enemy from a good distance and has cover next to it, hide = out of sight, push = close to where he was, roam = not visited for long. */
  spot(b, kind) {
    let best = -1e9, bp = null; C[0] = this.k[0]; C[1] = this.k[1] + 1.4; C[2] = this.k[2];
    for (let i = 0; i < V.length; i++) { const l = flat(V[i], b.p); if (l < 3 && Math.abs(V[i][1] - b.p[1]) < 2) this.seen[i] = this.t; }
    for (let n = 0; n < (kind === 'hide' ? 18 : 12); n++) {
      const i = Math.floor(this.rand() * V.length), p = V[i], me = dist(p, b.p); if (!usable[i] || p[1] < SEA + 2) continue; let v = this.rand() * 6;
      if (kind === 'roam') { v += Math.min(60, this.t - this.seen[i]) * 0.3 - Math.abs(me - 28) * 0.35; if (p[1] > 3) v += 4; if (v > best) { best = v; bp = p; } continue; }
      const to = dist(p, this.k); if (kind === 'push') { v -= Math.abs(to - 9) + me * 0.15; if (v > best) { best = v; bp = p; } continue; }
      E[0] = p[0]; E[1] = p[1] + 1.45; E[2] = p[2]; const see = clear(E, C); v -= me * 0.55;
      if (kind === 'hide') v += see ? -40 : 0; else { v += (see ? 14 : 0) - Math.abs(to - 30) * 0.35 + Math.max(0, Math.min(8, p[1] - this.k[1])) * 0.8; if (to < 8) v -= 12; }
      if (v > best) { best = v; bp = p; }
    }
    return bp;
  }
}
export { MOVE, HEIGHT };
