/* DMR: Last Man Rolln — world: terrain, town, trees, sky, storm wall */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';
import { bake } from './bake.js';
import { makeLook } from './look.js';

export const ISLAND_R = 235;
export const TOWN_Y = 6;
export const WATER_Y = 0;

/* ---------- deterministic noise ---------- */
function hash(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, z * f); a *= 0.5; f *= 2.03; }
  return s / 0.9375;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function sstep(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

function baseH(x, z) {
  let h = fbm(x * 0.011 + 3.1, z * 0.011 - 1.7) * 34 - 7;
  h += Math.max(0, fbm(x * 0.0055 + 9, z * 0.0055 - 4) - 0.52) * 150;
  return Math.max(h, 1.2 + fbm(x * 0.03, z * 0.03) * 1.5);          // no inland lakes
}
/* settlements: a compact main town plus outposts spread around the island, each on its own levelled terrace */
export const SITES = [{ x: 0, z: 0, r: 40, fade: 36, main: true, name: 'ROLLN PLAZA' }, { x: 118, z: 52, name: 'NEON ARCADE', kind: 'arcade' }, { x: -120, z: 44, name: 'WRECK YARD', kind: 'wreck' }, { x: 52, z: -122, name: 'SIGNAL TOWER', kind: 'tower' }, { x: -74, z: -108, name: 'THE VAULT', kind: 'vault' }, { x: -14, z: 130, name: 'CARGO DOCK', kind: 'dock' }]
  .map((o) => ({ r: 29, fade: 26, ...o, y: o.main ? TOWN_Y : clamp(baseH(o.x, o.z), 4.5, 18), rot: Math.round(Math.atan2(-o.x, -o.z) / (Math.PI / 2)) * Math.PI / 2 }));
/* roads as centre, length, heading: the main cross plus one street through each outpost, pointing at the town */
export const ROADS = SITES.flatMap((o) => o.main ? [{ x: 0, z: 0, len: 78, rot: 0, y: o.y }, { x: 0, z: 0, len: 78, rot: Math.PI / 2, y: o.y }] : [{ x: o.x, z: o.z, len: 44, rot: o.rot, y: o.y }]);
export const onRoad = (x, z, pad = 0) => ROADS.some((r) => { const dx = x - r.x, dz = z - r.z, sn = Math.sin(r.rot), cs = Math.cos(r.rot); return Math.abs(dx * sn + dz * cs) < r.len / 2 + pad && Math.abs(dx * cs - dz * sn) < 4 + pad; });
/* dirt tracks from the main town out to each outpost, gently winding */
export const PATHS = SITES.filter((o) => !o.main).map((o) => {
  const ends = [[39, 0], [-39, 0], [0, 39], [0, -39]], s = ends.reduce((a, b) => Math.hypot(b[0] - o.x, b[1] - o.z) < Math.hypot(a[0] - o.x, a[1] - o.z) ? b : a);
  const dx = Math.sin(o.rot), dz = Math.cos(o.rot), sg = Math.hypot(o.x + dx * 22, o.z + dz * 22) < Math.hypot(o.x - dx * 22, o.z - dz * 22) ? 1 : -1;
  const e = [o.x + dx * 22 * sg, o.z + dz * 22 * sg], d = Math.hypot(e[0] - s[0], e[1] - s[1]), k = d * 0.55;
  const t0 = [s[0] / 39 * k, s[1] / 39 * k], t1 = [-dx * sg * k, -dz * sg * k], pts = [], n = Math.ceil(d / 3);
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = 2 * t * t * t - 3 * t * t + 1, b = t * t * t - 2 * t * t + t, c = -2 * t * t * t + 3 * t * t, dd = t * t * t - t * t;
    const wv = Math.sin(t * d * 0.05 + o.x) * 4 * sstep(0, 0.3, t) * sstep(0, 0.3, 1 - t), px = a * s[0] + b * t0[0] + c * e[0] + dd * t1[0], pz = a * s[1] + b * t0[1] + c * e[1] + dd * t1[1];
    pts.push({ x: px - (e[1] - s[1]) / d * wv, z: pz + (e[0] - s[0]) / d * wv });
  }
  return pts;
});
export const onPath = (x, z, pad = 0) => PATHS.some((pts) => pts.some((p) => Math.abs(p.x - x) < 3 + pad && Math.abs(p.z - z) < 3 + pad));
export function heightAt(x, z) {
  const d = Math.hypot(x, z);
  let h = baseH(x, z);
  for (const o of SITES) { const ds = Math.hypot(x - o.x, z - o.z); if (ds < o.r + o.fade) h = lerp(h, o.y, sstep(o.r + o.fade, o.r, ds)); }
  h = lerp(-9, h, sstep(ISLAND_R, ISLAND_R - 60, d + fbm(x * 0.02, z * 0.02) * 30)); // coast
  return h;
}
export const groundAt = (x, z) => Math.max(heightAt(x, z), WATER_Y + 0.15);

/* ---------- seeded rng for layout ---------- */
let seed = 1337;
export function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
const rr = (a, b) => a + rnd() * (b - a);

