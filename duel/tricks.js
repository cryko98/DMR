// Trick tracker and score table. PURE. Feed it every frame, ask judge() when a shot tags somebody.
import { MOVE } from './phys.js';
import { LEDGES } from './deck.js';

const TAU = Math.PI * 2, DEG = 180 / Math.PI;
/** Points per style. Exported for the menu and the end screen. */
export const SCORES = {
  'TAG': 100, 'HEADSHOT': 50, 'NO-SCOPE': 100, 'QUICK-SCOPE': 60, 'AIRBORNE': 60,
  '180': 60, '360': 150, '540': 250, '720': 400, '900': 550, '1080': 750,
  'BACKFLIP': 200, 'FRONTFLIP': 200, 'DOUBLE FLIP': 450, 'BARREL ROLL': 200, 'BEHIND THE BACK': 200,
  'LONG': 50, 'WALLBANG': 120, 'BOUNCE': 250, 'OFF THE TOWER': 150, 'GRAPPLE': 150, 'SWAP-CANCEL': 80,
  'SLIDE': 50, 'DRIFT': 50, 'WALL KICK': 60, 'HOVER': 40, 'MULTI-TAG': 200, 'LAST-SECOND': 150, 'DRONE': 0,
};
export const LONG_FROM = 60;          // metres; every metre further is one more point
export const COMBO = [[5, 1.5], [3, 1.25]];   // that many styles in one shot multiply everything
export const TOWER_DROP = 7;          // metres fallen since the take-off

/** Trick moves somebody can start with one click: turns in radians, time in seconds. ids match net.js TRICK_IDS. */
export const STUNTS = {
  '360': { yaw: TAU, flip: 0, roll: 0, time: 0.62 }, '540': { yaw: TAU * 1.5, flip: 0, roll: 0, time: 0.78 }, '720': { yaw: TAU * 2, flip: 0, roll: 0, time: 0.92 },
  '1080': { yaw: TAU * 3, flip: 0, roll: 0, time: 1.25 },
  backflip: { yaw: 0, flip: -TAU, roll: 0, time: 0.85 }, frontflip: { yaw: 0, flip: TAU, roll: 0, time: 0.85 }, barrel: { yaw: 0, flip: 0, roll: TAU, time: 0.8 },
  behind: { yaw: 0, flip: 0, roll: 0, time: 0.7 },
};
export const newStunt = (id, dir = 1) => ({ id, dir, t: 0, k: 0, on: !!STUNTS[id] });
/** Advance a stunt; writes the turn of this frame: out = {dh, dflip, droll, k}. false when it is over. */
export function stepStunt(s, dt, out) {
  out.dh = out.dflip = out.droll = 0; out.k = s.k; if (!s.on) return false; const q = STUNTS[s.id];
  s.t += dt; const u = Math.min(1, s.t / q.time), e = u * u * (3 - 2 * u) * 0.6 + u * 0.4, d = e - s.k; s.k = e;
  out.dh = q.yaw * s.dir * d; out.dflip = q.flip * d; out.droll = q.roll * s.dir * d; out.k = u; if (u >= 1) s.on = false; return true;
}

