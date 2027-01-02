/* DMR: Last Man Rolln — the heroes: DeadManRolln in his rocket chair, and his friend Billy in his own (loadHero('billy')).
   Body, face, beard, hair: Quaternius Universal Base Characters (CC0).
   Animation: Quaternius Universal Animation Library (CC0), retargeted by bone name.
   Chair: Poly Haven wheelchair_01 (CC0). Clothes, cap, shades, blasters, rockets are built here. */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';
import { bake } from './bake.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const load = (file) => new Promise((res, rej) => loader.load(new URL(`./assets/${file}`, import.meta.url).href, res, undefined, rej));
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...o });
const glow = (color) => new THREE.MeshBasicMaterial({ color });
const add = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
function ctex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

/* Clothes are painted onto the body by bone region (vertex colour multiplies the skin texture)
   and the cloth is pushed out a little so it has an edge. Returns bind-pose bounds we build gear around. */
const lin = (h) => new THREE.Color(h).toArray();
const SLEEVE = 0.315;
const TEE = lin(0x17171e), JEANS = lin(0x2b3f6b), SOCK = lin(0x111116);
function dress(mesh, o = {}) {
  const top = o.top || TEE, pants = o.pants || JEANS, shoes = o.shoes || SOCK;
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, nor = g.attributes.normal;
  if (o.bulk) { bulkUp(mesh, o.bulk); looseTee(mesh, o.tee); }
  const col = new Float32Array(pos.count * 3), v = new THREE.Vector3(), out = new THREE.Vector3(), bones = mesh.skeleton.bones, kind = new Array(pos.count);
  const box = { head: new THREE.Box3(), chest: new THREE.Box3(), footL: new THREE.Box3(), footR: new THREE.Box3(), cuffL: new THREE.Box3(), cuffR: new THREE.Box3(), neck: new THREE.Box3(), ribs: [], face: [] };
  const neckY = mesh.skeleton.bones.find((b) => b.name === 'neck_01').getWorldPosition(new THREE.Vector3()).y + 0.022;
  for (let i = 0; i < pos.count; i++) {
    let bi = si.getX(i), bw = sw.getX(i);
    if (sw.getY(i) > bw) { bi = si.getY(i); bw = sw.getY(i); } if (sw.getZ(i) > bw) { bi = si.getZ(i); bw = sw.getZ(i); } if (sw.getW(i) > bw) bi = si.getW(i);
    const name = bones[bi].name; mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
    let c = null, puff = 0;
    if (/^spine|clavicle/.test(name) || (/upperarm/.test(name) && Math.abs(v.x) < SLEEVE) || (/neck/.test(name) && v.y < neckY) || (o.long && /upperarm|lowerarm/.test(name))) { c = top; puff = 0.007; }
    if (/upperarm/.test(name) && Math.abs(Math.abs(v.x) - SLEEVE) < 0.035) (v.x > 0 ? box.cuffL : box.cuffR).expandByPoint(v);
    if (/neck|spine_03|clavicle/.test(name) && Math.abs(v.y - neckY) < 0.016 && Math.abs(v.x) < 0.09) box.neck.expandByPoint(v);
    else if (/pelvis|thigh|calf/.test(name)) { c = pants; puff = 0.006; if (o.stripe && Math.abs(v.x) > 0.06 && out.fromBufferAttribute(nor, i).x * Math.sign(v.x) > 0.86) c = o.stripe; }
    else if (/foot|ball/.test(name)) { c = shoes; (v.x > 0 ? box.footL : box.footR).expandByPoint(v); }
    if (/^Head/.test(name)) { box.head.expandByPoint(v); if (o.bulk) box.face.push([v.clone(), new THREE.Vector3().fromBufferAttribute(nor, i).transformDirection(mesh.matrixWorld)]); } if (/spine_03/.test(name)) box.chest.expandByPoint(v); if (o.bulk && /spine/.test(name)) box.ribs.push(v.clone());
    kind[i] = c; col[i * 3] = c ? c[0] : 1; col[i * 3 + 1] = c ? c[1] : 1; col[i * 3 + 2] = c ? c[2] : 1;
    if (puff) pos.setXYZ(i, pos.getX(i) + nor.getX(i) * puff, pos.getY(i) + nor.getY(i) * puff, pos.getZ(i) + nor.getZ(i) * puff);
  }
  /* triangles that are mostly cloth go to a second, untextured material */
  const idx = g.index.array, skinI = [], clothI = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], ks = [kind[a], kind[b], kind[c]].filter(Boolean);
    if (ks.length >= 1) { const k = ks[0]; for (const i of [a, b, c]) if (!kind[i]) { col[i * 3] = k[0]; col[i * 3 + 1] = k[1]; col[i * 3 + 2] = k[2]; } clothI.push(a, b, c); } else skinI.push(a, b, c);
  }
  g.setIndex([...skinI, ...clothI]); g.clearGroups(); g.addGroup(0, skinI.length, 0); g.addGroup(skinI.length, clothI.length, 1);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); pos.needsUpdate = true;
  const fabric = ctex(64, 64, (x) => { x.fillStyle = '#8080ff'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 64; i += 2) { x.fillStyle = i % 4 ? 'rgba(150,128,255,.5)' : 'rgba(110,128,255,.5)'; x.fillRect(i, 0, 1, 64); x.fillStyle = i % 4 ? 'rgba(128,150,255,.4)' : 'rgba(128,108,255,.4)'; x.fillRect(0, i, 64, 1); } });
  fabric.colorSpace = THREE.NoColorSpace; fabric.wrapS = fabric.wrapT = THREE.RepeatWrapping; fabric.repeat.set(60, 60);
  mesh.material = [mesh.material, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, normalMap: fabric, normalScale: new THREE.Vector2(0.35, 0.35) })];
  return box;
}

/* a broader build: the body is pushed out along its normals, blended by bone weight so there are no steps */
function bulkUp(mesh, B) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, nor = g.attributes.normal;
  const by = mesh.skeleton.bones.map((b) => { for (const k in B) if (b.name.startsWith(k)) return B[k]; return 0; });
  for (let i = 0; i < pos.count; i++) { let k = 0; for (let j = 0; j < 4; j++) k += by[si.getComponent(i, j)] * sw.getComponent(i, j); if (k) pos.setXYZ(i, pos.getX(i) + nor.getX(i) * k, pos.getY(i) + nor.getY(i) * k, pos.getZ(i) + nor.getZ(i) * k); }
}

