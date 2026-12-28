// Match rules shared by the server and local practice. PURE: time comes in as dt, chance as a seed.
import { SPAWNS, DRONES } from './deck.js';
import { GUNS, HP, EYE, HEIGHT, clear, rng, damage, spreadOf, wrap } from './phys.js';

export const MODES = {
  duel: { id: 'duel', name: 'DUEL', goal: 10, time: 480, drones: 0, points: 'tags' },
  trick: { id: 'trick', name: 'TRICKSHOT', goal: 0, time: 300, drones: 8, points: 'trick' },
  practice: { id: 'practice', name: 'PRACTICE', goal: 0, time: Infinity, drones: 8, points: 'trick' },
};
export const COUNTDOWN = 4, RESPAWN = 2.5, SHIELD = 1.2, SUDDEN = 90, REGEN_WAIT = 5, REGEN = 40, DRONE_BACK = 3, DRONE_R = 0.42, DRONE_V = 5.5, FALL_POINTS = 150;
/* the Mind side against the Hands side: any hit of Mind is enough, Mind itself takes three (two when one of them is a head shot). Shown on the title and in How to play */
export const TOUGH = { body: 34, head: 66 };
export const GUN_LIST = ['longhorn', 'dmr', 'rattler'];

// ------------------------------------------------------------------ weapon state of one player (times in seconds)
export const newArms = () => ({ gun: 'longhorn', last: 'dmr', ammo: { longhorn: GUNS.longhorn.mag, dmr: GUNS.dmr.mag, rattler: GUNS.rattler.mag }, next: 0, ready: 0, reload: 0, scopeK: 0 });
export const canFire = (a, t) => t >= a.next - 1e-6 && t >= a.ready - 1e-6 && !a.reload && a.ammo[a.gun] > 0;
/** Fire once if possible -> true. */
export function fireArms(a, t) { if (!canFire(a, t)) return false; a.ammo[a.gun]--; a.next = t + GUNS[a.gun].fireDt; return true; }
export function reloadArms(a, t) { const g = GUNS[a.gun]; if (a.reload || a.ammo[a.gun] >= g.mag || t < a.ready) return false; a.reload = Math.max(t, Math.min(a.next, t + 0.4)) + (a.ammo[a.gun] ? g.reload : g.reloadEmpty); return true; }
/** Swap: cancels a reload and the rest of the bolt. The bolt is finished when that gun comes back. */
export function swapArms(a, id, t) { if (!GUNS[id] || id === a.gun) return false; a.last = a.gun; a.gun = id; a.reload = 0; a.ready = t + GUNS[id].swap; a.next = a.ready; a.scopeK = 0; return true; }
/** Every frame: finishes reloads, moves the scope (0..1). */
export function tickArms(a, t, dt, scoped) {
  if (a.reload && t >= a.reload) { a.reload = 0; a.ammo[a.gun] = GUNS[a.gun].mag; }
  const can = scoped && !a.reload && t >= a.ready - 0.08, g = GUNS[a.gun]; a.scopeK = Math.max(0, Math.min(1, a.scopeK + (can ? dt : -dt * 1.4) / g.scopeIn)); return a;
}

