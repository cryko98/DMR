/* DMR: Last Man Rolln — models: hero, rival bots, airship, pickups, fx pools */
import * as THREE from 'three';
import { bake } from './bake.js';

const L = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const B = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
const ADD = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; };

function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- HERO: DeadManRolln in the rocket chair (forward = +Z) ---------- */
export function makeHero() {
  const g = new THREE.Group();
  const dark = L(0x15151d), steel = L(0x2b2d3d), skin = L(0xd79a6e), black = L(0x0c0c12), jeans = L(0x1d1f2b);
  const cy = B(0x1ef2ff), mg = B(0xff2bd6);

  /* wheels */
  const wheels = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.1, 8, 22), dark); tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.04, 6, 22), s < 0 ? cy : mg);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 8).rotateX(Math.PI / 2), steel);
    w.add(tire, rim, hub);
    for (let i = 0; i < 5; i++) { const sp = box(0.05, 0.46, 0.03, s < 0 ? cy : mg); sp.castShadow = false; sp.position.set(Math.sin(i * 1.2566) * 0.23, Math.cos(i * 1.2566) * 0.23, 0); sp.rotation.z = -i * 1.2566; w.add(sp); }
    w.rotation.y = Math.PI / 2; w.position.set(s * 0.66, 0.72, -0.1);
    const holder = new THREE.Group(); holder.add(w); g.add(holder); wheels.push(w);
  }
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.06, 6, 12), dark); c.rotation.y = Math.PI / 2; c.position.set(s * 0.42, 0.21, 0.82); g.add(c); g.add(box(0.06, 0.5, 0.06, steel, s * 0.42, 0.5, 0.78)); }

  /* frame + seat */
  g.add(box(1.02, 0.14, 1.0, dark, 0, 0.92, 0.05));
  g.add(box(1.0, 1.15, 0.16, dark, 0, 1.55, -0.5));
  g.add(box(0.5, 0.3, 0.14, steel, 0, 2.27, -0.5));
  g.add(box(0.06, 0.9, 0.06, cy, -0.5, 1.5, -0.42), box(0.06, 0.9, 0.06, mg, 0.5, 1.5, -0.42));
  g.add(box(0.1, 0.08, 0.8, steel, -0.56, 1.28, 0.05), box(0.1, 0.08, 0.8, steel, 0.56, 1.28, 0.05));
  g.add(box(0.9, 0.08, 0.5, steel, 0, 0.3, 0.98));
  g.add(box(0.06, 0.62, 0.06, steel, -0.36, 0.6, 0.78), box(0.06, 0.62, 0.06, steel, 0.36, 0.6, 0.78));

  /* twin rockets */
  const flames = [];
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.95, 10).rotateX(Math.PI / 2), steel); r.position.set(s * 0.36, 0.78, -1.0); r.castShadow = true;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 6, 14), s < 0 ? cy : mg); ring1.position.set(s * 0.36, 0.78, -0.75);
    const ring2 = ring1.clone(); ring2.position.z = -1.25;
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.6, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.8), ADD(0xffa53a, 0.9)); fl.position.set(s * 0.36, 0.78, -1.45);
    const fl2 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.0, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.5), ADD(0xffffff, 0.9)); fl2.position.copy(fl.position);
    g.add(r, ring1, ring2, fl, fl2); flames.push(fl, fl2);
  }

  /* legs */
  for (const s of [-1, 1]) {
    g.add(box(0.3, 0.26, 0.82, jeans, s * 0.22, 1.12, 0.22));
    g.add(box(0.26, 0.72, 0.26, jeans, s * 0.22, 0.72, 0.62));
    g.add(box(0.3, 0.2, 0.54, L(0xf2f2f7), s * 0.22, 0.42, 0.78));
    g.add(box(0.31, 0.07, 0.55, B(0x3a7bff), s * 0.22, 0.34, 0.78));
  }

  /* torso w/ skull tee */
  const skull = tex(128, 128, (c) => {
    c.fillStyle = '#0c0c12'; c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#f4f4f8'; c.beginPath(); c.arc(64, 54, 30, 0, 6.3); c.fill(); c.fillRect(46, 70, 36, 24);
    c.fillStyle = '#0c0c12'; c.beginPath(); c.arc(52, 54, 9, 0, 6.3); c.arc(76, 54, 9, 0, 6.3); c.fill();
    c.beginPath(); c.moveTo(64, 64); c.lineTo(59, 74); c.lineTo(69, 74); c.fill();
    for (let i = 0; i < 4; i++) c.fillRect(50 + i * 8, 80, 2, 14);
  });
  const upper = new THREE.Group(); upper.position.set(0, 1.1, -0.2); g.add(upper);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.44), [black, black, black, black, new THREE.MeshLambertMaterial({ map: skull }), black]);
  torso.position.y = 0.5; torso.castShadow = true; upper.add(torso);
  upper.add(box(0.22, 0.14, 0.2, skin, 0, 1.0, 0));

  /* head: cap, shades, beard */
  const head = new THREE.Group(); head.position.set(0, 1.3, 0.02); upper.add(head);
  head.add(box(0.44, 0.46, 0.44, skin));
  head.add(box(0.47, 0.22, 0.4, L(0x2a1a12), 0, -0.17, 0.05));
  head.add(box(0.3, 0.12, 0.12, L(0x2a1a12), 0, -0.3, 0.16));
  head.add(box(0.48, 0.16, 0.48, black, 0, 0.27, 0));
  head.add(box(0.46, 0.05, 0.3, black, 0, 0.2, 0.34));
  head.add(box(0.14, 0.08, 0.02, L(0xf4f4f8), 0, 0.28, 0.25));
  head.add(box(0.46, 0.13, 0.06, B(0x2f7bff), 0, 0.06, 0.23));
  head.add(box(0.5, 0.04, 0.3, black, 0, 0.08, 0.06));

  /* arms + twin blasters */
  const arms = new THREE.Group(); arms.position.set(0, 0.78, 0.05); upper.add(arms);
  const muzzles = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.x = s * 0.52; arms.add(a);
    const up = box(0.2, 0.2, 0.5, skin, 0, -0.06, 0.2); up.rotation.x = 0.35; a.add(up);
    a.add(box(0.22, 0.24, 0.26, black, 0, 0.02, 0.0));
    a.add(box(0.17, 0.17, 0.5, skin, 0, -0.08, 0.62));
    a.add(box(0.12, 0.26, 0.14, steel, 0, -0.12, 0.9));
    a.add(box(0.16, 0.2, 0.62, dark, 0, 0.04, 1.08));
    a.add(box(0.17, 0.05, 0.5, s < 0 ? cy : mg, 0, 0.15, 1.08));
    const mz = new THREE.Object3D(); mz.position.set(0, 0.05, 1.45); a.add(mz); muzzles.push(mz);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), ADD(s < 0 ? 0x9ff8ff : 0xff9eea, 0)); flash.position.copy(mz.position); a.add(flash); mz.userData.flash = flash;
  }

  /* back plate: what the player sees most of the time */
  const plate = tex(128, 128, (c) => { c.fillStyle = '#12101f'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#1ef2ff'; c.lineWidth = 6; c.strokeRect(6, 6, 116, 116); c.font = '900 40px Arial Black, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff2bd6'; c.fillText('DMR', 66, 62); c.fillStyle = '#fff'; c.fillText('DMR', 64, 60); c.font = '700 15px monospace'; c.fillStyle = '#ffd23a'; c.fillText('ROLLN', 64, 92); });
  const bp = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.9), new THREE.MeshBasicMaterial({ map: plate })); bp.rotation.y = Math.PI; bp.position.set(0, 1.58, -0.59); g.add(bp);
  g.add(box(1.04, 0.07, 0.2, mg, 0, 2.14, -0.5), box(1.04, 0.07, 0.2, cy, 0, 0.99, -0.5));
  g.scale.setScalar(1.12);
  g.userData = { wheels, flames, upper, arms, head, muzzles };
  return g;
}