/* a soft build under a loose T-shirt: the muscles are smoothed away, a belly pushes the front out, the sleeves hang wide */
function looseTee(mesh, { rounds = 26, belly = 0.055, hem = 0.022, air = 0.02 } = {}) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, N = pos.count, names = mesh.skeleton.bones.map((b) => b.name), inv = mesh.matrixWorld.clone().invert(), at = (n) => mesh.skeleton.bones.find((b) => b.name === n).getWorldPosition(new THREE.Vector3());
  /* points on a seam share one place: weld them so the shirt does not tear */
  const id = new Int32Array(N), key = new Map(), V = [], W = [], near = [], v = new THREE.Vector3(), a = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); const k = [v.x, v.y, v.z].map((x) => Math.round(x * 4000)).join();
    if (!key.has(k)) { key.set(k, V.length); V.push(v.clone()); near.push(new Set()); let w = 0; for (let j = 0; j < 4; j++) { const n = names[si.getComponent(i, j)]; if (/^spine|clavicle/.test(n) || (/upperarm/.test(n) && Math.abs(v.x) < SLEEVE + 0.01)) w += sw.getComponent(i, j); } W.push(w); }
    id[i] = key.get(k);
  }
  const ix = g.index.array; for (let t = 0; t < ix.length; t += 3) for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) { const x = id[ix[t + p]], y = id[ix[t + q]]; if (x !== y) { near[x].add(y); near[y].add(x); } }
  const mid = at('spine_02'), sh = at('upperarm_l'), neck = at('neck_01').y + 0.01, y0 = mid.y - 0.03, sx = Math.abs(sh.x) + 0.02;
  let P = V.map((p) => p.clone());
  for (let r = 0; r < rounds; r++) { const Q = P.map((p) => p.clone()); P.forEach((p, i) => { if (W[i] < 0.05 || !near[i].size) return; a.set(0, 0, 0); for (const j of near[i]) a.add(P[j]); Q[i].lerp(a.multiplyScalar(1 / near[i].size), 0.6 * Math.min(1, W[i])); if (Math.abs(V[i].x) > sx) Q[i].x = V[i].x; /* the sleeve keeps its length and its clean edge */ }); P = Q; }
  const normals = () => { const nn = V.map(() => new THREE.Vector3()), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let t = 0; t < ix.length; t += 3) { const p = [id[ix[t]], id[ix[t + 1]], id[ix[t + 2]]]; b.subVectors(P[p[1]], P[p[0]]); c.subVectors(P[p[2]], P[p[0]]); b.cross(c); for (const k of p) nn[k].add(b); } return nn; };
  { const n0 = normals(); P.forEach((p, i) => { if (W[i] >= 0.05) { n0[i].normalize(); if (Math.abs(V[i].x) > sx) n0[i].x = 0; p.addScaledVector(n0[i], air * Math.min(1, W[i]) * Math.min(1, Math.max(0, (neck - p.y) / 0.05))); } }); } /* room between body and cloth, none at the neck */
  P.forEach((p, i) => {
    if (W[i] < 0.05) return; const w = Math.min(1, W[i]), ax = Math.abs(p.x), e = (p.y - y0) / (p.y > y0 ? 0.15 : 0.13), f = Math.exp(-e * e) * w, arm = Math.min(1, Math.max(0, (ax - sx) / (SLEEVE - sx)));
    if (ax < sx) { const dx = p.x - mid.x, dz = p.z - mid.z, l = Math.hypot(dx, dz) || 1, front = Math.max(0, dz / l); p.x += dx / l * f * belly * 0.35; p.z += dz / l * f * belly * (0.2 + 0.8 * front); }
    if (arm > 0) { const dy = p.y - sh.y, dz = p.z - sh.z, l = Math.hypot(dy, dz) || 1; p.y += dy / l * arm * hem * w; p.z += dz / l * arm * hem * w; }
  });
  for (let i = 0; i < N; i++) if (W[id[i]] >= 0.05) { v.copy(P[id[i]]).applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z); }
  /* normals of the shirt from its new shape, shared across the seams */
  const nn = normals(), back = new THREE.Matrix3().getNormalMatrix(inv); for (let i = 0; i < N; i++) if (W[id[i]] >= 0.05) { v.copy(nn[id[i]]).applyMatrix3(back).normalize(); g.attributes.normal.setXYZ(i, v.x, v.y, v.z); }
}

function sneaker(box, accent = 0x2f6bff) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), g = new THREE.Group();
  const white = std(0xf3f3f7, { roughness: 0.55 }), blue = std(accent, { roughness: 0.5 }), dark = std(0x15161d, { roughness: 0.7 });
  const L = s.z * 1.06, W = s.x * 1.06, H = Math.max(s.y, 0.07) * 0.92;
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1, 8, 18).rotateX(Math.PI / 2), white); upper.scale.set(W, H * 0.95, L * 0.5); upper.position.set(0, H * 0.5, 0);
  const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1, 6, 18).rotateX(Math.PI / 2), blue); sole.scale.set(W * 1.05, H * 0.2, L * 0.515); sole.position.set(0, H * 0.08, 0);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 1, 16), white); collar.scale.set(W * 0.74, H * 0.5, W * 0.8); collar.position.set(0, H * 0.9, -L * 0.24);
  const lace = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.08, L * 0.36), dark); lace.position.set(0, H * 0.96, L * 0.08); lace.rotation.x = 0.25;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(W * 1.03, H * 0.16, L * 0.3), blue); stripe.position.set(0, H * 0.52, -L * 0.02);
  g.add(upper, sole, collar, lace, stripe); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  bake(g); g.position.set(c.x, box.min.y - 0.004, c.z); return g;
}

function blaster(color) {
  const g = new THREE.Group(), dark = std(0x17181f, { metalness: 0.75, roughness: 0.32 }), steel = std(0x4a4e66, { metalness: 0.9, roughness: 0.25 });
  const ex = (pts, depth) => { const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }); geo.translate(0, 0, -depth / 2); geo.rotateY(-Math.PI / 2); return geo; };
  /* profile is drawn in (z = forward, y = up) */
  const frame = new THREE.Mesh(ex([[-0.045, 0.012], [0.2, 0.012], [0.21, 0.03], [0.21, 0.062], [-0.035, 0.066], [-0.05, 0.05]], 0.03), dark);
  const grip = new THREE.Mesh(ex([[-0.045, 0.016], [0.012, 0.016], [-0.012, -0.1], [-0.07, -0.094]], 0.027), dark);
  const slide = new THREE.Mesh(ex([[0.0, 0.064], [0.205, 0.062], [0.205, 0.076], [0.01, 0.08]], 0.022), steel);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.06, 14).rotateX(Math.PI / 2), steel); barrel.position.set(0, 0.04, 0.235);
  const tip = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.006, 8, 20), glow(color)); tip.position.set(0, 0.04, 0.268);
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0045, 6, 18, Math.PI), dark); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, 0.012, 0.045);
  const trig = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.022, 0.006), steel); trig.position.set(0, 0.0, 0.04); trig.rotation.x = -0.3;
  for (const sx of [-1, 1]) { const strip = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.008, 0.15), glow(color)); strip.position.set(sx * 0.0185, 0.04, 0.1); g.add(strip); const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 14).rotateZ(Math.PI / 2), glow(color)); cell.position.set(sx * 0.0185, 0.045, -0.015); g.add(cell); }
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.008, 0.012), glow(color)); sight.position.set(0, 0.084, 0.19);
  const mz = new THREE.Object3D(); mz.position.set(0, 0.04, 0.29);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), add(color, 0)); flash.position.copy(mz.position); mz.userData.flash = flash;
  g.add(frame, grip, slide, barrel, tip, guard, trig, sight, mz, flash); g.traverse((o) => { if (o.isMesh && o !== flash) o.castShadow = true; });
  bake(g, [mz, flash]); g.userData.muzzle = mz; return g;
}

function rocketPod(color, shellCol = 0x2a2c3c) {
  const g = new THREE.Group(), steel = std(shellCol, { metalness: 0.85, roughness: 0.3 }), dark = std(0x14151c, { metalness: 0.6, roughness: 0.45 });
  const pts = [[0.0, -0.28], [0.06, -0.27], [0.085, -0.2], [0.09, 0.1], [0.075, 0.2], [0.05, 0.25], [0.085, 0.36], [0.075, 0.36], [0.04, 0.26]].map(([r, y]) => new THREE.Vector2(r, y));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 24).rotateX(-Math.PI / 2), steel); shell.material.side = THREE.DoubleSide;
  g.add(shell);
  for (const z of [0.14, 0.0, -0.14]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.008, 8, 28), glow(color)); r.position.z = z; g.add(r); }
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.16), dark); const a = i * 2.094 + 0.52; f.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, -0.14); f.rotation.z = a - Math.PI / 2; g.add(f); }
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), glow(0xfff2c0)); inner.rotation.y = Math.PI; inner.position.z = -0.3; g.add(inner);
  const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.7, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.35), add(0xff8a2a, 0.85)); f1.position.z = -0.34;
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.46, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.23), add(0xffffff, 0.95)); f2.position.z = -0.34;
  const f3 = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.95, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.47), add(color, 0.35)); f3.position.z = -0.34;
  g.add(f1, f2, f3); g.traverse((o) => { if (o.isMesh && ![f1, f2, f3, inner].includes(o)) o.castShadow = true; });
  bake(g, [f1, f2, f3]); g.userData.flames = [f1, f2, f3]; return g;
}

