/* Rolln Texas — mesh builders: Slab melts walls, roads and roofs into one mesh per part of town, Prop does the same for small models */
import * as THREE from 'three';
import { T, cityMat, kitMat, solidMat } from './mat.js';

const col = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tn = new THREE.Vector3();
const CH = 120;
class Buf { constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.k = []; this.i = []; } }
export class Slab {
  constructor() { this.m = new Map(); this.here = null; }
  /* everything until the next at() lands in the part of town around this point */
  at(x, z) { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); this.here = this.m.get(k) || this.m.set(k, new Buf()).get(k); return this; }
  /* four corners, anticlockwise seen from outside. k = [type, seed, a, b]; uv in metres unless given */
  quad(p, color, k, uv) {
    const o = this.here, base = o.p.length / 3; a.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]); { const e = p[3] || p[2]; b.set(e[0] - p[0][0], e[1] - p[0][1], e[2] - p[0][2]); } n.crossVectors(a, b); if (n.lengthSq() < 1e-9) { b.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]); n.crossVectors(a, b); } n.normalize(); const L = a.length(), H = b.length(); col.set(color);
    p.forEach((q, i) => { o.p.push(q[0], q[1], q[2]); o.n.push(n.x, n.y, n.z); o.c.push(col.r, col.g, col.b); if (uv) o.u.push(uv[i][0], uv[i][1]); else { tn.copy(a).normalize(); const dx = q[0] - p[0][0], dy = q[1] - p[0][1], dz = q[2] - p[0][2]; const u = dx * tn.x + dy * tn.y + dz * tn.z; o.u.push(u, Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - u * u))); } o.k.push(k[0], k[1] || 0, k[2] || 0, k[3] || 0); });
    o.i.push(base, base + 1, base + 2); if (p.length > 3) o.i.push(base, base + 2, base + 3); return this;
  }
  flat(x0, x1, z0, z1, y, color, k) { return this.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], color, k); }
  /* four walls; wall(side) may return another surface. The windows always come out whole */
  walls(x0, x1, z0, z1, y0, y1, color, k, wall) {
    const S = [[x0, x1, z1, 0], [x1, x0, z0, 2], [z1, z0, x1, 1], [z0, z1, x0, 3]]; /* +z, -z, +x, -x */
    for (const [s, e, w, d] of S) { const o = wall?.(d) || {}, kk = o.k || k; if (o.skip) continue; const L = Math.abs(e - s), H = y1 - y0, t = kk[0], win = t > 0 && t < 4 || t === T.grid; const q = win ? [t, kk[1], H / Math.max(1, Math.round(H / kk[2])), L / Math.max(1, Math.round(L / kk[3]))] : kk; const P = (v, y) => (d % 2 ? [w, y, v] : [v, y, w]); this.quad([P(s, y0), P(e, y0), P(e, y1), P(s, y1)], o.c ?? color, q, [[0, 0], [L, 0], [L, H], [0, H]]); }
    return this;
  }
  box(x0, x1, z0, z1, y0, y1, color, k = [T.plain], top = null) { this.walls(x0, x1, z0, z1, y0, y1, color, k); const t = top || {}; this.flat(x0, x1, z0, z1, y1, t.c ?? color, t.k || (k[0] > 0 && k[0] < 4 ? [T.conc] : k)); if (y0 > .4 && !t.open) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], color, [T.conc]); return this; }
  /* pitched roof with its ridge along x (or z) */
  gable(x0, x1, z0, z1, y, h, color, alongX = true, wallC = color, over = .5, wk = [T.wood, 1]) {
    const q = (pts, c, k) => this.quad(pts, c, k); if (alongX) { const m = (z0 + z1) / 2, s = h / (z1 - m), a0 = x0 - over, a1 = x1 + over, d = over * s; q([[a0, y - d, z1 + over], [a1, y - d, z1 + over], [a1, y + h, m], [a0, y + h, m]], color, [T.tile]); q([[a1, y - d, z0 - over], [a0, y - d, z0 - over], [a0, y + h, m], [a1, y + h, m]], color, [T.tile]); q([[x1, y, z1], [x1, y, z0], [x1, y + h, m]], wallC, wk); q([[x0, y, z0], [x0, y, z1], [x0, y + h, m]], wallC, wk); q([[a0, y - d - .02, z1 + over], [a0, y + h - .02, m], [a1, y + h - .02, m], [a1, y - d - .02, z1 + over]], 0xe8e2d4, [T.plain]); q([[a1, y - d - .02, z0 - over], [a1, y + h - .02, m], [a0, y + h - .02, m], [a0, y - d - .02, z0 - over]], 0xe8e2d4, [T.plain]); }
    else { const m = (x0 + x1) / 2, s = h / (x1 - m), a0 = z0 - over, a1 = z1 + over, d = over * s; q([[x1 + over, y - d, a1], [x1 + over, y - d, a0], [m, y + h, a0], [m, y + h, a1]], color, [T.tile]); q([[x0 - over, y - d, a0], [x0 - over, y - d, a1], [m, y + h, a1], [m, y + h, a0]], color, [T.tile]); q([[x0, y, z1], [x1, y, z1], [m, y + h, z1]], wallC, wk); q([[x1, y, z0], [x0, y, z0], [m, y + h, z0]], wallC, wk); q([[x1 + over, y - d - .02, a1], [m, y + h - .02, a1], [m, y + h - .02, a0], [x1 + over, y - d - .02, a0]], 0xe8e2d4, [T.plain]); q([[x0 - over, y - d - .02, a0], [m, y + h - .02, a0], [m, y + h - .02, a1], [x0 - over, y - d - .02, a1]], 0xe8e2d4, [T.plain]); }
    return this;
  }
  build(parent) {
    const out = []; for (const o of this.m.values()) { if (!o.i.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(o.k, 4)); g.setIndex(o.i); g.computeBoundingSphere(); const m = new THREE.Mesh(g, cityMat); m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false; parent.add(m); out.push(m); }
    this.m.clear(); return out;
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3();
export const S = { matte: [0, .85, 0, 0], shiny: [0, .3, .1, 0], metal: [0, .35, .85, 0], paint: [1, .3, .2, 0], glow: [0, .5, 0, 6], lamp: [0, .5, 0, 1] };
export class Prop {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; this.st = [new THREE.Matrix4()]; }
  at(x, y, z, ry, fn, s = 1) { _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.setScalar(s)); this.st.push(this.st.at(-1).clone().multiply(_m)); fn(this); this.st.pop(); return this; }
  put(g, color, x = 0, y = 0, z = 0, o = {}) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)), _s.set(o.sx || 1, o.sy || 1, o.sz || 1)); const m = this.st.at(-1).clone().multiply(_m); _n.getNormalMatrix(m); const P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3, s = o.s || S.matte, own = g.attributes.aP, oc = g.attributes.color; col.set(color ?? 0xffffff);
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z); if (oc) { const k = own && own.getX(i) > .5; this.c.push(oc.getX(i) * (k ? col.r : 1), oc.getY(i) * (k ? col.g : 1), oc.getZ(i) * (k ? col.b : 1)); this.a.push(0, own.getY(i), own.getZ(i), own.getW(i)); } else { this.c.push(col.r, col.g, col.b); this.a.push(...s); } }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(base + i); return this;
  }
  box(w, h, d, color, x, y, z, o) { return this.put(new THREE.BoxGeometry(w, h, d), color, x, y, z, o); }
  cyl(r0, r1, h, color, x, y, z, o = {}) { return this.put(new THREE.CylinderGeometry(r0, r1, h, o.n || 10), color, x, y, z, o); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.i); return g; }
  mesh(mat = kitMat) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = m.receiveShadow = true; return m; }
}
/* many copies of one geometry, split by part of town so that what is behind you costs nothing */
const far = []; export const reach = (m, r) => { m.boundingSphere = m.geometry.boundingSphere; m.userData.far = r; far.push(m); };
/* small things far away are not drawn at all: the smaller the thing, the sooner it goes */
export function thin(x, z, k) { for (const m of far) { const b = m.boundingSphere, d = Math.hypot(b.center.x - x, b.center.z - z) - b.radius; m.visible = d < m.userData.far * k; const lo = m.userData.lo; if (lo && m.visible) { const g = d > 42 * k ? lo : m.userData.hi; if (m.geometry !== g) m.geometry = g; } } }
export function scatter(parent, geo, mat, list, o = {}) {
  if (!geo.boundingSphere) geo.computeBoundingSphere(); const R = geo.boundingSphere.radius, reach = R < 1 ? 85 : R < 1.7 ? 105 : R < 3.2 ? 190 : R < 5 ? 330 : 700, cell = o.cell || 120, by = new Map(); for (const e of list) { const k = Math.floor(e[0] / cell) + ',' + Math.floor(e[2] / cell); (by.get(k) || by.set(k, []).get(k)).push(e); } const out = [];
  for (const l of by.values()) { const m = new THREE.InstancedMesh(geo, mat, l.length); m.castShadow = o.cast ?? true; m.receiveShadow = true; l.forEach((e, i) => { const s = e[4] ?? 1; _m.compose(_v.set(e[0], e[1], e[2]), _q.setFromEuler(_e.set(0, e[3] || 0, 0)), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s)); m.setMatrixAt(i, _m); if (e[5] !== undefined) m.setColorAt(i, col.set(e[5])); e.m = m; e.i = i; }); if (l[0][5] === undefined && o.tinted) l.forEach((e, i) => m.setColorAt(i, col.set(0xffffff))); m.computeBoundingSphere(); m.userData.far = o.reach || reach; if (o.lo) { m.userData.hi = geo; m.userData.lo = o.lo; } far.push(m); m.matrixAutoUpdate = false; parent.add(m); out.push(m); }
  return out;
}

