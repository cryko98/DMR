/* Rolln Texas — the map as plain numbers: roads, blocks, places, colliders. No drawing in here. */
export const X = [-400, -290, -190, -95, 0, 95, 190, 300, 420], Z = [-380, -270, -170, -80, 10, 100, 190, 280, 400];
/* half of the road, kerb to kerb */
export const XW = [5.5, 7, 7, 7, 11, 7, 7, 6, 5.5], ZW = [5.5, 6, 7, 7, 11, 7, 7, 6, 5.5];
export const WALK = 3.2, MAP = 1100, CX = 10, CZ = 10, LIMIT = 540;
export const BAYOU = [205, 265];
/* which pieces of road exist */
export const vRoad = (i, j) => !(j === 6 && ![0, 1, 4, 6, 8].includes(i)) && !(j === 7 && ![0, 3, 6, 8].includes(i)) && !(i === 7 && j < 2);
export const hRoad = (i, j) => !(j === 1 && i > 5);
export const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* D downtown, M mid town, S honky-tonk strip, H homes, W west side, I industry */
export function district(c, r) {
  if (r < 2) return 'H'; if (c > 5) return 'I'; if (c === 0 || (c === 1 && r < 4)) return 'W'; if ((c === 1 || c === 2) && r >= 4) return 'S';
  if ((c === 3 || c === 4) && r < 5) return 'D'; if ((c === 2 && r === 3) || (c === 5 && r < 4)) return 'D'; return 'M';
}
export const blocks = [];
for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) { if (c > 5 && r < 2) continue; blocks.push({ c, r, d: district(c, r), x0: X[c] + XW[c], x1: X[c + 1] - XW[c + 1], z0: Z[r] + ZW[r], z1: Z[r + 1] - ZW[r + 1] }); }
export const OIL = { x0: 190 + 7, x1: 420 - 5.5, z0: -380 + 5.5, z1: -170 - 7 };
export const RANCH = [{ x0: -394.5, x1: -102, z0: 286, z1: 394.5 }, { x0: -88, x1: 183, z0: 286, z1: 394.5 }, { x0: 197, x1: 414.5, z0: 286, z1: 394.5 }];

/* Tall Pines, the forest west of town */
export const FOREST = { x0: -522, x1: -407, z0: -372, z1: -16 }, TRAIL = [[-403, -56], [-428, -56], [-452, -68], [-478, -92], [-486, -122], [-466, -150], [-440, -172], [-436, -200], [-458, -224], [-488, -244], [-494, -274], [-470, -300], [-440, -316], [-403, -322]], CLEAR = [[-476, -100, 14], [-441, -186, 15], [-486, -258, 15], [-456, -308, 12]], POND = [-505, -186, 9];
export const inForest = (x, z, p = 0) => x > FOREST.x0 - p && x < FOREST.x1 + p && z > FOREST.z0 - p && z < FOREST.z1 + p;
export function trailAt(x, z) { let b = null; for (let i = 0; i < TRAIL.length - 1; i++) { const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z); if (!b || d < b.d) b = { d, i, x: px, z: pz }; } return b; }
export const trailD = (x, z) => trailAt(x, z).d;