/* ---- retarget the animation library (Rigify "DEF-" names) onto the character (UE-style names) ---- */
const MAP = { hips: 'pelvis', spine001: 'spine_01', spine002: 'spine_02', spine003: 'spine_03', neck: 'neck_01', head: 'Head', shoulder: 'clavicle', upper_arm: 'upperarm', forearm: 'lowerarm', hand: 'hand', thigh: 'thigh', shin: 'calf', foot: 'foot', toe: 'ball' };
function mapBone(n) {
  if (n === 'root') return 'root';
  const m = /^DEF-(.+?)(L|R)?$/.exec(n); if (!m) return null;
  let base = m[1]; const side = m[2] ? '_' + m[2].toLowerCase() : '';
  const f = /^(?:f_)?(index|middle|ring|pinky|thumb)(\d\d)$/.exec(base); if (f) return `${f[1]}_${f[2]}${side}`;
  if (/^spine/.test(base) || base === 'hips' || base === 'neck' || base === 'head') return MAP[base] || null;
  return MAP[base] ? MAP[base] + side : null;
}
export function retarget(clip, re, name) {
  const tracks = [];
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf('.'), node = t.name.slice(0, dot), prop = t.name.slice(dot + 1), to = mapBone(node);
    if (!to || !re.test(to)) continue;
    if (prop === 'scale' || (prop === 'position' && to !== 'pelvis')) continue;
    const c = t.clone(); c.name = `${to}.${prop}`; tracks.push(c);
  }
  return new THREE.AnimationClip(name, clip.duration, tracks);
}
export const LOWER = /pelvis|thigh|calf|foot|ball|root/, UPPER = /spine|neck|Head|clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb/;

const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _ax = new THREE.Vector3();
/* rotate a bone about an axis given in the hero rig's own space */
export function nudge(b, rig, x, y, z, ang) { _ax.set(x, y, z).applyQuaternion(rig.getWorldQuaternion(_p)); _q.setFromAxisAngle(_ax, ang); b.parent.getWorldQuaternion(_p); b.quaternion.premultiply(_p.clone().invert().multiply(_q).multiply(_p)); }