/* ---------- RIVALS: market villains on hover discs ---------- */
export const RIVALS = [
  { kind: 'bear', color: 0xff5a3c, body: 0x7a4a2b },
  { kind: 'jeet', color: 0xff2b4f, body: 0x2a2f45 },
  { kind: 'rug', color: 0xb04bff, body: 0x3a2157 },
  { kind: 'paper', color: 0xffd23a, body: 0xe8e2d0 },
  { kind: 'fud', color: 0x3dff8a, body: 0x1f3d33 }
];
export function makeRival(def) {
  const g = new THREE.Group(), neon = B(def.color), body = L(def.body), dark = L(0x171822);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.8, 0.22, 16), dark); disc.position.y = 0.11; disc.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 6, 24).rotateX(Math.PI / 2), neon); ring.position.y = 0.16;
  const glow = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.0, 14, 1, true), ADD(def.color, 0.35)); glow.position.y = -0.5;
  g.add(disc, ring, glow);
  const fig = new THREE.Group(); fig.position.y = 0.22; g.add(fig);
  fig.add(box(0.26, 0.8, 0.28, dark, -0.2, 0.4, 0), box(0.26, 0.8, 0.28, dark, 0.2, 0.4, 0));
  fig.add(box(0.82, 0.9, 0.48, body, 0, 1.25, 0));
  fig.add(box(0.5, 0.12, 0.5, neon, 0, 0.84, 0));
  const head = new THREE.Group(); head.position.y = 2.02; fig.add(head);
  if (def.kind === 'bear') {
    head.add(box(0.62, 0.56, 0.56, body)); head.add(box(0.3, 0.22, 0.2, L(0xd9b38a), 0, -0.1, 0.34));
    head.add(box(0.2, 0.2, 0.12, body, -0.26, 0.34, 0), box(0.2, 0.2, 0.12, body, 0.26, 0.34, 0));
    head.add(box(0.1, 0.08, 0.04, neon, -0.15, 0.1, 0.29), box(0.1, 0.08, 0.04, neon, 0.15, 0.1, 0.29));
  } else if (def.kind === 'jeet') {
    head.add(box(0.74, 0.56, 0.5, dark));
    const t = tex(64, 48, (c) => { c.fillStyle = '#12060a'; c.fillRect(0, 0, 64, 48); c.fillStyle = '#ff2b4f'; [[6, 6, 14], [18, 12, 18], [30, 20, 14], [42, 26, 16], [54, 34, 10]].forEach(([x, y, h]) => { c.fillRect(x, y, 7, h); c.fillRect(x + 3, y - 4, 1, h + 8); }); });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.44), new THREE.MeshBasicMaterial({ map: t })); scr.position.z = 0.26; head.add(scr);
    head.add(box(0.04, 0.3, 0.04, dark, 0.2, 0.42, 0)); head.add(box(0.1, 0.1, 0.1, neon, 0.2, 0.6, 0));
  } else if (def.kind === 'rug') {
    head.add(box(0.5, 0.5, 0.48, L(0xcfa7ff))); head.add(box(0.8, 0.06, 0.8, dark, 0, 0.3, 0)); head.add(box(0.5, 0.42, 0.5, dark, 0, 0.52, 0)); head.add(box(0.52, 0.1, 0.52, neon, 0, 0.38, 0));
    head.add(box(0.5, 0.12, 0.05, dark, 0, 0.04, 0.24));
  } else if (def.kind === 'paper') {
    head.add(box(0.66, 0.8, 0.6, body, 0, 0.08, 0));
    head.add(box(0.12, 0.14, 0.03, dark, -0.15, 0.12, 0.31), box(0.12, 0.14, 0.03, dark, 0.15, 0.12, 0.31)); head.add(box(0.26, 0.05, 0.03, dark, 0, -0.14, 0.31));
  } else {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), body); s.castShadow = true; head.add(s);
    head.add(box(0.5, 0.12, 0.1, neon, 0, 0.02, 0.32));
    for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 5), neon); sp.position.set(Math.cos(i * 1.57) * 0.3, 0.38, Math.sin(i * 1.57) * 0.3); head.add(sp); }
  }
  const arms = new THREE.Group(); arms.position.set(0, 1.5, 0.1); fig.add(arms);
  arms.add(box(0.2, 0.2, 0.7, body, -0.5, 0, 0.3), box(0.2, 0.2, 0.7, body, 0.5, 0, 0.3));
  arms.add(box(0.2, 0.26, 1.1, dark, 0.34, -0.02, 0.9)); arms.add(box(0.22, 0.08, 0.7, neon, 0.34, 0.14, 0.9));
  const mz = new THREE.Object3D(); mz.position.set(0.34, 0, 1.5); arms.add(mz);

  /* hp bar */
  const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0a12, depthTest: false, transparent: true, opacity: 0.75 })); bg.scale.set(1.9, 0.2, 1); bg.position.y = 3.3;
  const fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: def.color, depthTest: false })); fg.center.set(0, 0.5); fg.scale.set(1.8, 0.12, 1); fg.position.set(-0.9, 3.3, 0);
  bg.renderOrder = 9; fg.renderOrder = 10; bg.visible = fg.visible = false; g.add(bg, fg);
  g.scale.setScalar(1.22);
  g.userData = { fig, arms, muzzle: mz, bar: [bg, fg], glow };
  return g;
}

