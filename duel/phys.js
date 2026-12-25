// Flattop physics: collision world, player movement, guns and ballistics.
// PURE and deterministic: no three.js, no DOM, no Math.random. Runs in the browser, Node and the Worker.
// Metres, Y up, yaw h: forward = (sin h, 0, cos h), right = (-cos h, 0, sin h).
import * as DECK from './deck.js';

export const SEA = -17;         // sea level, falling in = body.out
export const H = 1 / 120;       // fixed physics step
export const GRAV = 18;         // arcade gravity for bodies (bullets use 9.81)
export const R = 0.4;           // body radius, same for both kinds
export const STEP = 0.32;       // highest step that is simply walked / rolled over
export const HEIGHT = { hands: { stand: 1.8, crouch: 1.2 }, link: { stand: 1.55, crouch: 1.2 } };
export const EYE = { hands: { stand: 1.65, crouch: 1.05 }, link: { stand: 1.38, crouch: 1.05 } };

// Movement numbers. Top speeds, jumps, dash and hook are the same for both kinds;
// only the feel of starting and stopping differs a little (wheels keep rolling).
export const MOVE = {
  walk: 5.2, sprint: 7.4, crouch: 2.8, scoped: 3.4,
  jump: 6.8, jump2: 6.5, coyote: 0.11, buffer: 0.13,
  air: 28, slideBoost: 2.4, slideMax: 10.2, slideDrag: 3.4, slideEnd: 3.6, slideWait: 0.7,
  dash: 14, dashT: 0.15, dashWait: 2.4, dashOut: 8.6,
  wallOut: 5.6, wallUp: 6.4, fuel: 0.6, hoverV: -0.5,
  hookMax: 38, hookFly: 75, hookPull: 48, hookV: 17, hookT: 2.6, hookWait: 1.4,
  mantle: 1.2, fallMax: 34, flatMax: 20,
  kind: { hands: { acc: 78, stop: 60, drift: 10 }, link: { acc: 66, stop: 42, drift: 15 } },
};

// Things that happened during step(); read body.ev after each call (sounds, animation, fx).
export const EV = { JUMP: 1, JET: 2, LAND: 4, DASH: 8, SLIDE: 16, MANTLE: 32, HOOK: 64, HIT_HOOK: 128, UNHOOK: 256, WALL: 512, HOVER: 1024, OUT: 2048 };

// ------------------------------------------------------------------ world
// Every solid is a column shape: a yawed rectangle seen from above, a flat bottom and a flat or sloped top.
const CELL = 4;
let N = 0, cx, cz, cy, hx, hz, co, si, yb, yt, sl, dry, open, surfI;   // per solid
let gx0 = 0, gz0 = 0, gw = 1, gd = 1, cellStart, cellItems, stamp, stampN = 0;
let B = { x0: -100, x1: 100, z0: -200, z1: 200, y0: -20, y1: 80 };
const SURFS = ['steel', 'deck', 'glass', 'rubber', 'cargo', 'water'];

/** Build the collision grid. Called once on import with deck.js; tests may load another deck. */
export function setWorld(deck) {
  const boxes = deck.BOX || [], wedges = deck.WEDGE || [];
  N = boxes.length + wedges.length;
  const F = () => new Float64Array(N);
  cx = F(); cz = F(); cy = F(); hx = F(); hz = F(); co = F(); si = F(); yb = F(); yt = F(); sl = F();
  dry = new Uint8Array(N); open = new Uint8Array(N); surfI = new Uint8Array(N); stamp = new Uint32Array(N); stampN = 0;
  if (deck.BOUNDS) B = { ...deck.BOUNDS };
  const ex = F(), ez = F();
  for (let i = 0; i < N; i++) {
    const w = i >= boxes.length, s = w ? wedges[i - boxes.length] : boxes[i], a = s.yaw || 0;
    cx[i] = s.c[0]; cz[i] = s.c[2]; hx[i] = s.h[0]; hz[i] = s.h[2];
    co[i] = Math.cos(a); si[i] = Math.sin(a);
    yb[i] = s.c[1] - s.h[1]; yt[i] = s.c[1] + s.h[1];
    sl[i] = w ? s.h[1] / s.h[2] : 0;          // rise per metre along local +Z
    cy[i] = w ? s.c[1] : yt[i];               // top height at local z = 0
    let k = SURFS.indexOf(s.surf); if (k < 0) { SURFS.push(s.surf || 'steel'); k = SURFS.length - 1; }
    surfI[i] = k; dry[i] = s.surf === 'water' ? 0 : 1; open[i] = s.tag === 'rail' || s.tag === 'net' ? 1 : 0;   // rails and nets stop bodies, not bullets or eyes
    ex[i] = Math.abs(co[i]) * hx[i] + Math.abs(si[i]) * hz[i];
    ez[i] = Math.abs(si[i]) * hx[i] + Math.abs(co[i]) * hz[i];
  }
  let ax = B.x0, bx = B.x1, az = B.z0, bz = B.z1;
  for (let i = 0; i < N; i++) { ax = Math.min(ax, cx[i] - ex[i]); bx = Math.max(bx, cx[i] + ex[i]); az = Math.min(az, cz[i] - ez[i]); bz = Math.max(bz, cz[i] + ez[i]); }
  gx0 = ax - 4; gz0 = az - 4; gw = Math.ceil((bx + 4 - gx0) / CELL); gd = Math.ceil((bz + 4 - gz0) / CELL);
  const lists = Array.from({ length: gw * gd }, () => []);
  let total = 0;
  for (let i = 0; i < N; i++) {
    const a = cellX(cx[i] - ex[i]), b = cellX(cx[i] + ex[i]), c = cellZ(cz[i] - ez[i]), d = cellZ(cz[i] + ez[i]);
    for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) { lists[z * gw + x].push(i); total++; }
  }
  cellStart = new Int32Array(gw * gd + 1); cellItems = new Int32Array(total);
  let k = 0;
  lists.forEach((l, n) => { cellStart[n] = k; for (const i of l) cellItems[k++] = i; });
  cellStart[gw * gd] = k;
}
const cellX = x => Math.max(0, Math.min(gw - 1, Math.floor((x - gx0) / CELL)));
const cellZ = z => Math.max(0, Math.min(gd - 1, Math.floor((z - gz0) / CELL)));