export const GUN = { side: 0.032, pos: [0, 0.088, 0.02], rot: [-Math.PI / 2, 0, Math.PI] };
/* ---------- Billy: broad build, white BILLY tee, full beard, his own graphite and scarlet chair. His hands never do anything: two robot arms on the chair hold the blasters ---------- */
const RED = 0xff3b30;
const BILLY_WEAR = { top: lin(0xdad8d2), pants: lin(0x1c1e26), stripe: lin(0xd4261e), bulk: { spine_01: 0.034, spine_02: 0.034, spine_03: 0.026, pelvis: 0.024, clavicle: 0.012, upperarm: 0.012, lowerarm: 0.008, thigh: 0.012, neck: 0.008 } };
/* a tube along points that gets thinner towards its end */
function taper(pts, r0, r1, mat, seg = 14) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(cv, seg, 1, 7), p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { cv.getPointAt(i / seg, c); const r = r0 + (r1 - r0) * i / seg; for (let j = 0; j <= 7; j++) { const k = i * 8 + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); } }
  g.computeVertexNormals(); return new THREE.Mesh(g, mat);
}
function billyBody({ rig, box, bone, skin }) {
  const hc = box.head.getCenter(new THREE.Vector3()), hs = box.head.getSize(new THREE.Vector3()), top = box.head.max.y, rx = hs.x / 2, rz = hs.z / 2;
  /* short messy hair: clumps combed over the skull from a parting, a few standing up at the front */
  const hd = new THREE.Group(); hd.position.set(hc.x, top - hs.y * 0.36, hc.z - rz * 0.06); rig.add(hd);
  const tones = [0x4a3222, 0x4f3625, 0x452e1f].map((c) => std(c, { roughness: 0.85, metalness: 0 })); let sd = 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const H = hs.y * 0.36, lock = new THREE.SphereGeometry(1, 8, 6), n = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), m4 = new THREE.Matrix4();
  for (let i = 0; i < 190; i++) {
    const u = (i + 0.5) / 190, a = i * 2.39996, y = 1 - u * 1.02, q = Math.sqrt(Math.max(0, 1 - y * y)); n.set(Math.cos(a) * q, y, Math.sin(a) * q);
    if (n.z > 0.3 && n.y < 0.5) continue; /* the forehead stays free */
    const front = Math.max(0, n.z) * Math.max(0, n.y);
    d.set(0.7 + rn() * 0.5, 0.1 + front * 1.1, -0.75 + rn() * 1.3).addScaledVector(n, -d.dot(n) * 0.85).normalize(); s.crossVectors(n, d).normalize(); const up = new THREE.Vector3().crossVectors(d, s);
    const k = new THREE.Mesh(lock, tones[i % 3]); m4.makeBasis(d, up, s.negate()); k.quaternion.setFromRotationMatrix(m4);
    k.scale.set(0.026 + rn() * 0.016, 0.006 + front * 0.007, 0.006 + rn() * 0.005); k.position.set(n.x * rx * 1.0, n.y * H * 1.04, n.z * rz * 1.02).addScaledVector(d, rn() * 0.012); hd.add(k);
  }
  /* full beard: short tufts along the jaw, cheeks and chin on top of the base beard, the mouth stays free */
  const tuft = new THREE.SphereGeometry(1, 6, 4), reds = [0x7a4a2a, 0x7f4d2c, 0x744628].map((c) => std(c, { roughness: 0.85, metalness: 0 })); let bi = 0;
  for (const [v, nr] of box.face) {
    const t = (top - v.y) / hs.y, x = Math.abs(v.x - hc.x), z = v.z - hc.z; if (z < -0.005 || t > 0.985 || t < 0.6 + Math.max(0, z / rz) * 0.1 || (x < 0.034 && t < 0.815) || (x < 0.08 && t < 0.72) || rn() < 0.2) continue;
    d.set((v.x - hc.x) * -3 + rn() * 0.4 - 0.2, -1, 0.1).addScaledVector(nr, 0.22).normalize(); s.crossVectors(nr, d).normalize(); const up = new THREE.Vector3().crossVectors(d, s), k = new THREE.Mesh(tuft, reds[bi++ % 3]); m4.makeBasis(d, up, s.negate()); k.quaternion.setFromRotationMatrix(m4);
    k.scale.set(0.016 + rn() * 0.009, 0.0045, 0.0042 + rn() * 0.002); k.position.set(v.x - hc.x, v.y, v.z - hc.z).sub(n.set(0, hd.position.y, hd.position.z - hc.z)).addScaledVector(nr, 0.003); hd.add(k);
  }
  /* moustache with the tips curled up */
  const face = box.head.max.z - hc.z, mu = std(0x9a5f34, { roughness: 0.8, metalness: 0 }), my = -hs.y * 0.36;
  for (const sx of [-1, 1]) hd.add(taper([[0, my, face - 0.004], [sx * 0.016, my - 0.002, face - 0.006], [sx * 0.032, my - 0.007, face - 0.014], [sx * 0.048, my - 0.005, face - 0.018], [sx * 0.064, my + 0.004, face - 0.019], [sx * 0.073, my + 0.02, face - 0.02], [sx * 0.066, my + 0.034, face - 0.018], [sx * 0.056, my + 0.031, face - 0.015]], 0.0078, 0.0028, mu));
  hd.traverse((o) => { if (o.isMesh) o.castShadow = true; }); bake(hd); hd.updateMatrixWorld(true); bone('Head').attach(hd);

  /* BILLY across the chest, letters on an arc */
  const cc = box.chest.getCenter(new THREE.Vector3()), cs = box.chest.getSize(new THREE.Vector3()), W = 0.36, HT = 0.18, V3 = () => new THREE.Vector3();
  const print = new THREE.Mesh(new THREE.PlaneGeometry(W, HT, 28, 10), new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, map: ctex(512, 256, (c) => {
    c.font = '900 128px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; const R = 560, L = [...'BILLY'], w = L.map((l) => c.measureText(l).width * 1.18 + 14), all = w.reduce((a, b) => a + b); let x = -all / 2;
    L.forEach((l, i) => { const a = (x + w[i] / 2) / R; x += w[i]; c.save(); c.translate(256 + Math.sin(a) * R, 118 + R - Math.cos(a) * R); c.rotate(a); c.scale(1.18, 1.1); c.lineWidth = 10; c.strokeStyle = '#8f1410'; c.strokeText(l, 0, 0); c.fillStyle = '#e8281f'; c.fillText(l, 0, 0); c.restore(); });
  }) }));
  { const p = print.geometry.attributes.position, y0 = cc.y + cs.y * 0.1, g = skin.geometry, ix = g.index.array, P3 = [], T = [], at = []; /* laid onto the shirt: every point takes the depth of the cloth triangle in front of it */
    for (let i = 0; i < g.attributes.position.count; i++) P3.push(Object.assign(skin.getVertexPosition(i, V3()).applyMatrix4(skin.matrixWorld), { i }));
    for (let i = g.groups[1].start; i < ix.length; i += 3) { const t = [P3[ix[i]], P3[ix[i + 1]], P3[ix[i + 2]]]; if (t[0].z > cc.z && Math.abs(t[0].x - cc.x) < W && Math.abs(t[0].y - y0) < HT) T.push(t); }
    for (let i = 0; i < p.count; i++) { let z = -9; const px = p.getX(i) + cc.x, py = p.getY(i) + y0;
      for (const [a, b, c] of T) { const D = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y); if (Math.abs(D) < 1e-9) continue; const u = ((b.y - c.y) * (px - c.x) + (c.x - b.x) * (py - c.y)) / D, w = ((c.y - a.y) * (px - c.x) + (a.x - c.x) * (py - c.y)) / D; const e = Math.min(u, w, 1 - u - w), dz = u * a.z + w * b.z + (1 - u - w) * c.z; if (e > -0.02 && dz > z) { z = dz; at[i] = [a.i, b.i, c.i, u, w, 1 - u - w]; } } }
    /* and moves with the same bones as that triangle */
    const A = g.attributes, nn = print.geometry.attributes.normal, SI = new Uint16Array(p.count * 4), SW = new Float32Array(p.count * 4), q = V3(), last = at.find(Boolean);
    for (let i = 0; i < p.count; i++) { const h = at[i] || last, W4 = new Map(); d.set(0, 0, 0); n.set(0, 0, 0);
      for (let k = 0; k < 3; k++) { const j = h[k], f = h[k + 3]; d.addScaledVector(q.fromBufferAttribute(A.position, j), f); n.addScaledVector(q.fromBufferAttribute(A.normal, j), f); for (let m = 0; m < 4; m++) { const b = A.skinIndex.getComponent(j, m); W4.set(b, (W4.get(b) || 0) + A.skinWeight.getComponent(j, m) * Math.max(0, f)); } }
      n.normalize(); d.addScaledVector(n, 0.004); p.setXYZ(i, d.x, d.y, d.z); nn.setXYZ(i, n.x, n.y, n.z); const L = [...W4].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((a, b) => a + b[1], 0) || 1; L.forEach(([b, w], m) => { SI[i * 4 + m] = b; SW[i * 4 + m] = w / sum; }); }
    print.geometry.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); print.geometry.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); const sm = new THREE.SkinnedMesh(print.geometry, print.material); sm.frustumCulled = false; sm.position.copy(skin.position); sm.quaternion.copy(skin.quaternion); sm.scale.copy(skin.scale); skin.parent.add(sm); sm.updateMatrixWorld(true); sm.bind(skin.skeleton, skin.bindMatrix); }

  /* chest strap: a band that follows the outline of the ribs, with a buckle */
  { const y = box.chest.min.y + 0.012, N = 40, TILT = 0.4, /* he leans back in the seat: higher in front here, level when he sits */ near = box.ribs.filter((v) => Math.abs(v.y - y - (v.z - cc.z) * TILT) < 0.035), cz = (Math.max(...near.map((v) => v.z)) + Math.min(...near.map((v) => v.z))) / 2, rad = [];
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); let r = 0; for (const v of near) r = Math.max(r, (v.x - cc.x) * dx + (v.z - cz) * dz); rad.push(r); }
    const g = new THREE.CylinderGeometry(1, 1, 0.05, N, 1, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = i % (N + 1) % N, a = k / N * Math.PI * 2, r0 = rad[k], r1 = (rad[(k + 1) % N] - rad[(k + N - 1) % N]) / (4 * Math.PI / N); /* support function -> point on the hull */ p.setX(i, Math.sin(a) * r0 + Math.cos(a) * r1 + Math.sin(a) * 0.022); p.setZ(i, Math.cos(a) * r0 - Math.sin(a) * r1 + Math.cos(a) * 0.022); p.setY(i, p.getY(i) + (p.getZ(i) + cz - cc.z) * TILT); }
    g.computeVertexNormals(); const st = new THREE.Mesh(g, std(0x101116, { roughness: 0.75, side: THREE.DoubleSide })); st.position.set(cc.x, y, cz); st.castShadow = true; rig.add(st);
    const bk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.038, 0.012), std(0x3a3d46, { metalness: 0.6, roughness: 0.4 })); bk.position.set(cc.x + 0.06, y + (cz + rad[0] - cc.z) * TILT, cz + rad[0] + 0.012); bk.rotation.y = 0.22; rig.add(bk);
    for (const o of [st, bk]) { o.updateMatrixWorld(true); bone('spine_03').attach(o); } }

  /* shirt collar */
  { const b = box.neck, sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), co = new THREE.Mesh(new THREE.LatheGeometry([[0.98, -0.03], [1.02, -0.012], [1.03, 0.006], [1.03, 0.017], [0.99, 0.021], [0.93, 0.014]].map(([r, y]) => new THREE.Vector2(r, y)), 32), std(0xd4d2cb, { roughness: 0.9, metalness: 0, side: THREE.DoubleSide })); co.scale.set(sz.x / 2 * 1.04, 1, sz.z / 2 * 1.04); co.position.copy(c); co.castShadow = true; rig.add(co); co.updateMatrixWorld(true); bone('neck_01').attach(co); /* leans with the neck, so no gap opens in front */ }

  /* wristband on his right wrist */
  { const h = bone('hand_r').getWorldPosition(new THREE.Vector3()), e = bone('lowerarm_r').getWorldPosition(new THREE.Vector3()), ax = e.clone().sub(h).normalize(), wb = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.034, 20), std(0x101116, { roughness: 0.7 }));
    rig.worldToLocal(h); wb.position.copy(h).addScaledVector(ax, 0.03); wb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax); wb.scale.z = 1.05; rig.add(wb); wb.updateMatrixWorld(true); bone('lowerarm_r').attach(wb); }
}
/* the seated part: hands on the armrests, headrest with two side pads, two white robot arms with scarlet joints */
function billyChair({ rig, body, bone, headB, muzzles }) {
  const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Vector3(), W = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3(), q = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion();
  const turn = (b) => { b.getWorldQuaternion(qb); b.parent.getWorldQuaternion(qp); b.quaternion.copy(qp.invert().multiply(q).multiply(qb)); b.updateMatrixWorld(true); };
  const point = (b, from, to, o) => { q.setFromUnitVectors(A.copy(from).sub(o).normalize(), B.copy(to).sub(o).normalize()); turn(b); };
  body.updateMatrixWorld(true);
  for (const [k, s] of [['l', 1], ['r', -1]]) {
    const u = bone('upperarm_' + k), l = bone('lowerarm_' + k), h = bone('hand_' + k); u.getWorldPosition(S); l.getWorldPosition(E); h.getWorldPosition(W); T.set(s * 0.325, 0.93, 0.15);
    const l1 = E.distanceTo(S), l2 = W.distanceTo(E), d = Math.min(T.distanceTo(S), l1 + l2 - 0.001); N.copy(T).sub(S).normalize(); const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), high = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    P.set(s * 0.5, -0.35, -1); P.addScaledVector(N, -P.dot(N)).normalize(); const el = S.clone().addScaledVector(N, along).addScaledVector(P, high);
    point(u, E, el, S); l.getWorldPosition(E); h.getWorldPosition(W); point(l, W, T, E); q.setFromAxisAngle(A.set(1, 0, 0), 0.3); turn(h);
  }
  const M = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  const pad = std(0x15161b, { roughness: 0.8 }), rod = std(0x2c2f38, { metalness: 0.7, roughness: 0.35 }), white = std(0xdfe1e6, { roughness: 0.4 }), red = glow(RED), hp = headB.getWorldPosition(new THREE.Vector3());
  const hr = new THREE.Group(); hr.position.set(0, hp.y + 0.07, hp.z - 0.125); rig.add(hr);
  { const c = M(hr, new THREE.CapsuleGeometry(0.052, 0.1, 6, 16).rotateZ(Math.PI / 2), pad, 0, 0, 0); c.scale.z = 0.6;
    for (const s of [-1, 1]) { const p = M(hr, new THREE.CapsuleGeometry(0.04, 0.03, 6, 16), pad, s * 0.116, 0.01, 0.07); p.scale.set(0.5, 1, 1.1); p.rotation.y = s * 0.25; const ar = M(hr, new THREE.CapsuleGeometry(0.009, 0.1, 4, 8), rod, s * 0.112, 0, 0.005); ar.rotation.set(1.1, 0, s * 0.5); M(hr, new THREE.CylinderGeometry(0.017, 0.017, 0.012, 16).rotateZ(Math.PI / 2), red, s * 0.14, 0.01, 0.075); }
    for (const s of [-1, 1]) M(hr, new THREE.CylinderGeometry(0.009, 0.009, 0.34, 8), rod, s * 0.03, -0.18, -0.025); M(hr, new THREE.BoxGeometry(0.15, 0.012, 0.004), red, 0, 0, -0.034); }
  bake(hr);
  const wrists = [];
  for (const s of [1, -1]) {
    /* the holder is a Bone so that games which put the blasters away hide the whole arm with them */
    const hold = new THREE.Bone(); hold.position.set(s * 0.375, 0.56, 0.02); rig.add(hold); const arm = new THREE.Group(), still = new THREE.Group(), wr = new THREE.Group(); hold.add(arm); arm.add(still, wr);
    const J = [[0, 0, 0], [s * 0.1, 0.2, 0.03], [s * 0.07, 0.3, 0.2]].map((p) => new THREE.Vector3(...p));
    J.forEach((p, i) => { const r = 0.036 - i * 0.005; M(still, new THREE.SphereGeometry(r, 16, 12), white, p.x, p.y, p.z); const t = M(still, new THREE.CylinderGeometry(r * 0.72, r * 0.72, r * 2.3, 18).rotateZ(Math.PI / 2), std(0xd92a20, { roughness: 0.45 }), p.x, p.y, p.z); t.castShadow = false; });
    for (let i = 0; i < 2; i++) { const a = J[i], b = J[i + 1], c = M(still, new THREE.CapsuleGeometry(0.026 - i * 0.003, a.distanceTo(b) - 0.04, 6, 14), white, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); }
    bake(still); wr.position.copy(J[2]); const gun = blaster(RED); gun.scale.setScalar(1.05); gun.position.set(0, 0.012, 0.03); wr.add(gun); muzzles.push(gun.userData.muzzle); wrists.push([wr, gun]);
  }
  return { nod: -0.05, tick(dt, t, pitch, kick, cheer) {
    for (let i = 0; i < 2; i++) { kick[i] = Math.max(0, kick[i] - dt * 9); const [wr, gun] = wrists[i]; wr.rotation.x = -pitch - kick[i] * 0.2 + Math.sin(t * 1.1 + i * 1.7) * 0.012 - cheer * (0.75 + Math.sin(t * 7 + i * Math.PI) * 0.35); gun.position.z = 0.03 - kick[i] * 0.03; }
  } };
}
const billyPlate = (c) => { c.strokeStyle = '#ff3b30'; c.lineWidth = 8; c.strokeRect(8, 8, 240, 180); c.font = '900 78px Impact, Arial Black, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff3b30'; c.fillText('BILLY', 131, 112); c.fillStyle = '#fff'; c.fillText('BILLY', 128, 108); c.fillRect(48, 136, 160, 8); c.fillStyle = '#ff3b30'; c.fillRect(88, 152, 80, 6); };