// ------------------------------------------------------------------ match
/* 1v1 is a match between two people as before. With more, points belong to the team: team 0 (blue) and team 1 (orange) */
export const MAX_TEAM = 5, TEAM_NAMES = ['Blue', 'Orange'];
export const goalFor = (mode, size) => { const g = (MODES[mode] || MODES.duel).goal; return !g || size < 2 ? g : 5 + size * 5; };
/** Points of a team, also those of players who have left. */
export const total = (m, t) => m.players.reduce((n, p) => n + (p.team === t ? p.score : 0), m.gone[t]);
/** seats = [{id, name, kind, team}]. size = players per team the points goal is made for. phase: 'count' -> 'live' -> ('sudden') -> 'over'. */
export function newMatch(mode, seats, seed = 1, size = 1) {
  const M = MODES[mode] || MODES.duel;
  const m = { mode: M.id, phase: 'count', t: 0, count: COUNTDOWN, left: M.time, sudden: 0, rand: rng(seed), size, goal: goalFor(M.id, size), gone: [0, 0], winTeam: -1, players: [], drones: [], winner: null, draw: false, final: null, ev: [], first: true };
  for (const s of seats) addPlayer(m, s);
  for (let i = 0; i < M.drones && DRONES && DRONES.length; i++) m.drones.push({ id: 'd' + i, drone: true, loop: i % DRONES.length, off: Math.floor(i / DRONES.length) * 0.5 + m.rand() * 0.2, p: [0, 0, 0], r: DRONE_R, alive: true, back: 0 });
  const a = openingSpawns(m.rand); if (m.players.length < 3) m.players.forEach((p) => spawnPlayer(m, p, a[p.team])); else { /* each team around its own place */ const free = new Set(SPAWNS.keys()), near = (t) => [...free].sort((x, y) => d3(SPAWNS[x].p, SPAWNS[a[t]].p) - d3(SPAWNS[y].p, SPAWNS[a[t]].p))[0]; const q = [0, 1].map((t) => m.players.filter((p) => p.team === t)); for (let i = 0; i < Math.max(q[0].length, q[1].length); i++) for (const t of [0, 1]) if (q[t][i]) { const s = near(t) ?? a[t]; free.delete(s); spawnPlayer(m, q[t][i], s); } } tickDrones(m); return m;
}
export function addPlayer(m, s) {
  const p = { id: s.id, team: s.team ?? m.players.length % 2, name: s.name || '', kind: s.kind || 'hands', tough: s.tough ?? s.kind === 'link', hp: HP, alive: true, score: 0, tagouts: 0, falls: 0, trick: 0, best: 0, bestTags: [], streak: 0, shots: 0, hits: 0, respawn: 0, shield: 0, hurtT: 99, lastBy: '', lastSpawn: -1, spawn: null, arms: newArms() };
  m.players.push(p); return p;
}
/** Comes into a running match: on the deck a moment later. */
export function joinMatch(m, s) { const p = addPlayer(m, s); p.alive = false; p.hp = 0; p.respawn = 1; return p; }
/** Lost the connection: off the deck until back() (nobody gets a point). */
export function park(m, id) { const p = playerOf(m, id); if (p) { p.alive = false; p.streak = 0; p.respawn = Infinity; } }
export function back(m, id) { const p = playerOf(m, id); if (p && !p.alive) p.respawn = 1; }
/** Gone for good, the points stay with the team. */
export function leaveMatch(m, id) { const i = m.players.findIndex((p) => p.id === id); if (i >= 0) { m.gone[m.players[i].team] += m.players[i].score; m.players.splice(i, 1); } }
export const playerOf = (m, id) => m.players.find(p => p.id === id) || null;
const say = (m, e) => { m.ev.push(e); return e; };
/** Read and empty the events: count, go, spawn, hurt, tagout, fall, drone, sudden, over. */
export const takeEvents = m => m.ev.splice(0);
function spawnPlayer(m, p, i) { p.hp = HP; p.alive = true; p.shield = SHIELD; p.hurtT = 99; p.lastBy = ''; p.lastSpawn = i; p.spawn = SPAWNS[i]; p.fresh = m.t; /* back in this very step: where() still tells the old place */ p.respawn = 0; p.arms = newArms(); say(m, { e: 'spawn', id: p.id, i, p: SPAWNS[i].p, h: SPAWNS[i].h }); }

