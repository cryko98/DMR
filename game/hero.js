/* DMR: Last Man Rolln — the hero: DeadManRolln in his rocket chair.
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
  const col = new Float32Array(pos.count * 3), v = new THREE.Vector3(), bones = mesh.skeleton.bones, kind = new Array(pos.count);
  const box = { head: new THREE.Box3(), chest: new THREE.Box3(), footL: new THREE.Box3(), footR: new THREE.Box3(), cuffL: new THREE.Box3(), cuffR: new THREE.Box3(), neck: new THREE.Box3() };
  const neckY = mesh.skeleton.bones.find((b) => b.name === 'neck_01').getWorldPosition(new THREE.Vector3()).y + 0.022;
  for (let i = 0; i < pos.count; i++) {
    let bi = si.getX(i), bw = sw.getX(i);
    if (sw.getY(i) > bw) { bi = si.getY(i); bw = sw.getY(i); } if (sw.getZ(i) > bw) { bi = si.getZ(i); bw = sw.getZ(i); } if (sw.getW(i) > bw) bi = si.getW(i);
    const name = bones[bi].name; mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
    let c = null, puff = 0;
    if (/^spine|clavicle/.test(name) || (/upperarm/.test(name) && Math.abs(v.x) < SLEEVE) || (/neck/.test(name) && v.y < neckY) || (o.long && /upperarm|lowerarm/.test(name))) { c = top; puff = 0.007; }
    if (/upperarm/.test(name) && Math.abs(Math.abs(v.x) - SLEEVE) < 0.035) (v.x > 0 ? box.cuffL : box.cuffR).expandByPoint(v);
    if (/neck|spine_03|clavicle/.test(name) && Math.abs(v.y - neckY) < 0.016 && Math.abs(v.x) < 0.09) box.neck.expandByPoint(v);
    else if (/pelvis|thigh|calf/.test(name)) { c = pants; puff = 0.006; }
    else if (/foot|ball/.test(name)) { c = shoes; (v.x > 0 ? box.footL : box.footR).expandByPoint(v); }
    if (/^Head/.test(name)) box.head.expandByPoint(v); if (/spine_03/.test(name)) box.chest.expandByPoint(v);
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

function sneaker(box) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), g = new THREE.Group();
  const white = std(0xf3f3f7, { roughness: 0.55 }), blue = std(0x2f6bff, { roughness: 0.5 }), dark = std(0x15161d, { roughness: 0.7 });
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

function rocketPod(color) {
  const g = new THREE.Group(), steel = std(0x2a2c3c, { metalness: 0.85, roughness: 0.3 }), dark = std(0x14151c, { metalness: 0.6, roughness: 0.45 });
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
export async function loadHero() {
  const [manG, beardG, hairG, animG, chairG] = await Promise.all([load('man.glb'), load('beard.glb'), load('hair.glb'), load('anims.glb'), load('wheelchair.glb')]);
  const hero = new THREE.Group(), rig = new THREE.Group(); hero.add(rig);
  const CY = 0x1ef2ff, MG = 0xff2bd6, HAIR = 0x4a2f1c;

  /* chair */
  const chair = chairG.scene; chair.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material.color.set(0x9aa0b8); } });
  rig.add(chair);

  /* body */
  const body = manG.scene; body.position.set(0, 0.085, 0.285); rig.add(body);
  let skin = null;
  body.traverse((o) => {
    if (!o.isSkinnedMesh) return; o.castShadow = true; o.frustumCulled = false; o.skeleton.pose();
    if (/Superhero/.test(o.material.name)) skin = o; else if (/Hair/.test(o.material.name)) o.material.color.set(HAIR);
  });
  body.updateMatrixWorld(true);
  const box = dress(skin);
  skin.material[0].normalScale.set(0.8, 0.8);
  const bone = (n) => body.getObjectByName(n), headB = bone('Head');

  /* beard + buzzed hair (static meshes modelled around the same head) */
  for (const g of [beardG, hairG]) { const m = g.scene; m.position.copy(body.position); m.traverse((o) => { if (o.isMesh) { o.material.color.set(HAIR); o.castShadow = true; } }); rig.add(m); m.updateMatrixWorld(true); headB.attach(m); }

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
  shades.position.set(0, eyeY, frontZ - hc.z - 0.012); hd.add(shades);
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

  /* sneakers */
  for (const [b, n] of [[box.footL, 'foot_l'], [box.footR, 'foot_r']]) { const sh = sneaker(b); rig.add(sh); sh.updateMatrixWorld(true); bone(n).attach(sh); }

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

  /* the clip is a two-handed grip; make the left arm an exact mirror of the gun arm so each hand holds its own blaster */
  mixer.update(0); body.updateMatrixWorld(true);
  for (const bn of skin.skeleton.bones) {
    if (!ARM.test(bn.name) || !/_l$/.test(bn.name)) continue; const rn = bn.name.replace(/_l$/, '_r'), rb = bone(rn); if (!rb || !restW[rn]) continue;
    const corr = mirrorQ(restW[rn]).invert().multiply(restW[bn.name]), want = mirrorQ(rb.getWorldQuaternion(new THREE.Quaternion())).multiply(corr);
    bn.parent.updateWorldMatrix(true, false); bn.quaternion.copy(bn.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want)); bn.updateWorldMatrix(false, true);
  }
  /* blasters: right one seated in the fist, left one is its mirror image */
  const muzzles = [], gunR = blaster(MG), gunL = blaster(CY), hR = bone('hand_r');
  hR.add(gunR); gunR.scale.setScalar(0.85); gunR.position.set(-GUN.side, GUN.pos[1], GUN.pos[2]); gunR.rotation.set(...GUN.rot);
  /* the left hand's bone frame is the right one mirrored in x, so the same seat is mirrored there, whatever pose the arms are in */
  bone('hand_l').add(gunL); gunL.scale.setScalar(0.85); gunL.position.set(GUN.side, GUN.pos[1], GUN.pos[2]); { const q = gunR.quaternion; gunL.quaternion.set(q.x, -q.y, -q.z, q.w); }
  muzzles.push(gunL.userData.muzzle, gunR.userData.muzzle);

  /* rockets, neon, wheel lights */
  const flames = [];
  for (const [s, col] of [[-1, CY], [1, MG]]) {
    const p = rocketPod(col); p.position.set(s * 0.2, 0.36, -0.52); rig.add(p); flames.push(...p.userData.flames);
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
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), new THREE.MeshBasicMaterial({ map: ctex(256, 196, (c) => { c.fillStyle = '#0d0b18'; c.fillRect(0, 0, 256, 196); c.strokeStyle = '#1ef2ff'; c.lineWidth = 8; c.strokeRect(8, 8, 240, 180); c.font = '900 86px Arial Black, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff2bd6'; c.fillText('DMR', 131, 108); c.fillStyle = '#fff'; c.fillText('DMR', 128, 104); c.font = '700 28px monospace'; c.fillStyle = '#ffd23a'; c.fillText('DEADMAN ROLLN', 128, 158); }) }));
  plate.rotation.y = Math.PI; plate.position.set(0, 0.68, -0.335); rig.add(plate);

  rig.scale.setScalar(1.75);
  const spine = bone('spine_02'), armL = bone('upperarm_l'), armR = bone('upperarm_r'), handL = bone('hand_l'), handR = bone('hand_r');
  mixer.update(0); const allBones = skin.skeleton.bones, basePose = allBones.map((b) => b.quaternion.clone());
  hero.userData = { mixer, acts, wheels, flames, muzzles, spine, head: headB, rig, body, aimPitch: 0, headYaw: 0, mode: 'aim', t: 0, kick: [0, 0],
    /* once per frame: advance the skeleton, then layer aim pitch and the two-gun stance on top */
    /* once per frame. The seated aim pose is frozen: only small breathing, hand and head motion on top of it */
    tick(dt) {
      this.t += dt; const t = this.t;
      if (this.mode !== 'aim') { mixer.update(dt); return; }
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