/* who: 'zach' (DeadManRolln) or 'billy'. Both come back with the same userData, so every game can drive either of them. */
export async function loadHero(who = 'zach', o = {}) {
  const billy = who === 'billy';
  const [manG, beardG, hairG, animG, chairG] = await Promise.all([load('man.glb'), load('beard.glb'), load('hair.glb'), load('anims.glb'), load('wheelchair.glb')]);
  const hero = new THREE.Group(), rig = new THREE.Group(); hero.add(rig);
  const CY = billy ? RED : 0x1ef2ff, MG = billy ? RED : 0xff2bd6, HAIR = billy ? 0x4a3222 : 0x4a2f1c;

  /* chair */
  const chair = chairG.scene; chair.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material.color.set(billy ? 0xd2d6e2 : 0x9aa0b8); } });
  rig.add(chair);

  /* body */
  const body = manG.scene; body.position.set(0, 0.085, 0.285); rig.add(body);
  let skin = null;
  body.traverse((o) => {
    if (!o.isSkinnedMesh) return; o.castShadow = true; o.frustumCulled = false; o.skeleton.pose();
    if (/Superhero/.test(o.material.name)) skin = o; else if (/Hair/.test(o.material.name)) o.material.color.set(HAIR);
  });
  body.updateMatrixWorld(true);
  const box = dress(skin, billy ? BILLY_WEAR : {});
  skin.material[0].normalScale.set(0.8, 0.8); if (billy) skin.material[0].color.setRGB(1.3, 1.24, 1.24);
  const bone = (n) => body.getObjectByName(n), headB = bone('Head');

  /* beard + buzzed hair (static meshes modelled around the same head) */
  for (const g of [beardG, hairG]) { const m = g.scene; m.position.copy(body.position); m.traverse((o) => { if (o.isMesh) { if (billy && g === beardG) o.material.color.set(0x7a4a2a).multiplyScalar(2.2); else o.material.color.set(HAIR); o.castShadow = true; } }); rig.add(m); m.updateMatrixWorld(true); headB.attach(m); }

  if (billy) billyBody({ rig, body, box, bone, skin }); else {
  /* head gear, built around the head's own bounds */
  const hc = box.head.getCenter(new THREE.Vector3()), hs = box.head.getSize(new THREE.Vector3());
  const top = box.head.max.y, rx = hs.x / 2, rz = hs.z / 2, eyeY = top - hs.y * 0.47, browY = top - hs.y * 0.33, frontZ = box.head.max.z;
  const hd = new THREE.Group(); hd.position.set(hc.x, 0, hc.z); rig.add(hd);
  const cloth = std(0x0c0c11, { roughness: 0.92 });
  const crownH = top - browY + 0.004;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), cloth); crown.scale.set(rx * 1.16, crownH, rz * 1.13); crown.position.set(0, browY + 0.016, -rz * 0.03);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.02, 1, 36, 1, true), cloth.clone()); band.material.side = THREE.DoubleSide; band.scale.set(rx * 1.16, 0.026, rz * 1.13); band.position.set(0, browY + 0.004, -rz * 0.03);
  for (let i = 0; i < 6; i++) { const seam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 4, 24, Math.PI / 2), std(0x1a1a22, { roughness: 0.9 })); seam.scale.set(rx * 1.17, crownH * 1.01, rz * 1.14); seam.rotation.y = i * Math.PI / 3; seam.position.copy(crown.position); hd.add(seam); }
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), cloth); button.position.set(0, browY + crownH + 0.016, -rz * 0.03);
  const brimShape = new THREE.Shape(); brimShape.absellipse(0, 0, rx * 1.06, rz * 1.0, 0, Math.PI, false);
  const brim = new THREE.Mesh(new THREE.ExtrudeGeometry(brimShape, { depth: 0.006, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 24 }).rotateX(Math.PI / 2), cloth);
  brim.position.set(0, browY + 0.004, frontZ - hc.z - 0.035); brim.rotation.x = 0.04;
  const capLogo = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -4, map: ctex(128, 128, (c) => { c.fillStyle = '#f4f4f8'; c.beginPath(); c.arc(64, 52, 34, 0, 6.3); c.fill(); c.beginPath(); c.roundRect(44, 72, 40, 30, 6); c.fill(); c.fillStyle = '#0c0c11'; c.beginPath(); c.ellipse(51, 54, 10, 12, 0, 0, 6.3); c.ellipse(77, 54, 10, 12, 0, 0, 6.3); c.fill(); c.beginPath(); c.moveTo(64, 66); c.lineTo(58, 78); c.lineTo(70, 78); c.fill(); for (let i = 0; i < 3; i++) c.fillRect(52 + i * 10, 86, 3, 16); }) }));
  capLogo.position.set(0, browY + 0.012 + crownH * 0.42, rz * 1.05); capLogo.rotation.x = -0.62;
  hd.add(crown, band, button, brim, capLogo);

  /* wraparound shades */
  const lensM = new THREE.MeshPhysicalMaterial({ color: 0x1456ff, metalness: 1, roughness: 0.08, clearcoat: 1, emissive: 0x0a2a9a, emissiveIntensity: 0.55 });
  const frameM = std(0x0b0b10, { roughness: 0.35, metalness: 0.4 }), shades = new THREE.Group();
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), lensM); lens.scale.set(rx * 0.5, hs.y * 0.07, 0.012); lens.position.set(s * rx * 0.47, 0, -Math.abs(s) * 0.004); lens.rotation.y = s * 0.3;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 28), frameM); rim.scale.set(rx * 0.5, hs.y * 0.07, 0.03); rim.position.copy(lens.position); rim.rotation.y = lens.rotation.y;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.009, rz * 1.15), frameM); arm.position.set(s * rx * 0.99, 0.004, -rz * 0.6);
    shades.add(lens, rim, arm);
  }
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.004, rx * 0.22, 3, 6).rotateZ(Math.PI / 2), frameM); bridge.position.set(0, 0.006, 0.004); shades.add(bridge);
  shades.position.set(0, eyeY, frontZ - hc.z - 0.012); if (!o.noShades) hd.add(shades);
  hd.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  bake(hd); hd.updateMatrixWorld(true); headB.attach(hd);

  /* skull print on the tee */
  const cc = box.chest.getCenter(new THREE.Vector3()), cs = box.chest.getSize(new THREE.Vector3());
  const print = new THREE.Mesh(new THREE.PlaneGeometry(cs.x * 0.3, cs.x * 0.3, 8, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, map: ctex(256, 256, (c) => {
    c.fillStyle = '#f2f2f6'; c.beginPath(); c.arc(128, 110, 70, 0, 6.3); c.fill(); c.beginPath(); c.roundRect(88, 150, 80, 62, 12); c.fill();
    c.fillStyle = '#0e0f15'; c.beginPath(); c.ellipse(100, 112, 21, 25, 0, 0, 6.3); c.ellipse(156, 112, 21, 25, 0, 0, 6.3); c.fill();
    c.beginPath(); c.moveTo(128, 136); c.lineTo(116, 160); c.lineTo(140, 160); c.fill(); for (let i = 0; i < 4; i++) c.fillRect(100 + i * 17, 176, 5, 36);
    c.strokeStyle = '#1ef2ff'; c.lineWidth = 5; c.beginPath(); c.arc(128, 122, 100, 0.5, 2.64); c.stroke(); c.strokeStyle = '#ff2bd6'; c.beginPath(); c.arc(128, 122, 100, 3.64, 5.78); c.stroke();
  }) }));
  { const p = print.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.pow(Math.abs(p.getX(i)) / (cs.x * 0.15), 2) * 0.012); }
  print.position.set(cc.x, cc.y - cs.y * 0.02, box.chest.max.z + 0.012); rig.add(print); print.updateMatrixWorld(true); bone('spine_03').attach(print);

  }

  /* sneakers */
  for (const [b, n] of [[box.footL, 'foot_l'], [box.footR, 'foot_r']]) { const sh = sneaker(b, billy ? RED : undefined); rig.add(sh); sh.updateMatrixWorld(true); bone(n).attach(sh); }

  /* rest orientation of both arms, to mirror the gun hand onto the other one */
  body.updateMatrixWorld(true); const ARM = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/, restW = {};
  for (const b of skin.skeleton.bones) if (ARM.test(b.name)) restW[b.name] = b.getWorldQuaternion(new THREE.Quaternion());
  const mirrorQ = (q) => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);

  /* animation: legs sit, arms aim */
  const mixer = new THREE.AnimationMixer(body), clips = Object.fromEntries(animG.animations.map((a) => [a.name, a]));
  const acts = {
    sit: mixer.clipAction(retarget(clips.Sitting_Idle_Loop, LOWER, 'sitLower')),
    aim: mixer.clipAction(retarget(clips.Pistol_Aim_Neutral, UPPER, 'aimUpper')),
    relax: mixer.clipAction(retarget(clips.Sitting_Idle_Loop, UPPER, 'sitUpper')),
    cheer: mixer.clipAction(retarget(clips.Dance_Loop, UPPER, 'cheerUpper'))
  };
  for (const k in acts) acts[k].play(); acts.relax.setEffectiveWeight(0); acts.cheer.setEffectiveWeight(0);

  let billyRig = null; const muzzles = []; if (billy) { acts.aim.setEffectiveWeight(0); acts.relax.setEffectiveWeight(1); mixer.update(0); billyRig = billyChair({ rig, body, bone, headB, muzzles }); } else {
  /* the clip is a two-handed grip; make the left arm an exact mirror of the gun arm so each hand holds its own blaster */
  mixer.update(0); body.updateMatrixWorld(true);
  for (const bn of skin.skeleton.bones) {
    if (!ARM.test(bn.name) || !/_l$/.test(bn.name)) continue; const rn = bn.name.replace(/_l$/, '_r'), rb = bone(rn); if (!rb || !restW[rn]) continue;
    const corr = mirrorQ(restW[rn]).invert().multiply(restW[bn.name]), want = mirrorQ(rb.getWorldQuaternion(new THREE.Quaternion())).multiply(corr);
    bn.parent.updateWorldMatrix(true, false); bn.quaternion.copy(bn.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want)); bn.updateWorldMatrix(false, true);
  }
  /* blasters: right one seated in the fist, left one is its mirror image */
  const gunR = blaster(MG), gunL = blaster(CY), hR = bone('hand_r');
  hR.add(gunR); gunR.scale.setScalar(0.85); gunR.position.set(-GUN.side, GUN.pos[1], GUN.pos[2]); gunR.rotation.set(...GUN.rot);
  /* the left hand's bone frame is the right one mirrored in x, so the same seat is mirrored there, whatever pose the arms are in */
  bone('hand_l').add(gunL); gunL.scale.setScalar(0.85); gunL.position.set(GUN.side, GUN.pos[1], GUN.pos[2]); { const q = gunR.quaternion; gunL.quaternion.set(q.x, -q.y, -q.z, q.w); }
  muzzles.push(gunL.userData.muzzle, gunR.userData.muzzle);
  }

  /* rockets, neon, wheel lights */
  const flames = [];
  for (const [s, col] of [[-1, CY], [1, MG]]) {
    const p = rocketPod(col, billy ? 0xb9bcc4 : undefined); p.position.set(s * 0.2, 0.36, -0.52); rig.add(p); flames.push(...p.userData.flames);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), std(0x2a2c3c, { metalness: 0.8, roughness: 0.3 })); strut.position.set(s * 0.2, 0.46, -0.42); strut.rotation.x = 0.7; rig.add(strut);
  }
  const wheels = [];
  for (const [s, col] of [[-1, CY], [1, MG]]) {
    const w = new THREE.Group(); w.position.set(s * 0.335, 0.315, -0.165); rig.add(w);
    w.add(new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.007, 8, 48).rotateY(Math.PI / 2), glow(col)));
    const spin = new THREE.Group(); w.add(spin);
    for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.17, 3, 6), glow(col)); const a = i * 1.047; d.position.set(0, Math.cos(a) * 0.15, Math.sin(a) * 0.15); d.rotation.x = a; spin.add(d); }
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.33, 40).rotateY(Math.PI / 2), add(col, 0.1)); halo.material.side = THREE.DoubleSide; w.add(halo);
    bake(spin); wheels.push(spin);
  }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3).rotateX(-Math.PI / 2), add(CY, 0.22)); under.position.set(0, 0.012, 0); rig.add(under);
  under.material.map = ctex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), new THREE.MeshBasicMaterial({ map: ctex(256, 196, (c) => { c.fillStyle = '#0d0b18'; c.fillRect(0, 0, 256, 196); if (billy) return billyPlate(c); c.strokeStyle = '#1ef2ff'; c.lineWidth = 8; c.strokeRect(8, 8, 240, 180); c.font = '900 86px Arial Black, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff2bd6'; c.fillText('DMR', 131, 108); c.fillStyle = '#fff'; c.fillText('DMR', 128, 104); c.font = '700 28px monospace'; c.fillStyle = '#ffd23a'; c.fillText('DEADMAN ROLLN', 128, 158); }) }));
  plate.rotation.y = Math.PI; plate.position.set(0, 0.68, -0.335); rig.add(plate);

  rig.scale.setScalar(1.75);
  const spine = bone('spine_02'), armL = bone('upperarm_l'), armR = bone('upperarm_r'), handL = bone('hand_l'), handR = bone('hand_r');
  if (!billy) mixer.update(0); const allBones = skin.skeleton.bones, basePose = allBones.map((b) => b.quaternion.clone());
  hero.userData = { who: billy ? 'billy' : 'zach', mixer, acts, wheels, flames, muzzles, spine, head: headB, rig, body, aimPitch: 0, headYaw: 0, mode: 'aim', t: 0, kick: [0, 0],
    /* once per frame: advance the skeleton, then layer aim pitch and the two-gun stance on top */
    /* once per frame. The seated aim pose is frozen: only small breathing, hand and head motion on top of it */
    tick(dt) {
      this.t += dt; const t = this.t;
      if (billy && this.mode !== 'relax') { /* he sits strapped in, hands at rest: only breath and head move, the chair's two robot arms aim */
        for (let i = 0; i < allBones.length; i++) allBones[i].quaternion.copy(basePose[i]);
        const c = this.mode === 'cheer' ? 1 : 0;
        nudge(spine, rig, 1, 0, 0, Math.sin(t * 1.3) * 0.01);
        nudge(headB, rig, 1, 0, 0, billyRig.nod - this.aimPitch * 0.3 + Math.sin(t * 0.9) * 0.02 + c * Math.sin(t * 7) * 0.09); nudge(headB, rig, 0, 1, 0, this.headYaw * 0.7 + Math.sin(t * 0.37) * 0.05);
        billyRig.tick(dt, t, this.aimPitch, this.kick, c); return;
      }
      if (this.mode !== 'aim') { mixer.update(dt); if (billyRig) billyRig.tick(dt, t, this.aimPitch, this.kick, 0); return; }
      for (let i = 0; i < allBones.length; i++) allBones[i].quaternion.copy(basePose[i]);
      nudge(spine, rig, 1, 0, 0, -this.aimPitch * 0.7 + Math.sin(t * 1.3) * 0.012);
      nudge(armL, rig, 0, 1, 0, 0.26); nudge(armR, rig, 0, 1, 0, -0.26); nudge(handL, rig, 0, 1, 0, -0.26); nudge(handR, rig, 0, 1, 0, 0.26);
      const kk = this.kick; kk[0] = Math.max(0, kk[0] - dt * 9); kk[1] = Math.max(0, kk[1] - dt * 9);
      nudge(armL, rig, 1, 0, 0, Math.sin(t * 1.1) * 0.014 - kk[0] * 0.16); nudge(armR, rig, 1, 0, 0, Math.sin(t * 1.1 + 1.7) * 0.014 - kk[1] * 0.16);
      if (kk[0] > 0) nudge(handL, rig, 1, 0, 0, -kk[0] * 0.22); if (kk[1] > 0) nudge(handR, rig, 1, 0, 0, -kk[1] * 0.22);
      nudge(headB, rig, 1, 0, 0, -0.42 + Math.sin(t * 0.9) * 0.02); nudge(headB, rig, 0, 1, 0, this.headYaw + Math.sin(t * 0.37) * 0.05);
    },
    setMode(m) { if (m === this.mode) return; this.mode = m; const W = { aim: [1, 0, 0], relax: [0, 1, 0], cheer: [0, 0, 1] }[m]; acts.aim.setEffectiveWeight(W[0]); acts.relax.setEffectiveWeight(W[1]); acts.cheer.setEffectiveWeight(W[2]); if (m !== 'aim') mixer.update(0); } };
  return hero;
}