/** Remembers what one player did in the air. One per player. */
export class Tricks {
  constructor() { this.reset(); }
  reset() {
    this.t = 0; this.yaw = 0; this.flip = 0; this.roll = 0; this.pre = 0; this.air = false; this.airT = 0; this.landT = 9; this.takeY = 0; this.top = 0;
    this.scopeT = 0; this.unscopeT = 9; this.swapT = 9; this.hookT = 9; this.slideT = 9; this.wallT = 9; this.hoverT = 9; this.behindT = 9; this.stuntT = 9; this.lastHit = -9; this.shots = 0;
  }
  /**
   * Every frame. f = {dh: yaw turned this frame, dt, scoped, weaponSwap: true in the frame of a swap,
   * dflip?, droll?: trick rotation of this frame, behind?: the arm holds the gun behind the back, enemy?: [x,y,z]}
   */
  feed(b, f) {
    const dt = f.dt; this.t += dt; const add = (v, d) => (v !== 0 && d !== 0 && Math.sign(v) !== Math.sign(d) && Math.abs(d) > 0.0005 ? (Math.abs(v) < 0.6 ? d : v + d * 3) : v + d);
    if (!b.ground) {
      if (!this.air) { this.air = true; this.airT = 0; this.yaw = this.pre; this.flip = this.roll = 0; this.takeY = b.takeY; this.top = b.p[1]; }
      this.airT += dt; this.top = Math.max(this.top, b.p[1]); this.landT = 0;
      this.yaw = add(this.yaw, f.dh || 0); this.flip += f.dflip || 0; this.roll += f.droll || 0;
    } else {
      this.landT += dt; if (this.air && this.landT > 0.18) { this.air = false; this.yaw = this.flip = this.roll = 0; }
      // a spin may start just before the jump
      this.pre = add(this.pre, f.dh || 0); this.pre *= Math.max(0, 1 - dt * 5);
    }
    this.scopeT = f.scoped ? this.scopeT + dt : 0; this.unscopeT = f.scoped ? 0 : this.unscopeT + dt;
    this.swapT = f.weaponSwap ? 0 : this.swapT + dt; this.hookT = b.hook === 2 ? 0 : this.hookT + dt; this.slideT = b.slide ? 0 : this.slideT + dt;
    if (b.ev & 512) this.wallT = 0; else this.wallT += dt; this.hoverT = b.hover ? 0 : this.hoverT + dt; this.behindT = f.behind ? 0 : this.behindT + dt;
    if (f.enemy) { const a = Math.atan2(f.enemy[0] - b.p[0], f.enemy[2] - b.p[2]) - b.h; if (Math.cos(a) < -0.5) this.stuntT = 0; else this.stuntT += dt; }
  }
  /** Copy of the numbers at the moment of the shot (the bullet lands later): keep it with the shot, give it to judge(). */
  snap(b) {
    this.shots++;
    return { air: !b.ground || (this.air && this.landT < 0.05), airT: this.airT, yaw: this.yaw, flip: this.flip, roll: this.roll, scopeT: this.scopeT, unscopeT: this.unscopeT, swapT: this.swapT, hook: b.hook === 2 || (!b.ground && this.hookT < 0.9),
      slide: b.slide, wall: !b.ground && this.wallT < 1.2, hover: b.hover, behind: this.behindT < 0.05, flick: this.stuntT < 0.35, drop: this.takeY - b.p[1], fell: this.top - b.p[1], p: [b.p[0], b.p[1], b.p[2]], take: [b.takeP[0], b.takeP[1], b.takeP[2]], kind: b.kind };
  }
}

/** Name of the famous take-off point near a place, or ''. */
export function ledgeName(p, r = 4.5) { let best = r * r, n = ''; for (const l of LEDGES || []) { const d = (l.p[0] - p[0]) ** 2 + (l.p[2] - p[2]) ** 2 + ((l.p[1] - p[1]) * 1.5) ** 2; if (d < best) { best = d; n = l.name; } } return n; }

/**
 * Score one tag. i = {snap (from Tricks.snap), hit (from stepShot), gun, left?: seconds left in the match, tagout?: false when only hurt}.
 * -> {score, tags:[...], ledge, mult}
 */
export function judge(i) {
  const s = i.snap, h = i.hit, tags = []; let sum = SCORES.TAG, style = 0;
  const add = (name, label = name, pts = SCORES[name], counts = true) => { tags.push(label); sum += pts; if (counts) style++; };
  const deg = Math.abs(s.yaw) * DEG, half = Math.floor((deg + 40) / 180) * 180;
  if (s.air && half >= 180) { const n = Math.min(1080, half); add(SCORES[n] ? String(n) : '180', String(half)); }
  const flips = Math.abs(s.flip) / TAU; if (s.air && flips > 0.4) flips > 1.6 ? add('DOUBLE FLIP') : add(s.flip < 0 ? 'BACKFLIP' : 'FRONTFLIP');
  if (s.air && Math.abs(s.roll) / TAU > 0.4) add('BARREL ROLL');
  if (s.behind || (s.flick && half < 180 && !s.air)) add(s.behind ? 'BEHIND THE BACK' : '180');
  const sniper = i.gun === 'longhorn' || i.gun === 'dmr';
  if (sniper && s.scopeT <= 0.02) add('NO-SCOPE'); else if (sniper && s.scopeT < 0.42) add('QUICK-SCOPE');
  if (s.air && s.airT > 0.12) add('AIRBORNE');
  if (s.air && s.drop > TOWER_DROP) add('OFF THE TOWER');
  if (s.hook) add('GRAPPLE'); if (s.wall) add('WALL KICK'); if (s.hover) add('HOVER');
  if (s.slide) add(s.kind === 'link' ? 'DRIFT' : 'SLIDE');
  if (sniper && s.swapT > 0.05 && s.swapT < 0.75) add('SWAP-CANCEL');
  if (h) {
    if (h.part === 'head') add('HEADSHOT', 'HEADSHOT', SCORES.HEADSHOT, false);
    if (h.dist >= LONG_FROM) add('LONG', `LONG ${Math.round(h.dist)} m`, SCORES.LONG + Math.round(h.dist - LONG_FROM));
    if (h.walls > 0) add('WALLBANG'); if (h.bounces > 0) add('BOUNCE'); if (i.nth > 1) add('MULTI-TAG');
  }
  if (i.left !== undefined && i.left <= 5) add('LAST-SECOND');
  let mult = 1; for (const [n, m] of COMBO) if (style >= n) { mult = m; break; }
  return { score: Math.round(sum * mult / 5) * 5, tags, mult, ledge: s.air ? ledgeName(s.take) : '' };
}