const eA = [0, 0, 0], eB = [0, 0, 0];
/** Can somebody standing at a see (any of) somebody standing at b? */
export function sees(a, b, kindA = 'hands', kindB = 'hands') {
  eA[0] = a[0]; eA[1] = a[1] + EYE[kindA].stand; eA[2] = a[2]; eB[0] = b[0]; eB[2] = b[2];
  for (const k of [0.95, 0.6, 0.25]) { eB[1] = b[1] + HEIGHT[kindB].stand * k; if (clear(eA, eB)) return true; } return false;
}
const d3 = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
let openPairs = null;
/** The two places a match starts from: far apart and out of each other's sight. */
export function openingSpawns(rand) {
  if (!openPairs) { openPairs = []; for (let i = 0; i < SPAWNS.length; i++) for (let j = i + 1; j < SPAWNS.length; j++) openPairs.push([i, j, d3(SPAWNS[i].p, SPAWNS[j].p) - (sees(SPAWNS[i].p, SPAWNS[j].p) || sees(SPAWNS[j].p, SPAWNS[i].p) ? 1000 : 0)]); openPairs.sort((a, b) => b[2] - a[2]); }
  const q = openPairs[Math.floor(rand() * Math.min(3, openPairs.length))] || [0, 0]; return rand() < 0.5 ? [q[0], q[1]] : [q[1], q[0]];
}
/** Best place to come back: never in the enemy's sight when any such place exists, not close, not the last one again. */
export function pickSpawn(m, p, enemies, mates = []) {
  let best = -1e9, bi = 0;
  for (let i = 0; i < SPAWNS.length; i++) {
    const s = SPAWNS[i].p; let v = m.rand() * 12 - (i === p.lastSpawn ? 15 : 0);
    for (const e of enemies) { if (!e) continue; const d = d3(s, e); v += Math.min(d, 70) - (d < 18 ? 200 : 0); if (sees(e, s)) v -= 500; }
    for (const e of mates) if (e) { const d = d3(s, e); if (d < 3) v -= 90; else if (d < 35) v += 6; }
    if (v > best) { best = v; bi = i; }
  }
  return bi;
}