// ------------------------------------------------------------------ rays
let rT0 = 0, rT1 = 0, rAxis = 0;
/** Ray against one solid: sets rT0 (entry), rT1 (exit), rAxis (entry face). */
function raySolid(i, ox, oy, oz, dx, dy, dz) {
  const px = ox - cx[i], pz = oz - cz[i];
  const lx = px * co[i] - pz * si[i], lz = px * si[i] + pz * co[i];
  const vx = dx * co[i] - dz * si[i], vz = dx * si[i] + dz * co[i];
  let t0 = -Infinity, t1 = Infinity, ax = 0, a, b;
  if (Math.abs(vx) < 1e-12) { if (lx > hx[i] || lx < -hx[i]) return false; }
  else { a = (-hx[i] - lx) / vx; b = (hx[i] - lx) / vx; let n = 1; if (a > b) { const t = a; a = b; b = t; n = 2; } if (a > t0) { t0 = a; ax = n; } if (b < t1) t1 = b; }
  if (Math.abs(vz) < 1e-12) { if (lz > hz[i] || lz < -hz[i]) return false; }
  else { a = (-hz[i] - lz) / vz; b = (hz[i] - lz) / vz; let n = 3; if (a > b) { const t = a; a = b; b = t; n = 4; } if (a > t0) { t0 = a; ax = n; } if (b < t1) t1 = b; }
  // bottom: y >= yb
  let e = oy - yb[i];
  if (Math.abs(dy) < 1e-12) { if (e < 0) return false; }
  else { a = -e / dy; if (dy > 0) { if (a > t0) { t0 = a; ax = 5; } } else if (a < t1) t1 = a; }
  // top: y <= cy + slope * lz
  e = oy - cy[i] - sl[i] * lz; const w = dy - sl[i] * vz;
  if (Math.abs(w) < 1e-12) { if (e > 0) return false; }
  else { a = -e / w; if (w < 0) { if (a > t0) { t0 = a; ax = 6; } } else if (a < t1) t1 = a; }
  if (t0 > t1 || t1 < 0) return false;
  rT0 = t0; rT1 = t1; rAxis = ax; return true;
}
function faceNormal(i, ax, n) {
  if (ax === 1 || ax === 2) { const s = ax === 1 ? -1 : 1; n[0] = s * co[i]; n[1] = 0; n[2] = -s * si[i]; }
  else if (ax === 3 || ax === 4) { const s = ax === 3 ? -1 : 1; n[0] = s * si[i]; n[1] = 0; n[2] = s * co[i]; }
  else if (ax === 5) { n[0] = 0; n[1] = -1; n[2] = 0; }
  else { const k = 1 / Math.sqrt(1 + sl[i] * sl[i]); n[0] = -sl[i] * si[i] * k; n[1] = k; n[2] = -sl[i] * co[i] * k; }
}
const rayTmp = { t: 0, n: [0, 0, 0], surf: '', i: -1, exit: 0 };

/**
 * First solid along a ray. d must be unit length. Solids that contain the origin are skipped.
 * Writes and returns `out` {t, n, surf, i, exit}; exit = distance where the ray leaves that solid. null = nothing within max.
 */
export function ray(o, d, max = 400, out = rayTmp) {
  const ox = o[0], oy = o[1], oz = o[2], dx = d[0], dy = d[1], dz = d[2];
  let best = max, bi = -1, bAx = 0, bEx = 0;
  if (++stampN > 4e9) { stamp.fill(0); stampN = 1; }
  // clip to the grid rectangle, then walk the cells
  const x1 = gx0 + gw * CELL, z1 = gz0 + gd * CELL;
  let t = 0, tEnd = max;
  if (Math.abs(dx) > 1e-12) { const a = (gx0 - ox) / dx, b = (x1 - ox) / dx; t = Math.max(t, Math.min(a, b)); tEnd = Math.min(tEnd, Math.max(a, b)); } else if (ox < gx0 || ox > x1) tEnd = -1;
  if (Math.abs(dz) > 1e-12) { const a = (gz0 - oz) / dz, b = (z1 - oz) / dz; t = Math.max(t, Math.min(a, b)); tEnd = Math.min(tEnd, Math.max(a, b)); } else if (oz < gz0 || oz > z1) tEnd = -1;
  if (t <= tEnd) {
    let ix = cellX(ox + dx * t), iz = cellZ(oz + dz * t);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const ddx = Math.abs(dx) > 1e-12 ? CELL / Math.abs(dx) : Infinity, ddz = Math.abs(dz) > 1e-12 ? CELL / Math.abs(dz) : Infinity;
    let nx = ddx === Infinity ? Infinity : (gx0 + (ix + (sx > 0 ? 1 : 0)) * CELL - ox) / dx;
    let nz = ddz === Infinity ? Infinity : (gz0 + (iz + (sz > 0 ? 1 : 0)) * CELL - oz) / dz;
    while (t <= best && t <= tEnd) {
      const c = iz * gw + ix;
      for (let k = cellStart[c], e = cellStart[c + 1]; k < e; k++) {
        const i = cellItems[k];
        if (stamp[i] === stampN || open[i]) continue; stamp[i] = stampN;
        if (raySolid(i, ox, oy, oz, dx, dy, dz) && rT0 >= 0 && rT0 < best) { best = rT0; bi = i; bAx = rAxis; bEx = rT1; }
      }
      if (nx < nz) { t = nx; nx += ddx; ix += sx; if (ix < 0 || ix >= gw) break; }
      else { t = nz; nz += ddz; iz += sz; if (iz < 0 || iz >= gd) break; }
    }
  }
  if (dy < 0) { const s = (SEA - oy) / dy; if (s >= 0 && s < best) { out.t = s; out.n[0] = 0; out.n[1] = 1; out.n[2] = 0; out.surf = 'water'; out.i = -1; out.exit = Infinity; return out; } }
  if (bi < 0) return null;
  out.t = best; out.i = bi; out.exit = bEx; out.surf = SURFS[surfI[bi]]; faceNormal(bi, bAx, out.n);
  return out;
}
const clD = [0, 0, 0], clOut = { t: 0, n: [0, 0, 0], surf: '', i: -1, exit: 0 };
/** True when nothing solid is between points a and b. */
export function clear(a, b) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.sqrt(x * x + y * y + z * z);
  if (l < 1e-6) return true;
  clD[0] = x / l; clD[1] = y / l; clD[2] = z / l;
  return ray(a, clD, l - 1e-4, clOut) === null;
}

/** Solid (that stops bullets) containing a point, or -1. */
function solidAt(x, y, z, skip) {
  const c = cellZ(z) * gw + cellX(x);
  for (let k = cellStart[c], e = cellStart[c + 1]; k < e; k++) {
    const i = cellItems[k]; if (open[i] || i === skip || y <= yb[i] || y >= yt[i]) continue;
    const px = x - cx[i], pz = z - cz[i], lx = px * co[i] - pz * si[i], lz = px * si[i] + pz * co[i];
    if (lx > -hx[i] && lx < hx[i] && lz > -hz[i] && lz < hz[i] && y < cy[i] + sl[i] * lz) return i;
  }
  return -1;
}