/* ---------- AIRSHIP ---------- */
export function makeAirship() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), L(0x4a22a8, { flatShading: false, emissive: 0x1a0850 })); hull.scale.set(9, 9, 24); hull.position.y = 14;
  g.add(hull);
  for (const z of [-12, -4, 4, 12]) { const r = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(1 - (z / 24) ** 2) * 9 + 0.1, 0.22, 6, 32), B(z % 8 === 4 ? 0x1ef2ff : 0xff2bd6)); r.position.set(0, 14, z); g.add(r); }
  const side = tex(512, 160, (c) => { c.clearRect(0, 0, 512, 160); c.font = '900 130px Unbounded, Arial Black, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff2bd6'; c.fillText('$DMR', 260, 128); c.fillStyle = '#ffffff'; c.fillText('$DMR', 256, 124); });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(20, 6.2), new THREE.MeshBasicMaterial({ map: side, transparent: true })); p.position.set(s * 9.15, 14, 0); p.rotation.y = s * Math.PI / 2; g.add(p); }
  for (const [x, y, rz] of [[0, 22, 0], [0, 6, Math.PI], [8, 14, -Math.PI / 2], [-8, 14, Math.PI / 2]]) { const f = box(0.5, 6, 7, L(0x25105c), x, y, -20); f.rotation.z = rz; g.add(f); }
  const deck = box(8, 1, 16, L(0x15151d), 0, 0, 0); g.add(deck);
  g.add(box(8.2, 0.25, 16.2, B(0x1ef2ff), 0, -0.5, 0));
  g.add(box(8, 3.2, 0.5, L(0x1d1f2b), 0, 2, -8), box(0.4, 1.2, 16, L(0x1d1f2b), -4, 1, 0), box(0.4, 1.2, 16, L(0x1d1f2b), 4, 1, 0));
  for (const [x, z] of [[-3.6, -7], [3.6, -7], [-3.6, 7], [3.6, 7]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6.5, 6), L(0x2b2d3d)); c.position.set(x, 3.6, z); g.add(c); }
  const chev = tex(128, 128, (c) => { c.fillStyle = '#15151d'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#ffd23a'; c.lineWidth = 12; for (const y of [30, 66, 102]) { c.beginPath(); c.moveTo(20, y - 12); c.lineTo(64, y + 14); c.lineTo(108, y - 12); c.stroke(); } });
  const cp = new THREE.Mesh(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: chev })); cp.position.set(0, 0.52, 5); g.add(cp);
  return bake(g);
}

