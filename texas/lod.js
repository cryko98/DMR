/* Rolln Texas — cheaper versions of a model: fewer triangles over the same points, and a rough one just for the shadow */
import * as THREE from 'three';
/* points that share a cell of the grid become one point. same(i) keeps parts apart that must not melt together */
export function coarse(geo, cell, same = () => 0, index = geo.index.array) {
  const p = geo.attributes.position, rep = new Map(), at = new Int32Array(p.count).fill(-1), sum = new Map(), key = (i) => Math.round(p.getX(i) / cell) + ',' + Math.round(p.getY(i) / cell) + ',' + Math.round(p.getZ(i) / cell) + ',' + same(i), keys = [];
  for (const i of index) { if (keys[i]) continue; const k = keys[i] = key(i), s = sum.get(k) || sum.set(k, [0, 0, 0, 0]).get(k); s[0] += p.getX(i); s[1] += p.getY(i); s[2] += p.getZ(i); s[3]++; }
  keys.forEach((k, i) => { const s = sum.get(k), d = Math.hypot(p.getX(i) - s[0] / s[3], p.getY(i) - s[1] / s[3], p.getZ(i) - s[2] / s[3]), r = rep.get(k); if (!r || d < r[1]) rep.set(k, [i, d]); }); keys.forEach((k, i) => { at[i] = rep.get(k)[0]; });
  const out = [], seen = new Set(); for (let t = 0; t < index.length; t += 3) { const a = at[index[t]], b = at[index[t + 1]], c = at[index[t + 2]]; if (a === b || b === c || a === c) continue; const q = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b], k = q.join(); if (seen.has(k)) continue; seen.add(k); out.push(a, b, c); } return out;
}
/* a small geometry of its own, with only the points it uses */
export function small(geo, cell, same) {
  const ix = coarse(geo, cell, same), map = new Map(), I = ix.map((i) => map.get(i) ?? (map.set(i, map.size), map.size - 1)), g = new THREE.BufferGeometry(); for (const n in geo.attributes) { const a = geo.attributes[n], s = a.itemSize, o = new Float32Array(map.size * s); for (const [i, j] of map) for (let k = 0; k < s; k++) o[j * s + k] = a.getComponent(i, k); g.setAttribute(n, new THREE.BufferAttribute(o, s)); } g.setIndex(I); return g;
}
/* the picture draws the first part of the index, the shadow only the second */
export function shadowPart(mesh, rough) {
  const g = mesh.geometry, n = g.index.count, all = new Uint32Array(n + rough.length); all.set(g.index.array); all.set(rough, n); g.setIndex(new THREE.BufferAttribute(all, 1)); g.setDrawRange(0, n);
  mesh.onBeforeShadow = () => g.setDrawRange(n, rough.length); mesh.onAfterShadow = () => g.setDrawRange(0, n); return mesh;
}
/* a building's shadow needs its walls and roofs, not the road, the skirting or the door knobs */
export function bulk(geo, least = .3) {
  const p = geo.attributes.position, ix = geo.index.array, out = []; for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (Math.max(p.getY(a), p.getY(b), p.getY(c)) < .4) continue; const x1 = p.getX(b) - p.getX(a), y1 = p.getY(b) - p.getY(a), z1 = p.getZ(b) - p.getZ(a), x2 = p.getX(c) - p.getX(a), y2 = p.getY(c) - p.getY(a), z2 = p.getZ(c) - p.getZ(a); if (Math.hypot(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2) / 2 > least) out.push(a, b, c); } return out;
}
/* glue a second model onto the points of the first; gives back its triangles */
export function graft(g, o) { const n = g.attributes.position.count; for (const k of ['position', 'normal', 'color', 'aP']) { const a = g.attributes[k], b = o.attributes[k], s = a.itemSize, f = new Float32Array((n + b.count) * s); f.set(a.array); f.set(b.array, n * s); g.setAttribute(k, new THREE.BufferAttribute(f, s)); } return Array.from(o.index.array, (i) => i + n); }