// ------------------------------------------------------------------ body against the world
const cand = new Int32Array(1024); let nc = 0;
/** Collect the solids near a point (used by all the functions below). */
function gather(x, z, r) {
  nc = 0; if (++stampN > 4e9) { stamp.fill(0); stampN = 1; }
  const a = cellX(x - r), b = cellX(x + r), c = cellZ(z - r), d = cellZ(z + r);
  for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
    const n = j * gw + i;
    for (let k = cellStart[n], e = cellStart[n + 1]; k < e; k++) {
      const s = cellItems[k]; if (stamp[s] === stampN || !dry[s]) continue;
      stamp[s] = stampN; if (nc < 1024) cand[nc++] = s;
    }
  }
}
// nearest point of a solid's footprint, seen from above
let qx = 0, qz = 0, qd2 = 0, qlx = 0, qlz = 0;
function near(i, x, z) {
  const px = x - cx[i], pz = z - cz[i];
  qlx = px * co[i] - pz * si[i]; qlz = px * si[i] + pz * co[i];
  qx = qlx < -hx[i] ? -hx[i] : qlx > hx[i] ? hx[i] : qlx;
  qz = qlz < -hz[i] ? -hz[i] : qlz > hz[i] ? hz[i] : qlz;
  const a = qlx - qx, b = qlz - qz; qd2 = a * a + b * b;
}
let floorI = -1, floorMid = -1e9;   // which solid, and the ground right below the middle
/** Height of the ground under a round foot. The foot rolls smoothly over edges up to `up` high. */
function floorAt(x, z, feet, up) {
  let fc = -1e9, fr = -1e9, ff = -1e9, ic = -1, ir = -1, iflat = -1;
  for (let k = 0; k < nc; k++) {
    const i = cand[k]; if (yb[i] > feet + up) continue;
    near(i, x, z); if (qd2 >= R * R) continue;
    const top = cy[i] + sl[i] * qz; if (top > feet + up) continue;
    if (qd2 < 1e-10) { if (top > fc) { fc = top; ic = i; } }
    else {
      if (top <= feet + 0.02 && top > ff) { ff = top; iflat = i; }
      const round = top - R + Math.sqrt(R * R - qd2);
      if (round > fr) { fr = round; ir = i; }
    }
  }
  let f = fc; floorI = ic; floorMid = fc;
  if (fr > f) { f = fr; floorI = ir; }
  if (fc < feet - STEP && ff > f) { f = ff; floorI = iflat; }   // standing with the middle over a drop: keep level
  return f;
}
function ceilAt(x, z, head) {
  let c = 1e9;
  for (let k = 0; k < nc; k++) { const i = cand[k]; if (yb[i] < head - 0.05 || yb[i] >= c) continue; near(i, x, z); if (qd2 < R * R) c = yb[i]; }
  return c;
}
let pushX = 0, pushZ = 0, wallNX = 0, wallNZ = 0, wallTop = 0, wallHit = false;
/** Push a standing cylinder out of walls. Returns false when no free place was found. */
function pushOut(x, z, feet, head) {
  pushX = x; pushZ = z; wallHit = false;
  for (let it = 0; it < 6; it++) {
    let worst = 1e-7, wi = -1, wx = 0, wz = 0, wt = 0;
    for (let k = 0; k < nc; k++) {
      const i = cand[k]; if (yb[i] >= head - 1e-4 || yt[i] <= feet + STEP) continue;
      near(i, pushX, pushZ); if (qd2 >= R * R) continue;
      const top = cy[i] + sl[i] * qz; if (top <= feet + STEP + 1e-6) continue;
      let nx, nz, dep;
      if (qd2 > 1e-12) { const d = Math.sqrt(qd2); nx = (qlx - qx) / d; nz = (qlz - qz) / d; dep = R - d; }
      else { // middle is inside: leave by the closest face
        const a = hx[i] - Math.abs(qlx), b = hz[i] - Math.abs(qlz);
        if (a < b) { nx = qlx < 0 ? -1 : 1; nz = 0; dep = a + R; } else { nx = 0; nz = qlz < 0 ? -1 : 1; dep = b + R; }
      }
      if (dep > worst) { worst = dep; wi = i; wx = nx * co[i] + nz * si[i]; wz = -nx * si[i] + nz * co[i]; wt = top; }
    }
    if (wi < 0) return true;
    pushX += wx * (worst + 1e-6); pushZ += wz * (worst + 1e-6);
    wallHit = true; wallNX = wx; wallNZ = wz; wallTop = wt;
  }
  return !blocked(pushX, pushZ, feet, head, 0.002);
}
/** Is a cylinder here overlapping a wall by more than tol? */
function blocked(x, z, feet, head, tol) {
  const r = R - tol;
  for (let k = 0; k < nc; k++) {
    const i = cand[k]; if (yb[i] >= head - tol || yt[i] <= feet + STEP + tol) continue;
    near(i, x, z); if (qd2 >= r * r) continue;
    if (cy[i] + sl[i] * qz > feet + STEP + tol) return true;
  }
  return false;
}
/** Test helper: is this body stuck in something solid? */
export function inside(b, tol = 0.03) { gather(b.p[0], b.p[2], R); return blocked(b.p[0], b.p[2], b.p[1], b.p[1] + b.tall, tol); }
/** Can a body of this height stand with its feet at (x,y,z)? */
export function fits(x, y, z, tall = 1.8) { gather(x, z, R); return !blocked(x, z, y, y + tall, 0.01) && ceilAt(x, z, y + STEP + 0.1) >= y + tall - 0.01; }
/** Ground height at x,z for something at height y (looks at most `up` above y), or -Infinity over the sea. */
export function ground(x, z, y, up = STEP) { gather(x, z, R); const f = floorAt(x, z, y, up); return f < SEA ? -Infinity : f; }

/** Can a body walk / roll straight from a to b (feet points) without a jump, a drop or a wall? spare = extra room wanted at the sides. */
export function walkable(a, b, tall = 1.8, spare = -0.02) {
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.sqrt(dx * dx + dz * dz), n = Math.max(1, Math.ceil(l / 0.22)); let y = a[1];
  for (let i = 0; i <= n; i++) {
    const x = a[0] + dx * i / n, z = a[2] + dz * i / n; gather(x, z, R + 0.1);
    const f = floorAt(x, z, y, STEP); if (f < y - STEP - 0.05 || (i > 1 && floorMid < y - STEP - 0.05)) return false;
    if (i > 1 && blocked(x, z, f, f + tall, i * l / n < 0.6 || (n - i) * l / n < 0.6 ? 0.02 : -spare)) return false; if (ceilAt(x, z, f + STEP + 0.1) < f + tall - 0.01) return false; y = f;
  }
  return Math.abs(y - b[1]) < 0.5;
}