/* ---------- pickups ---------- */
const CRATE = { rocket: ['#ff8a2a', 0xff8a2a], shield: ['#1ec8ff', 0x1ec8ff], heal: ['#5cff7a', 0x5cff7a] }, crateSet = {};
const riseTex = () => tex(8, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#000'); g.addColorStop(0.55, '#333'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
let crateBox = null, crateHalo = null, crateRise = null;
/* every crate shows what is inside: a rocket, a shield or a health cross, in its own colour */
export function makeCrate(type = 'rocket') {
  const [css, hex] = CRATE[type];
  if (!crateBox) { crateBox = new THREE.BoxGeometry(1.36, 1.36, 1.36); crateHalo = new THREE.CylinderGeometry(0.55, 0.85, 9, 14, 1, true); crateRise = riseTex(); }
  if (!crateSet[type]) {
    const draw = (lum) => (c) => { c.fillStyle = lum ? '#000' : '#232638'; c.fillRect(0, 0, 128, 128);
      if (!lum) { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#3a3f58'); g.addColorStop(1, '#191b29'); c.fillStyle = g; c.fillRect(12, 12, 104, 104); c.fillStyle = '#0e0f18'; for (const [x, y] of [[20, 20], [108, 20], [20, 108], [108, 108]]) { c.beginPath(); c.arc(x, y, 4, 0, 6.3); c.fill(); } }
      c.strokeStyle = css; c.lineWidth = 9; c.strokeRect(4.5, 4.5, 119, 119); c.fillStyle = css; c.strokeStyle = css; c.lineWidth = 7; c.lineJoin = 'round';
      if (type === 'heal') { c.fillRect(53, 32, 22, 64); c.fillRect(32, 53, 64, 22); }
      else if (type === 'shield') { c.beginPath(); c.moveTo(64, 28); c.lineTo(94, 40); c.quadraticCurveTo(94, 80, 64, 100); c.quadraticCurveTo(34, 80, 34, 40); c.closePath(); c.fill(); }
      else { c.beginPath(); c.moveTo(64, 24); c.quadraticCurveTo(82, 44, 78, 80); c.lineTo(50, 80); c.quadraticCurveTo(46, 44, 64, 24); c.fill(); c.beginPath(); c.moveTo(50, 62); c.lineTo(36, 88); c.lineTo(50, 82); c.moveTo(78, 62); c.lineTo(92, 88); c.lineTo(78, 82); c.fill(); c.fillRect(58, 86, 12, 14); } };
    const lum = tex(128, 128, draw(true)); crateSet[type] = [new THREE.MeshLambertMaterial({ map: tex(128, 128, draw(false)), emissive: 0xffffff, emissiveMap: lum, emissiveIntensity: 0.75 }), new THREE.MeshBasicMaterial({ map: crateRise, color: hex, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })];
  }
  const g = new THREE.Group(), b = new THREE.Mesh(crateBox, crateSet[type][0]), halo = new THREE.Mesh(crateHalo, crateSet[type][1]); b.castShadow = true; halo.position.y = 4.4; g.add(b, halo); g.userData.body = b; g.userData.color = hex;
  return g;
}
/* the pickup: a spinning gold $DMR coin */
let coinFaceTex = null, coinEdgeTex = null, coinMesh = null;
export function makeShard() {
  if (!coinFaceTex) {
    coinFaceTex = tex(256, 256, (c) => {
      const g = c.createRadialGradient(100, 90, 10, 128, 128, 130); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.45, '#ffc93a'); g.addColorStop(1, '#b86a00'); c.fillStyle = g; c.beginPath(); c.arc(128, 128, 128, 0, 6.3); c.fill();
      c.strokeStyle = '#8a4b00'; c.lineWidth = 6; c.beginPath(); c.arc(128, 128, 104, 0, 6.3); c.stroke(); c.strokeStyle = '#ffe27a'; c.lineWidth = 3; c.beginPath(); c.arc(128, 128, 98, 0, 6.3); c.stroke();
      for (let i = 0; i < 36; i++) { const an = i / 36 * 6.283; c.fillStyle = '#9a5600'; c.beginPath(); c.arc(128 + Math.cos(an) * 116, 128 + Math.sin(an) * 116, 3, 0, 6.3); c.fill(); }
      c.font = '900 74px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#7a3f00'; c.fillText('$DMR', 131, 135); c.fillStyle = '#fff6c8'; c.fillText('$DMR', 127, 130); c.fillStyle = '#ffd23a'; c.fillText('$DMR', 128, 132);
    });
    coinEdgeTex = tex(64, 8, (c) => { for (let i = 0; i < 64; i += 4) { c.fillStyle = i % 8 ? '#ffcf4a' : '#a86200'; c.fillRect(i, 0, 4, 8); } }); coinEdgeTex.wrapS = THREE.RepeatWrapping; coinEdgeTex.repeat.set(10, 1);
  }
  if (!coinMesh) { /* built once and shared by every coin on the island */
    const R = 0.95, T = 0.16, c = new THREE.Group();
    const faceM = new THREE.MeshStandardMaterial({ map: coinFaceTex, metalness: 0.55, roughness: 0.3, emissive: 0xffa41a, emissiveMap: coinFaceTex, emissiveIntensity: 0.5 }), edgeM = new THREE.MeshStandardMaterial({ map: coinEdgeTex, metalness: 0.6, roughness: 0.3, emissive: 0x9a5a00, emissiveIntensity: 0.6 });
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(R, R, T, 32, 1, true).rotateX(Math.PI / 2), edgeM), rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.03, 0.06, 6, 32), edgeM), rim2 = rim.clone(); rim.position.z = T / 2; rim2.position.z = -T / 2;
    const f1 = new THREE.Mesh(new THREE.CircleGeometry(R, 32), faceM), f2 = f1.clone(); f1.position.z = T / 2; f2.position.z = -T / 2; f2.rotation.y = Math.PI; c.add(edge, rim, rim2, f1, f2);
    const glowT = tex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.6, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
    bake(c); coinMesh = [c.children.map((m) => [m.geometry, m.material]), new THREE.SpriteMaterial({ map: glowT, color: 0xffb52e, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })];
  }
  const g = new THREE.Group(); for (const [ge, mt] of coinMesh[0]) { const m = new THREE.Mesh(ge, mt); m.castShadow = true; g.add(m); }
  const halo = new THREE.Sprite(coinMesh[1]); halo.scale.setScalar(3.2); g.add(halo); g.scale.setScalar(1.45);
  return g;
}
export function makeRing(color) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TorusGeometry(6, 0.28, 8, 40), B(color)));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(6, 0.9, 8, 40), ADD(color, 0.18)));
  for (let i = 0; i < 8; i++) { const t = box(0.5, 1.1, 0.3, B(0xffffff)); t.castShadow = false; t.position.set(Math.cos(i * 0.785) * 6, Math.sin(i * 0.785) * 6, 0); t.rotation.z = i * 0.785 + Math.PI / 2; g.add(t); }
  return bake(g);
}
export function makeRocket() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.2, 8).rotateX(Math.PI / 2), L(0x26307a)); g.add(b);
  const n = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 8).rotateX(Math.PI / 2), B(0xffd23a)); n.position.z = 0.8; g.add(n);
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.4, 8).rotateX(-Math.PI / 2), ADD(0xffa53a, 0.9)); f.position.z = -1.2; g.add(f);
  return g;
}