/** Drone i at match time t (same on every computer). */
let loops = null;
export function dronePos(dr, t, out) {
  if (!loops) loops = DRONES.map(l => { const n = l.pts.length, len = []; let sum = 0; for (let i = 0; i < n; i++) { const d = d3(l.pts[i], l.pts[(i + 1) % n]); len.push(d); sum += d; } return { pts: l.pts, len, sum }; });
  const L = loops[dr.loop]; let s = ((t * DRONE_V + dr.off * L.sum) % L.sum + L.sum) % L.sum, i = 0; while (s > L.len[i] && i < L.len.length - 1) s -= L.len[i++];
  const n = L.pts.length, u = L.len[i] > 0 ? s / L.len[i] : 0, a = L.pts[(i + n - 1) % n], b = L.pts[i], c = L.pts[(i + 1) % n], d = L.pts[(i + 2) % n], u2 = u * u, u3 = u2 * u;
  for (let k = 0; k < 3; k++) { const m0 = (c[k] - a[k]) * 0.3, m1 = (d[k] - b[k]) * 0.3; out[k] = (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * m1; }
  out[1] += Math.sin(t * 1.7 + dr.loop * 2) * 0.12; return out;
}
function tickDrones(m) { for (const d of m.drones) { dronePos(d, m.t, d.p); if (!d.alive && m.t >= d.back) d.alive = true; } }

/** Advance the match clock. where(id) -> [x,y,z] of a player (for fair respawns). */
export function tickMatch(m, dt, where = () => null) {
  if (m.phase === 'over') return m;
  if (m.phase === 'count') { const a = Math.ceil(m.count); m.count -= dt; const b = Math.ceil(m.count); if (m.count <= 0) { m.phase = 'live'; m.count = 0; for (const p of m.players) p.shield = SHIELD; say(m, { e: 'go' }); } else if (b !== a) say(m, { e: 'count', n: b }); return m; }
  m.t += dt; tickDrones(m);
  for (const p of m.players) {
    if (!p.alive) { p.respawn -= dt; if (p.respawn <= 0) { const at = (foe) => m.players.filter(o => o !== p && o.alive && (o.team !== p.team) === foe).map(o => (o.fresh === m.t ? o.spawn.p : where(o.id))); spawnPlayer(m, p, pickSpawn(m, p, at(true), at(false))); } continue; }
    if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
    p.hurtT += dt; if (p.hp < HP && p.hurtT > REGEN_WAIT) p.hp = Math.min(HP, p.hp + REGEN * dt);
  }
  if (m.phase === 'live' && m.left !== Infinity) {
    m.left -= dt;
    if (m.left <= 0) { m.left = 0; const r = lead(m); if (m.players.length < 2 || r >= 0) finish(m, r < 0 ? m.players[0] : star(m, r), 'time'); else { m.phase = 'sudden'; m.sudden = SUDDEN; say(m, { e: 'sudden' }); } }
  } else if (m.phase === 'sudden') { m.sudden -= dt; if (m.sudden <= 0) { const s = [0, 1].map((t) => m.players.reduce((n, p) => n + (p.team === t ? p.trick : 0), 0)); finish(m, s[0] === s[1] ? null : star(m, s[0] > s[1] ? 0 : 1), 'time'); } }
  return m;
}
const lead = m => { const a = total(m, 0), b = total(m, 1); return a === b ? -1 : a > b ? 0 : 1; };
/** The best player of a team: his id stands for the win. */
export const star = (m, t) => m.players.filter((p) => p.team === t).sort((a, b) => b.score - a.score || b.trick - a.trick)[0] || null;
function finish(m, w, why) { m.phase = 'over'; m.winner = w ? w.id : null; m.winTeam = w ? w.team : -1; m.draw = !w; say(m, { e: 'over', winner: m.winner, team: m.winTeam, draw: m.draw, why }); }

export const canPlay = (m, p) => (m.phase === 'live' || m.phase === 'sudden') && p.alive;
/** Call when a player fires: ends the spawn shield, counts the shot. */
export function noteShot(m, id) { const p = playerOf(m, id); if (p) { p.shield = 0; p.shots++; } }
/**
 * A bullet of `by` reached something (hit from stepShot). trick = judge() result or a function that makes it (only called on a tag-out).
 * -> {dmg, out, score, tags, blocked}
 */
export function applyHit(m, by, hit, gun, trick = null) {
  const a = playerOf(m, by), res = { dmg: 0, out: false, score: 0, tags: [], blocked: false }; if (!a || !hit || (m.phase !== 'live' && m.phase !== 'sudden')) return res;
  if (hit.kind === 'drone') {
    const d = m.drones.find(x => x.id === hit.id); if (!d || !d.alive) return res; d.alive = false; d.back = m.t + DRONE_BACK; a.hits++; res.out = true; score(m, a, trick, res, hit, gun);
    say(m, { e: 'drone', by, id: d.id, p: hit.p, score: res.score, tags: res.tags }); return res;
  }
  if (hit.kind !== 'player') return res; const b = playerOf(m, hit.id); if (!b || !b.alive || b === a || b.team === a.team) return res; if (b.shield > 0) { res.blocked = true; return res; }
  a.hits++; res.dmg = damage(gun, hit.part, hit.power); if (a.tough && !b.tough) res.dmg = Math.max(res.dmg, HP); else if (b.tough && !a.tough) res.dmg = Math.min(res.dmg, hit.part === 'head' ? TOUGH.head : TOUGH.body); b.hp -= res.dmg; b.hurtT = 0; b.lastBy = by;
  if (b.hp > 0) { say(m, { e: 'hurt', by, id: b.id, dmg: res.dmg, hp: b.hp, part: hit.part, p: hit.p }); return res; }
  res.out = true; down(m, b); a.tagouts++; a.streak++; score(m, a, trick, res, hit, gun);
  const e = say(m, { e: 'tagout', by, id: b.id, part: hit.part, gun, p: hit.p, dist: hit.dist, score: res.score, tags: res.tags, streak: a.streak, first: m.first }); m.first = false;
  m.final = { t: m.t, by, id: b.id, gun, score: res.score, tags: res.tags, p: hit.p, dist: hit.dist }; e.final = false; checkGoal(m, a, e); return res;
}
function score(m, a, trick, res, hit, gun) {
  const j = typeof trick === 'function' ? trick() : trick; res.score = j ? j.score : 100; res.tags = j ? j.tags : [];
  a.trick += res.score; if (res.score > a.best) { a.best = res.score; a.bestTags = res.tags; }
  if (MODES[m.mode].points === 'trick') a.score = a.trick; else if (hit.kind === 'player') a.score++;
}
function down(m, b) { b.hp = 0; b.alive = false; b.streak = 0; b.respawn = RESPAWN; }
function checkGoal(m, a, e) { const g = m.goal; if (m.phase === 'sudden' || (g && total(m, a.team) >= g)) { if (e) e.final = true; finish(m, a, m.phase === 'sudden' ? 'sudden' : 'goal'); } }
/** A player fell into the sea: out, minus one (never below zero). Whoever hurt him in the last 4 s gets the tag-out. */
export function fall(m, id) {
  const p = playerOf(m, id); if (!p || !p.alive || (m.phase !== 'live' && m.phase !== 'sudden')) return; const by = p.lastBy && p.hurtT < 4 ? playerOf(m, p.lastBy) : null; down(m, p); p.falls++;
  const trick = MODES[m.mode].points === 'trick';
  if (by) { by.tagouts++; by.trick += 100; by.score = trick ? by.trick : by.score + 1; } else if (trick) { p.trick = Math.max(0, p.trick - FALL_POINTS); p.score = p.trick; } else p.score = Math.max(0, p.score - 1);
  say(m, { e: 'fall', id, by: by ? by.id : '' });
  if (m.phase === 'sudden') { const o = by || star(m, 1 - p.team); if (o) finish(m, o, 'sudden'); } else if (by) checkGoal(m, by, null);
}
/** Small copy for the network or the score board. */
export const board = m => ({ mode: m.mode, phase: m.phase, t: m.t, left: m.left === Infinity ? -1 : m.left, winner: m.winner, draw: m.draw, players: m.players.map(p => ({ id: p.id, name: p.name, kind: p.kind, hp: Math.round(p.hp), alive: p.alive, score: p.score, tagouts: p.tagouts, falls: p.falls, trick: p.trick, best: p.best, bestTags: p.bestTags, shots: p.shots, hits: p.hits })) });

/**
 * Is a claimed shot possible? s = {o, d, h, pitch, scopeK} from the client, b = the shooter's body as the server knows it at that moment.
 * slack: metres of position error allowed. -> '' or the reason.
 */
export function checkShot(s, b, gun, slack = 0.9) {
  if (![...s.o, ...s.d].every(Number.isFinite)) return 'nan'; const l = Math.hypot(s.d[0], s.d[1], s.d[2]); if (Math.abs(l - 1) > 0.01) return 'direction';
  const e = b.p[1] + (b.crouch ? EYE[b.kind].crouch : EYE[b.kind].stand); if (Math.hypot(s.o[0] - b.p[0], s.o[1] - e, s.o[2] - b.p[2]) > slack + 0.5) return 'origin';
  if (s.h !== undefined) { const c = Math.cos(s.pitch), dot = Math.sin(s.h) * c * s.d[0] + Math.sin(s.pitch) * s.d[1] + Math.cos(s.h) * c * s.d[2]; if (Math.acos(Math.min(1, dot)) > spreadOf(gun, b, s.scopeK || 0) * 1.3 + 0.01) return 'spread'; }
  return '';
}

// ------------------------------------------------------------------ killcam tape
const W = 14;
/** Ring buffer with the last seconds of one player. rec() every frame, at() to play, cut() for a small copy to keep or send. */
export class Tape {
  constructor(seconds = 5, hz = 60) { this.n = Math.ceil(seconds * hz) + 2; this.dt = 1 / hz; this.a = new Float32Array(this.n * W); this.i = 0; this.len = 0; this.lastT = -1e9; this.fired = 0; }
  clear() { this.len = 0; this.i = 0; this.lastT = -1e9; this.fired = 0; }
  /** x = {gun: 0..2, scoped, fire, flip, roll, trick?: index} */
  rec(t, b, x) {
    if (x && x.fire) this.fired = 1; if (t < this.lastT + this.dt * 0.9) return; const a = this.a, o = this.i * W; this.lastT = t;
    a[o] = t; a[o + 1] = b.p[0]; a[o + 2] = b.p[1]; a[o + 3] = b.p[2]; a[o + 4] = b.h; a[o + 5] = b.pitch; a[o + 6] = b.v[0]; a[o + 7] = b.v[1]; a[o + 8] = b.v[2];
    a[o + 9] = (b.ground ? 1 : 0) | (b.crouch ? 2 : 0) | (x && x.scoped ? 4 : 0) | (this.fired ? 8 : 0) | (b.slide ? 16 : 0) | (b.hook === 2 ? 32 : 0) | (b.hover ? 64 : 0);
    a[o + 10] = x && x.gun || 0; a[o + 11] = x && x.flip || 0; a[o + 12] = x && x.roll || 0; a[o + 13] = x && x.trick || 0; this.fired = 0;
    this.i = (this.i + 1) % this.n; if (this.len < this.n) this.len++;
  }
  slot(k) { return ((this.i - this.len + k + this.n * 2) % this.n) * W; }
  get t0() { return this.len ? this.a[this.slot(0)] : 0; } get t1() { return this.len ? this.a[this.slot(this.len - 1)] : 0; }
  /** State at time t (clamped). fire is true for the sample in which the shot fell. */
  at(t, out = { p: [0, 0, 0], v: [0, 0, 0] }) {
    if (!this.len) return null; const a = this.a; let lo = 0, hi = this.len - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[this.slot(m)] <= t) lo = m; else hi = m - 1; }
    const A = this.slot(lo), B = this.slot(Math.min(lo + 1, this.len - 1)), d = a[B] - a[A]; let u = d > 0 ? Math.max(0, Math.min(1, (t - a[A]) / d)) : 0; if (Math.abs(a[B + 1] - a[A + 1]) + Math.abs(a[B + 3] - a[A + 3]) > 4) u = 0;
    for (let k = 0; k < 3; k++) { out.p[k] = a[A + 1 + k] + (a[B + 1 + k] - a[A + 1 + k]) * u; out.v[k] = a[A + 6 + k] + (a[B + 6 + k] - a[A + 6 + k]) * u; }
    out.h = a[A + 4] + wrap(a[B + 4] - a[A + 4]) * u; out.pitch = a[A + 5] + (a[B + 5] - a[A + 5]) * u; const f = a[A + 9]; out.ground = !!(f & 1); out.crouch = !!(f & 2); out.scoped = !!(f & 4); out.fire = !!(f & 8); out.slide = !!(f & 16); out.grapple = !!(f & 32); out.hover = !!(f & 64);
    out.gun = GUN_LIST[a[A + 10]]; out.flip = a[A + 11] + (a[B + 11] - a[A + 11]) * u; out.roll = a[A + 12] + (a[B + 12] - a[A + 12]) * u; out.trick = a[A + 13]; return out;
  }
  /** Copy that no longer changes. */
  cut() { const c = new Tape(0.02, 60); c.n = Math.max(1, this.len); c.dt = this.dt; c.a = new Float32Array(c.n * W); for (let k = 0; k < this.len; k++) c.a.set(this.a.subarray(this.slot(k), this.slot(k) + W), k * W); c.len = this.len; c.i = this.len % c.n; c.lastT = this.lastT; return c; }
}