// ------------------------------------------------------------------ bodies
/** kind: 'hands' (on foot) or 'link' (wheelchair). The caller writes h (yaw) and pitch before every step(). */
export function newBody(kind = 'hands') {
  return {
    kind, p: [0, 0, 0], v: [0, 0, 0], h: 0, pitch: 0,
    rp: [0, 0, 0],                 // smooth position for drawing (between two physics steps)
    ground: true, crouch: false, slide: false, scoped: false,   // scoped is set by the caller: slows walking
    air: 0, jumps: 0, fuel: MOVE.fuel, hover: false, out: false,
    face: 0,                       // where the chair / hips point
    tall: HEIGHT[kind].stand, eye: EYE[kind].stand, lift: 0,    // lift: camera smoothing after steps
    hook: 0, hp: [0, 0, 0], hookLen: 0, hookT: 0, hookWait: 0,  // hook: 0 none, 1 flying, 2 attached at hp
    mantle: 0, mDur: 0, mFrom: [0, 0, 0], mTo: [0, 0, 0], mV: [0, 0, 0],
    dashT: 0, dashWait: 0, dashD: [0, 0], slideWait: 0, slideT: 0,
    wallT: 9, wn: [0, 0], walls: 0, coyote: 0, jbuf: 0, hbuf: 0, dbuf: 0, stuck: 0,
    pj: false, pg: false, pd: false, acc: 0, pp: [0, 0, 0], surf: 'deck', landV: 0, landHit: 0, mTop: 0, takeY: 0, takeP: [0, 0, 0],
    ev: 0, t: 0,
  };
}
/** Put a body somewhere at rest. */
export function placeBody(b, p, h = 0) {
  for (let i = 0; i < 3; i++) { b.p[i] = b.rp[i] = b.pp[i] = b.takeP[i] = p[i]; b.v[i] = 0; }
  b.h = b.face = h; b.pitch = 0; b.ground = true; b.crouch = b.slide = b.hover = b.out = false; b.air = 0; b.jumps = 0; b.fuel = MOVE.fuel;
  b.tall = HEIGHT[b.kind].stand; b.eye = EYE[b.kind].stand; b.lift = 0; b.hook = 0; b.hookWait = 0; b.mantle = 0; b.dashT = 0; b.dashWait = 0;
  b.slideWait = 0; b.wallT = 9; b.walls = 0; b.coyote = MOVE.coyote; b.jbuf = b.hbuf = b.dbuf = b.stuck = b.acc = 0; b.pj = b.pg = b.pd = false; b.takeY = p[1]; b.ev = 0;
  return b;
}
/** Copy the whole state of a body (used to look ahead). */
export function copyBody(a, b) {
  for (const k in a) { const v = a[k]; if (typeof v === 'object') for (let i = 0; i < v.length; i++) b[k][i] = v[i]; else b[k] = v; }
  return b;
}
export const eyeOf = (b, out) => { out[0] = b.p[0]; out[1] = b.p[1] + b.eye + b.lift; out[2] = b.p[2]; return out; };
export const dirOf = (h, pitch, out) => { const c = Math.cos(pitch); out[0] = Math.sin(h) * c; out[1] = Math.sin(pitch); out[2] = Math.cos(h) * c; return out; };
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const newInput = () => ({ mx: 0, mz: 0, jump: false, crouch: false, sprint: false, dash: false, grapple: false, gp: null });

/**
 * Advance a body. inp = {mx (right+), mz (forward+), jump, crouch, sprint, dash, grapple, gp?}.
 * Buttons are levels; a new press is found here, so a one-frame press is never lost.
 * gp = optional world point the hook aims at (cursor look, NAV); otherwise the hook follows the view.
 */
export function step(b, inp, dt) {
  b.ev = 0;
  if (inp.jump && !b.pj) b.jbuf = MOVE.buffer; b.pj = !!inp.jump;
  if (inp.grapple && !b.pg) b.hbuf = 0.1; b.pg = !!inp.grapple;
  if (inp.dash && !b.pd) b.dbuf = 0.12; b.pd = !!inp.dash;
  b.acc += dt > 0.25 ? 0.25 : dt > 0 ? dt : 0;
  while (b.acc >= H - 1e-9) {
    b.acc -= H; b.pp[0] = b.p[0]; b.pp[1] = b.p[1]; b.pp[2] = b.p[2];
    if (!b.out) sub(b, inp);
  }
  if (b.acc < 0) b.acc = 0;
  const k = b.acc / H;
  for (let i = 0; i < 3; i++) b.rp[i] = b.pp[i] + (b.p[i] - b.pp[i]) * k;
  return b;
}

const hkO = [0, 0, 0], hkD = [0, 0, 0], hkR = { t: 0, n: [0, 0, 0], surf: '', i: -1, exit: 0 };
const down = (v, d) => (v > d ? v - d : 0);
function unhook(b, pop) { if (b.hook === 2) { b.jumps = 0; if (pop) b.v[1] = Math.max(b.v[1], 5.6); } b.hook = 0; b.hookWait = MOVE.hookWait; b.ev |= EV.UNHOOK; }