/* every sign in town shares one picture */
const SZ = 2048, HZ = 2560, cv = document.createElement("canvas"); cv.width = SZ; cv.height = HZ; const cx = cv.getContext('2d'); let sx = 0, sy = 0, sh = 0;
const sp = [], su = [], sb = []; let signMesh = null;
export function art(w, h, draw) { if (sx + w > SZ) { sx = 0; sy += sh + 4; sh = 0; } const x = sx, y = sy; sx += w + 4; sh = Math.max(sh, h); cx.save(); cx.translate(x, y); cx.beginPath(); cx.rect(0, 0, w, h); cx.clip(); draw(cx, w, h); cx.restore(); return [x / SZ, 1 - (y + h) / HZ, (x + w) / SZ, 1 - y / HZ]; }
/* hang a picture: centre, facing angle, size, how bright at night */
export function hang(uv, x, y, z, ry, w, h, glow = 1, both = false) { const c = Math.cos(ry), s = Math.sin(ry), P = (u, v) => [x + c * u * w / 2, y + v * h / 2, z - s * u * w / 2]; const add = (l) => { for (const [i, j] of l) { sp.push(...P(i, j)); su.push(both === 'x' && l === back ? 0 : i > 0 ? uv[2] : uv[0], j > 0 ? uv[3] : uv[1]); sb.push(glow); } }, front = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]], back = null; add(front); if (both) hang([uv[0], uv[1], uv[2], uv[3]], x - Math.sin(ry) * .06, y, z - Math.cos(ry) * .06, ry + Math.PI, w, h, glow); }
export function signs(U) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); g.setAttribute('aG', new THREE.Float32BufferAttribute(sb, 1)); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: false, alphaTest: .4 }); m.onBeforeCompile = (s) => { s.uniforms.uNight = U.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aG; varying float vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = aG;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vG; uniform float uNight;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.85, mix(0.35, 1.45, clamp(vG, 0.0, 1.5)), uNight);'); };
  signMesh = new THREE.Mesh(g, m); signMesh.matrixAutoUpdate = false; signMesh.frustumCulled = false; return signMesh;
}
export const text = (c, s, x, y, font, fill, stroke, lw = 6) => { c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.strokeText(s, x, y); } c.fillStyle = fill; c.fillText(s, x, y); };
/* text with a neon tube look on a clear background */
export const neonText = (s, color, w = 512, h = 128, font = '400 84px Knewave') => art(w, h, (c) => { c.shadowColor = color; c.shadowBlur = 10; text(c, s, w / 2, h / 2, font, color, color, 9); c.shadowBlur = 0; c.globalAlpha = .62; text(c, s, w / 2, h / 2, font, "#fff"); });