/* ---------- rivals: the same CC0 human, re-dressed as market villains on hover discs ---------- */
const ALL = /./;
function rivalGear(kind, box, neon, bodyCol) {
  const hd = new THREE.Group(), hc = box.head.getCenter(new THREE.Vector3()), hs = box.head.getSize(new THREE.Vector3());
  const top = box.head.max.y, rx = hs.x / 2, rz = hs.z / 2, eyeY = top - hs.y * 0.45, fz = box.head.max.z - hc.z;
  hd.position.set(hc.x, 0, hc.z);
  const M = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; hd.add(m); return m; };
  const dark = std(0x14151c, { roughness: 0.7 }), body = std(bodyCol, { roughness: 0.8 }), nm = glow(neon);
  const visor = (h = 0.03) => { const v = M(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -1.2, 2.4), nm, 0, eyeY, 0); v.scale.set(rx * 1.08, h, rz * 1.12); v.material.side = THREE.DoubleSide; return v; };
  if (kind === 'bear') {
    const hood = M(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), body, 0, top - hs.y * 0.42, -rz * 0.1); hood.scale.set(rx * 1.22, hs.y * 0.5, rz * 1.2);
    for (const sx of [-1, 1]) { M(new THREE.SphereGeometry(0.036, 14, 10), body, sx * rx * 0.85, top + 0.012, -rz * 0.1); M(new THREE.SphereGeometry(0.02, 10, 8), std(0xe0b890), sx * rx * 0.85, top + 0.012, -rz * 0.1 + 0.022); }
    visor(0.022);
  } else if (kind === 'jeet') {
    const helm = M(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), dark, 0, top - hs.y * 0.4, -rz * 0.05); helm.scale.set(rx * 1.2, hs.y * 0.46, rz * 1.18);
    const t = ctex(64, 32, (c) => { c.fillStyle = '#12060a'; c.fillRect(0, 0, 64, 32); c.fillStyle = '#ff2b4f'; [[4, 4, 10], [16, 8, 12], [28, 13, 10], [40, 17, 10], [52, 22, 7]].forEach(([x, y, h]) => { c.fillRect(x, y, 7, h); c.fillRect(x + 3, y - 3, 1, h + 6); }); });
    const scr = M(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -1.25, 2.5), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }), 0, eyeY, 0); scr.scale.set(rx * 1.1, 0.06, rz * 1.14);
    M(new THREE.CylinderGeometry(0.003, 0.003, 0.09, 6), dark, rx * 0.8, top + 0.04, -rz * 0.2); M(new THREE.SphereGeometry(0.012, 10, 8), nm, rx * 0.8, top + 0.09, -rz * 0.2);
  } else if (kind === 'rug') {
    const brim = M(new THREE.CylinderGeometry(rx * 1.75, rx * 1.75, 0.008, 28), dark, 0, top - hs.y * 0.2, -rz * 0.05); brim.rotation.x = -0.08;
    M(new THREE.CylinderGeometry(rx * 1.02, rx * 1.1, 0.15, 28), dark, 0, top - hs.y * 0.2 + 0.078, -rz * 0.06); M(new THREE.CylinderGeometry(rx * 1.12, rx * 1.12, 0.022, 28), nm, 0, top - hs.y * 0.2 + 0.018, -rz * 0.05);
    const mask = M(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -1.3, 2.6), dark, 0, eyeY, 0); mask.scale.set(rx * 1.06, 0.034, rz * 1.1); mask.material.side = THREE.DoubleSide;
  } else if (kind === 'paper') {
    const cap = M(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), body, 0, top - hs.y * 0.32, -rz * 0.04); cap.scale.set(rx * 1.16, hs.y * 0.36, rz * 1.14);
    const fm = M(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI), std(0xf1f3f8, { roughness: 0.9 }), 0, top - hs.y * 0.7, fz * 0.45); fm.scale.set(rx * 0.86, hs.y * 0.17, fz * 0.62);
    visor(0.02);
  } else {
    for (let i = 0; i < 5; i++) { const sp = M(new THREE.ConeGeometry(0.022, 0.1 - Math.abs(i - 2) * 0.014, 8), nm, 0, top + 0.03 - Math.abs(i - 2) * 0.012, rz * 0.5 - i * rz * 0.36); sp.rotation.x = 0.5 - i * 0.3; }
    visor(0.036); const gm = M(new THREE.SphereGeometry(1, 20, 12), dark, 0, top - hs.y * 0.72, fz * 0.5); gm.scale.set(rx * 0.8, hs.y * 0.16, fz * 0.6);
    for (const sx of [-1, 1]) { const can = M(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 12), std(0x555a70, { metalness: 0.8, roughness: 0.3 }), sx * rx * 0.62, top - hs.y * 0.76, fz * 0.72); can.rotation.z = Math.PI / 2; }
  }
  return bake(hd);
}