function sub(b, inp) {
  const M = MOVE, K = M.kind[b.kind], v = b.v, p = b.p; b.t += H;
  b.dashWait = down(b.dashWait, H); b.hookWait = down(b.hookWait, H); b.slideWait = down(b.slideWait, H); b.wallT += H;
  const jumpNow = b.jbuf > 0; b.jbuf = down(b.jbuf, H);
  b.lift *= 0.9; if (Math.abs(b.lift) < 1e-4) b.lift = 0;

  // wish direction in the world
  let mx = +inp.mx || 0, mz = +inp.mz || 0; const ml = Math.sqrt(mx * mx + mz * mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const sh = Math.sin(b.h), ch = Math.cos(b.h), wx = sh * mz - ch * mx, wz = ch * mz + sh * mx, wl = Math.min(1, ml);
  const ux = wl > 0.01 ? wx / wl : 0, uz = wl > 0.01 ? wz / wl : 0;

  // hips / chair turn towards where it goes
  let hs = Math.sqrt(v[0] * v[0] + v[2] * v[2]);
  let want = b.h; if (b.kind === 'link' && hs > 1.5) { want = Math.atan2(v[0], v[2]); }
  b.face = wrap(b.face + wrap(want - b.face) * Math.min(1, H * (b.kind === 'link' ? 9 : 14)));

  gather(p[0], p[2], R + 0.9);

  if (b.mantle > 0) { doMantle(b); return; }

  // crouch, slide, drift
  const tall = HEIGHT[b.kind], eyes = EYE[b.kind]; let crouch = !!inp.crouch;
  if (b.crouch && !crouch && ceilAt(p[0], p[2], p[1] + b.tall) < p[1] + tall.stand + 0.01) crouch = true;   // no room to stand up
  if (crouch && !b.crouch) b.slideWait = Math.min(b.slideWait, 0.5);
  b.crouch = crouch; b.tall = crouch ? tall.crouch : tall.stand;
  b.eye += ((crouch ? eyes.crouch : eyes.stand) - b.eye) * 0.13;
  if (b.slide && (!crouch || !b.ground || hs < M.slideEnd)) b.slide = false;
  if (crouch && b.ground && !b.slide && hs > 5.4 && b.slideWait <= 0) {
    b.slide = true; b.slideT = 0; b.slideWait = M.slideWait; b.ev |= EV.SLIDE;
    const s = Math.max(hs, Math.min(hs + M.slideBoost, M.slideMax)) / hs; v[0] *= s; v[2] *= s; hs *= s;
  }

  // dash
  if (b.dbuf > 0) {
    b.dbuf = down(b.dbuf, H);
    if (b.dashWait <= 0) {
      b.dbuf = 0; b.dashWait = M.dashWait; b.dashT = M.dashT; b.ev |= EV.DASH;
      b.dashD[0] = wl > 0.1 ? ux : sh; b.dashD[1] = wl > 0.1 ? uz : ch; if (v[1] < 0.5 && !b.ground) v[1] = 0.5;
    }
  }
  if (b.dashT > 0) {
    b.dashT = down(b.dashT, H); const s = b.dashT > 0 ? M.dash : M.dashOut;
    v[0] = b.dashD[0] * s; v[2] = b.dashD[1] * s;
  } else if (b.slide) {
    b.slideT += H;
    const s = Math.max(0, hs - M.slideDrag * H) / hs; v[0] *= s; v[2] *= s;
    if (wl > 0) { // steer without gaining speed
      v[0] += wx * K.drift * H; v[2] += wz * K.drift * H;
      const n = Math.sqrt(v[0] * v[0] + v[2] * v[2]), m = hs * s; if (n > m && n > 0) { v[0] *= m / n; v[2] *= m / n; }
    }
  } else if (b.ground) {
    let top = crouch ? M.crouch : b.scoped ? M.scoped : inp.sprint ? M.sprint : M.walk; top *= wl;
    const dx = ux * top - v[0], dz = uz * top - v[2], dl = Math.sqrt(dx * dx + dz * dz);
    let a = (wl > 0.01 ? K.acc : K.stop); if (hs > top + 0.5 && wl > 0.01) a = 26;    // bleed off extra speed gently
    const m = a * H; if (dl <= m) { v[0] += dx; v[2] += dz; } else { v[0] += dx / dl * m; v[2] += dz / dl * m; }
  } else if (wl > 0.01) {
    const top = (inp.sprint ? M.sprint : M.walk) * wl, cur = v[0] * ux + v[2] * uz, add = Math.min(M.air * H, Math.max(0, top - cur));
    const m = Math.max(hs, top); v[0] += ux * add; v[2] += uz * add;
    // turn sideways speed into the wished direction, never gain speed from it
    const sx = v[0] - ux * (v[0] * ux + v[2] * uz), sz = v[2] - uz * (v[0] * ux + v[2] * uz); v[0] -= sx * 2.2 * H; v[2] -= sz * 2.2 * H;
    const n = Math.sqrt(v[0] * v[0] + v[2] * v[2]); if (n > m) { v[0] *= m / n; v[2] *= m / n; }
  }

  // jumps: ground (with coyote time), wall kick, second jump, then hover
  if (jumpNow) {
    if (b.hook === 2) { b.jbuf = 0; unhook(b, false); v[1] = Math.max(v[1], 0) * 0.5 + 6; b.ev |= EV.JUMP; b.coyote = 0; }
    else if (b.coyote > 0) {
      if (!(wallHitNear(b, ux, uz, wl) && tryMantle(b))) { b.jumps = 0; takeoff(b); v[1] = M.jump + Math.max(0, Math.min(3, b.landV)) * 0.5; b.ev |= EV.JUMP; }
      b.jbuf = 0; b.coyote = 0;
      if (b.mantle > 0) return;
    } else if (b.wallT < 0.12 && b.walls < 1) {
      b.jbuf = 0; b.walls++; const into = -(ux * b.wn[0] + uz * b.wn[1]), k = into > 0.4 ? 0.35 : 1;
      const s = v[0] * b.wn[0] + v[2] * b.wn[1]; v[0] += b.wn[0] * (M.wallOut * k - Math.min(0, s)); v[2] += b.wn[1] * (M.wallOut * k - Math.min(0, s));
      v[1] = M.wallUp; b.ev |= EV.WALL; b.wallT = 9;
    } else if (b.jumps < 1) {
      b.jbuf = 0; b.jumps++; v[1] = M.jump2 + Math.max(0, v[1]) * 0.15; b.ev |= EV.JET;
      if (wl > 0.1) { const c = v[0] * ux + v[2] * uz; if (c < 4.5) { v[0] += ux * (4.5 - c) * 0.6; v[2] += uz * (4.5 - c) * 0.6; } }
    } else if (b.fuel > 0 && !b.hover) { b.jbuf = 0; b.hover = true; b.ev |= EV.HOVER; }
  }
  b.coyote = down(b.coyote, H);

  // grapple
  if (b.hbuf > 0) {
    b.hbuf = down(b.hbuf, H);
    if (b.hook) { b.hbuf = 0; unhook(b, false); }
    else if (b.hookWait <= 0) {
      b.hbuf = 0; eyeOf(b, hkO);
      if (inp.gp) { hkD[0] = inp.gp[0] - hkO[0]; hkD[1] = inp.gp[1] - hkO[1]; hkD[2] = inp.gp[2] - hkO[2]; const l = Math.sqrt(hkD[0] ** 2 + hkD[1] ** 2 + hkD[2] ** 2) || 1; hkD[0] /= l; hkD[1] /= l; hkD[2] /= l; }
      else dirOf(b.h, b.pitch, hkD);
      const r = ray(hkO, hkD, M.hookMax, hkR);
      b.ev |= EV.HOOK;
      if (r && r.surf !== 'water') { b.hook = 1; b.hookT = r.t / M.hookFly; for (let i = 0; i < 3; i++) b.hp[i] = hkO[i] + hkD[i] * (r.t - 0.05); b.hookLen = r.t; b.stuck = 0; }
      else b.hookWait = 0.35;
      gather(p[0], p[2], R + 0.9);
    }
  }
  let g = GRAV;
  if (b.hook === 1) { b.hookT -= H; if (b.hookT <= 0) { b.hook = 2; b.hookT = 0; b.ev |= EV.HIT_HOOK; if (b.ground) { v[1] = Math.max(v[1], 3.2); takeoff(b); } } }
  else if (b.hook === 2) {
    b.hookT += H;
    const dx = b.hp[0] - p[0], dy = b.hp[1] - (p[1] + 0.9), dz = b.hp[2] - p[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const c = (v[0] * dx + v[1] * dy + v[2] * dz) / l, a = Math.min(M.hookPull * H, Math.max(0, M.hookV - c));
    v[0] += dx / l * a + wx * 14 * H; v[1] += dy / l * a; v[2] += dz / l * a + wz * 14 * H;
    if (l < b.hookLen) b.hookLen = l;
    else if (c < 0) { v[0] -= dx / l * c; v[1] -= dy / l * c; v[2] -= dz / l * c; }   // tight rope: swing
    if (b.ground) { if (v[1] > 0.15) takeoff(b); else v[1] = 0; }        // lifted off, or dragged along the floor
    b.stuck = c < 1.5 ? b.stuck + H : 0; g *= 0.35;
    if (l < 1.5 || b.hookT > M.hookT || b.stuck > 0.4) unhook(b, dy > -0.6 && l < 3.2);
  }

  // gravity and hover
  if (b.hover) { b.fuel -= H; if (b.fuel <= 0) { b.fuel = 0; b.hover = false; } else { v[1] += Math.max(-GRAV * H, Math.min(60 * H, M.hoverV - v[1])); g = 0; } }
  const flat = Math.sqrt(v[0] * v[0] + v[2] * v[2]); if (flat > M.flatMax) { v[0] *= M.flatMax / flat; v[2] *= M.flatMax / flat; }
  if (b.dashT > 0 && !b.ground) g *= 0.15;
  if (!b.ground) { v[1] -= g * H; if (v[1] < -M.fallMax) v[1] = -M.fallMax; b.air += H; }
  move(b, ux, uz, wl);

  // edge of the play area and the sea
  if (p[0] < B.x0) { p[0] = B.x0; v[0] = 0; } else if (p[0] > B.x1) { p[0] = B.x1; v[0] = 0; }
  if (p[2] < B.z0) { p[2] = B.z0; v[2] = 0; } else if (p[2] > B.z1) { p[2] = B.z1; v[2] = 0; }
  if (p[1] > B.y1) { p[1] = B.y1; if (v[1] > 0) v[1] = 0; }
  if (p[1] < SEA - 0.4) { b.out = true; b.hook = 0; b.ev |= EV.OUT; v[0] = v[1] = v[2] = 0; }
}
function takeoff(b) { b.ground = false; b.slide = false; b.air = 0; b.takeY = b.p[1]; b.takeP[0] = b.p[0]; b.takeP[1] = b.p[1]; b.takeP[2] = b.p[2]; }
function land(b, f, i) {
  const v = b.v[1]; b.landV = v; b.ground = true; b.jumps = 0; b.walls = 0; b.fuel = MOVE.fuel; b.hover = false; b.v[1] = 0; b.p[1] = f;
  if (b.air > 0.06) b.ev |= EV.LAND; if (i >= 0) b.surf = SURFS[surfI[i]];
  b.landHit = -v; b.air = 0; b.landV = 0;
}
// is the body pressed against a wall it is steering into?
function wallHitNear(b, ux, uz, wl) {
  if (wl < 0.2) return false; const p = b.p;
  pushOut(p[0] + ux * 0.12, p[2] + uz * 0.12, p[1], p[1] + b.tall);
  if (!wallHit || ux * wallNX + uz * wallNZ > -0.35) return false;
  b.wn[0] = wallNX; b.wn[1] = wallNZ; b.mTop = wallTop; return true;
}
/** Climb onto the ledge in front if it is low enough and there is room. */
function tryMantle(b) {
  const p = b.p, top = b.mTop, dy = top - p[1]; if (dy <= STEP || dy > MOVE.mantle + 0.02 || b.hook === 2) return false;
  const x = p[0] - b.wn[0] * (R + 0.16), z = p[2] - b.wn[1] * (R + 0.16), y = top + 0.002;
  // the way: straight up, then in
  if (ceilAt(p[0], p[2], p[1] + b.tall) < y + b.tall) return false;
  let tall = b.tall;
  if (blocked(x, z, y, y + tall, 0.001) || ceilAt(x, z, y + STEP + 0.1) < y + tall) return false;
  if (blocked(p[0], p[2], y, y + tall, 0.004)) return false;
  const f = floorAt(x, z, y, 0.05); if (f < top - 0.05) return false;
  const mxx = (p[0] + x) / 2, mzz = (p[2] + z) / 2; if (blocked(mxx, mzz, y, y + tall, 0.004)) return false;
  for (let i = 0; i < 3; i++) b.mFrom[i] = p[i]; b.mTo[0] = x; b.mTo[1] = Math.max(f, top); b.mTo[2] = z;
  const s = Math.max(3.6, Math.min(7.4, Math.sqrt(b.v[0] ** 2 + b.v[2] ** 2))); b.mV[0] = -b.wn[0] * s; b.mV[2] = -b.wn[1] * s;
  if (b.ground) takeoff(b); b.mDur = 0.13 + 0.16 * dy / MOVE.mantle; b.mantle = b.mDur; b.slide = false; b.hover = false; b.ev |= EV.MANTLE;
  return true;
}
function doMantle(b) {
  b.mantle = down(b.mantle, H); const k = 1 - b.mantle / b.mDur, up = Math.min(1, k / 0.6), inn = Math.max(0, (k - 0.6) / 0.4), e = 1 - (1 - up) * (1 - up);
  const p = b.p, a = b.mFrom, c = b.mTo; b.air += H;
  p[0] = a[0] + (c[0] - a[0]) * inn; p[2] = a[2] + (c[2] - a[2]) * inn; p[1] = a[1] + (c[1] - a[1]) * e;
  b.v[0] = b.v[2] = 0; b.v[1] = 0;
  if (b.mantle <= 0) { p[1] = c[1]; b.v[0] = b.mV[0]; b.v[2] = b.mV[2]; gather(p[0], p[2], R + 0.1); floorAt(p[0], p[2], p[1], 0.05); land(b, c[1], floorI); b.coyote = MOVE.coyote; }
}

/** Move with collisions: small sub-moves, slide along walls, ride steps and ramps, never end inside a solid. */
function move(b, ux, uz, wl) {
  const v = b.v, p = b.p, far = Math.max(Math.abs(v[0]), Math.abs(v[2])) * H, n = Math.max(1, Math.ceil(far / 0.14)), h = H / n;
  for (let s = 0; s < n; s++) {
    const ox = p[0], oz = p[2], feet = p[1];
    let x = ox + v[0] * h, z = oz + v[2] * h;
    if (!pushOut(x, z, feet, feet + b.tall)) {
      // no free place: stay. If even the old place is taken (bad spawn), climb out upwards.
      if (blocked(ox, oz, feet, feet + b.tall, 0.02)) { p[1] += 0.06; v[0] = v[1] = v[2] = 0; return; }
      x = ox; z = oz; v[0] = v[2] = 0;
    } else {
      x = pushX; z = pushZ;
      if (wallHit) {
        const into = v[0] * wallNX + v[2] * wallNZ; if (into < 0) { v[0] -= wallNX * into; v[2] -= wallNZ * into; }
        b.wallT = 0; b.wn[0] = wallNX; b.wn[1] = wallNZ; b.mTop = wallTop;
        if (b.dashT > 0 && into < -8) b.dashT = 0;
      }
    }
    // vertical
    let y = feet + v[1] * h; const f = floorAt(x, z, feet, STEP), top = ceilAt(x, z, feet + b.tall);
    if (b.ground) {
      if (f >= feet - STEP - 0.01) y = f; // stay glued to steps and ramps
      else { takeoff(b); b.coyote = MOVE.coyote; }
    } else if (y <= f) y = f;
    if (y + b.tall > top) {
      if (y > feet && f > feet) { // stepping up would hit the ceiling: do not go there
        x = ox; z = oz; y = feet; v[0] = v[2] = 0; if (v[1] > 0) v[1] = 0; if (!b.ground) { const g = floorAt(x, z, feet, STEP); if (g > -1e8 && feet <= g) land(b, feet, floorI); }
      } else { y = Math.min(feet, top - b.tall) < feet - 0.05 ? feet : top - b.tall; if (v[1] > 0) v[1] = 0; }
      p[0] = x; p[1] = y; p[2] = z; continue;
    }
    if (y > feet + 0.03 && y > feet + v[1] * h + 0.02) b.lift = Math.max(-0.4, b.lift - (y - feet - Math.max(0, v[1] * h)));
    else if (b.ground && y < feet - 0.05) b.lift = Math.min(0.4, b.lift + feet - y);
    if (b.ground) { b.landV = (y - feet) / h; if (floorI >= 0) b.surf = SURFS[surfI[floorI]]; b.coyote = MOVE.coyote; }
    else if (y === f && v[1] <= 0) { land(b, f, floorI); b.coyote = MOVE.coyote; }
    p[0] = x; p[1] = y; p[2] = z;
  }
  // pull up onto a ledge when steering into it in the air
  if (!b.ground && b.wallT === 0 && wl > 0.2 && v[1] < 5 && ux * b.wn[0] + uz * b.wn[1] < -0.35) { gather(p[0], p[2], R + 0.9); tryMantle(b); }
}

// ------------------------------------------------------------------ hit volumes
// [part, from(right, up, forward), to(right, up, forward), radius]. Tuned so both kinds show the same area from every side.
export const HULL = {
  hands: {
    stand: [['head', 0, 1.62, 0.04, 0, 1.68, 0.04, 0.125], ['torso', 0, 1.032, 0, 0, 1.3, 0.026, 0.255], ['arm', 0, 1.252, 0.156, 0, 1.316, 0.398, 0.082], ['legs', 0, 0.173, 0, 0, 0.8, -0.013, 0.215]],
    crouch: [['head', 0, 1.02, 0.03, 0, 1.08, 0.03, 0.125], ['torso', 0, 0.5, 0, 0, 0.755, 0, 0.25], ['legs', 0, 0.36, 0, 0, 0.36, 0.46, 0.08], ['legs', 0, 0.28, 0, 0, 0.34, 0, 0.29]],
  },
  link: {
    stand: [['head', 0, 1.33, 0.02, 0, 1.39, 0.02, 0.125], ['torso', 0, 0.745, -0.03, 0, 1.053, 0.03, 0.255], ['chair', 0, 0.381, 0.022, 0, 0.388, 0.005, 0.354], ['legs', 0, 0.403, 0.294, 0, 0.393, 0.525, 0.086]],
    crouch: [['head', 0, 1.02, 0.03, 0, 1.08, 0.03, 0.125], ['torso', 0, 0.5, 0, 0, 0.758, 0, 0.247], ['chair', 0, 0.262, 0, 0, 0.335, 0, 0.295], ['legs', 0, 0.36, 0, 0, 0.35, 0.5, 0.08]],
  },
};
let capT = 0;
/** Ray against a capsule; entry distance in capT. */
function capsule(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, r) {
  const bax = bx - ax, bay = by - ay, baz = bz - az, oax = ox - ax, oay = oy - ay, oaz = oz - az;
  const bb = bax * bax + bay * bay + baz * baz, bd = bax * dx + bay * dy + baz * dz, bo = bax * oax + bay * oay + baz * oaz;
  const rd = dx * oax + dy * oay + dz * oaz, oo = oax * oax + oay * oay + oaz * oaz;
  const a = bb - bd * bd, b = bb * rd - bo * bd, c = bb * oo - bo * bo - r * r * bb;
  let y = bo + 0 * a;
  if (a > 1e-9) {
    const h = b * b - a * c; if (h < 0) return false;
    const t = (-b - Math.sqrt(h)) / a; y = bo + t * bd;
    if (y > 0 && y < bb) { capT = t; return t >= 0; }
  } else y = bd > 0 ? 0 : bb;
  const px = y <= 0 ? oax : ox - bx, py = y <= 0 ? oay : oy - by, pz = y <= 0 ? oaz : oz - bz;
  const e = dx * px + dy * py + dz * pz, h = e * e - (px * px + py * py + pz * pz - r * r); if (h < 0) return false;
  capT = -e - Math.sqrt(h); return capT >= 0;
}
const bodyHit = { t: 0, part: '' };
/** Nearest hit of a ray on a body: {t, part} (shared object) or null. d unit length. b needs only {kind,p,h,crouch,face?}. */
export function hitBody(b, o, d, max = 400) {
  // quick reject: distance of the ray to the middle
  const mx = b.p[0] - o[0], my = b.p[1] + 0.9 - o[1], mz = b.p[2] - o[2], k = mx * d[0] + my * d[1] + mz * d[2];
  const near2 = mx * mx + my * my + mz * mz - k * k; if (near2 > 1.7 || k < -1.4 || k > max + 1.4) return null;
  const hull = HULL[b.kind][b.crouch ? 'crouch' : 'stand'], h = b.kind === 'link' && b.face !== undefined ? b.face : b.h, s = Math.sin(h), c = Math.cos(h);
  let best = max, part = '';
  for (let i = 0; i < hull.length; i++) {
    const q = hull[i], f = q[0] === 'head' || q[0] === 'torso' || q[0] === 'arm' ? b.h : h, fs = f === h ? s : Math.sin(f), fc = f === h ? c : Math.cos(f);
    if (capsule(o[0], o[1], o[2], d[0], d[1], d[2],
      b.p[0] - fc * q[1] + fs * q[3], b.p[1] + q[2], b.p[2] + fs * q[1] + fc * q[3],
      b.p[0] - fc * q[4] + fs * q[6], b.p[1] + q[5], b.p[2] + fs * q[4] + fc * q[6], q[7]) && capT < best) { best = capT; part = q[0]; }
  }
  if (!part) return null; bodyHit.t = best; bodyHit.part = part; return bodyHit;
}

// ------------------------------------------------------------------ guns
// Times in seconds, angles in radians. pen = budget in "metres of cargo box"; see HARD.
export const GUNS = {
  longhorn: {
    id: 'longhorn', name: 'LONGHORN .338', slot: 1, mode: 'bolt', mag: 5, vel: 850, pen: 1.1, pierce: 3,
    fireDt: 1.05, boltDelay: 0.16, bolt: 0.89, reload: 2.9, reloadEmpty: 3.4, scopeIn: 0.22, swap: 0.45,
    hip: 0.02, ads: 0, moveSpread: 0.0035, airSpread: 0.0025, moveAds: 0.0008, airAds: 0.0012,
    fov: 16, fov2: 8, kick: 0.055, kickSide: 0.012, settle: 0.42, adsMove: 3.4,
    dmg: { head: 200, torso: 110, arm: 80, legs: 80, chair: 80 }, sound: 90,
  },
  dmr: {
    id: 'dmr', name: 'DMR-10', slot: 2, mode: 'semi', mag: 10, vel: 760, pen: 0.5, pierce: 1,
    fireDt: 0.2, bolt: 0, boltDelay: 0, reload: 2.1, reloadEmpty: 2.6, scopeIn: 0.19, swap: 0.4,
    hip: 0.02, ads: 0.0005, moveSpread: 0.004, airSpread: 0.004, moveAds: 0.0012, airAds: 0.002,
    fov: 28, fov2: 18, kick: 0.021, kickSide: 0.007, settle: 0.24, adsMove: 3.9,
    dmg: { head: 110, torso: 55, arm: 50, legs: 50, chair: 50 }, sound: 80,
  },
  rattler: {
    id: 'rattler', name: 'RATTLER 9', slot: 3, mode: 'semi', mag: 12, vel: 390, pen: 0.15, pierce: 1,
    fireDt: 0.13, bolt: 0, boltDelay: 0, reload: 1.35, reloadEmpty: 1.7, scopeIn: 0.12, swap: 0.28,
    hip: 0.011, ads: 0.003, moveSpread: 0.003, airSpread: 0.004, moveAds: 0.001, airAds: 0.002,
    fov: 52, fov2: 52, kick: 0.018, kickSide: 0.006, settle: 0.18, adsMove: 4.6,
    dmg: { head: 50, torso: 34, arm: 34, legs: 34, chair: 34 }, sound: 60,
  },
};
export const HP = 100;
export const BULLET_G = 9.81;
// how hard a material is to shoot through, per metre of thickness
const HARD = { steel: 3.4, deck: 6, glass: 0.6, rubber: 1.2, cargo: 1, water: 1e9 };

/** Small seeded random generator (mulberry32): const r = rng(7); r() -> 0..1 */
export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** Cone radius (radians) now. k = scope-in progress 0..1; from .85 on it is a full scoped shot (quick-scope). */
export function spreadOf(gun, b, k) {
  const g = typeof gun === 'string' ? GUNS[gun] : gun, s = Math.min(1, Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]) / MOVE.sprint), air = b.ground ? 0 : 1;
  const hip = g.hip * (b.crouch && b.ground ? 0.8 : 1) + g.moveSpread * s + g.airSpread * air, ads = g.ads + g.moveAds * s + g.airAds * air;
  const e = k >= 0.85 ? 1 : k <= 0 ? 0 : k / 0.85; return hip + (ads - hip) * e * e;
}
/** Direction of a shot: view direction plus random cone. rand = () => 0..1 */
export function aimDir(h, pitch, spread, rand, out = [0, 0, 0]) {
  dirOf(h, pitch, out); if (!(spread > 0)) return out;
  const a = rand() * 6.283185307, r = spread * Math.sqrt(rand()), c = Math.cos(h), s = Math.sin(h), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const x = Math.cos(a) * r, y = Math.sin(a) * r;            // right = (-c,0,s), up = (-s*sp, cp, -c*sp)
  out[0] += -c * x - s * sp * y; out[1] += cp * y; out[2] += s * x - c * sp * y;
  const l = Math.sqrt(out[0] ** 2 + out[1] ** 2 + out[2] ** 2); out[0] /= l; out[1] /= l; out[2] /= l; return out;
}
/** Damage of a hit. power = what the bullet has left after walls and bounces (1 = clean). */
export const damage = (gun, part, power = 1) => Math.round((typeof gun === 'string' ? GUNS[gun] : gun).dmg[part] * (0.45 + 0.55 * power));