/* crossings and the lanes between them */
export const NX = X.length, NZ = Z.length, node = (i, j) => j * NX + i, nodeX = (n) => X[n % NX], nodeZ = (n) => Z[(n / NX) | 0];
export const links = Array.from({ length: NX * NZ }, () => []);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { if (i + 1 < NX && hRoad(i, j)) { links[node(i, j)].push(node(i + 1, j)); links[node(i + 1, j)].push(node(i, j)); } if (j + 1 < NZ && vRoad(i, j)) { links[node(i, j)].push(node(i, j + 1)); links[node(i, j + 1)].push(node(i, j)); } }
export const halfOf = (a, b) => (a % NX === b % NX ? XW[a % NX] : ZW[(a / NX) | 0]);
/* cars drive on the right; lane 0 is the one by the kerb */
export const laneOff = (a, b, lane = 0) => { const h = halfOf(a, b); return h > 10 ? (lane ? 2.4 : 6.2) : h > 6.5 ? 2.5 : 2.6; };
export function route(x0, z0, x1, z1) {
  /* shortest way over the roads: from the nearest point of a road to the nearest point of a road */
  const s = snap(x0, z0), e = snap(x1, z1); if (!s || !e) return [[x1, z1]]; if (s.a === e.a && s.b === e.b) return [[s.x, s.z], [e.x, e.z], [x1, z1]];
  const D = new Float32Array(links.length).fill(1e9), P = new Int16Array(links.length).fill(-1), open = new Set(); const put = (n, d, p) => { if (d < D[n]) { D[n] = d; P[n] = p; open.add(n); } };
  const dist = (n, q) => Math.hypot(nodeX(n) - q.x, nodeZ(n) - q.z); put(s.a, dist(s.a, s), -1); put(s.b, dist(s.b, s), -1);
  while (open.size) { let n = -1; for (const k of open) if (n < 0 || D[k] < D[n]) n = k; open.delete(n); for (const m of links[n]) put(m, D[n] + Math.abs(nodeX(n) - nodeX(m)) + Math.abs(nodeZ(n) - nodeZ(m)), n); }
  let n = D[e.a] + dist(e.a, e) < D[e.b] + dist(e.b, e) ? e.a : e.b; const out = [[x1, z1], [e.x, e.z]]; while (n >= 0) { out.push([nodeX(n), nodeZ(n)]); n = P[n]; } out.push([s.x, s.z]); return out.reverse();
}
export function snap(x, z) { let best = null, bd = 1e9; for (let n = 0; n < links.length; n++) for (const m of links[n]) { if (m < n) continue; const ax = nodeX(n), az = nodeZ(n), bx = nodeX(m), bz = nodeZ(m), px = clamp(x, Math.min(ax, bx), Math.max(ax, bx)), pz = clamp(z, Math.min(az, bz), Math.max(az, bz)), d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { a: n, b: m, x: px, z: pz, d }; } } return best; }
export const onRoad = (x, z, pad = 0) => { const s = snap(x, z); return !!s && s.d < halfOf(s.a, s.b) + pad; };

/* everything solid, in a grid for quick look-ups */
const CELL = 20, grid = new Map(), key = (i, j) => i * 4096 + j;
export const solids = [];
export function solid(x0, x1, z0, z1, h, o = {}) { const b = { x0, x1, z0, z1, h, y: 0, ...o }; solids.push(b); for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = key(i + 2048, j + 2048); (grid.get(k) || grid.set(k, []).get(k)).push(b); } return b; }
const seen = new Set();
export function near(x, z, r, fn) { seen.clear(); for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const l = grid.get(key(i + 2048, j + 2048)); if (l) for (const b of l) if (!seen.has(b)) { seen.add(b); fn(b); } } }
/* pushes a circle out of the walls; returns the wall's direction if it touched one */
export function push(p, r, y = 0) {
  let hit = null; near(p.x, p.z, r, (b) => { if (b.off || y > b.h || y + 1.5 < b.y) return; const qx = clamp(p.x, b.x0, b.x1), qz = clamp(p.z, b.z0, b.z1); let dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz); if (d >= r) return;
    if (d < 1e-4) { const l = p.x - b.x0, q = b.x1 - p.x, t = p.z - b.z0, u = b.z1 - p.z, m = Math.min(l, q, t, u); dx = m === l ? -1 : m === q ? 1 : 0; dz = dx ? 0 : m === t ? -1 : 1; p.x += dx * (m + r); p.z += dz * (m + r); } else { dx /= d; dz /= d; p.x += dx * (r - d); p.z += dz * (r - d); } hit = { nx: dx, nz: dz, b }; }); return hit;
}
/* how far can you see from a to b (0..1) */
export function clear(ax, ay, az, bx, by, bz, all) { let t = 1; const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 14); for (let s = 0; s < n; s++) near(ax + (bx - ax) * (s + .5) / n, az + (bz - az) * (s + .5) / n, 8, (b) => { if (b.off || (b.thin && !all)) return; let lo = 0, hi = 1; for (const [o, d, a, c] of [[ax, bx - ax, b.x0, b.x1], [ay, by - ay, b.y, b.h], [az, bz - az, b.z0, b.z1]]) { if (Math.abs(d) < 1e-6) { if (o < a || o > c) return; continue; } let p = (a - o) / d, q = (c - o) / d; if (p > q) [p, q] = [q, p]; lo = Math.max(lo, p); hi = Math.min(hi, q); if (lo > hi) return; } if (lo < t) t = lo; }); return t; }