/* ---------- FX: glowing sparks and drifting smoke in one draw call, tracers, shockwaves, light pillars, lightning ---------- */
export class FX {
  constructor(scene, max = 1800) {
    this.scene = scene; this.max = max; this.live = 0;
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.s = new Float32Array(max * 2); this.v = new Float32Array(max * 3); this.base = new Float32Array(max * 4);
    this.life = new Float32Array(max); this.ttl = new Float32Array(max); this.grav = new Float32Array(max); this.size = new Float32Array(max); this.grow = new Float32Array(max); this.drag = new Float32Array(max);
    const g = new THREE.BufferGeometry(); this.attrs = [new THREE.BufferAttribute(this.p, 3), new THREE.BufferAttribute(this.c, 4), new THREE.BufferAttribute(this.s, 2)]; for (const a of this.attrs) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.attrs[0]); g.setAttribute('aC', this.attrs[1]); g.setAttribute('aS', this.attrs[2]);
    /* left half: a soft spark, right half: a ragged puff of smoke */
    const atlas = tex(256, 128, (c) => { let gr = c.createRadialGradient(64, 64, 0, 64, 64, 62); gr.addColorStop(0, '#fff'); gr.addColorStop(0.22, 'rgba(255,255,255,.85)'); gr.addColorStop(0.5, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 34, q = 12 + Math.random() * 14, x = 192 + Math.cos(a) * r, y = 64 + Math.sin(a) * r; gr = c.createRadialGradient(x, y, 0, x, y, q); const w = 170 + Math.floor(Math.random() * 85); gr.addColorStop(0, 'rgba(' + w + ',' + w + ',' + w + ',.30)'); gr.addColorStop(1, 'rgba(' + w + ',' + w + ',' + w + ',0)'); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); } });
    atlas.premultiplyAlpha = true; this.uPx = { value: 700 };
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { map: { value: atlas }, uPx: this.uPx },
      vertexShader: 'attribute vec4 aC; attribute vec2 aS; varying vec4 vC; varying float vK; uniform float uPx; void main(){ vC = aC; vK = aS.y; vec4 v = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*v; gl_PointSize = min(aS.x*uPx*projectionMatrix[1][1]/max(-v.z,0.2), uPx*0.9); if (aS.x <= 0.0) gl_Position = vec4(2.0,2.0,2.0,1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; varying float vK; void main(){ vec4 t = texture2D(map, vec2((gl_PointCoord.x+vK)*0.5, gl_PointCoord.y)); gl_FragColor = vec4(t.rgb*vC.rgb*vC.a, t.a*vC.a*vK);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 7; scene.add(this.pts); this.cursor = 0; this._c = new THREE.Color();

    this.tracers = [];
    const tg = new THREE.BoxGeometry(0.1, 0.1, 1).translate(0, 0, 0.5);
    for (let i = 0; i < 70; i++) { const m = new THREE.Mesh(tg, ADD(0xffffff, 1)); m.visible = false; m.frustumCulled = false; scene.add(m); this.tracers.push({ m, t: 0, dur: 0, a: new THREE.Vector3(), b: new THREE.Vector3() }); }
    this.ti = 0;

    /* shockwave: a low wall of light running outward; pillar: a column of light where someone went down */
    const up = tex(8, 64, (c, w, h) => { const g2 = c.createLinearGradient(0, 0, 0, h); g2.addColorStop(0, '#000'); g2.addColorStop(0.6, '#3a3a3a'); g2.addColorStop(1, '#fff'); c.fillStyle = g2; c.fillRect(0, 0, w, h); });
    const wall = new THREE.CylinderGeometry(1, 0.97, 1, 48, 1, true).translate(0, 0.42, 0), col = new THREE.CylinderGeometry(0.75, 1, 1, 18, 1, true).translate(0, 0.5, 0), am = () => { const m = ADD(0xffffff, 1); m.map = up; m.side = THREE.DoubleSide; return m; };
    const pool = (n, geo) => Array.from({ length: n }, () => { const m = new THREE.Mesh(geo, am()); m.visible = false; m.renderOrder = 4; scene.add(m); return { m, t: 0, dur: 0, r: 1 }; });
    this.waves = pool(14, wall); this.wi = 0; this.pillars = pool(6, col); this.pi = 0;

    /* lightning: a ribbon that always faces the camera, so it has real width */
    this.bolts = [];
    for (let i = 0; i < 8; i++) { const geo = new THREE.BufferGeometry(), ix = []; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 6), 3)); for (let k = 0; k < 15; k++) { const q = k * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } geo.setIndex(ix); const m = ADD(0xbff8ff, 1); m.side = THREE.DoubleSide; const l = new THREE.Mesh(geo, m); l.visible = false; l.frustumCulled = false; scene.add(l); this.bolts.push({ l, t: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), pts: Array.from({ length: 16 }, () => new THREE.Vector3()) }); }
    this.bi = 0; this._d = new THREE.Vector3(); this._e = new THREE.Vector3();
  }
  /* kind: 0 = light (adds up), 1 = smoke (covers) */
  put(x, y, z, vx, vy, vz, ttl, grav, size, grow, kind, alpha, drag) {
    const i = this.cursor; this.cursor = (i + 1) % this.max; const a = i * 3, b = i * 4;
    this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.v[a] = vx; this.v[a + 1] = vy; this.v[a + 2] = vz;
    this.base[b] = this._c.r; this.base[b + 1] = this._c.g; this.base[b + 2] = this._c.b; this.base[b + 3] = alpha;
    this.life[i] = this.ttl[i] = ttl; this.grav[i] = grav; this.size[i] = size; this.grow[i] = grow; this.s[i * 2 + 1] = kind; this.drag[i] = drag;
  }
  burst(pos, color, count, speed, ttl = 0.7, grav = 12, up = 0.4, size = 0.5) {
    this._c.set(color);
    for (let k = 0; k < count; k++) { const a = Math.random() * 6.283, e = Math.acos(2 * Math.random() - 1), s = speed * (0.35 + Math.random() * 0.65);
      this.put(pos.x, pos.y, pos.z, Math.sin(e) * Math.cos(a) * s, Math.cos(e) * s + up * speed, Math.sin(e) * Math.sin(a) * s, ttl * (0.6 + Math.random() * 0.4), grav, size * (0.6 + Math.random() * 0.6), 0, 0, 1, 0.8); }
  }
  jet(pos, dir, color, count, speed, ttl = 0.35, size = 0.5) {
    this._c.set(color);
    for (let k = 0; k < count; k++) this.put(pos.x, pos.y, pos.z, dir.x * speed + (Math.random() - 0.5) * 2, dir.y * speed + (Math.random() - 0.5) * 2, dir.z * speed + (Math.random() - 0.5) * 2, ttl * (0.5 + Math.random() * 0.5), -1, size * (0.7 + Math.random() * 0.6), 0, 0, 1, 0);
  }
  smoke(pos, color, count, speed, ttl, size, alpha = 0.6, rise = 2, spread = 0.6) {
    this._c.set(color);
    for (let k = 0; k < count; k++) { const a = Math.random() * 6.283, s = speed * Math.random(); this.put(pos.x + (Math.random() - 0.5) * spread, pos.y + Math.random() * spread * 0.6, pos.z + (Math.random() - 0.5) * spread, Math.cos(a) * s, rise * (0.4 + Math.random() * 0.8), Math.sin(a) * s, ttl * (0.65 + Math.random() * 0.5), -0.3, size * (0.6 + Math.random() * 0.7), size * 1.3, 1, alpha, 1.6); }
  }
  flash(pos, color, size, ttl = 0.12) { this._c.set(color).multiplyScalar(1.6); this.put(pos.x, pos.y, pos.z, 0, 0, 0, ttl, 0, size, size * 1.5, 0, 1, 0); }
  tracer(a, b, color) {
    const t = this.tracers[this.ti]; this.ti = (this.ti + 1) % this.tracers.length;
    t.a.copy(a); t.b.copy(b); t.t = 0; t.dur = Math.max(0.05, a.distanceTo(b) / 420); t.m.material.color.set(color).multiplyScalar(1.7); t.m.visible = true;
  }
  wave(pos, color, r, dur = 0.5) {
    const w = this.waves[this.wi]; this.wi = (this.wi + 1) % this.waves.length;
    w.m.position.copy(pos); w.m.material.color.set(color).multiplyScalar(1.5); w.t = 0; w.dur = dur; w.r = r; w.m.visible = true;
  }
  pillar(pos, color, h = 26, r = 1.1, dur = 1.1) { const w = this.pillars[this.pi]; this.pi = (this.pi + 1) % this.pillars.length; w.m.position.copy(pos); w.m.material.color.set(color).multiplyScalar(1.3); w.t = 0; w.dur = dur; w.r = r; w.h = h; w.m.visible = true; }
  bolt(a, b) { const o = this.bolts[this.bi]; this.bi = (this.bi + 1) % this.bolts.length; o.a.copy(a); o.b.copy(b); o.t = 0.45; o.hold = 0; o.l.visible = true; }
  clear() { this.life.fill(0); this.s.fill(0); for (const l of [this.tracers, this.waves, this.pillars]) for (const o of l) o.m.visible = false; for (const o of this.bolts) o.l.visible = false; for (const a of this.attrs) a.needsUpdate = true; }
  update(dt, cam) {
    const { p, v, c, s, base, life, ttl, grav, size, grow, drag } = this; let live = 0;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) continue; live++;
      life[i] -= dt; if (life[i] <= 0) { s[i * 2] = 0; continue; }
      const a = i * 3, b = i * 4, dk = drag[i] ? Math.max(0, 1 - drag[i] * dt) : 1;
      v[a] *= dk; v[a + 2] *= dk; v[a + 1] = v[a + 1] * dk - grav[i] * dt;
      p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      const f = life[i] / ttl[i], k = s[i * 2 + 1] ? Math.min(1, (1 - f) * 9) * f : f;
      c[b] = base[b]; c[b + 1] = base[b + 1]; c[b + 2] = base[b + 2]; c[b + 3] = base[b + 3] * k; s[i * 2] = size[i] + grow[i] * (1 - f);
    }
    if (live || this.live) for (const a of this.attrs) a.needsUpdate = true; this.live = live; this.pts.visible = live > 0;
    for (const t of this.tracers) {
      if (!t.m.visible) continue;
      t.t += dt; const f = t.t / t.dur;
      if (f >= 1.25) { t.m.visible = false; continue; }
      const len = t.a.distanceTo(t.b), seg = Math.min(13, len);
      const head = Math.min(1, f) * len, tail = Math.max(0, head - seg);
      t.m.position.copy(t.a).lerp(t.b, len ? tail / len : 0); t.m.lookAt(t.b); t.m.scale.set(1, 1, Math.max(0.2, (head - tail) * (f > 1 ? 1 - (f - 1) * 4 : 1)));
    }
    for (const w of this.waves) {
      if (!w.m.visible) continue;
      w.t += dt; const f = w.t / w.dur; if (f >= 1) { w.m.visible = false; continue; }
      const r = 0.4 + (1 - (1 - f) * (1 - f)) * w.r; w.m.scale.set(r, Math.min(1.9, 0.5 + w.r * 0.11) * (1 - f * 0.55), r); w.m.material.opacity = (1 - f) * (1 - f);
    }
    for (const w of this.pillars) { if (!w.m.visible) continue; w.t += dt; const f = w.t / w.dur; if (f >= 1) { w.m.visible = false; continue; } const k = 1 - f; w.m.scale.set(w.r * (0.35 + k * k), w.h * Math.min(1, f * 7), w.r * (0.35 + k * k)); w.m.material.opacity = k * 0.85; }
    for (const o of this.bolts) {
      if (!o.l.visible) continue;
      o.t -= dt; if (o.t <= 0) { o.l.visible = false; continue; }
      const arr = o.l.geometry.attributes.position.array, n = 16;
      if ((o.hold -= dt) <= 0) { o.hold = 0.045; for (let i = 0; i < n; i++) { const f = i / (n - 1), j = (i === 0 || i === n - 1) ? 0 : Math.min(2.2, o.a.distanceTo(o.b) * 0.12); o.pts[i].lerpVectors(o.a, o.b, f).add(this._d.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j)); } }
      for (let i = 0; i < n; i++) { const q = o.pts[i]; this._d.subVectors(o.pts[Math.min(n - 1, i + 1)], o.pts[Math.max(0, i - 1)]); this._e.subVectors(cam || o.a, q).cross(this._d).normalize().multiplyScalar(0.11 * Math.min(1, o.t * 5)); arr[i * 6] = q.x - this._e.x; arr[i * 6 + 1] = q.y - this._e.y; arr[i * 6 + 2] = q.z - this._e.z; arr[i * 6 + 3] = q.x + this._e.x; arr[i * 6 + 4] = q.y + this._e.y; arr[i * 6 + 5] = q.z + this._e.z; }
      o.l.geometry.attributes.position.needsUpdate = true; o.l.material.opacity = Math.min(1, o.t * 4);
    }
  }
}