/** A bullet in flight. o = the shooter's eye (the visible tracer may start at the muzzle), d = unit direction. */
export function newShot(o, d, gun, owner = '') {
  const g = typeof gun === 'string' ? GUNS[gun] : gun;
  return {
    gun: g.id, owner, o: [o[0], o[1], o[2]], p: [o[0], o[1], o[2]], v: [d[0] * g.vel, d[1] * g.vel, d[2] * g.vel],
    t: 0, dist: 0, pen: g.pen, power: 1, walls: 0, bounces: 0, tags: 0, dead: false, debt: 0, hits: [],
    marks: [],              // surfaces it went through or bounced off: {p, n, surf, exit}; the caller draws and empties them
  };
}
const sD = [0, 0, 0], sR = { t: 0, n: [0, 0, 0], surf: '', i: -1, exit: 0 };
function hitDrone(m, o, d, max) {
  const x = o[0] - m.p[0], y = o[1] - m.p[1], z = o[2] - m.p[2], r = m.r || 0.35, e = x * d[0] + y * d[1] + z * d[2], h = e * e - (x * x + y * y + z * z - r * r);
  if (h < 0) return -1; const t = -e - Math.sqrt(h); return t >= 0 && t <= max ? t : -1;
}
/**
 * Fly on for dt. targets = [{id, body} | {id, drone:true, p, r}] (skip those with alive === false and the owner).
 * Returns null or {kind:'world'|'player'|'drone', id, part, p, n, surf, power, walls, bounces, dist, t}.
 * After a player/drone hit the bullet may fly on (s.dead tells), so keep calling until s.dead.
 */