/* jump ramps: x, z, heading, length, width, height */
export const ramps = [[-240, 235, 0, 0, 0, 0], [60, -45, 1.57, 9, 6, 2.6], [250, 150, 0, 9, 6, 2.8], [-60, 340, 1.57, 11, 7, 3.4], [340, 335, -1.57, 11, 7, 3.6], [-345, -120, 3.14, 9, 6, 2.6], [130, -300, 1.57, 9, 6, 2.6], [310, -215, 3.14, 11, 7, 3.4], [-470, 60, 3.14, 12, 8, 4]].slice(1);
export function rampAt(x, z) { for (const [rx, rz, h, l, w, H] of ramps) { const dx = x - rx, dz = z - rz, f = dx * Math.sin(h) + dz * Math.cos(h), s = dx * Math.cos(h) - dz * Math.sin(h); if (Math.abs(f) < l / 2 && Math.abs(s) < w / 2) return (f / l + .5) * H; } return 0; }
/* corners are round, and where there is a crossing the kerb comes down to the road */
export const KR = 2.4, crossNode = (i, j) => i > 0 && i < 8 && j > 0 && j < 7 && !(i > 5 && j < 2);
export function ground(x, z) {
  const q = rampAt(x, z); if (q > 0) return q;
  let i = 0; while (i < 7 && x > X[i + 1]) i++; let j = 0; while (j < 6 && z > Z[j + 1]) j++; if (j > 5 || (i > 5 && j < 2) || x < X[0] || z < Z[0] || x > X[8]) return 0;
  const d = Math.min(x - X[i] - XW[i], X[i + 1] - XW[i + 1] - x, z - Z[j] - ZW[j], Z[j + 1] - ZW[j + 1] - z); { const a = Math.min(x - X[i] - XW[i], X[i + 1] - XW[i + 1] - x), b = Math.min(z - Z[j] - ZW[j], Z[j + 1] - ZW[j + 1] - z), lo = Math.min(a, b), hi = Math.max(a, b); if (hi < KR) return .16 * clamp((KR - Math.hypot(KR - a, KR - b)) / .7 + .5, 0, 1); if (hi < KR + 2.8 && lo < KR && crossNode(x - X[i] < X[i + 1] - x ? i : i + 1, z - Z[j] < Z[j + 1] - z ? j : j + 1)) return .16 * clamp(lo / KR, 0, 1); } return .16 * clamp(d / .7 + .5, 0, 1);
}

/* places people talk about: door = where the chair stops */
export const PLACES = {
  bar: { n: 'The Rusty Spur', k: 'bar', x: -142, z: 91.5, face: 0, ico: 'B' },
  garage: { n: 'Boost Garage', k: 'garage', x: -240, z: 91.5, face: 0, ico: 'G' },
  home: { n: "Zach's place", k: 'home', x: -240, z: 109, face: Math.PI, ico: 'H' },
  oil: { n: 'Big Earl Oil Co.', k: 'oil', x: 232, z: -184, face: 0, ico: 'O' },
  ranch: { n: 'Two Moons Ranch', k: 'ranch', x: -250, z: 292, face: Math.PI, ico: 'R' },
  arena: { n: 'Lone Star Arena', k: 'arena', x: 47, z: 291, face: Math.PI, ico: 'A' },
  radio: { n: 'KRLN Radio', k: 'radio', x: -345, z: -278.5, face: 0, ico: 'K' },
  diner: { n: "Mabel's Diner", k: 'diner', x: -345, z: 91.5, face: 0, ico: 'D' },
  gas: { n: 'Lucky 7 Gas', k: 'gas', x: -345, z: 20, face: Math.PI, ico: 'F' },
  forest: { n: 'Tall Pines Lodge', k: 'forest', x: -428.5, z: -53, face: 0, ico: 'T' },
  bank: { n: 'Republic Trust', k: 'bank', x: 47, z: 23, face: Math.PI, ico: '$' },
};
