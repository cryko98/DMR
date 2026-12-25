// Way finding: turns "go there" into the right mix of rolling, jumping, jets, drops and the hook.
// PURE. Used by Zach's MOVE click and by the bots. One Nav per body.
import { NAV, BOUNDS } from './deck.js';
import { H, R, MOVE, HEIGHT, SEA, newBody, copyBody, newInput, step, ray, clear, walkable, ground, fits, eyeOf, wrap } from './phys.js';

const V = NAV.n, NN = V.length;
// neighbours: rolling works both ways, jumps and drops only in the given direction
const adj = Array.from({ length: NN }, () => []);
const len = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2), flat = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2);
const SPEED = MOVE.sprint, COST = [0, 1.1, 0.35];
// a point or a rolling leg that something solid stands on is left out, so an outdated route never leads into a wall
export const usable = V.map(p => fits(p[0], p[1], p[2], 1.8) && Math.abs(ground(p[0], p[2], p[1] + 0.1) - p[1]) < 0.3);
for (const [a, b, k] of NAV.e) { if (!usable[a] || !usable[b] || (k === 0 && !walkable(V[a], V[b], 1.8))) continue; const c = len(V[a], V[b]) / SPEED + COST[k]; adj[a].push({ to: b, k, c }); if (k === 0) adj[b].push({ to: a, k, c }); }
// islands of points that are joined by rolling alone
const isle = new Int32Array(NN).fill(-1);
{ let c = 0; for (let i = 0; i < NN; i++) if (isle[i] < 0) { const q = [i]; isle[i] = c; while (q.length) for (const e of adj[q.pop()]) if (e.k === 0 && isle[e.to] < 0) { isle[e.to] = c; q.push(e.to); } c++; } }

/** Index of the route point closest to p (height counts double). */
export function nearestNode(p) { let b = 1e9, n = -1; for (let i = 0; i < NN; i++) { if (!usable[i]) continue; const q = V[i], d = (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2 + ((q[1] - p[1]) * 2) ** 2; if (d < b) { b = d; n = i; } } return n; }

/** A place to stand close to p: straight down from it, else a little to the side. null = nothing there. */
export function standAt(p, tall = 1.8) {
  for (const r of [0, 0.45, 0.8, 1.2]) for (let k = 0; k < (r ? 8 : 1); k++) {
    const x = p[0] + Math.sin(k * 0.785) * r, z = p[2] + Math.cos(k * 0.785) * r; if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1) continue; const y = ground(x, z, p[1] + 0.1, 0.35);
    if (y > SEA + 1 && y > p[1] - 6 && fits(x, y, z, tall)) return [x, y, z];
  }
  return null;
}