export function stepShot(s, dt, targets) {
  if (s.dead) return null;
  let left = dt + s.debt; s.debt = 0;
  for (let guard = 0; left > 1e-9 && guard < 200; guard++) {
    const h = Math.min(left, H), v = s.v, ox = v[0] * h, oy = v[1] * h - 0.5 * BULLET_G * h * h, oz = v[2] * h, l = Math.sqrt(ox * ox + oy * oy + oz * oz);
    sD[0] = ox / l; sD[1] = oy / l; sD[2] = oz / l;
    const w = ray(s.p, sD, l, sR); let best = w ? w.t : l, who = null, part = '';
    if (targets) for (let i = 0; i < targets.length; i++) {
      const m = targets[i]; if (m.alive === false || m.id === s.owner || s.hits.includes(m.id)) continue;
      if (m.drone) { const t = hitDrone(m, s.p, sD, best); if (t >= 0) { best = t; who = m; part = 'drone'; } }
      else { const r = hitBody(m.body, s.p, sD, best); if (r) { best = r.t; who = m; part = r.part; } }
    }
    const k = best / l; advance(s, best, h * k); left -= h * k;
    if (who) {
      s.hits.push(who.id); s.tags++; if (s.tags >= (GUNS[s.gun].pierce || 1)) s.dead = true; s.debt = s.dead ? 0 : left;
      return { kind: who.drone ? 'drone' : 'player', id: who.id, part, p: s.p.slice(), n: [-sD[0], -sD[1], -sD[2]], surf: '', power: s.power, walls: s.walls, bounces: s.bounces, dist: s.dist, t: s.t };
    }
    if (w) {
      const n = w.n, dot = sD[0] * n[0] + sD[1] * n[1] + sD[2] * n[2], water = w.i < 0; let thick = w.exit - w.t, cost = thick * (HARD[w.surf] || 2);
      // solids that overlap or touch count together
      for (let i = w.i, g = 0; !water && cost <= s.pen && g < 12; g++) {
        const e = thick + 2e-4; i = solidAt(s.p[0] + sD[0] * e, s.p[1] + sD[1] * e, s.p[2] + sD[2] * e, i); if (i < 0) break;
        raySolid(i, s.p[0], s.p[1], s.p[2], sD[0], sD[1], sD[2]); const more = Math.max(0, rT1 - thick); cost += more * (HARD[SURFS[surfI[i]]] || 2); thick = Math.max(thick, rT1) + 1e-5;
      }
      if (cost <= s.pen) { // straight through
        s.marks.push({ p: s.p.slice(), n: n.slice(), surf: w.surf, exit: false });
        s.pen -= cost; s.power = Math.max(0.2, s.power - 0.5 * cost / GUNS[s.gun].pen); s.walls++;
        const sp = Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2), e = thick + 1e-4; advance(s, e, e / sp); left -= e / sp;
        s.marks.push({ p: s.p.slice(), n: [sD[0], sD[1], sD[2]], surf: w.surf, exit: true }); continue;
      }
      if (s.bounces < 1 && w.surf !== 'water' && w.surf !== 'glass' && -dot < 0.21) { // shallow angle: ricochet once
        s.marks.push({ p: s.p.slice(), n: n.slice(), surf: w.surf, exit: false }); s.bounces++; s.power *= 0.95;
        const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; for (let i = 0; i < 3; i++) { v[i] = (v[i] - 1.85 * vn * n[i]) * 0.72; s.p[i] += n[i] * 2e-4; } continue;
      }
      s.dead = true; return { kind: 'world', id: '', part: '', p: s.p.slice(), n: n.slice(), surf: w.surf, power: s.power, walls: s.walls, bounces: s.bounces, dist: s.dist, t: s.t };
    }
    if (s.t > 2.5 || s.dist > 900) { s.dead = true; return null; }
  }
  return null;
}
function advance(s, len, h) { s.p[0] += sD[0] * len; s.p[1] += sD[1] * len; s.p[2] += sD[2] * len; s.v[1] -= BULLET_G * h; s.t += h; s.dist += len; }
/** Fly a whole shot at once (server check, bots). Returns the first player/drone hit, else the world hit or null. */
export function trace(o, d, gun, targets, owner = '') { const s = newShot(o, d, gun, owner); let r = null; for (let i = 0; i < 400 && !s.dead && !r; i++) r = stepShot(s, 1 / 60, targets); return r; }

setWorld(DECK);