/* ---------- canvas texture helpers ---------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function buildWorld(scene, opts = {}) {
  const world = { boxes: [], trees: [], pads: [], update: null }; let look = null;
  const lowFx = !!opts.low;

  /* ----- lights: a warm afternoon sun, low enough to give every tree and wall a long shadow ----- */
  const SUN_DIR = new THREE.Vector3(86, 104, 58).normalize(), hemi = new THREE.HemisphereLight(0xc4e4ff, 0x5a7a3e, 1.55); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d2, 3.0), SH = 62, SHM = 2048;
  if (!lowFx) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHM, SHM);
    const sc = sun.shadow.camera; sc.left = -SH; sc.right = SH; sc.top = SH; sc.bottom = -SH; sc.near = 10; sc.far = 420;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.5;
  }
  scene.add(sun, sun.target);
  world.sun = sun;
  /* the shadow map follows the player in whole texels, so shadow edges stay still instead of crawling */
  const sx1 = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize(), sy1 = SUN_DIR.clone().cross(sx1), snapP = new THREE.Vector3();
  world.aimSun = (x, y, z) => { const tx = SH * 2 / SHM, p = snapP.set(x, y, z), a = Math.round(p.dot(sx1) / tx) * tx, b = Math.round(p.dot(sy1) / tx) * tx, c = p.dot(SUN_DIR); p.set(0, 0, 0).addScaledVector(sx1, a).addScaledVector(sy1, b).addScaledVector(SUN_DIR, c); sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN_DIR, 190); };
  world.aimSun(0, TOWN_Y, 0);

  /* ----- terrain ----- */
  const SIZE = 620, SEG = 150;
  const tg = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position, heights = new Float32Array(pos.count); heights.max = 0;
  for (let i = 0; i < pos.count; i++) { const h = heightAt(pos.getX(i), pos.getZ(i)); pos.setY(i, h); heights[i] = h; heights.max = Math.max(heights.max, h); }
  tg.computeVertexNormals();
  /* painted ground detail: blotchy grass/dirt noise multiplied over the height colours */
  const groundTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const x = rnd() * w, y = rnd() * h, r = 4 + rnd() * 26, v = 170 + Math.floor(rnd() * 85); g.fillStyle = 'rgba(' + v + ',' + v + ',' + Math.floor(v * 0.94) + ',0.16)'; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, 6.3); g.fill(); } }
    for (let i = 0; i < 9000; i++) { const x = rnd() * w, y = rnd() * h, v = 120 + Math.floor(rnd() * 135); g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.35)'; g.fillRect(x, y, 1.2, 2 + rnd() * 3); }
  });
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(46, 46); groundTex.anisotropy = 8;
  const terrain = new THREE.Mesh(tg, null); terrain.receiveShadow = true; /* its material comes from the look module once the town is laid out */

  /* ----- roads ----- */
  const vr = (() => { let q = 7331; return () => (q = (q * 16807) % 2147483647) / 2147483647; })(); /* looks only: never touches the layout generator */
  const roadTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#41434f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { const v = 40 + Math.floor(vr() * 70); g.fillStyle = `rgba(${v},${v},${v + 10},.35)`; g.fillRect(vr() * w, vr() * h, 1 + vr() * 2, 1 + vr() * 2); }
    for (let i = 0; i < 7; i++) { const x = 40 + vr() * (w - 80), y = vr() * h; g.fillStyle = 'rgba(28,29,38,.35)'; g.fillRect(x, y, 26 + vr() * 40, 18 + vr() * 50); }
    g.strokeStyle = 'rgba(20,20,28,.6)'; g.lineWidth = 1.4; for (let i = 0; i < 9; i++) { let x = vr() * w, y = vr() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (vr() - 0.5) * 26; y += vr() * 18; g.lineTo(x, y); } g.stroke(); }
    for (const x of [w * 0.27, w * 0.73]) { const gr = g.createLinearGradient(x - 26, 0, x + 26, 0); gr.addColorStop(0, 'rgba(20,20,28,0)'); gr.addColorStop(0.5, 'rgba(20,20,28,.28)'); gr.addColorStop(1, 'rgba(20,20,28,0)'); g.fillStyle = gr; g.fillRect(x - 26, 0, 52, h); }
    g.fillStyle = '#d9d9e2'; g.fillRect(9, 0, 7, h); g.fillRect(w - 16, 0, 7, h);
    g.fillStyle = '#f0c030'; g.fillRect(w / 2 - 13, 40, 9, 220); g.fillRect(w / 2 + 4, 40, 9, 220);
    for (let i = 0; i < 700; i++) { g.fillStyle = 'rgba(65,67,79,.55)'; g.fillRect(vr() * w, vr() * h, 2, 1 + vr() * 3); }
  });
  roadTex.wrapT = THREE.RepeatWrapping;
  const mkRoad = ({ x, z, len, rot, y }) => {
    const t = roadTex.clone(); t.needsUpdate = true; t.repeat.set(1, Math.round(len / 16)); /* whole dashes only: never one cut in half at the end of a street */
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, len).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t }));
    m.position.set(x, y + 0.07, z); m.rotation.y = rot; Object.assign(m.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.receiveShadow = true; scene.add(m);
  };
  ROADS.forEach(mkRoad);
  /* the square in the middle of the main town: a paved circle with the coin's sign in neon */
  const plazaTex = canvasTex(1024, 1024, (g, w) => { const c = w / 2; g.fillStyle = '#2d2f42'; g.fillRect(0, 0, w, w);
    for (let r = 70, k = 0; r < c; r += 58, k++) { const n = 10 + k * 7; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + k * 0.4, b = 6.283 / n, v = 42 + Math.floor(vr() * 26); g.fillStyle = `rgb(${v},${v + 2},${v + 20})`; g.beginPath(); g.arc(c, c, r + 53, a + 0.012, a + b - 0.012); g.arc(c, c, r, a + b - 0.02, a + 0.02, true); g.fill(); } }
    g.fillStyle = '#14121f'; g.beginPath(); g.arc(c, c, 190, 0, 6.3); g.fill(); });
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(9, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: plazaTex, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  plaza.position.set(0, TOWN_Y + 0.09, 0); plaza.receiveShadow = true; scene.add(plaza);
  const inlay = canvasTex(1024, 1024, (g, w) => { const c = w / 2; g.clearRect(0, 0, w, w); g.lineWidth = 20; g.strokeStyle = '#1ef2ff'; g.beginPath(); g.arc(c, c, c - 14, 0, 6.3); g.stroke(); g.lineWidth = 8; g.strokeStyle = '#ff2bd6'; g.beginPath(); g.arc(c, c, 186, 0, 6.3); g.stroke(); g.strokeStyle = '#ff2bd6'; g.lineWidth = 6; for (let i = 0; i < 16; i++) { const a = i * 0.3927; g.beginPath(); g.moveTo(c + Math.cos(a) * 215, c + Math.sin(a) * 215); g.lineTo(c + Math.cos(a) * (i % 2 ? 280 : 420), c + Math.sin(a) * (i % 2 ? 280 : 420)); g.stroke(); } g.font = '900 108px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd23a'; g.fillText('$DMR', c, c + 6); });
  const plazaRing = new THREE.Mesh(new THREE.CircleGeometry(9, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: inlay, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
  plazaRing.position.set(0, TOWN_Y + 0.11, 0); plazaRing.renderOrder = 1; scene.add(plazaRing);

  /* ----- country roads: the same asphalt as the streets, draped over the terrain out to every outpost ----- */
  const trackTex = roadTex.clone(); trackTex.needsUpdate = true;
  const trackMat = new THREE.MeshLambertMaterial({ map: trackTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  /* height of the drawn terrain mesh (flat triangles between grid points), which near slopes differs from the smooth height function */
  const meshH = (x, z) => {
    const cs = SIZE / SEG, fx = (x + SIZE / 2) / cs, fz = (z + SIZE / 2) / cs, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, X = ix * cs - SIZE / 2, Z = iz * cs - SIZE / 2;
    const n = SEG + 1, q = iz * n + ix, out = ix < 0 || iz < 0 || ix >= SEG || iz >= SEG; /* read from the finished grid: this runs for every roller in every frame */
    const a = out ? -9 : heights[q], b = out ? -9 : heights[q + n], c2 = out ? -9 : heights[q + n + 1], d = out ? -9 : heights[q + 1];
    return Math.max(u + v <= 1 ? a + (d - a) * u + (b - a) * v : c2 + (b - c2) * (1 - u) + (d - c2) * (1 - v), WATER_Y + 0.15);
  };
  world.surf = (x, z) => Math.max(meshH(x, z), groundAt(x, z));
  /* where two roads run into each other their painted lines would cross: that part is drawn as plain asphalt */
  trackMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPlain; varying float vPlain;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlain = aPlain;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPlain;').replace('#include <map_fragment>', 'diffuseColor *= mix(texture2D(map, vMapUv), texture2D(map, vec2(0.10+vMapUv.x*0.32, vMapUv.y)), smoothstep(0.35,0.65,vPlain));'); };
  const distPath = (pts, x, z) => { let m = 1e9; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1); m = Math.min(m, Math.hypot(a.x + dx * t - x, a.z + dz * t - z)); } return m; };
  PATHS.forEach((path0, pi) => {
    /* both ends reach a little way in over the street, so there is never a gap at the join */
    const st = SITES.filter((o) => !o.main)[pi], over = (a, c, k) => { const l = Math.hypot(a.x - c.x, a.z - c.z); return { x: a.x - (a.x - c.x) / l * k, z: a.z - (a.z - c.z) / l * k }; }, p1 = path0[path0.length - 1], coarse = [over(path0[0], SITES[0], 1.6), over(path0[0], SITES[0], 0.4), ...path0, over(p1, st, 0.4), over(p1, st, 1.6)], others = PATHS.filter((q) => q !== path0);
    /* resample finely so the ribbon follows every terrain facet instead of cutting under it */
    const pts = []; for (let i = 0; i < coarse.length - 1; i++) { const a = coarse[i], b = coarse[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.1)); for (let k = 0; k < n; k++) pts.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }); } pts.push(coarse[coarse.length - 1]);
    const ACROSS = [-4, -3.2, -1, 0, 1, 3.2, 4], NA = ACROSS.length, pos = [], uv = [], idx = [], plain = []; let run = 0, total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); const vs = Math.round(total / 16) / total;
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, dl = Math.hypot(dx, dz) || 1, nx = -dz / dl, nz = dx / dl; if (i) run += Math.hypot(p.x - a.x, p.z - a.z); const near = Math.min(run, total - run), lift = 0.085 + pi * 0.012 + 0.11 * sstep(3, 12, near);
      ACROSS.forEach((o) => { const x = p.x + nx * o, z = p.z + nz * o, ao = Math.abs(o); pos.push(x, Math.max(meshH(x, z), groundAt(x, z)) + lift, z); uv.push((o + 4) / 8, run * vs); let q = 0; for (const other of others) { const d = distPath(other, x, z); if (ao > 3 ? d < ao - 0.12 : d > 0.35 && d < 4.2) q = 1; } plain.push(q); }); });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < NA - 1; k++) { const a = i * NA + k, b = a + NA; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const tgm = new THREE.BufferGeometry(); tgm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tgm.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tgm.setAttribute('aPlain', new THREE.Float32BufferAttribute(plain, 1)); tgm.setIndex(idx); tgm.computeVertexNormals();
    const tm = new THREE.Mesh(tgm, trackMat); tm.receiveShadow = true; tm.renderOrder = 1; scene.add(tm);
  });

  /* ----- houses ----- */
  let houseN = 0;
  const addBox = (x, z, hw, hd, y, top) => world.boxes.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, minY: y - 2, maxY: top });
  /* houses and cars are real models (Quaternius building pack + low-poly car pack, CC0), loaded below; colliders exist right away */
  const houseSpots = [], carSpots = [];
  const mkHouse = (x, z, w, d, h, faceRot, y = TOWN_Y) => {
    const swap = Math.abs(Math.sin(faceRot)) > 0.5, hw = (swap ? d : w) / 2, hd = (swap ? w : d) / 2;
    const box = { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, minY: y - 2, maxY: y + h + 1.6 }; world.boxes.push(box);
    houseSpots.push({ x, z, y, w, rot: faceRot, swap, box, i: houseN++ });
  };
  /* main town: eight houses on the cross, two per corner */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mkHouse(sx * 18, sz * 12.5, rr(8.5, 10.5), rr(7, 8.5), rr(5, 6.6), sz > 0 ? Math.PI : 0);
    mkHouse(sx * 12.5, sz * 31, rr(7, 8.5), rr(8.5, 10.5), rr(5, 6.6), sx > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  /* outposts: a short street with houses on both sides, mirrored from one outpost to the next */
  const faceOf = (ox, oz) => Math.abs(oz) > Math.abs(ox) ? (oz > 0 ? Math.PI : 0) : (ox > 0 ? -Math.PI / 2 : Math.PI / 2);
  SITES.forEach((o, n) => {
    if (o.main) return; const dx = Math.round(Math.sin(o.rot)), dz = Math.round(Math.cos(o.rot)), px = dz, pz = -dx, m = n % 2 ? 1 : -1;
    for (const [side, along] of [[m, -10], [m, 9], [-m, -2], [-m, 15]]) { const ox = px * side * 12.5, oz = pz * side * 12.5; mkHouse(o.x + ox + dx * along, o.z + oz + dz * along, rr(8, 9.5), rr(7, 8.2), rr(5, 6.6), faceOf(ox, oz), o.y); }
  });

  /* ----- cars (cover) ----- */
  const carCols = [0xe94f4f, 0xf5c93b, 0x35c5b0, 0x6b7cff, 0xf2f2f2];
  const mkCar = (x, z, rot, y = TOWN_Y) => { if (world.boxes.some(bx => x > bx.minX - 3 && x < bx.maxX + 3 && z > bx.minZ - 3 && z < bx.maxZ + 3)) return; const sw = Math.abs(Math.sin(rot)) > 0.5; addBox(x, z, sw ? 2.6 : 1.3, sw ? 1.3 : 2.6, y, y + 2.1); carSpots.push({ x, z, y, rot, i: carSpots.length }); };
  mkCar(6.5, 24, 0); mkCar(-6.5, -22, 0); mkCar(30, -6.5, Math.PI / 2);
  SITES.forEach((o) => { if (o.main) return; const sn = Math.sin(o.rot), cs = Math.cos(o.rot); mkCar(o.x - sn * 14 + cs * 6.5 * (SITES.indexOf(o) % 2 ? -1 : 1), o.z - cs * 14 - sn * 6.5 * (SITES.indexOf(o) % 2 ? -1 : 1), o.rot, o.y); });

  /* ----- street lamps along every road ----- */
  { const lamps = []; for (const r of ROADS) { const sn = Math.sin(r.rot), cs = Math.cos(r.rot); for (let t = -r.len / 2 + 6, k = 0; t <= r.len / 2 - 6; t += 16, k++) { if (Math.abs(t) < 11 && r.len > 60) continue; const sd = k % 2 ? 1 : -1; lamps.push({ x: r.x + sn * t + cs * 5.4 * sd, z: r.z + cs * t - sn * 5.4 * sd, y: r.y, ax: -cs * sd, az: sn * sd }); } }
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 5.4, 6).translate(0, 2.7, 0), new THREE.MeshStandardMaterial({ color: 0x23242e, roughness: 0.5, metalness: 0.6 }), lamps.length);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.1, 0.14).translate(0.7, 5.36, 0), pole.material, lamps.length);
    const bulb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.12, 0.3).translate(1.2, 5.26, 0), new THREE.MeshBasicMaterial({ color: 0xfff0c2 }), lamps.length);
    const d = new THREE.Object3D(); lamps.forEach((l, i) => { d.position.set(l.x, l.y, l.z); d.rotation.set(0, Math.atan2(-l.az, l.ax), 0); d.updateMatrix(); pole.setMatrixAt(i, d.matrix); arm.setMatrixAt(i, d.matrix); bulb.setMatrixAt(i, d.matrix); addBox(l.x, l.z, 0.22, 0.22, l.y, l.y + 5.4); });
    pole.castShadow = !lowFx; scene.add(pole, arm, bulb);
    /* halo and light pool under every lamp, brighter as the evening comes */
    const soft = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    const hg = new THREE.BufferGeometry(), hp = []; for (const l of lamps) hp.push(l.x + l.ax * 1.2, l.y + 5.2, l.z + l.az * 1.2); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    const hm = new THREE.PointsMaterial({ map: soft, color: 0xffc87a, size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.2 }), halo = new THREE.Points(hg, hm); halo.renderOrder = 4; scene.add(halo);
    const pm = new THREE.MeshBasicMaterial({ map: soft, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), pm, lamps.length); lamps.forEach((l, i) => { d.position.set(l.x + l.ax * 1.6, l.y + 0.13, l.z + l.az * 1.6); d.rotation.set(0, 0, 0); d.updateMatrix(); pool.setMatrixAt(i, d.matrix); }); pool.renderOrder = 2; pool.visible = false; scene.add(pool);
    world.lampMood = (k) => { hm.opacity = 0.16 + k * 0.5; pm.opacity = k * 0.42; pool.visible = k > 0.03; }; }

  /* ----- landmarks: one unmistakable structure and a floating name over every outpost ----- */
  const lmTicks = [];
  { const neon = (c) => new THREE.MeshBasicMaterial({ color: c }), mat = (c, em = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: em });
    const nameSign = (g, name, y) => { const t = canvasTex(512, 128, (c) => { c.clearRect(0, 0, 512, 128); c.font = '900 62px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = '#14081f'; c.strokeText(name, 256, 64, 490); c.fillStyle = '#ff2bd6'; c.fillText(name, 259, 68, 490); c.fillStyle = '#fff'; c.fillText(name, 256, 64, 490); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: 0xb4b4b4, transparent: true, depthWrite: false, fog: false })); s.scale.set(22, 5.5, 1); s.position.y = y; g.add(s); };
    for (const o of SITES) {
      if (o.main) continue;
      /* the emptiest spot inside the flattened part of the settlement: as far as possible from houses, cars and the street */
      const gap = (x, z) => { let d = 99; for (const bx of world.boxes) d = Math.min(d, Math.max(bx.minX - x, x - bx.maxX, bx.minZ - z, z - bx.maxZ)); return onRoad(x, z, 8) ? -1 : d; };
      let gx = o.x, gz = o.z, bestGap = -9; for (let rd = 13; rd <= 23; rd += 2) for (let k = 0; k < 20; k++) { const a = k * 0.31416, x = o.x + Math.cos(a) * rd, z = o.z + Math.sin(a) * rd, q = Math.min(gap(x, z), 14) - rd * 0.05; if (q > bestGap) { bestGap = q; gx = x; gz = z; } }
      const live = []; const y0 = o.y, g = new THREE.Group(); g.position.set(gx, y0, gz); scene.add(g); o.lm = { x: gx, z: gz, gap: bestGap };
      const blk = (wd, h, d, x, y, z, m, solid) => { const ms = new THREE.Mesh(new THREE.BoxGeometry(wd, h, d), m); ms.position.set(x, y + h / 2, z); ms.castShadow = !lowFx && solid; ms.receiveShadow = true; g.add(ms); if (solid) addBox(gx + x, gz + z, wd / 2, d / 2, y0, y0 + y + h); return ms; };
      const cont = (x, y, z, c, turn) => { const wd = turn ? 2.5 : 6, d = turn ? 6 : 2.5; blk(wd, 2.6, d, x, y, z, mat(c), true); blk(wd + 0.06, 0.14, d + 0.06, x, y + 2.5, z, mat(0x20222e)); blk(wd + 0.06, 0.14, d + 0.06, x, y, z, mat(0x20222e)); };
      if (o.kind === 'tower') {
        blk(3.4, 0.7, 3.4, 0, 0, 0, mat(0x2a2d3c), true); blk(0.9, 25, 0.9, 0, 0.7, 0, mat(0x3a3e52), false);
        for (const y of [7, 13, 19]) blk(3.4 - y * 0.06, 0.25, 3.4 - y * 0.06, 0, y, 0, mat(0x565b74));
        for (const [x, z] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) blk(0.14, 25, 0.14, x, 0.7, z, neon(0x1ef2ff));
        const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 0.25, 0.9, 18, 1, true), new THREE.MeshLambertMaterial({ color: 0xe6e6f2, side: THREE.DoubleSide })); dish.position.set(1.3, 21.5, 0); dish.rotation.z = -1.1; g.add(dish);
        const bc = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), neon(0xff2b4a)); bc.position.y = 26.3; g.add(bc); live.push(bc); lmTicks.push((t) => { bc.scale.setScalar(Math.sin(t * 4) > 0.2 ? 1.5 : 0.6); });
        nameSign(g, o.name, 31);
      } else if (o.kind === 'arcade') {
        blk(1.1, 8, 1.1, -5.5, 0, 0, mat(0x2a1440), true); blk(1.1, 8, 1.1, 5.5, 0, 0, mat(0x2a1440), true); blk(12.4, 1.6, 1.2, 0, 8, 0, mat(0x180c28));
        blk(12.6, 0.2, 1.35, 0, 7.9, 0, neon(0x1ef2ff)); blk(12.6, 0.2, 1.35, 0, 9.6, 0, neon(0xff2bd6)); blk(0.2, 8, 1.25, -5.5, 0, 0, neon(0xff2bd6)); blk(0.2, 8, 1.25, 5.5, 0, 0, neon(0x1ef2ff));
        const st = canvasTex(512, 64, (c) => { c.fillStyle = '#12061e'; c.fillRect(0, 0, 512, 64); c.font = '900 46px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd23a'; c.fillText('A R C A D E', 256, 35); });
        for (const s of [1, -1]) { const sp = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.3), new THREE.MeshBasicMaterial({ map: st })); sp.position.set(0, 8.8, 0.62 * s); if (s < 0) sp.rotation.y = Math.PI; g.add(sp); }
        [0x1ef2ff, 0xff2bd6, 0xffd23a, 0x7a3cff].forEach((c, i) => { const x = -3.6 + i * 2.4; blk(1.2, 2.3, 1.1, x, 0, 4.5, mat(0x1c1030), true); const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), neon(c)); sc.position.set(x, 1.65, 3.94); sc.rotation.y = Math.PI; g.add(sc); blk(1.24, 0.12, 1.14, x, 2.3, 4.5, neon(c)); });
        nameSign(g, o.name, 13.5);
      } else if (o.kind === 'wreck') {
        cont(-3.6, 0, -2.2, 0xb8402e); cont(3.4, 0, -2.2, 0x2e6fb8); cont(-0.4, 2.6, -2.2, 0xd8a531); cont(-5, 0, 3.4, 0x3c8f5a, true); cont(4.6, 0, 3.6, 0x7a4a9a, true);
        for (const [x, z, s] of [[0.4, 3.2, 1.3], [1.6, 4.4, 0.9], [-1.2, 4.6, 1.1]]) blk(s, s * 0.7, s, x, 0, z, mat(0x34343c), true);
        nameSign(g, o.name, 10);
      } else if (o.kind === 'vault') {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5, 5.2, 22), mat(0x2c3040)); body.position.y = 2.6; body.castShadow = !lowFx; body.receiveShadow = true; g.add(body); addBox(gx, gz, 4.3, 4.3, y0, y0 + 5.2);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(4.6, 22, 10, 0, 6.3, 0, 1.57), mat(0x3a3f55)); dome.position.y = 5.2; dome.scale.y = 0.35; g.add(dome);
        const band = new THREE.Mesh(new THREE.TorusGeometry(4.85, 0.12, 6, 40), neon(0xffd23a)); band.rotation.x = 1.5708; band.position.y = 4.6; g.add(band);
        const door = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.5, 26), mat(0xd9a520, 0x5a3c00)); door.rotation.x = 1.5708; door.position.set(0, 2.5, 4.85); g.add(door);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.1, 6, 32), neon(0xffe27a)); ring.position.set(0, 2.5, 5.05); g.add(ring);
        for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 0.14), mat(0x8a6200)); sp.position.set(0, 2.5, 5.14); sp.rotation.z = i * 0.785; g.add(sp); live.push(sp); lmTicks.push((t) => { sp.rotation.z = i * 0.785 + t * 0.3; }); }
        for (const [x, z, n] of [[-6.4, 3, 4], [6.2, 3.4, 3], [6.9, 1.6, 2]]) { const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, n * 0.3, 18), mat(0xffc93a, 0x6a4400)); stack.position.set(x, n * 0.15, z); stack.castShadow = !lowFx; g.add(stack); addBox(gx + x, gz + z, 0.7, 0.7, y0, y0 + n * 0.3); }
        nameSign(g, o.name, 10.5);
      } else {
        cont(-3.5, 0, 2.6, 0x2e6fb8); cont(3.3, 0, 2.6, 0xb8402e); cont(-0.2, 2.6, 2.6, 0x3c8f5a);
        blk(0.9, 13, 0.9, -4.5, 0, -3.5, mat(0xd8a531), true); blk(0.9, 13, 0.9, 4.5, 0, -3.5, mat(0xd8a531), true); blk(15, 0.9, 0.9, 1.5, 13, -3.5, mat(0xd8a531)); blk(0.12, 5.4, 0.12, 6.5, 7.6, -3.5, mat(0x20222e));
        const hang = blk(3.2, 1.7, 1.7, 6.5, 5.9, -3.5, mat(0xd24a8a)); live.push(hang); lmTicks.push((t) => { hang.rotation.y = Math.sin(t * 0.7) * 0.25; });
        blk(1.6, 1.2, 1.6, 4.5, 13.9, -3.5, mat(0x2a2d3c)); blk(0.5, 0.5, 0.5, -6, 13.2, -3.5, neon(0xff2b4a));
        nameSign(g, o.name, 17.5);
      }
      bake(g, live);
    }
  }

  /* ----- cover props (Quaternius Sci-Fi Essentials Kit, CC0): crates and barrels stacked around each settlement ----- */
  const propSpots = [];
  { const free = (x, z, r) => !onRoad(x, z, r + 1) && !world.boxes.some(bx => x > bx.minX - r - 1.2 && x < bx.maxX + r + 1.2 && z > bx.minZ - r - 1.2 && z < bx.maxZ + r + 1.2) && !propSpots.some(p => Math.hypot(p.x - x, p.z - z) < 2.6);
    for (const o of SITES) { let made = 0, tries = 0; const want = o.main ? 12 : 6; while (made < want && tries++ < 200) { const a = rnd() * 6.28, rd = rr(6, o.r - 3), x = o.x + Math.cos(a) * rd, z = o.z + Math.sin(a) * rd; if (!free(x, z, 1.2)) continue; const kind = made % 3; propSpots.push({ x, z, y: o.y, kind, rot: Math.floor(rnd() * 4) * Math.PI / 2 + rr(-0.15, 0.15) }); made++; if (kind === 0 && rnd() < 0.6) { const x2 = x + rr(1.5, 1.9), z2 = z + rr(-0.5, 0.5); if (free(x2, z2, 0.8)) propSpots.push({ x: x2, z: z2, y: o.y, kind: 2, rot: rnd() * 6.28 }); } } }
    for (const p of propSpots) { const hw = p.kind === 1 ? 1.25 : p.kind === 0 ? 0.85 : 0.55; p.h = p.kind === 1 ? 1.9 : p.kind === 0 ? 1.5 : 1.45; p.w = hw * 2; /* crates and barrels can be shot apart: each keeps its own collider and health */
      p.box = { minX: p.x - hw, maxX: p.x + hw, minZ: p.z - hw, maxZ: p.z + hw, minY: p.y - 2, maxY: p.y + p.h, prop: p }; world.boxes.push(p.box); p.max = p.kind === 1 ? 120 : p.kind === 0 ? 60 : 25; p.hp = p.max; p.alive = true; } }
  world.props = propSpots;
  let boxes0 = null; /* the colliders go back in their first order, so an online match is laid out the same for a player who has already played one */
  world.resetProps = () => { if (!boxes0) boxes0 = world.boxes.slice(); else { world.boxes.length = 0; world.boxes.push(...boxes0); } for (const p of propSpots) { p.alive = true; p.hp = p.max; if (p.mesh) { p.mesh.visible = true; } } };
  const propsReady = (async () => {
    const pl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), names = ['Prop_Crate', 'Prop_Crate_Tarp_Large', 'Prop_Barrel1'];
    const src = await Promise.all(names.map((n) => new Promise((res, rej) => pl.load(new URL('./assets/props/' + n + '.glb', import.meta.url).href, res, undefined, rej))));
    src[2].scene.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.material.color.setRGB(1, 0.36, 0.24); q.material.emissive = new THREE.Color(0x5a0c00); } }); /* explosive barrels read as red */
    src.forEach((g0, kind) => { const list = propSpots.filter((p) => p.kind === kind), root = g0.scene, parts = []; root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()), T = new THREE.Matrix4(), O = new THREE.Object3D(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
      root.traverse((q) => { if (q.isMesh) { const im = new THREE.InstancedMesh(q.geometry, q.material, list.length); im.castShadow = !lowFx; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); parts.push([im, q.matrixWorld.clone()]); } });
      list.forEach((p, i) => { const k = Math.min(p.w / Math.max(sz.x, sz.z), p.h / sz.y); O.position.set(p.x, p.y, p.z); O.rotation.set(0, p.rot, 0); O.scale.setScalar(k); O.updateMatrix(); const base = O.matrix.clone().multiply(T.makeTranslation(-c.x, -bb.min.y, -c.z)); let vis = null;
        p.mesh = { get visible() { return vis; }, set visible(v) { if (v === vis) return; vis = v; for (const [im, mw] of parts) { im.setMatrixAt(i, v ? T.multiplyMatrices(base, mw) : Z); im.instanceMatrix.needsUpdate = true; } } }; p.mesh.visible = p.alive; }); });
  })();

  const townReady = (async () => {
    const tgl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), turl = (f) => new URL('./assets/town/' + f, import.meta.url).href, tl = new THREE.TextureLoader();
    const ld = (n) => new Promise((res, rej) => tgl.load(turl(n + '.glb'), res, undefined, rej));
    const tx = (n) => { const t = tl.load(turl(n + '.webp')); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    /* the walls are flat colours from a small palette: give them grime at the foot, some unevenness, and warm windows at dusk */
    const houseMat = (map, n) => { const m = new THREE.MeshLambertMaterial({ map }), t = { DarkPurple: [2.6, 2.1, 2.5], Blue: [1.25, 1.4, 1.6], Red: [1.45, 1.2, 1.15], Yellow: [1.4, 1.3, 1.05], Green: [1.2, 1.45, 1.25], Light: [1.2, 1.2, 1.2] }[n]; m.color.setRGB(...t);
      m.customProgramCacheKey = () => 'house' + (n === 'DarkPurple'); m.onBeforeCompile = (s) => { s.uniforms.uMood = look.uMood; s.uniforms.uN = look.uN;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHw = (modelMatrix*vec4(position,1.0)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHw; uniform float uMood; uniform sampler2D uN;').replace('#include <map_fragment>', `#include <map_fragment>
          float pane = step(0.25,vMapUv.x)*step(vMapUv.x,0.5)*step(0.75,vMapUv.y); vec2 hp = vec2(vHw.x+vHw.z, vHw.y); float hn = texture2D(uN, hp*0.07).r*0.6+texture2D(uN, hp*0.31).b*0.4; diffuseColor.rgb = diffuseColor.rgb*mix(0.72+hn*0.56, 1.0, pane)${n === 'DarkPurple' ? '+vec3(0.055,0.040,0.075)*(1.0-pane)*(0.6+hn*0.8)' : ''};`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += pane*(vec3(0.05,0.09,0.13)+vec3(1.25,0.72,0.26)*uMood*step(0.35,fract(sin(dot(floor(vHw*0.45),vec3(12.9,78.2,37.7)))*43758.5)));'); };
      return m; };
    const HN = ['2Story_GableRoof', '1Story_GableRoof', '2Story_Balcony', '2Story_Sidehouse', '1Story_Sign', '2Story_Stairs', '2Story_Columns', '3Story_Small'];
    const mats = ['Blue', 'Red', 'Yellow', 'Green', 'Light', 'DarkPurple'].map(n => houseMat(tx('tex_' + n), n));
    const carMats = ['car', 'car_red'].map(n => new THREE.MeshStandardMaterial({ map: tx(n), roughness: 0.45, metalness: 0.25 }));
    const [houses, cars] = await Promise.all([Promise.all(HN.map(ld)), Promise.all(['SimpleCar', 'Truck', 'RaceCar'].map(ld))]);
    const put = (src, mat, x, z, y, rot, fit, inner = 0) => {
      const m = src.scene.clone(true); m.rotation.y = inner; m.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()), k = fit(sz);
      m.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = true; } });
      m.position.set(-c.x, -bb.min.y, -c.z); const g = new THREE.Group(), h = new THREE.Group(); h.add(m); h.scale.setScalar(k); g.add(h); g.position.set(x, y, z); g.rotation.y = rot; scene.add(g);
      return { sz, k };
    };
    for (const sp of houseSpots) {
      const { sz, k } = put(houses[sp.i % HN.length], mats[(sp.i * 5 + (sp.i >> 2)) % mats.length], sp.x, sp.z, sp.y, sp.rot, (v) => sp.w / v.x);
      const hw = (sp.swap ? sz.z : sz.x) * k / 2, hd = (sp.swap ? sz.x : sz.z) * k / 2;
      Object.assign(sp.box, { minX: sp.x - hw, maxX: sp.x + hw, minZ: sp.z - hd, maxZ: sp.z + hd, maxY: sp.y + sz.y * k });
    }
    for (const sp of carSpots) put(cars[sp.i % cars.length], carMats[sp.i % 2], sp.x, sp.z, sp.y, sp.rot, (v) => 5.0 / Math.max(v.x, v.z), Math.PI / 2);
  })();

  /* ----- holo coin over the plaza + billboards ----- */
  const logoTex = new THREE.TextureLoader().load('assets/logo-512.png'); logoTex.colorSpace = THREE.SRGBColorSpace;
  const coin = new THREE.Group();
  const coinFace = new THREE.MeshBasicMaterial({ map: logoTex, transparent: true });
  const f1 = new THREE.Mesh(new THREE.CircleGeometry(5.2, 40), coinFace); f1.position.z = 0.36;
  const f2 = f1.clone(); f2.rotation.y = Math.PI; f2.position.z = -0.36;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.7, 40, 1, true).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffb02e, emissive: 0xa85a00, side: THREE.DoubleSide }));
  const rimF = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.6, 40), new THREE.MeshBasicMaterial({ color: 0xffc94d, side: THREE.DoubleSide })); rimF.position.z = 0.36;
  const rimB = rimF.clone(); rimB.position.z = -0.36;
  coin.add(f1, f2, rim, rimF, rimB); coin.position.set(0, TOWN_Y + 17, 0); scene.add(coin);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 3.6, 12, 24, 1, true), new THREE.MeshBasicMaterial({ map: canvasTex(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#111'); gr.addColorStop(1, '#fff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), color: 0x1ef2ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(0, TOWN_Y + 6, 0); scene.add(beam);

  const boardTex = canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1a0638'); gr.addColorStop(1, '#05030d'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1ef2ff'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.font = '900 110px Unbounded, Arial Black, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ff2bd6'; g.fillText('$DMR', w / 2 + 4, 132); g.fillStyle = '#fff'; g.fillText('$DMR', w / 2, 128);
    g.font = '700 30px JetBrains Mono, monospace'; g.fillStyle = '#1ef2ff'; g.fillText('MOVED BY THOUGHT', w / 2, 200);
  });
  const boardSide = new THREE.MeshLambertMaterial({ color: 0x20202c }), boardFace = new THREE.MeshBasicMaterial({ map: boardTex, color: 0xd0d0d0 }), boardPlane = new THREE.PlaneGeometry(12, 6);
  const mkBoard = (x, z, rot) => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 0.4), boardSide); for (const sg of [1, -1]) { const f = new THREE.Mesh(boardPlane, boardFace); f.position.set(0, 8, sg * 0.215); if (sg < 0) f.rotation.y = Math.PI; g.add(f); }
    b.position.y = 8; const pm = boardSide;
    for (const px of [-4, 4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 0.5), pm); p.position.set(px, 2.6, 0); g.add(p); }
    b.castShadow = true; g.add(b); g.position.set(x, groundAt(x, z), z); g.rotation.y = rot; scene.add(g); bake(g);
  };
  mkBoard(50, 20, -Math.PI / 2); mkBoard(-50, -20, Math.PI / 2);
  SITES.forEach((o, n) => { if (!o.main && n % 2) mkBoard(o.x - Math.sin(o.rot) * 27, o.z - Math.cos(o.rot) * 27, o.rot); });

  /* ----- jump pads ----- */
  const padTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#1ef2ff'; g.lineWidth = 9; g.lineJoin = 'round';
    for (const y of [92, 62, 32]) { g.beginPath(); g.moveTo(24, y + 16); g.lineTo(64, y - 14); g.lineTo(104, y + 16); g.stroke(); }
    g.strokeStyle = '#ff2bd6'; g.lineWidth = 6; g.strokeRect(5, 5, 118, 118);
  });
  const padBox = new THREE.BoxGeometry(4.5, 1.2, 4.5).translate(0, -0.45, 0), padSide = new THREE.MeshLambertMaterial({ color: 0x1a1a28 }), padTop = new THREE.PlaneGeometry(4.5, 4.5).rotateX(-Math.PI / 2).translate(0, 0.16, 0), padFace = new THREE.MeshBasicMaterial({ map: padTex });
  const riseTex = canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const padBeam = new THREE.CylinderGeometry(2.5, 2.1, 3.4, 4, 1, true).rotateY(Math.PI / 4).translate(0, 1.8, 0), padGlow = new THREE.MeshBasicMaterial({ map: riseTex, color: 0x1ef2ff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mkPad = (x, z) => {
    const m = new THREE.Mesh(padBox, padSide); m.add(new THREE.Mesh(padTop, padFace), new THREE.Mesh(padBeam, padGlow));
    /* lean the pad with the slope and lift it until no part of the ground pokes through its top */
    const H = 2.25, sx = (world.surf(x + H, z) - world.surf(x - H, z)) / (2 * H), sz = (world.surf(x, z + H) - world.surf(x, z - H)) / (2 * H);
    let y = -1e9; for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) { const dx = i * H / 2, dz = k * H / 2; y = Math.max(y, world.surf(x + dx, z + dz) - sx * dx - sz * dz); }
    m.position.set(x, y + 0.1, z); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-sx, 1, -sz).normalize()); scene.add(m); world.pads.push({ x, z, mesh: m, cd: 0 });
  };
  mkPad(10, 43); mkPad(-10, -43); mkPad(43, -10); mkPad(-43, 10);
  SITES.forEach((o) => { if (!o.main) mkPad(o.x + Math.sin(o.rot) * 25 + Math.cos(o.rot) * 10, o.z + Math.cos(o.rot) * 25 - Math.sin(o.rot) * 10); });

  /* ----- trees (instanced) ----- */
  const N = lowFx ? 160 : 300, spots = [];
  let guard = 0;
  while (spots.length < N && guard++ < 9000) {
    const a = rnd() * Math.PI * 2, r = 46 + Math.sqrt(rnd()) * (ISLAND_R - 52), x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z);
    if (h < 2.2 || h > 36) continue;
    if (onRoad(x, z, 4) || onPath(x, z, 2.5) || SITES.some(o => Math.hypot(x - o.x, z - o.z) < o.r - 3) || world.boxes.some(bx => x > bx.minX - 4 && x < bx.maxX + 4 && z > bx.minZ - 4 && z < bx.maxZ + 4)) continue;
    if (world.pads.some(p => Math.hypot(p.x - x, p.z - z) < 7)) continue;
    spots.push({ x, z, h, s: rr(0.8, 1.5), pine: rnd() < 0.55 });
  }
  /* real models (Quaternius Stylized Nature MegaKit, CC0), drawn instanced */
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), loadN = (n) => new Promise((res, rej) => gl.load(new URL('./assets/nature/' + n + '.glb', import.meta.url).href, res, undefined, rej));
  const scatter = (count, ok) => { const out = []; let g2 = 0; while (out.length < count && g2++ < count * 30) { const a2 = rnd() * Math.PI * 2, r = 30 + Math.sqrt(rnd()) * (ISLAND_R - 34), x = Math.cos(a2) * r, z = Math.sin(a2) * r, h = heightAt(x, z); if (h < 2 || h > 40 || !ok(x, z, h)) continue; out.push({ x, z, h }); } return out; };
  const clear = (x, z, pad) => !world.boxes.some(bx => x > bx.minX - pad && x < bx.maxX + pad && z > bx.minZ - pad && z < bx.maxZ + pad) && !world.pads.some(p => Math.hypot(p.x - x, p.z - z) < 5) && !onRoad(x, z, 2) && !onPath(x, z, 1);
  /* small ground cover is only drawn near the camera */
  const lod = []; world.cull = (cam) => { for (const l of lod) { const d = Math.hypot(l.x - cam.x, l.z - cam.z); if (l.far) l.im.visible = d < l.far; if (l.sh) l.im.castShadow = d < l.sh; } };
  /* leaves and trunks lean in the same wind that runs through the grass; done on the graphics card */
  const sway = (mat, name, top) => { if (/Rock|Pebble|Mushroom|Dead/.test(name)) return; const amt = /Tree|Pine/.test(name) ? 0.30 : 0.10;
    mat.customProgramCacheKey = () => 'sway' + amt;
    mat.onBeforeCompile = (s) => { s.uniforms.uT = look.uT; s.uniforms.uN = look.uN; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform sampler2D uN;').replace('#include <project_vertex>', `
      vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition; vec3 ip = instanceMatrix[3].xyz; float hy = max(mvPosition.y - ip.y, 0.0), k = hy*hy*${(amt / (/Tree|Pine/.test(name) ? 90 : 1)).toFixed(5)}; float gust = textureLod(uN, ip.xz*0.018-vec2(uT*0.055,uT*0.03), 0.0).r-0.4;
        mvPosition.xz += (vec2(0.85,0.5)*gust + vec2(sin(uT*1.7+ip.x), cos(uT*1.4+ip.z))*0.16)*k; mvPosition.y += sin(uT*2.6+mvPosition.x*1.3+mvPosition.z*1.7)*min(hy*0.012,0.05);
      #endif
      mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`); }; };
  async function place(name, list, height, o = {}) {
    if (!list.length) return; const rots = list.map(() => rnd() * 6.28), scl = list.map(p => (p.s || 1) * (0.8 + rnd() * 0.45)); /* before the wait: file arrival order must not change the layout */
    const g = await loadN(name); g.scene.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g.scene), k = height / (bb.max.y - bb.min.y), d = new THREE.Object3D(), base = new THREE.Matrix4();
    /* one instanced batch per map cell, so whole groves are frustum-culled (main pass and shadow pass) */
    const CS = o.far ? 60 : 70, cells = new Map(); list.forEach((p, i) => { const key = Math.floor((p.x + 400) / CS) + ':' + Math.floor((p.z + 400) / CS); (cells.get(key) || cells.set(key, []).get(key)).push(i); });
    g.scene.traverse((m) => {
      if (!m.isMesh) return; base.copy(m.matrixWorld);
      if (m.material.map) m.material.map.anisotropy = 4; m.material.alphaTest = m.material.alphaTest || (m.material.transparent ? 0.5 : 0); m.material.transparent = false; if (m.material.alphaTest) m.material.side = THREE.DoubleSide; sway(m.material, name, bb.max.y);
      for (const ids of cells.values()) {
        const im = new THREE.InstancedMesh(m.geometry, m.material, ids.length);
        ids.forEach((i, n) => { const p = list[i]; d.position.set(p.x, p.h - bb.min.y * k * scl[i] - (o.sink || 0), p.z); d.rotation.set(0, rots[i], 0); d.scale.setScalar(k * scl[i]); d.updateMatrix(); im.setMatrixAt(n, d.matrix.multiply(base)); });
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox();
        im.castShadow = !lowFx && !o.noShadow; im.receiveShadow = !o.noShadow; scene.add(im);
        { const c = im.boundingSphere; lod.push({ im, x: c.center.x, z: c.center.z, far: o.far ? o.far + c.radius : 0, sh: im.castShadow ? 95 + c.radius : 0 }); }
      }
    });
    if (o.collide) list.forEach((p, i) => world.trees.push({ x: p.x, z: p.z, r: o.collide * scl[i] }));
  }
  const split = (arr, n) => arr.reduce((acc, v, i) => (acc[i % n].push(v), acc), Array.from({ length: n }, () => []));
  const pines = split(spots.filter(s2 => s2.pine), 2), leafy = split(spots.filter(s2 => !s2.pine), 2);
  const rocks = split(scatter(lowFx ? 50 : 110, (x, z) => clear(x, z, 3)), 3), bushes = split(scatter(lowFx ? 50 : 110, (x, z) => clear(x, z, 2)), 2);
  const grassOld = scatter(lowFx ? 500 : 1300, (x, z, h) => h < 30 && clear(x, z, 1)), flowers = scatter(lowFx ? 80 : 260, (x, z, h) => h < 26 && clear(x, z, 1)), ferns = scatter(lowFx ? 60 : 200, (x, z, h) => h < 30 && clear(x, z, 1));
  const wild = (x, z) => clear(x, z, 1.5) && !SITES.some(o => Math.hypot(x - o.x, z - o.z) < o.r);
  const dead = scatter(lowFx ? 8 : 15, (x, z, h) => h > 6 && wild(x, z)), plants = scatter(lowFx ? 60 : 170, (x, z, h) => h < 28 && clear(x, z, 1)), shrooms = scatter(lowFx ? 30 : 110, (x, z, h) => h < 30 && wild(x, z)), pebbles = scatter(lowFx ? 80 : 240, (x, z) => clear(x, z, 0.5));
  world.ready = Promise.all([townReady, propsReady, place('DeadTree_2', dead, 9, { collide: 0.7 }), place('Plant_7_Big', plants, 1.1, { noShadow: true, far: 150 }), place('Mushroom_Common', shrooms, 0.5, { noShadow: true, far: 120 }), place('Pebble_Round_3', pebbles, 0.35, { noShadow: true, far: 120 }),
    place('Pine_1', pines[0], 11, { collide: 0.5, sink: 0.25 }), place('Pine_3', pines[1], 12.5, { collide: 0.5, sink: 0.25 }),
    place('CommonTree_1', leafy[0], 9, { collide: 0.5, sink: 0.25 }), place('CommonTree_3', leafy[1], 10, { collide: 0.5, sink: 0.25 }),
    place('Rock_Medium_1', rocks[0], 2.2, { collide: 1.2, sink: 0.3 }), place('Rock_Medium_2', rocks[1], 2.8, { collide: 1.4, sink: 0.3 }), place('Rock_Medium_3', rocks[2], 1.8, { collide: 1.1, sink: 0.3 }),
    place('Bush_Common', bushes[0], 1.0, { sink: 0.08, far: 170 }), place('Bush_Common_Flowers', bushes[1], 1.0, { sink: 0.08, far: 170 }),
    place('Flower_3_Group', flowers, 0.7, { noShadow: true, far: 90 }), place('Fern_1', ferns, 0.9, { noShadow: true, far: 150 })
  ]);

  /* ----- islands drifting in the sky: a grassy top over hanging rock, with crystals growing underneath ----- */
  const floaters = [], fN = 7, fO = new THREE.Object3D(), fParts = [];
  { const g = new THREE.Group(), lum = (hex) => new THREE.MeshLambertMaterial({ color: hex, flatShading: true }), nz = (a, k) => Math.sin(a * 3 + k) * 0.5 + Math.sin(a * 5.3 + k * 2.1) * 0.3 + Math.sin(a * 9 + k * 3.7) * 0.2;
    const N = 26, rings = [[0, 1.02, 0], [0.06, 1.0, 0.1], [0.3, 0.86, 0.34], [0.58, 0.6, 0.6], [0.86, 0.36, 0.8], [1.18, 0.14, 0.6], [1.5, 0.01, 0]], p = [], ix = [], cl = [], C1 = new THREE.Color();
    rings.forEach(([y, r, j], k) => { for (let i = 0; i < N; i++) { const a = i / N * 6.283, e = 1 + nz(a, 0) * 0.14 + nz(a, k * 1.7) * j * 0.34, yy = y + nz(a, 3 + k) * j * 0.16; p.push(Math.cos(a) * r * e, -yy, Math.sin(a) * r * e); C1.setRGB(0.30, 0.25, 0.32).lerp(new THREE.Color(0.13, 0.09, 0.19), y / 1.5).offsetHSL(0, 0, vr() * 0.05); cl.push(C1.r, C1.g, C1.b); } });
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * N + i, b = k * N + (i + 1) % N; ix.push(a, b, a + N, b, b + N, a + N); }
    let rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); rg.setIndex(ix); rg = rg.toNonIndexed(); rg.computeVertexNormals(); g.add(new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
    const tp = [0, 0.13, 0], ti = []; for (const [r, y] of [[0.62, 0.1], [1.03, 0.0]]) for (let i = 0; i < N; i++) { const a = i / N * 6.283, e = 1 + nz(a, 0) * 0.14; tp.push(Math.cos(a) * r * e, y + nz(a, 8) * 0.025, Math.sin(a) * r * e); } for (let i = 0; i < N; i++) { const b = (i + 1) % N; ti.push(0, 1 + b, 1 + i, 1 + i, 1 + b, 1 + N + i, 1 + b, 1 + N + b, 1 + N + i); }
    let gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); gg.setIndex(ti); gg = gg.toNonIndexed(); gg.computeVertexNormals(); g.add(new THREE.Mesh(gg, lum(0x5fae3a)));
    for (let k = 0; k < 9; k++) { const a = vr() * 6.283, r = 0.15 + vr() * 0.6, s = 0.7 + vr() * 0.7; for (let q = 0; q < 3; q++) { const t = new THREE.Mesh(new THREE.ConeGeometry((0.13 - q * 0.03) * s, 0.2 * s, 7), lum(q ? 0x2f8a4a : 0x256f3f)); t.position.set(Math.cos(a) * r, 0.17 + (0.08 + q * 0.11) * s, Math.sin(a) * r); g.add(t); } }
    for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09 + vr() * 0.06, 0), lum(0x8a849c)); const a = vr() * 6.283; t.position.set(Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7); g.add(t); }
    for (let k = 0; k < 7; k++) { const a = vr() * 6.283, r = 0.12 + vr() * 0.4, c = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34 + vr() * 0.2, 5), new THREE.MeshBasicMaterial({ color: k % 2 ? 0x1ef2ff : 0xff2bd6 })); c.rotation.set(Math.PI + (vr() - 0.5) * 0.8, 0, (vr() - 0.5) * 0.8); c.position.set(Math.cos(a) * r, -0.95 + r * 0.5, Math.sin(a) * r); g.add(c); }
    bake(g); g.updateMatrixWorld(true); for (const m of g.children) { const im = new THREE.InstancedMesh(m.geometry, m.material, fN); im.frustumCulled = false; scene.add(im); fParts.push(im); }
    for (let i = 0; i < fN; i++) { const a = i / fN * 6.28 + 0.4, r = 190 + vr() * 150; floaters.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: 62 + vr() * 60, s: 11 + vr() * 13, ry: vr() * 6.28, ph: vr() * 6 }); } }
  const moveFloaters = (t) => { floaters.forEach((f, i) => { fO.position.set(f.x, f.y + Math.sin(t * 0.5 + f.ph) * 3, f.z); fO.rotation.set(0, f.ry + t * 0.02, 0); fO.scale.setScalar(f.s); fO.updateMatrix(); for (const im of fParts) im.setMatrixAt(i, fO.matrix); }); for (const im of fParts) im.instanceMatrix.needsUpdate = true; };

  /* ----- where grass may grow: everywhere except streets, tracks, buildings and pads ----- */
  const mask = document.createElement('canvas'); mask.width = mask.height = 1024;
  { const g = mask.getContext('2d'), k = 1024 / SIZE, m = (v) => (v + SIZE / 2) * k; g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = g.strokeStyle = '#000';
    for (const r of ROADS) { g.save(); g.translate(m(r.x), m(r.z)); g.rotate(-r.rot); g.fillRect(-4.4 * k, -r.len / 2 * k, 8.8 * k, r.len * k); g.restore(); }
    g.lineWidth = 8.8 * k; g.lineJoin = 'round'; for (const pts of PATHS) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(m(p.x), m(p.z)) : g.moveTo(m(p.x), m(p.z))); g.stroke(); }
    g.beginPath(); g.arc(m(0), m(0), 9.5 * k, 0, 6.3); g.fill(); for (const b of world.boxes) if (!b.prop) g.fillRect(m(b.minX - 0.15), m(b.minZ - 0.15), (b.maxX - b.minX + 0.3) * k, (b.maxZ - b.minZ + 0.3) * k);
    for (const p of world.pads) g.fillRect(m(p.x - 2.7), m(p.z - 2.7), 5.4 * k, 5.4 * k); }
  look = makeLook(scene, { low: lowFx, size: SIZE, seg: SEG, heights, mask, SUN_DIR, sun, hemi });
  terrain.material = look.ground(groundTex); scene.add(terrain);
  world.storm = look.storm; world.setMood = (k) => { look.setMood(k); world.lampMood(k); }; world.setMood(0); moveFloaters(0);

  world.update = (t, dt, cam, dir, heroPos) => {
    for (const f of lmTicks) f(t);
    coin.rotation.y = t * 0.9; coin.position.y = TOWN_Y + 17 + Math.sin(t * 1.3) * 0.6;
    look.update(t, cam, dir, heroPos); moveFloaters(t); padGlow.opacity = 0.3 + Math.sin(t * 4) * 0.12;
    for (const p of world.pads) if (p.cd > 0) p.cd -= dt;
  };
  return world;
}

/* minimap background */
export function drawMinimapBase(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), R = 300;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const wx = (x / size - 0.5) * 2 * R, wz = (y / size - 0.5) * 2 * R, h = heightAt(wx, wz), i = (y * size + x) * 4;
    let r, gg, b;
    if (h < 0.2) { r = 16; gg = 96; b = 150; } else if (h < 2) { r = 214; gg = 196; b = 140; } else if (h < 34) { r = 60 + h; gg = 150 + h; b = 70; } else if (h < 62) { r = 130; gg = 130; b = 150; } else { r = gg = b = 235; }
    if (onRoad(wx, wz, 1.5)) { r = 70; gg = 72; b = 90; } else if (h > 2 && onPath(wx, wz, 0)) { r = 70; gg = 72; b = 90; }
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = '#ffd23a'; for (const o of SITES) { const px = (o.x / R / 2 + 0.5) * size, py = (o.z / R / 2 + 0.5) * size, q = o.main ? 3 : 2; g.fillRect(px - q, py - q, q * 2, q * 2); }
  return c;
}
export const MAP_R = 300;