// ------------------------------------------------------------------ leaps: a jump, drop or hook flight, tried out in advance on a copy of the body
// recipe = {when: 0 now | 1 at the edge or wall | 2 just walk, j2: second jump when v.y drops below this (null = none), hover, dash, gp: hook point, first: jump before hooking, off: let go above the ledge}
const JUMPS = [];
for (const [hover, dash] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (const when of [1, 0]) for (const j2 of hover || dash ? [0, -2] : [null, 2.5, 0, -3]) JUMPS.push({ when, j2, hover, dash, gp: null, first: 0, off: 0 });
const WALK = { when: 2, j2: null, hover: 0, dash: 0, gp: null, first: 0, off: 0 };

const fD = [0, 0, 0];
/** Write the wished speed (world, m/s) as stick input for a body that looks anywhere. */
export function push(b, vx, vz, inp) {
  let x, z; if (b.ground) { x = vx / SPEED; z = vz / SPEED; inp.sprint = true; } else { x = (vx - b.v[0]) / 1.6; z = (vz - b.v[2]) / 1.6; inp.sprint = true; }
  const l = Math.sqrt(x * x + z * z); if (l > 1) { x /= l; z /= l; } const s = Math.sin(b.h), c = Math.cos(b.h); inp.mz = s * x + c * z; inp.mx = -c * x + s * z;
}
const clearInp = i => { i.mx = i.mz = 0; i.jump = i.crouch = i.sprint = i.dash = i.grapple = false; i.gp = null; };

/** One tick of a leap towards point g. f = running state {r: recipe, t, n: jumps pressed, hooked, up} */
function leapInput(b, g, f, dt, inp) {
  const r = f.r, dx = g[0] - b.p[0], dz = g[2] - b.p[2], d = Math.sqrt(dx * dx + dz * dz) || 1e-6; clearInp(inp); f.t += dt;
  const press = !f.held; f.held = false;
  // coming in: brake so that it stops on the point
  let s = Math.min(SPEED, Math.sqrt(2 * 20 * Math.max(0, d - 0.12))); if (b.ground && f.n === 0) s = SPEED;
  if (b.p[1] < g[1] - 0.1 && !b.ground && b.wallT < 0.15) s = SPEED;      // keep pressing against the wall to climb it
  push(b, dx / d * s, dz / d * s, inp);
  if (r.gp && f.hooked < 2) {
    if (f.hooked === 0) { if (r.first && f.n === 0) { inp.jump = press; f.held = press; if (press) f.n = 1; } else if (!r.first || b.v[1] < 2.5) { inp.gp = r.gp; inp.grapple = press; f.held = press; if (press) f.hooked = 1; } }
    else {
      inp.gp = r.gp; if (b.hook === 2) f.on = true; else if (f.on || b.hookWait > 0) f.hooked = 2;
      if (r.off && b.hook === 2 && ((b.p[1] > g[1] + 0.15 && d < 4.5) || flat(b.p, r.gp) < 1.7)) { inp.jump = press; f.held = press; f.hooked = 2; f.n = 2; }
    }
    return;
  }
  if (f.n === 0 && !r.gp) {
    if (b.ground && r.when < 2) {
      let go = r.when === 0;
      if (!go) { const nx = b.p[0] + dx / d * 0.45, nz = b.p[2] + dz / d * 0.45, y = ground(nx, nz, b.p[1], 0.32); go = y < b.p[1] - 0.34 || !fits(nx + dx / d * 0.25, b.p[1] + 0.02, nz + dz / d * 0.25, b.tall) || d < 1.2; }
      if (go && press) { inp.jump = true; f.held = true; f.n = 1; }
    } else if (!b.ground && r.when === 2 && b.air > 0.2) f.n = 1;
    return;
  }
  // in the air: more height or more reach only while it is still needed
  const need = b.p[1] < g[1] + 0.05 || d > 1.2 + Math.max(0, b.p[1] - g[1]) * 0.8;
  if (!b.ground && press && need) {
    if (r.j2 !== null && b.jumps < 1 && b.v[1] < r.j2 && b.mantle <= 0) { inp.jump = true; f.held = true; f.n = 2; }
    else if (r.dash && b.dashWait <= 0 && b.jumps > 0 && b.v[1] < 1 && d > 3) inp.dash = true;
    else if (r.hover && b.jumps > 0 && b.v[1] < -1 && !b.hover && b.fuel > 0 && d > 0.6) { inp.jump = true; f.held = true; }
    else if (r.gp && b.jumps < 1 && b.v[1] < -0.5 && b.mantle <= 0) { inp.jump = true; f.held = true; }
  }
}
const newLeap = r => ({ r, t: 0, n: 0, hooked: 0, on: false, held: false });
const arrived = (b, g) => b.ground && b.mantle <= 0 && Math.abs(b.p[1] - g[1]) < 0.45 && (flat(b.p, g) < 1 || (flat(b.p, g) < 5 && walkable(b.p, g, b.tall)));
const ghost = { hands: newBody('hands'), link: newBody('link') }, gInp = newInput();
/** Would this recipe bring the body to g? */
function tryLeap(b, g, r) {
  const q = copyBody(b, ghost[b.kind]), f = newLeap(r); q.scoped = false; let left = false;
  for (let i = 0; i < 260; i++) {
    leapInput(q, g, f, 1 / 60, gInp); step(q, gInp, 1 / 60); if (q.out || q.p[1] < Math.min(g[1], b.p[1]) - 3.5) return false;
    if (!q.ground) left = true; else if (left) { if (arrived(q, g)) return true; if (r.gp && !f.on && f.hooked) continue; return false; }
    if (!left && i > 90) return false;
  }
  return false;
}
const hO = [0, 0, 0], hOut = { t: 0, n: [0, 0, 0], surf: '', i: -1, exit: 0 };
/** Hook points worth trying to get from the body to g. */
function hookRecipes(b, g) {
  const list = [], d = Math.max(0.01, flat(b.p, g)), ux = (g[0] - b.p[0]) / d, uz = (g[2] - b.p[2]) / d; eyeOf(b, hO); const seen = [];
  for (const [fwd, up] of [[0, -0.1], [-0.6, -0.1], [-1.2, -0.1], [-2, -0.1], [1, 1], [2, 2], [3, 3], [1.5, 0.4], [0.6, 2.2], [0, -0.6], [-0.5, -0.5], [-1, -0.5], [2, 4.5], [4, 1.5]]) for (const side of [0, 0.9, -0.9]) {
    if (side && fwd > 1) continue;
    const x = g[0] + ux * fwd - uz * side, y = g[1] + up, z = g[2] + uz * fwd + ux * side, l = Math.sqrt((x - hO[0]) ** 2 + (y - hO[1]) ** 2 + (z - hO[2]) ** 2); if (l > MOVE.hookMax || l < 1.5) continue;
    fD[0] = (x - hO[0]) / l; fD[1] = (y - hO[1]) / l; fD[2] = (z - hO[2]) / l; const h = ray(hO, fD, MOVE.hookMax, hOut); if (!h || h.surf === 'water') continue;
    const p = [hO[0] + fD[0] * h.t, hO[1] + fD[1] * h.t, hO[2] + fD[2] * h.t]; if (len(p, g) > 6 || p[1] < g[1] - 2.5 || seen.some(q => len(q, p) < 0.35)) continue; seen.push(p);
    for (const off of [0, 1]) for (const first of [0, 1]) list.push({ when: 0, j2: 0, hover: 0, dash: 0, gp: p, first, off });
  }
  return list.sort((a, c) => len(a.gp, g) - len(c.gp, g)).slice(0, 48);
}
const memo = { hands: new Map(), link: new Map() };   // what worked last time, by leg
const legKey = (a, g) => Math.round(a[0] * 2) + ',' + Math.round(a[1] * 2) + ',' + Math.round(a[2] * 2) + '>' + Math.round(g[0] * 2) + ',' + Math.round(g[1] * 2) + ',' + Math.round(g[2] * 2);

/** All recipes for one leg, best guess first. Yields null after each failed try, so the work can be spread over frames. */
function* findLeap(b, g, drop, from = b.p) {
  const key = legKey(from, g), m = memo[b.kind].get(key); if (m) { if (tryLeap(b, g, m)) return m; yield null; }
  const list = [], dy = g[1] - b.p[1]; if (drop || dy < -0.3) list.push(WALK);
  const hooks = () => hookRecipes(b, g); if (dy < 3.9) list.push(...JUMPS, ...hooks()); else list.push(...hooks());
  for (const r of list) { if (tryLeap(b, g, r)) { memo[b.kind].set(key, r); return r; } yield null; }
  return null;
}

// ------------------------------------------------------------------ A*
const gC = new Float64Array(NN), from = new Int32Array(NN), fromK = new Int8Array(NN), state = new Uint8Array(NN), fC = new Float64Array(NN), openL = new Int32Array(NN);
/**
 * Cheapest way. starts/ends = [{n, c}] nodes with extra cost; ban = Set of "a>b" legs to avoid.
 * danger = optional (node index) -> extra seconds. -> {nodes, kinds, end, cost} or null
 */
export function findPath(starts, ends, ban = null, danger = null) {
  gC.fill(1e9); state.fill(0); let no = 0; const endC = new Map(ends.map(e => [e.n, e.c])), goal = ends.length ? V[ends[0].n] : null; if (!goal) return null;
  const h = i => len(V[i], goal) / 14;
  for (const s of starts) if (s.c < gC[s.n]) { gC[s.n] = s.c; from[s.n] = -1; fC[s.n] = s.c + h(s.n); if (!state[s.n]) { state[s.n] = 1; openL[no++] = s.n; } }
  let best = 1e9, bn = -1;
  while (no) {
    let k = 0; for (let i = 1; i < no; i++) if (fC[openL[i]] < fC[openL[k]]) k = i; const n = openL[k]; openL[k] = openL[--no]; state[n] = 2; if (fC[n] >= best) break;
    if (endC.has(n)) { const c = gC[n] + endC.get(n); if (c < best) { best = c; bn = n; } }
    for (const e of adj[n]) { if (ban && ban.has(n + '>' + e.to)) continue; const c = gC[n] + e.c + (danger ? danger(e.to) : 0); if (c < gC[e.to] - 1e-9) { gC[e.to] = c; from[e.to] = n; fromK[e.to] = e.k; fC[e.to] = c + h(e.to); if (state[e.to] !== 1) { state[e.to] = 1; openL[no++] = e.to; } } }
  }
  if (bn < 0) return null; const nodes = [], kinds = []; for (let n = bn; n >= 0; n = from[n]) { nodes.unshift(n); kinds.unshift(from[n] < 0 ? 0 : fromK[n]); if (from[n] < 0) break; }
  return { nodes, kinds, end: bn, cost: best };
}

// ------------------------------------------------------------------ driving
/**
 * const nav = new Nav(); nav.goTo([x,y,z], body); every frame while nav.on: nav.drive(body, dt, inp).
 * The view is never touched, so the player keeps facing the enemy. nav.faceH = where the trip is heading.
 * nav.status: 'idle' | 'think' | 'roll' | 'leap' | 'done' | 'failed'. nav.fast = true uses the dash on long straights.
 */
export class Nav {
  constructor() { this.goal = [0, 0, 0]; this.danger = null; this.fast = false; this.gen = null; this.leap = null; this.legs = []; this.to = [0, 0, 0]; this.stop(); this.status = 'idle'; }
  get on() { return this.status === 'think' || this.status === 'roll' || this.status === 'leap'; }
  get label() { return this.status === 'leap' ? (this.leap && this.leap.r.gp ? 'GRAPPLE' : 'JETS') : this.on ? 'ON THE WAY' : ''; }
  stop() { this.status = 'idle'; this.legs.length = 0; this.i = 0; this.gen = null; this.leap = null; this.fails = 0; this.ban = new Set(); this.t = 0; this.best = 1e9; this.bestT = 0; this.look = 0; this.faceH = 0; this.avoid = 0; this.air = 0; return this; }
  /** Start a trip. false = that is no place to stand. */
  goTo(p, b) { const g = standAt(p, HEIGHT[b.kind].stand) || standAt(p, HEIGHT[b.kind].crouch); this.stop(); if (!g) { this.status = 'failed'; return false; } for (let i = 0; i < 3; i++) this.goal[i] = g[i]; this.status = 'think'; if (b.ground) this.plan(b); return this.status !== 'failed'; }
  /** legs = [{p, k: 0 roll | 1 jump | 2 drop, a, b}] */
  plan(b) {
    const g = this.goal, tall = b.tall; this.legs.length = 0; this.i = 0; this.leap = null; this.gen = null; this.best = 1e9; this.bestT = 0; this.look = 0;
    if (len(b.p, g) < 26 && (this.fails ? len(b.p, g) < 3 : true) && walkable(b.p, g, tall, 0.05)) { this.legs.push({ p: g, k: 0, a: -1, b: -1 }); this.status = 'roll'; return; }
    // route points that can be rolled to from here, and those that see the goal
    const S = this.around(b.p, tall, true), E = this.around(g, tall, false);
    if (S.length && E.length) {
      const r = findPath(S, E, this.ban, this.danger);
      if (r) { for (let i = 0; i < r.nodes.length; i++) this.legs.push({ p: V[r.nodes[i]], k: r.kinds[i], a: i ? r.nodes[i - 1] : -1, b: r.nodes[i] }); this.legs.push({ p: g, k: 0, a: r.end, b: -1 }); this.status = 'roll'; return; }
    }
    this.gen = this.search(b, S, E); this.status = 'think';
  }
  around(p, tall, out) {
    const c = []; for (let i = 0; i < NN; i++) { if (!usable[i]) continue; const d = flat(V[i], p), dy = Math.abs(V[i][1] - p[1]); if (d < 11 && dy < 3) c.push({ n: i, c: d / SPEED, d: d + dy }); }
    c.sort((a, b) => a.d - b.d); const r = []; for (const e of c) { if (out ? walkable(p, V[e.n], tall) : walkable(V[e.n], p, tall)) r.push(e); if (r.length >= 6) break; } return r;
  }
  /** The goal or the start is not on the net of routes: look for a leap from here or from the closest points. */
  *search(b, S, E) {
    const g = this.goal, q = copyBody(b, newBody(b.kind));
    if (!this.ban.has('here')) { const r = yield* findLeap(q, g, g[1] < b.p[1] - 0.3); if (r) return { r, p: g }; }
    if (!S.length) { // standing on something odd: hop to a route point first
      const near = V.map((p, i) => ({ p, i, d: len(p, b.p) })).filter(e => e.d < 14 && usable[e.i]).sort((a, c) => a.d - c.d).slice(0, 8);
      for (const e of near) { if (this.ban.has('here>' + e.i)) continue; const r = yield* findLeap(q, e.p, e.p[1] < b.p[1] - 0.3); if (r) return { r, p: e.p, id: 'here>' + e.i }; } return null;
    }
    const cand = V.map((p, i) => ({ p, i, d: len(p, g) + (p[1] < g[1] ? (g[1] - p[1]) * 0.5 : 0) })).filter(e => e.d < 30 && usable[e.i]).sort((a, c) => a.d - c.d).slice(0, 14);
    for (const e of cand) {
      if (this.ban.has(e.i + '>goal')) continue; const way = findPath(S, [{ n: e.i, c: 0 }], this.ban, this.danger); if (!way) continue;
      q.p[0] = e.p[0]; q.p[1] = e.p[1]; q.p[2] = e.p[2]; q.v[0] = q.v[1] = q.v[2] = 0; q.ground = true; q.hook = 0; q.hookWait = 0; q.dashWait = 0; q.jumps = 0; q.pj = q.pg = q.pd = false; q.jbuf = 0; q.coyote = 0.1; q.crouch = false; q.tall = HEIGHT[b.kind].stand;
      const r = yield* findLeap(q, g, g[1] < e.p[1] - 0.3); if (r) return { way, p: g, end: e.i };
    }
    return null;
  }
  think(b) {
    // a fixed number of tries per frame: same result on every machine
    for (let n = 0; n < 7; n++) {
      const s = this.gen.next(); if (!s.done) continue; const v = s.value; this.gen = null; if (!v) { this.status = 'failed'; return; }
      if (v.r) { this.legs.length = 0; this.legs.push({ p: v.p, k: 1, a: -1, b: -1, id: v.id || 'here' }); if (v.p !== this.goal) this.more = true; this.i = 0; this.begin(v.r); return; }
      const w = v.way; this.legs.length = 0; for (let i = 0; i < w.nodes.length; i++) this.legs.push({ p: V[w.nodes[i]], k: w.kinds[i], a: i ? w.nodes[i - 1] : -1, b: w.nodes[i] }); this.legs.push({ p: v.p, k: 1, a: v.end, b: -1, id: v.end + '>goal' }); this.i = 0; this.status = 'roll'; return;
    }
  }
  begin(r) { this.leap = newLeap(r); this.status = 'leap'; this.seek = null; }
  fail(b, leg) { this.fails++; if (leg) { this.ban.add(leg.id || leg.a + '>' + leg.b); } this.more = false; this.leap = null; this.seek = null; this.gen = null; this.status = this.fails > 6 ? 'failed' : 'think'; this.legs.length = 0; }

  /** Write the input for this frame. false when the trip is over. */
  drive(b, dt, inp) {
    clearInp(inp); if (!this.on) return false; this.t += dt; if (b.out) { this.status = 'failed'; return false; } if (this.t > 60) { this.status = 'failed'; return false; }
    if (this.status === 'think') { if (this.gen) { push(b, 0, 0, inp); this.think(b); } else if (b.ground && b.mantle <= 0) { this.air = 0; this.plan(b); } else { this.air += dt; push(b, 0, 0, inp); } if (this.status !== 'roll') return this.on; }
    if (this.status === 'leap') return this.fly(b, dt, inp);
    return this.roll(b, dt, inp);
  }
  fly(b, dt, inp) {
    const leg = this.legs[this.i], f = this.leap; if (f.t > 0.12 && b.ground && b.mantle <= 0 && (f.n > 0 || f.on || !f.r.gp)) {
      if (f.flew && arrived(b, leg.p)) { this.leap = null; this.i++; this.best = 1e9; if (this.i === this.legs.length && flat(b.p, leg.p) > 0.3 && walkable(b.p, leg.p, b.tall)) this.legs.push({ p: leg.p, k: 0, a: -1, b: -1 }); if (this.more) { this.more = false; this.status = 'think'; this.legs.length = 0; return true; } this.status = 'roll'; return this.roll(b, dt, inp); }
      if (f.flew) { this.fail(b, leg); return true; }
    }
    if (!b.ground) f.flew = true; if (f.t > 4.5 || (!f.flew && f.t > 1.6)) { this.fail(b, leg); return true; }
    leapInput(b, leg.p, f, dt, inp); this.faceH = Math.atan2(leg.p[0] - b.p[0], leg.p[2] - b.p[2]); return true;
  }
  roll(b, dt, inp) {
    const L = this.legs; if (this.i >= L.length) { this.status = 'done'; push(b, 0, 0, inp); return false; }
    let leg = L[this.i], d = flat(b.p, leg.p); const last = this.i === L.length - 1;
    // next leg is a leap: stop at its start, find a recipe, go
    if (leg.k > 0) {
      push(b, 0, 0, inp); if (!b.ground || b.mantle > 0) return true; if (!this.seek) this.seek = findLeap(copyBody(b, newBody(b.kind)), leg.p, leg.k === 2, leg.a >= 0 ? V[leg.a] : b.p);
      const sp = Math.sqrt(b.v[0] ** 2 + b.v[2] ** 2); if (sp > 0.3) { this.seek = null; return true; }
      if (b.hookWait > 0 || b.dashWait > 0) { this.wait = (this.wait || 0) + dt; if (this.wait > 1.5 || (b.hookWait <= 0 && this.wait > 0.3)) { /* go on */ } else if (this.tired) return true; }
      for (let n = 0; n < 7; n++) { const s = this.seek.next(); if (!s.done) continue; this.seek = null; if (s.value) { this.wait = 0; this.tired = false; this.begin(s.value); return this.fly(b, dt, inp); } if ((b.hookWait > 0 || b.dashWait > 0) && !this.tired) { this.tired = true; this.wait = 0; return true; } this.tired = false; this.fail(b, leg); return true; }
      return true;
    }
    // passed or reached a point
    const stopHere = last || L[this.i + 1].k > 0, near = stopHere ? 0.3 : 0.7;
    if (d < near && Math.abs(b.p[1] - leg.p[1]) < 0.6) { this.i++; this.best = 1e9; this.look = 0; return this.roll(b, dt, inp); }
    // cut corners: aim for the furthest point ahead that can be rolled to in a straight line
    this.look -= dt; if (this.look <= 0 && (this.fails === 0 || this.i === 0)) {      // after a failure: from point to point
      this.look = 0.12; let k = this.i; while (k + 1 < L.length && L[k + 1].k === 0 && k < this.i + 5 && flat(b.p, L[k + 1].p) < 16 && b.ground && walkable(b.p, L[k + 1].p, b.tall, 0.05)) k++;
      if (k > this.i) { this.i = k; this.best = 1e9; leg = L[k]; d = flat(b.p, leg.p); }
    }
    if (d < this.best - 0.12) { this.best = d; this.bestT = 0; } else if ((this.bestT += dt) > 0.7) { // no progress: go round it, else plan again
      this.bestT = 0; this.best = 1e9; if (++this.stuckN > 2) { this.stuckN = 0; this.fail(b, leg.a >= 0 ? leg : { id: 'x' + this.fails }); return true; } this.avoid = 0.3; this.side = this.stuckN % 2 ? 1 : -1;
    }
    let ux = (leg.p[0] - b.p[0]) / (d || 1), uz = (leg.p[2] - b.p[2]) / (d || 1), s = SPEED;
    if (this.i === L.length - 1 || L[this.i + 1].k > 0) s = Math.min(SPEED, Math.max(0.8, Math.sqrt(2 * 26 * Math.max(0, d - 0.1))));
    else { const q = L[this.i + 1].p, e = flat(leg.p, q) || 1, c = ((q[0] - leg.p[0]) * ux + (q[2] - leg.p[2]) * uz) / e; s = Math.min(SPEED, Math.sqrt((3.2 + 4.2 * Math.max(0, c)) ** 2 + 2 * 26 * Math.max(0, d - 0.5))); }
    if (this.avoid > 0) { this.avoid -= dt; const a = ux; ux = uz * this.side; uz = -a * this.side; s = 3; }
    push(b, ux * s, uz * s, inp); if (this.fast && d > 9 && b.ground && b.dashWait <= 0 && b.v[0] * ux + b.v[2] * uz > 6.5) inp.dash = true;
    this.faceH = Math.atan2(ux, uz); return true;
  }
}
Nav.prototype.stuckN = 0;

// ------------------------------------------------------------------ what is under the cursor?
const pr = { x: 0, y: 0, z: 0, kind: 'none', dist: 0, label: '' }, prD = [0, 0, 0], prA = [0, 0, 0], prB = [0, 0, 0], prH = { t: 0, n: [0, 0, 0], surf: '', i: -1, exit: 0 };
/**
 * For the MOVE click: looks along a ray (eye o, unit direction d) and says what clicking there would do.
 * -> shared {x, y, z, kind, dist}: floor | roof | ledge | up | drop | cover | player | self | blocked | none. foes = [[x,y,z] feet]
 */
export function probe(b, o, d, foes = []) {
  pr.kind = 'none'; pr.dist = 0; const h = ray(o, d, 140, prH), far = h ? h.t : 140, tall = HEIGHT[b.kind].stand;
  for (const f of foes) { const x = f[0] - o[0], y = f[1] + 0.9 - o[1], z = f[2] - o[2], k = x * d[0] + y * d[1] + z * d[2]; if (k > 0 && k < far && x * x + y * y + z * z - k * k < 0.8) { pr.x = f[0]; pr.y = f[1]; pr.z = f[2]; pr.kind = 'player'; pr.dist = k; return pr; } }
  if (!h) return pr; const x = o[0] + d[0] * h.t, y = o[1] + d[1] * h.t, z = o[2] + d[2] * h.t; let g = null, wall = false;
  if (h.surf === 'water') { pr.x = x; pr.y = y; pr.z = z; pr.kind = 'blocked'; pr.dist = h.t; return pr; }
  if (h.n[1] > 0.6) g = standAt([x, y, z], tall);
  else {
    // a wall or an edge: the top of it when that is close above, else the floor in front of it
    const tx = x - h.n[0] * 0.55, tz = z - h.n[2] * 0.55, t = ground(tx, tz, y + 2.2, 0); if (t > y - 0.05 && fits(tx, t, tz, tall) && t > b.p[1] + 0.9) g = [tx, t, tz];
    if (!g) { wall = true; prA[0] = x + h.n[0] * 0.55; prA[1] = y; prA[2] = z + h.n[2] * 0.55; g = standAt(prA, tall); }
  }
  if (!g) { pr.x = x; pr.y = y; pr.z = z; pr.kind = 'blocked'; pr.dist = h.t; return pr; }
  pr.x = g[0]; pr.y = g[1]; pr.z = g[2]; pr.dist = len(b.p, g); const dy = g[1] - b.p[1];
  if (pr.dist < 0.9) { pr.kind = 'self'; return pr; }
  const a = nearestNode(b.p), c = nearestNode(g), same = isle[a] === isle[c] && Math.abs(V[c][1] - g[1]) < 1.2;
  pr.kind = same ? 'floor' : dy > 3.6 ? 'ledge' : dy > 2 ? 'roof' : dy > 0.5 ? 'up' : dy < -0.5 ? 'drop' : pr.dist > 12 ? 'ledge' : 'up';
  if (same && wall && foes.length) { prA[0] = g[0]; prA[1] = g[1] + 1; prA[2] = g[2]; prB[0] = foes[0][0]; prB[1] = foes[0][1] + 1.6; prB[2] = foes[0][2]; if (!clear(prA, prB)) pr.kind = 'cover'; }
  return pr;
}
export { wrap, H, R };