export async function loadRivals() {
  const [manG, animG] = await Promise.all([load('man.glb'), load('anims.glb')]);
  const clips = Object.fromEntries(animG.animations.map((a) => [a.name, a]));
  const aim = retarget(clips.Pistol_Aim_Neutral, UPPER, 'rivalAim'), idle = retarget(clips.Pistol_Idle_Loop, LOWER, 'rivalStand'), jogC = retarget(clips.Jog_Fwd_Loop, LOWER, 'rivalJog'), walkC = retarget(clips.Walk_Loop, LOWER, 'rivalWalk'), sprintC = retarget(clips.Sprint_Loop, LOWER, 'rivalSprint'), crIC = retarget(clips.Crouch_Idle_Loop, LOWER, 'rivalCrouch'), crFC = retarget(clips.Crouch_Fwd_Loop, LOWER, 'rivalCrouchFwd'), shootC = retarget(clips.Pistol_Shoot, UPPER, 'rivalShoot'), hitC = retarget(clips.Hit_Chest, ALL, 'rivalHit'), dieC = retarget(clips.Death01, ALL, 'rivalDie');
  const base = manG.scene, templates = {};
  const SKINS = { bear: 0xffffff, jeet: 0xd9b08c, rug: 0xfff0e0, paper: 0xffe0d0, fud: 0xc49a78 };
  function template(def) {
    const t = cloneSkinned(base); let skin = null;
    t.traverse((o) => { if (!o.isSkinnedMesh) return; o.castShadow = true; o.frustumCulled = false; o.skeleton.pose(); o.material = o.material.clone(); if (/Superhero/.test(o.material.name)) { skin = o; o.geometry = o.geometry.clone(); o.material.color.set(SKINS[def.kind] || 0xffffff); } else if (/Hair/.test(o.material.name)) o.material.color.set(0x2a1c14); });
    t.updateMatrixWorld(true);
    const box = dress(skin, { top: lin(def.body), pants: lin(0x1b1c26), shoes: lin(0x0d0d12), long: true });
    const headB = t.getObjectByName('Head'), hd = rivalGear(def.kind, box, def.color, def.body); t.add(hd); hd.updateMatrixWorld(true); headB.attach(hd);
    /* neon chest stripe + belt so the type reads from far away */
    const cc = box.chest.getCenter(new THREE.Vector3()), cs = box.chest.getSize(new THREE.Vector3());
    const badge = new THREE.Mesh(new THREE.CircleGeometry(cs.x * 0.07, 20), new THREE.MeshBasicMaterial({ color: def.color, polygonOffset: true, polygonOffsetFactor: -6 })); badge.position.set(cc.x + cs.x * 0.16, cc.y + cs.y * 0.05, box.chest.max.z + 0.01); t.add(badge); badge.updateMatrixWorld(true); t.getObjectByName('spine_03').attach(badge);
    const gun = blaster(def.color); gun.scale.setScalar(0.9); const h = t.getObjectByName('hand_r'); h.add(gun); gun.position.set(-GUN.side, GUN.pos[1], GUN.pos[2]); gun.rotation.set(...GUN.rot); gun.userData.muzzle.name = 'muzzle';
    return t;
  }
  return function makeRival(def) {
    const g = new THREE.Group(), cone = new THREE.Object3D();
    const fig = new THREE.Group(); g.add(fig);
    const body = cloneSkinned(templates[def.kind] || (templates[def.kind] = template(def))); body.scale.setScalar(1.45); fig.add(body);
    const mixer = new THREE.AnimationMixer(body), a = mixer.clipAction(aim), i = mixer.clipAction(idle), j = mixer.clipAction(jogC); a.play(); i.play(); j.play(); j.setEffectiveWeight(0); const wk = mixer.clipAction(walkC), spr = mixer.clipAction(sprintC), ci = mixer.clipAction(crIC), cf = mixer.clipAction(crFC), shA = mixer.clipAction(shootC); for (const x of [wk, spr, ci, cf]) { x.play(); x.setEffectiveWeight(0); } shA.setLoop(THREE.LoopOnce); mixer.setTime(Math.random() * 3); let sp = 0, cr = 0;
    const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0a12, depthTest: false, transparent: true, opacity: 0.75 })); bg.scale.set(1.9, 0.2, 1); bg.position.y = 3.3;
    const fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: def.color, depthTest: false })); fg.center.set(0, 0.5); fg.scale.set(1.8, 0.12, 1); fg.position.set(-0.9, 3.3, 0);
    bg.renderOrder = 9; fg.renderOrder = 10; bg.visible = fg.visible = false; g.add(bg, fg);
    g.scale.setScalar(1.22);
    const hitA = mixer.clipAction(hitC), dieA = mixer.clipAction(dieC); hitA.setLoop(THREE.LoopOnce); dieA.setLoop(THREE.LoopOnce); dieA.clampWhenFinished = true;
    const spineB = body.getObjectByName('spine_02'), headB = body.getObjectByName('Head'); let keep = null;
    /* the support hand closes like the gun hand instead of hanging open next to the grip */
    const curl = []; body.traverse((o) => { if (o.isBone && /^(thumb|index|middle|ring|pinky)_0[1-3]_l$/.test(o.name)) { const r = body.getObjectByName(o.name.replace(/_l$/, '_r')); if (r) curl.push([o, r]); } });
    g.userData = { human: false, back: -0.26, up: -0.07, fig, muzzle: body.getObjectByName('muzzle'), bar: [bg, fg], glow: cone, dead: false,
      /* speed in m/s: blends standing into the jog cycle and matches the stride to the ground speed */
      tick(dt, speed = 0, crouch = false) {
        if (!this.dead) {
          if (this.human) speed = Math.min(speed, 6.5); /* a player on foot jogs upright instead of the head-down sprint */
          sp += (speed - sp) * Math.min(1, dt * 7); cr += ((crouch ? 1 : 0) - cr) * Math.min(1, dt * 5);
          /* gait by ground speed: stand 0, walk 3.2, jog 6.5, sprint 9.5 m/s */
          const tri = (x, a, b, c) => x <= a || x >= c ? 0 : x < b ? (x - a) / (b - a) : (c - x) / (c - b), up = 1 - cr;
          const wI = sp < 3.2 ? 1 - sp / 3.2 : 0, wW = tri(sp, 0, 3.2, 6.5), wJ = tri(sp, 3.2, 6.5, 9.5), wS = sp > 6.5 ? Math.min(1, (sp - 6.5) / 3) : 0, cm = Math.min(1, sp / 2.5);
          i.setEffectiveWeight(wI * up); wk.setEffectiveWeight(wW * up); j.setEffectiveWeight(wJ * up); spr.setEffectiveWeight(wS * up); ci.setEffectiveWeight(cr * (1 - cm)); cf.setEffectiveWeight(cr * cm);
          wk.timeScale = Math.min(1.4, Math.max(0.55, sp / 3.2)); j.timeScale = Math.min(1.25, Math.max(0.7, sp / 6.5)); spr.timeScale = Math.min(1.2, Math.max(0.8, sp / 9.5)); cf.timeScale = Math.min(1.3, Math.max(0.5, sp / 2.5));
          fig.rotation.x = this.human ? 0 : Math.min(0.14, sp * 0.013) * up;      // lean into the run
        }
        if (keep) { spineB.quaternion.copy(keep[0]); headB.quaternion.copy(keep[1]); } /* undo last frame's correction on bones no clip drives */
        mixer.update(dt);
        if (!this.dead) for (const [l, r] of curl) l.quaternion.set(r.quaternion.x, -r.quaternion.y, -r.quaternion.z, r.quaternion.w);
        if (this.human && !this.dead) { keep = keep || [new THREE.Quaternion(), new THREE.Quaternion()]; keep[0].copy(spineB.quaternion); keep[1].copy(headB.quaternion); const k = Math.min(1, sp / 6.5); body.updateMatrixWorld(true); nudge(spineB, fig, 1, 0, 0, this.back * k); nudge(headB, fig, 1, 0, 0, -0.12 + this.up * k); }
      },
      shoot() { if (this.dead) return; shA.reset().setEffectiveWeight(0.8).fadeIn(0.03).play(); shA.fadeOut(0.22); },
      hit() { if (this.dead) return; hitA.reset().setEffectiveWeight(1).fadeIn(0.05).play(); hitA.fadeOut(0.35); },
      die() { if (this.dead) return; this.dead = true; hitA.stop(); a.fadeOut(0.12); i.fadeOut(0.12); for (const x of [j, wk, spr, ci, cf, shA]) x.fadeOut(0.12); fig.rotation.x = 0; dieA.reset().fadeIn(0.12).play(); cone.visible = false; bg.visible = fg.visible = false; } };
    return g;
  };
}
