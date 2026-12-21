/* Rolln GP — the $DMR kart race. Three laps, seven rival karts, one rocket chair.
   Neuralink mode drives forward by itself: the cursor's sideways position steers (or three clicks pick the lane),
   and a click uses the item. Nothing has to be held. */
import * as THREE from 'three';
import { GLTFLoader } from '../game/vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../game/vendor/meshopt_decoder.module.js';
import { loadHero } from '../game/hero.js';

const $ = (s) => document.querySelector(s);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const isTouch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;

/* ---------- tuning ---------- */
const W = 7.5, WALL = W + 5.4, LAPS = 3, VMAX = 31, ACCEL = 17, TURN = 2.35, GRIP_A = 42;
const LANES = [5, 2.5, 0, -2.5, -5]; /* lateral offsets, left to right */
const DIFF = { easy: 0.89, normal: 0.95, hard: 1.0 }, SENS = { low: 0.26, normal: 0.19, high: 0.13 };
const ITEM = { nitro: { c: '#ff7a1a', name: 'NITRO', say: 'ROCKETS ON' }, shield: { c: '#1ef2ff', name: 'SHIELD', say: 'BLOCKS ONE HIT' }, wave: { c: '#ff2bd6', name: 'SHOCKWAVE', say: 'SPINS EVERYONE NEAR YOU' }, rocket: { c: '#ffd23a', name: 'ROCKET', say: 'CHASES THE KART AHEAD' } };
const RIVALS = [['BEAR', 0xff5a3c, 0x7a4a2b], ['JEET', 0xff2b4f, 0xf1f1f6], ['RUGGER', 0xb04bff, 0x1c1530], ['PAPER HANDS', 0xffd23a, 0xf4eeda], ['FUDSTER', 0x3dff8a, 0x16352a], ['WHALE', 0x2b8cff, 0xe9f2ff], ['SNIPER', 0xff8a1e, 0x22232b]];

/* ---------- renderer and scene ---------- */
const canvas = $('#game'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isTouch ? 1.5 : 1.75)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 1, 0.1, 1400);
scene.fog = new THREE.Fog(0xbfe3ff, 160, 760);
const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, ...o });
const glow = (color, k = 1.4) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: k, roughness: 0.4 });
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

scene.background = tex(16, 512, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2f7fe0'); g.addColorStop(0.45, '#7cc0f7'); g.addColorStop(0.62, '#cfeaff'); g.addColorStop(1, '#eaf6ff'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
scene.add(new THREE.HemisphereLight(0xe4f1ff, 0x55703f, 1.55));
const sunL = new THREE.DirectionalLight(0xfff0d2, 2.3); sunL.position.set(-60, 120, 40); scene.add(sunL);

/* ---------- the track: a closed curve sampled every SEG metres ---------- */
const TRACK = [[0, -10], [0, -60], [20, -130], [80, -165], [145, -140], [165, -75], [125, -30], [120, 35], [160, 85], [150, 150], [90, 180], [35, 150], [-30, 185], [-100, 170], [-140, 110], [-110, 50], [-75, 50], [-55, 85], [-30, 108], [-5, 92], [0, 45]];
const curve = new THREE.CatmullRomCurve3(TRACK.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'), LEN = curve.getLength(), N = Math.round(LEN / 1.25), SEG = LEN / N;
const PX = new Float32Array(N), PZ = new Float32Array(N), LX = new Float32Array(N), LZ = new Float32Array(N), HD = new Float32Array(N), CURV = new Float32Array(N);
{ const p = curve.getSpacedPoints(N); for (let i = 0; i < N; i++) { PX[i] = p[i].x; PZ[i] = p[i].z; }
  for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N; let tx = PX[b] - PX[a], tz = PZ[b] - PZ[a]; const l = Math.hypot(tx, tz); tx /= l; tz /= l; HD[i] = Math.atan2(tx, tz); LX[i] = tz; LZ[i] = -tx; }
  for (let i = 0; i < N; i++) CURV[i] = Math.abs(wrap(HD[(i + 6) % N] - HD[(i + N - 6) % N])) / (12 * SEG); }
const at = (i, lat, out) => { i = ((Math.round(i) % N) + N) % N; out.x = PX[i] + LX[i] * lat; out.z = PZ[i] + LZ[i] * lat; return out; };
const BB = { x0: Math.min(...PX), x1: Math.max(...PX), z0: Math.min(...PZ), z1: Math.max(...PZ) };

function ribbon(a, b, y, mat, vScale) { /* a strip from lateral offset a to b along the whole lap */
  const pos = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), idx = [];
  for (let k = 0; k <= N; k++) { const i = k % N; pos.set([PX[i] + LX[i] * a, y, PZ[i] + LZ[i] * a, PX[i] + LX[i] * b, y, PZ[i] + LZ[i] * b], k * 6); uv.set([0, k * SEG / vScale, 1, k * SEG / vScale], k * 4); if (k < N) { const o = k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m); return m;
}
const roadTex = tex(512, 512, (c, w, h) => { c.fillStyle = '#3b3e4a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.07})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.fillStyle = '#f4f4f6'; c.fillRect(10, 0, 9, h); c.fillRect(w - 19, 0, 9, h); c.fillStyle = '#ffd23a'; c.fillRect(w / 2 - 4, 0, 8, h * 0.45); });
roadTex.wrapT = THREE.RepeatWrapping; roadTex.wrapS = THREE.ClampToEdgeWrapping;
const curbTex = tex(32, 64, (c, w, h) => { c.fillStyle = '#f4f4f6'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8283c'; c.fillRect(0, 0, w, h / 2); }); curbTex.wrapT = THREE.RepeatWrapping;
ribbon(W, -W, 0.04, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }), 12);
ribbon(W + 1.3, W, 0.05, new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.8, side: THREE.DoubleSide }), 4);
ribbon(-W, -W - 1.3, 0.05, new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.8, side: THREE.DoubleSide }), 4);
const grassTex = tex(256, 256, (c, w, h) => { c.fillStyle = '#5fae4a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '40,110,40' : '150,215,110'},${0.1 + Math.random() * 0.2})`; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); } }, [180, 180]);
{ const g = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 })); g.rotation.x = -Math.PI / 2; g.position.set((BB.x0 + BB.x1) / 2, 0, (BB.z0 + BB.z1) / 2); scene.add(g); }

/* tyre wall blocks on both sides, start gate, sign boards, hills, clouds */
{ const step = 3, n = Math.floor(N / step), im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.8, SEG * step * 0.86), new THREE.MeshStandardMaterial({ roughness: 0.7 }), n * 2), d = new THREE.Object3D(), c1 = new THREE.Color(0xe8283c), c2 = new THREE.Color(0xf4f4f6);
  for (let k = 0; k < n; k++) for (let s = 0; s < 2; s++) { const i = k * step, lat = (s ? -1 : 1) * (WALL + 0.9); d.position.set(PX[i] + LX[i] * lat, 0.4, PZ[i] + LZ[i] * lat); d.rotation.y = HD[i]; d.updateMatrix(); im.setMatrixAt(k * 2 + s, d.matrix); im.setColorAt(k * 2 + s, k % 2 ? c1 : c2); }
  im.frustumCulled = false; scene.add(im); }
const checker = tex(256, 64, (c, w, h) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * 32, y * 32, 32, 32); } });
{ const line = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 3), new THREE.MeshBasicMaterial({ map: checker })); line.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(line); line.position.y = 0.06;
  const beamT = tex(1024, 128, (c, w, h) => { c.fillStyle = '#0b0818'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { c.fillStyle = (x / 32) % 2 ? '#fff' : '#111'; c.fillRect(x, 0, 32, 16); c.fillStyle = (x / 32) % 2 ? '#111' : '#fff'; c.fillRect(x, h - 16, 32, 16); } c.fillStyle = '#ffd23a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 70px "Unbounded", "Arial Black", sans-serif'; c.fillText('ROLLN GP  ·  $DMR', w / 2, h / 2 + 3); });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 5, 2.2, 0.6), [std(0x0b0818), std(0x0b0818), std(0x0b0818), std(0x0b0818), new THREE.MeshBasicMaterial({ map: beamT }), new THREE.MeshBasicMaterial({ map: beamT })]); beam.position.y = 8;
  g.add(beam, box(0.8, 9, 0.8, std(0x22203a), W + 2.2, 4.5, 0), box(0.8, 9, 0.8, std(0x22203a), -W - 2.2, 4.5, 0)); g.position.set(PX[0], 0, PZ[0]); g.rotation.y = HD[0]; scene.add(g); }
['$DMR', 'ROLL ON', 'MOVED BY THOUGHT', 'NEVER STOP', 'ROLLN GP', '$DMR', 'NO BRAKES', 'KEEP ROLLN'].forEach((txt, k) => {
  const i = Math.floor((k + 0.5) / 8 * N), side = k % 2 ? 1 : -1, col = ['#1ef2ff', '#ff2bd6', '#ffd23a'][k % 3], g = new THREE.Group();
  const t = tex(512, 192, (c, w, h) => { c.fillStyle = '#0d0a1e'; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 12; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; let fs = 110; c.font = `900 ${fs}px "Unbounded", "Arial Black", sans-serif`; while (c.measureText(txt).width > w - 60) c.font = `900 ${fs -= 6}px "Unbounded", "Arial Black", sans-serif`; c.fillText(txt, w / 2, h / 2 + 4); });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.1), new THREE.MeshBasicMaterial({ map: t })); panel.position.y = 6.2;
  g.add(panel, box(0.4, 4.4, 0.4, std(0x22203a), -3.5, 2.2, -0.25), box(0.4, 4.4, 0.4, std(0x22203a), 3.5, 2.2, -0.25)); const lat = side * (WALL + 6); g.position.set(PX[i] + LX[i] * lat, 0, PZ[i] + LZ[i] * lat); g.rotation.y = HD[i] + Math.PI + side * 0.5; scene.add(g);
});
{ const cx = (BB.x0 + BB.x1) / 2, cz = (BB.z0 + BB.z1) / 2, hm = [std(0x6f93b8, { roughness: 1, flatShading: true }), std(0x86a9c9, { roughness: 1, flatShading: true }), std(0x5d86a8, { roughness: 1, flatShading: true })];
  for (let k = 0; k < 30; k++) { const a = k / 30 * Math.PI * 2 + rand(-0.06, 0.06), r = rand(520, 640), h = rand(70, 190), m = new THREE.Mesh(new THREE.ConeGeometry(h * rand(0.9, 1.4), h, 7), hm[k % 3]); m.position.set(cx + Math.cos(a) * r, h / 2 - 4, cz + Math.sin(a) * r); m.rotation.y = rand(0, 6); scene.add(m); }
  const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.92 });
  for (let k = 0; k < 16; k++) { const g = new THREE.Group(); for (let j = 0; j < 4; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(rand(14, 26), 10, 8), cm); s.position.set(j * 22 + rand(-6, 6), rand(-4, 4), rand(-8, 8)); s.scale.y = 0.5; g.add(s); } const a = rand(0, 6.28), r = rand(150, 600); g.position.set(cx + Math.cos(a) * r, rand(150, 240), cz + Math.sin(a) * r); g.rotation.y = rand(0, 6); scene.add(g); } }

/* trees, bushes and rocks (Quaternius, CC0), instanced, kept clear of the road */
const clearOf = (x, z, pad) => { for (let i = 0; i < N; i += 3) { const dx = x - PX[i], dz = z - PZ[i]; if (dx * dx + dz * dz < pad * pad) return false; } return true; };
const scatter = (count, pad, margin) => { const out = []; let guard = 0; while (out.length < count && guard++ < count * 40) { const x = rand(BB.x0 - margin, BB.x1 + margin), z = rand(BB.z0 - margin, BB.z1 + margin); if (clearOf(x, z, pad)) out.push({ x, z }); } return out; };
const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), loadN = (n) => new Promise((res, rej) => gl.load(new URL('../game/assets/nature/' + n + '.glb', import.meta.url).href, res, undefined, rej));
async function place(name, list, height) {
  const g = await loadN(name); g.scene.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(g.scene), k = height / (bb.max.y - bb.min.y), d = new THREE.Object3D(), rots = list.map(() => rand(0, 6.28)), scl = list.map(() => rand(0.8, 1.3));
  g.scene.traverse((m) => { if (!m.isMesh) return; m.material.alphaTest = m.material.alphaTest || (m.material.transparent ? 0.5 : 0); m.material.transparent = false; if (m.material.alphaTest) m.material.side = THREE.DoubleSide;
    const im = new THREE.InstancedMesh(m.geometry, m.material, list.length); list.forEach((p, i) => { d.position.set(p.x, -bb.min.y * k * scl[i], p.z); d.rotation.set(0, rots[i], 0); d.scale.setScalar(k * scl[i]); d.updateMatrix(); im.setMatrixAt(i, d.matrix.multiply(m.matrixWorld)); }); im.frustumCulled = false; scene.add(im); });
}
const sceneryReady = Promise.all([place('CommonTree_1', scatter(70, WALL + 9, 110), 11), place('CommonTree_3', scatter(60, WALL + 9, 110), 13), place('Pine_1', scatter(70, WALL + 10, 150), 15), place('Pine_3', scatter(50, WALL + 10, 150), 12), place('Bush_Common', scatter(90, WALL + 4, 60), 1.7), place('Bush_Common_Flowers', scatter(60, WALL + 4, 60), 1.7), place('Rock_Medium_1', scatter(34, WALL + 5, 80), 2.4), place('Rock_Medium_3', scatter(30, WALL + 5, 80), 1.8)]).catch((e) => console.warn('scenery', e));

/* ---------- particles ---------- */
const PN = 420, pPos = new Float32Array(PN * 3).fill(-999), pCol = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN), pGeo = new THREE.BufferGeometry(); let pNext = 0;
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const parts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.5, vertexColors: true, transparent: true, depthWrite: false, map: tex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.4, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }) })); parts.frustumCulled = false; scene.add(parts);
const tc = new THREE.Color();
function burst(x, y, z, color, n, speed, life = 0.6) { tc.set(color); for (let i = 0; i < n; i++) { const k = pNext = (pNext + 1) % PN, a = Math.random() * 6.283, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b), sp = speed * rand(0.35, 1); pPos[k * 3] = x; pPos[k * 3 + 1] = y; pPos[k * 3 + 2] = z; pVel[k * 3] = Math.cos(a) * r * sp; pVel[k * 3 + 1] = Math.abs(b) * sp + 1; pVel[k * 3 + 2] = Math.sin(a) * r * sp; pCol[k * 3] = tc.r; pCol[k * 3 + 1] = tc.g; pCol[k * 3 + 2] = tc.b; pLife[k] = life * rand(0.6, 1); } }
function tickParts(dt) { for (let k = 0; k < PN; k++) { if (pLife[k] <= 0) continue; pLife[k] -= dt; if (pLife[k] <= 0) { pPos[k * 3 + 1] = -999; continue; } pVel[k * 3 + 1] -= 12 * dt; pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] = Math.max(0.05, pPos[k * 3 + 1] + pVel[k * 3 + 1] * dt); pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt; } pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; }

/* ---------- rival karts ---------- */
const KM = { tyre: std(0x16161c, { roughness: 0.9 }), dark: std(0x1b1b24, { roughness: 0.7 }), metal: std(0x9aa0b8, { metalness: 0.8, roughness: 0.3 }), visor: std(0x0b0b12, { metalness: 0.9, roughness: 0.15 }), flame: new THREE.MeshBasicMaterial({ color: 0xffa62b, transparent: true, opacity: 0.9, depthWrite: false }) };
const wheelGeo = (r, w) => new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2), WG = { f: wheelGeo(0.3, 0.3), r: wheelGeo(0.37, 0.4), hf: wheelGeo(0.14, 0.32), hr: wheelGeo(0.17, 0.42) };
function makeKart(color, helmet, num) {
  const g = new THREE.Group(), paint = std(color, { roughness: 0.35, metalness: 0.3 }), trim = std(helmet, { roughness: 0.4 }), wheels = [], steerers = [];
  g.add(box(1.0, 0.16, 2.3, KM.dark, 0, 0.3, 0), box(0.86, 0.26, 1.0, paint, 0, 0.46, 0.75), box(0.6, 0.2, 0.5, paint, 0, 0.42, 1.35), box(1.5, 0.12, 0.18, trim, 0, 0.3, 1.62), box(0.3, 0.28, 1.15, paint, 0.62, 0.44, -0.1), box(0.3, 0.28, 1.15, paint, -0.62, 0.44, -0.1), box(0.64, 0.62, 0.14, KM.dark, 0, 0.72, -0.62), box(0.74, 0.36, 0.5, KM.metal, 0, 0.56, -0.98), box(1.4, 0.06, 0.36, paint, 0, 1.08, -1.18), box(0.08, 0.5, 0.08, KM.dark, 0.5, 0.82, -1.16), box(0.08, 0.5, 0.08, KM.dark, -0.5, 0.82, -1.16), box(1.42, 0.12, 0.16, trim, 0, 0.3, -1.3));
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: tex(64, 64, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(32, 32, 30, 0, 7); c.fill(); c.fillStyle = '#111'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 40px "Arial Black", sans-serif'; c.fillText(num, 32, 35); }), transparent: true })); plate.rotation.x = -Math.PI / 2; plate.position.set(0, 0.6, 0.8); g.add(plate);
  for (const [x, z, front] of [[0.8, 0.95, 1], [-0.8, 0.95, 1], [0.84, -0.85, 0], [-0.84, -0.85, 0]]) { const h = new THREE.Group(), w = new THREE.Group(); w.add(new THREE.Mesh(front ? WG.f : WG.r, KM.tyre), new THREE.Mesh(front ? WG.hf : WG.hr, trim)); h.position.set(x, front ? 0.3 : 0.37, z); h.add(w); g.add(h); wheels.push(w); if (front) steerers.push(h); }
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 18), KM.dark); sw.position.set(0, 0.82, 0.28); sw.rotation.x = -0.9; g.add(sw, box(0.05, 0.05, 0.4, KM.dark, 0, 0.7, 0.44));
  /* the driver: suit, helmet, visor, arms on the wheel */
  const torso = box(0.46, 0.52, 0.3, paint, 0, 0.86, -0.36), head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), trim), visor = new THREE.Mesh(new THREE.SphereGeometry(0.275, 18, 10, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.26), KM.visor), stripe = box(0.08, 0.1, 0.5, paint, 0, 1.6, -0.34);
  head.position.set(0, 1.36, -0.34); visor.position.copy(head.position); visor.rotation.x = Math.PI / 2 - 0.25; visor.scale.set(1.02, 1.02, 1.02);
  for (const s of [-1, 1]) { const arm = box(0.12, 0.12, 0.62, paint, s * 0.26, 0.92, -0.04); arm.rotation.set(0.25, -s * 0.22, 0); g.add(arm, box(0.16, 0.22, 0.5, paint, s * 0.2, 0.52, -0.1)); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.2, 10).rotateX(-Math.PI / 2), KM.flame); flame.position.set(0, 0.56, -1.8); flame.visible = false;
  g.add(torso, head, visor, stripe, flame); g.userData = { wheels, steerers, flame }; return g;
}
/* the rival's name on a plate across the back of the kart, like the DMR plate on the chair */
function namePlate(txt, col) { const t = tex(512, 160, (c, w, h) => { c.fillStyle = '#0b0818'; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let fs = 96; c.font = `900 ${fs}px "Unbounded", "Arial Black", sans-serif`; while (c.measureText(txt).width > w - 56) c.font = `900 ${fs -= 4}px "Unbounded", "Arial Black", sans-serif`; c.fillText(txt, w / 2, h / 2 + 5); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.43), new THREE.MeshBasicMaterial({ map: t })); m.position.set(0, 0.8, -1.4); m.rotation.y = Math.PI; return m; }

/* ---------- racers ---------- */
const R = [];
function addRacer(name, isP, col) {
  const g = new THREE.Group(), b = new THREE.Group(), sh = new THREE.Mesh(new THREE.CircleGeometry(1.25, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.07; sh.scale.set(1, 1.5, 1);
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.7, 22, 14), new THREE.MeshBasicMaterial({ color: 0x1ef2ff, transparent: true, opacity: 0.22, depthWrite: false })); bubble.position.y = 1; bubble.visible = false;
  b.rotation.order = 'YXZ'; g.add(b, sh, bubble); scene.add(g);
  const r = { name, isP, col, g, b, bubble, x: 0, z: 0, h: 0, v: 0, steer: 0, idx: 0, lap: 0, lat: 0, prog: 0, pace: 1, off: 0, offT: 0, item: null, roul: 0, useT: 0, boostT: 0, shield: 0, spinT: 0, spinDir: 1, stuck: 0, done: false, time: 0, place: 1, drift: 0, driftT: 0, padT: 0, wrongT: 0 };
  R.push(r); return r;
}
const me = addRacer('DEADMANROLLN', true, '#1ef2ff'); me.g.children[1].scale.set(0.8, 1.1, 1);
RIVALS.forEach(([name, col, helm], i) => { const r = addRacer(name, false, '#' + col.toString(16).padStart(6, '0')); r.kart = makeKart(col, helm, String(i + 2)); r.kart.add(namePlate(name, r.col)); r.b.add(r.kart); });

/* the hero, as in Rolln Rush: blasters put away, hands resting on the armrests */
let hero = null, arms = null;
const ARM = { x: 0.59, y: 1.66, z: 0.24, flat: 0.3, pole: [0.5, -0.35, -1] }, qd = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion();
const vS = new THREE.Vector3(), vE = new THREE.Vector3(), vW = new THREE.Vector3(), vT = new THREE.Vector3(), vN = new THREE.Vector3(), vP = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vO = new THREE.Vector3();
function applyWorld(bone) { bone.getWorldQuaternion(qb); bone.parent.getWorldQuaternion(qp); bone.quaternion.copy(qp.invert().multiply(qd).multiply(qb)); bone.updateMatrixWorld(true); }
function aimBone(bone, from, to, o) { vA.copy(from).sub(o).normalize(); vB.copy(to).sub(o).normalize(); qd.setFromUnitVectors(vA, vB); applyWorld(bone); }
function reach(arm, side) {
  const [up, low, hand] = arm; up.getWorldPosition(vS); low.getWorldPosition(vE); hand.getWorldPosition(vW);
  hero.localToWorld(vT.set(side * ARM.x, ARM.y, ARM.z)); hero.localToWorld(vO.set(0, 0, 0)); hero.localToWorld(vP.set(side * ARM.pole[0], ARM.pole[1], ARM.pole[2])).sub(vO);
  const l1 = vE.distanceTo(vS), l2 = vW.distanceTo(vE), d = clamp(vT.distanceTo(vS), Math.abs(l1 - l2) + 0.001, l1 + l2 - 0.001);
  vN.copy(vT).sub(vS).normalize(); const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), high = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  vP.addScaledVector(vN, -vP.dot(vN)).normalize(); vA.copy(vS).addScaledVector(vN, along).addScaledVector(vP, high); const elbow = vA.clone();
  aimBone(up, vE, elbow, vS); low.getWorldPosition(vE); hand.getWorldPosition(vW); aimBone(low, vW, vT, vE);
  hero.localToWorld(vA.set(1, 0, 0)).sub(vO).normalize(); qd.setFromAxisAngle(vA, ARM.flat); applyWorld(hand);
}
function restArms() { if (!arms) return; hero.updateMatrixWorld(true); reach(arms.l, 1); reach(arms.r, -1); }
function armsBack() { if (arms) for (const b of arms.all) b.quaternion.copy(b.userData.keep); }
function armsKeep() { if (arms) for (const b of arms.all) (b.userData.keep || (b.userData.keep = new THREE.Quaternion())).copy(b.quaternion); }

/* ---------- things on the track: item boxes, boost pads, coins, rockets ---------- */
const boxes = [], pads = [], coins = [], rockets = [], rings = [], tmp = { x: 0, z: 0 };
{ const qT = tex(128, 128, (c) => { const g = c.createLinearGradient(0, 0, 128, 128); g.addColorStop(0, '#ff2bd6'); g.addColorStop(0.5, '#ffd23a'); g.addColorStop(1, '#1ef2ff'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); c.fillStyle = 'rgba(8,6,20,.55)'; c.fillRect(10, 10, 108, 108); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 84px "Unbounded", "Arial Black", sans-serif'; c.fillText('?', 64, 70); }), bm = new THREE.MeshStandardMaterial({ map: qT, emissiveMap: qT, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.3, transparent: true, opacity: 0.94 }), bg = new THREE.BoxGeometry(1.5, 1.5, 1.5);
  for (const f of [0.1, 0.34, 0.58, 0.83]) for (const lat of [-4.8, -1.6, 1.6, 4.8]) { const i = Math.floor(f * N), m = new THREE.Mesh(bg, bm); at(i, lat, tmp); m.position.set(tmp.x, 1.3, tmp.z); scene.add(m); boxes.push({ i, lat, x: tmp.x, z: tmp.z, m, t: 0 }); }
  const pT = tex(128, 256, (c, w, h) => { c.fillStyle = '#12061c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1ef2ff'; c.lineWidth = 16; c.lineJoin = 'miter'; for (let y = 40; y < h + 60; y += 70) { c.beginPath(); c.moveTo(14, y); c.lineTo(w / 2, y - 46); c.lineTo(w - 14, y); c.stroke(); } }), pm = new THREE.MeshBasicMaterial({ map: pT });
  for (const [f, lat] of [[0.2, 3.2], [0.46, -3.2], [0.7, 0], [0.93, -3]]) { const i = Math.floor(f * N), m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 7), pm); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, HD[i] + Math.PI, 0); at(i, lat, tmp); m.position.set(tmp.x, 0.075, tmp.z); scene.add(m); pads.push({ i, lat, x: tmp.x, z: tmp.z }); }
  const cT = tex(128, 128, (c) => { const g = c.createRadialGradient(50, 44, 6, 64, 64, 64); g.addColorStop(0, '#fff6c2'); g.addColorStop(0.55, '#ffd23a'); g.addColorStop(1, '#c98a00'); c.fillStyle = g; c.beginPath(); c.arc(64, 64, 63, 0, 7); c.fill(); c.strokeStyle = '#a06c00'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.stroke(); c.fillStyle = '#7a4d00'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 34px "Unbounded", "Arial Black", sans-serif'; c.fillText('DMR', 64, 67); });
  const cg = new THREE.CylinderGeometry(0.46, 0.46, 0.1, 22).rotateX(Math.PI / 2), cm = [std(0xd9a300, { metalness: 0.8, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: cT, metalness: 0.5, roughness: 0.3, emissive: 0xffc21a, emissiveIntensity: 0.25 })];
  for (let k = 0; k < 16; k++) { const f = (k + 0.45) / 16, base = Math.floor(f * N), lat0 = [-4, 0, 4, 2, -2][k % 5]; for (let j = 0; j < 5; j++) { const i = (base + j * 3) % N, lat = lat0 + Math.sin(j * 0.8 + k) * 0.8, m = new THREE.Mesh(cg, [cm[0], cm[1], cm[1]]); at(i, lat, tmp); m.position.set(tmp.x, 1.05, tmp.z); scene.add(m); coins.push({ x: tmp.x, z: tmp.z, m, t: 0 }); } } }
const rocketGeo = new THREE.ConeGeometry(0.34, 1.6, 10).rotateX(Math.PI / 2), rocketMat = glow(0xffd23a, 2.2), ringGeo = new THREE.TorusGeometry(1, 0.12, 8, 40).rotateX(Math.PI / 2);

/* ---------- state ---------- */
const G = { state: 'load', mode: store.get('dmr.kart.mode') === 'kb' ? 'kb' : 'link', ctl: store.get('dmr.kart.ctl') === 'click' ? 'click' : 'cursor', diff: DIFF[store.get('dmr.kart.diff')] ? store.get('dmr.kart.diff') : 'normal', sens: SENS[store.get('dmr.kart.sens')] ? store.get('dmr.kart.sens') : 'normal', best: store.get('dmr.kart.best') || null, t: 0, time: 0, count: 0, lastCount: 9, shake: 0, coins: 0, meter: 0, lane: 2, px: null, down: false, finT: 0, order: [] };
const keys = new Set();
const cursorMode = () => G.mode === 'link' && G.ctl === 'cursor', clickMode = () => G.mode === 'link' && G.ctl === 'click' && !isTouch;

/* ---------- sound ---------- */
let AC = null, master = null, musGain = null, musSrc = null, engSrc = null, engGain = null, soundOn = store.get('dmr.sound') !== false, musicOn = store.get('dmr.music') !== false; const samples = {};
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = AC.createGain(); master.gain.value = soundOn ? 0.9 : 0; master.connect(AC.destination); musGain = AC.createGain(); musGain.gain.value = musicOn ? 0.3 : 0; musGain.connect(AC.destination);
  for (const f of ['coin.wav', 'pick.ogg', 'boom.ogg', 'lose.ogg', 'pad.ogg', 'surge.ogg', 'confirm.ogg', 'hit.ogg', 'rocket.ogg', 'engine.ogg', 'music.ogg'])
    fetch(new URL('../game/assets/sfx/' + f, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => AC.decodeAudioData(b)).then((buf) => { samples[f.split('.')[0]] = buf; if (f === 'music.ogg') startMusic(); if (f === 'engine.ogg') startEngine(); }).catch(() => {});
}
function startMusic() { if (!AC || musSrc || !samples.music) return; musSrc = AC.createBufferSource(); musSrc.buffer = samples.music; musSrc.loop = true; musSrc.connect(musGain); musSrc.start(); }
function startEngine() { if (!AC || engSrc || !samples.engine) return; engSrc = AC.createBufferSource(); engSrc.buffer = samples.engine; engSrc.loop = true; engGain = AC.createGain(); engGain.gain.value = 0; engSrc.connect(engGain); engGain.connect(master); engSrc.start(); }
function play(name, vol = 1, rate = 1) { if (!AC || !samples[name]) return; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = samples[name]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(master); s.start(); }
function tone(type, f0, f1, dur, vol) { if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02); }
const near = (r, d = 70) => Math.hypot(r.x - me.x, r.z - me.z) < d;

/* ---------- HUD ---------- */
const ui = { hud: $('#khud'), menu: $('#menu'), pause: $('#pause'), end: $('#end'), pos: $('#kPos'), ord: $('#kOrd'), lap: $('#kLap'), time: $('#kTime'), item: $('#kItem'), itemName: $('#kItemName'), itemHow: $('#kItemHow'), coins: $('#kCoins'), coinBar: $('#kCoinBar'), banner: $('#kBanner'), wrong: $('#kWrong'), steer: $('#kSteer'), dot: $('#kSteerDot'), lanes: $('#kLanes'), flash: $('#kFlash'), map: $('#kMap') };
const ORD = ['st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th'], ord = (n) => n + ORD[n - 1];
const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
function banner(a, b = '') { const el = ui.banner; el.hidden = true; el.firstElementChild.textContent = a; el.lastElementChild.textContent = b; void el.offsetWidth; el.hidden = false; }
function flash(color) { ui.flash.style.setProperty('--fc', color); ui.flash.classList.add('is-on'); requestAnimationFrame(() => requestAnimationFrame(() => ui.flash.classList.remove('is-on'))); }
const hudC = { pos: 0, lap: 0, item: '', coins: -1, time: '' };
function hud() {
  if (me.place !== hudC.pos) { hudC.pos = me.place; ui.pos.textContent = me.place; ui.ord.textContent = ORD[me.place - 1]; }
  const lap = clamp(me.lap, 1, LAPS); if (lap !== hudC.lap) { hudC.lap = lap; ui.lap.textContent = lap; }
  const t = fmtT(me.done ? me.time : G.time).slice(0, -1); if (t !== hudC.time) { hudC.time = t; ui.time.textContent = fmtT(me.done ? me.time : G.time); }
  const it = me.roul > 0 ? 'r' + Math.floor(G.t * 12) % 4 : me.item || ''; if (it !== hudC.item) { hudC.item = it; const k = me.roul > 0 ? Object.keys(ITEM)[Math.floor(G.t * 12) % 4] : me.item; ui.itemName.textContent = k ? ITEM[k].name : '—'; ui.item.style.setProperty('--c', k ? ITEM[k].c : '#ffffff33'); ui.item.classList.toggle('is-ready', !!me.item && me.roul <= 0); }
  if (G.coins !== hudC.coins) { hudC.coins = G.coins; ui.coins.textContent = G.coins; ui.coinBar.style.transform = `scaleX(${G.meter / 10})`; }
  if (cursorMode() || isTouch) ui.dot.style.transform = `translateX(${(me.steerIn || 0) * (ui.steer.clientWidth / 2 - 13)}px)`;
  if (clickMode()) [...ui.lanes.children].forEach((el, i) => { if (el.tagName === 'I') el.classList.toggle('is-on', i === G.lane); });
}
/* minimap: north stays up, the lap is drawn once and the dots every frame */
const mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = 320; const mctx = ui.map.getContext('2d'), MS = 280 / Math.max(BB.x1 - BB.x0, BB.z1 - BB.z0), mx = (x) => 160 + (x - (BB.x0 + BB.x1) / 2) * MS, mz = (z) => 160 + (z - (BB.z0 + BB.z1) / 2) * MS;
{ const c = mapBg.getContext('2d'); c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= N; i += 2) { const k = i % N; if (i) c.lineTo(mx(PX[k]), mz(PZ[k])); else c.moveTo(mx(PX[k]), mz(PZ[k])); } c.closePath(); c.strokeStyle = 'rgba(8,6,20,.9)'; c.lineWidth = 17; c.stroke(); c.strokeStyle = '#e9e6f7'; c.lineWidth = 9; c.stroke(); c.fillStyle = '#ffd23a'; c.save(); c.translate(mx(PX[0]), mz(PZ[0])); c.rotate(-HD[0]); c.fillRect(-11, -2.5, 22, 5); c.restore(); }
function drawMap() { mctx.clearRect(0, 0, 320, 320); mctx.drawImage(mapBg, 0, 0); for (let i = R.length - 1; i >= 0; i--) { const r = R[i]; mctx.beginPath(); mctx.arc(mx(r.x), mz(r.z), r.isP ? 10 : 6.5, 0, 7); mctx.fillStyle = r.col; mctx.fill(); mctx.lineWidth = r.isP ? 4 : 2; mctx.strokeStyle = r.isP ? '#fff' : '#0a0612'; mctx.stroke(); } }

/* ---------- driving ---------- */
function locate(r) {
  let best = r.idx, bd = 1e9; for (let k = -6; k <= 14; k++) { const i = (r.idx + k + N) % N, dx = r.x - PX[i], dz = r.z - PZ[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
  const jump = best - r.idx; if (jump < -N / 2) r.lap++; else if (jump > N / 2) r.lap--;
  r.idx = best; r.lat = (r.x - PX[best]) * LX[best] + (r.z - PZ[best]) * LZ[best]; r.prog = (r.lap - 1) * LEN + best * SEG;
}
function topSpeed(r) { const off = Math.abs(r.lat) > W + 0.7 && r.boostT <= 0; return VMAX * r.pace * (r.boostT > 0 ? 1.36 : 1) * (off ? 0.55 : 1); }
function drive(r, dt, steer, thr, drifting) {
  if (r.spinT > 0) { r.spinT -= dt; r.v *= Math.pow(0.3, dt); thr = 0; steer = 0; }
  r.steer += (steer - r.steer) * Math.min(1, dt * 9); const top = topSpeed(r);
  if (thr > 0) { if (r.v < top) r.v = Math.min(top, r.v + ACCEL * thr * (1.15 - 0.7 * r.v / top) * dt * (r.boostT > 0 ? 2.2 : 1)); else r.v -= (r.v - top) * Math.min(1, dt * 2.4); }
  else if (thr < 0) r.v = Math.max(-9, r.v - 30 * dt); else r.v *= Math.pow(0.55, dt);
  const sp = Math.abs(r.v), rate = TURN * clamp(sp / 9, 0, 1) * (1 - 0.32 * clamp(sp / VMAX, 0, 1)) * (drifting ? 1.32 : 1);
  r.h = wrap(r.h - r.steer * rate * dt * (r.v < 0 ? -1 : 1)); r.x += Math.sin(r.h) * r.v * dt; r.z += Math.cos(r.h) * r.v * dt; locate(r);
  if (Math.abs(r.lat) > WALL) { const s = Math.sign(r.lat), over = Math.abs(r.lat) - WALL; r.x -= LX[r.idx] * over * s; r.z -= LZ[r.idx] * over * s; r.lat = s * WALL; r.v *= Math.pow(0.25, dt); r.h = wrap(r.h + wrap(HD[r.idx] - r.h) * Math.min(1, dt * 3.5)); if (r.isP && r.v > 12) G.shake = Math.max(G.shake, 0.25); }
  if (r.boostT > 0) r.boostT -= dt; if (r.shield > 0) { r.shield -= dt; } r.padT -= dt;
}
/* follow the road at lateral offset r.off: used by the rivals, by click steering and after the finish */
function autoSteer(r) { const look = 9 + Math.floor(Math.abs(r.v) * 0.34), i = (r.idx + look) % N, tx = PX[i] + LX[i] * r.off, tz = PZ[i] + LZ[i] * r.off; return clamp(-wrap(Math.atan2(tx - r.x, tz - r.z) - r.h) * 2.7, -1, 1); }
function cornerSpeed(r, k = 1) { let c = 0; for (let j = 4; j <= 30; j += 4) c = Math.max(c, CURV[(r.idx + j) % N]); return Math.sqrt(GRIP_A * k / Math.max(c, 0.004)); }
function botInput(r, dt) {
  r.offT -= dt; if (r.offT <= 0) { r.offT = rand(2.5, 6); r.off = rand(-4.6, 4.6); }
  const gap = r.prog - me.prog; r.pace = r.base * (gap > 70 ? 0.94 : gap < -70 ? 1.07 : 1); const target = Math.min(topSpeed(r), cornerSpeed(r, r.skill));
  return [autoSteer(r), r.v < target ? 1 : r.v > target + 4 ? -0.4 : 0];
}
function playerInput(dt) {
  const kl = keys.has('ArrowLeft') || keys.has('KeyA'), kr = keys.has('ArrowRight') || keys.has('KeyD'); let steer = (kr ? 1 : 0) - (kl ? 1 : 0), thr = 1, drifting = false;
  if (G.mode === 'kb' && !isTouch) { thr = keys.has('KeyS') || keys.has('ArrowDown') ? -1 : keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0; drifting = keys.has('Space') && Math.abs(steer) > 0 && me.v > 12; }
  else if (clickMode()) { me.off = LANES[G.lane]; if (!steer) steer = autoSteer(me); thr = me.v > cornerSpeed(me, 1.1) + 2 ? 0 : 1; }
  else { /* cursor (or thumb) position steers; the chair follows the road by itself and takes over near the edge */
    if (!steer && G.px !== null && (!isTouch || G.down)) { const x = (G.px - innerWidth / 2) / (innerWidth * SENS[G.sens]), a = Math.abs(x); steer = a < 0.07 ? 0 : Math.sign(x) * Math.min(1, Math.pow((a - 0.07) / 0.93, 1.25)); }
    me.steerIn = steer; const i = (me.idx + 10) % N, e = wrap(HD[i] - me.h), auto = clamp(-e * 2.4 + (me.lat / W) * 1.1, -1, 1), wrong = Math.cos(wrap(HD[me.idx] - me.h)) < 0.1;
    const outward = Math.sign(me.lat) === -Math.sign(steer) || !steer, a = wrong ? 1 : Math.max(steer ? 0.12 : 0.55, smooth(0.5, 0.96, Math.abs(me.lat) / W) * (outward ? 1 : 0.5));
    steer = steer * (1 - a) + auto * a; thr = me.v > cornerSpeed(me, 1.05) + 2 ? 0 : 1;
  }
  /* drift: hold, then release for a mini boost */
  if (drifting) { if (!me.drift) me.drift = Math.sign(steer); me.driftT += dt; if (Math.random() < 0.7) burst(me.x - Math.sin(me.h) * 0.9, 0.2, me.z - Math.cos(me.h) * 0.9, me.driftT > 1.6 ? 0xff7a1a : me.driftT > 0.7 ? 0x1ef2ff : 0xffffff, 1, 3, 0.3); }
  else if (me.drift) { if (me.driftT > 0.7) { me.boostT = Math.max(me.boostT, me.driftT > 1.6 ? 1.3 : 0.7); play('surge', 0.5, 1.3); } me.drift = 0; me.driftT = 0; }
  return [steer, thr, drifting];
}
function rescue(r) { r.x = PX[r.idx]; r.z = PZ[r.idx]; r.h = HD[r.idx]; r.v = 8; r.spinT = 0; r.stuck = 0; r.lat = 0; if (r.isP) { banner('BACK ON TRACK'); play('pad', 0.5); } }

/* ---------- items ---------- */
function hit(r, by) { if (r.done) return; if (r.shield > 0) { r.shield = 0; burst(r.x, 1.2, r.z, 0x1ef2ff, 40, 9, 0.6); if (r.isP) { banner('SHIELD BROKEN', 'STILL ROLLING'); flash('#1ef2ff'); play('hit', 0.9); } return; } if (r.spinT > 0) return; r.spinT = 1.15; r.spinDir = Math.random() < 0.5 ? -1 : 1; r.v *= 0.55; r.boostT = 0; burst(r.x, 1.2, r.z, 0xff2b4f, 36, 9, 0.6); if (near(r)) play('boom', r.isP ? 0.9 : 0.4); if (r.isP) { G.shake = 0.9; flash('#ff2b4f'); banner('SPUN OUT', by ? 'BY ' + by.name : ''); } else if (by && by.isP) banner('HIT', r.name); }
function rollItem(r) { const p = r.place, x = Math.random(); return p <= 2 ? (x < 0.42 ? 'shield' : x < 0.75 ? 'wave' : 'nitro') : p <= 5 ? (x < 0.34 ? 'nitro' : x < 0.7 ? 'rocket' : x < 0.85 ? 'shield' : 'wave') : (x < 0.45 ? 'nitro' : x < 0.9 ? 'rocket' : 'wave'); }
function ahead(r) { let best = null, bd = 170; for (const o of R) { if (o === r || o.done) continue; const d = o.prog - r.prog; if (d > 0 && d < bd) { bd = d; best = o; } } return best; }
function useItem(r) {
  if (!r.item || r.roul > 0 || r.spinT > 0 || r.done) return; const k = r.item; r.item = null;
  if (k === 'nitro') { r.boostT = Math.max(r.boostT, 2.5); if (r.isP) { play('surge', 0.8); banner('NITRO', ITEM.nitro.say); } }
  else if (k === 'shield') { r.shield = 12; if (r.isP) { play('pick', 0.9); banner('SHIELD', ITEM.shield.say); } }
  else if (k === 'wave') { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.9, depthWrite: false })); m.position.set(r.x, 0.6, r.z); scene.add(m); rings.push({ m, t: 0 }); for (const o of R) if (o !== r && Math.hypot(o.x - r.x, o.z - r.z) < 18) hit(o, r); if (near(r)) play('boom', 0.6, 1.5); if (r.isP) { flash('#ff2bd6'); G.shake = 0.5; } }
  else if (k === 'rocket') { const m = new THREE.Mesh(rocketGeo, rocketMat); scene.add(m); rockets.push({ m, owner: r, target: ahead(r), prog: r.prog + 3, lat: r.lat, life: 5 }); if (near(r)) play('rocket', r.isP ? 0.8 : 0.4); }
}
function tickItems(dt) {
  for (const b of boxes) { if (b.t > 0) { b.t -= dt; if (b.t <= 0) b.m.visible = true; continue; } b.m.rotation.y = G.t * 1.6; b.m.rotation.x = G.t * 1.1; b.m.position.y = 1.3 + Math.sin(G.t * 3 + b.i) * 0.15;
    for (const r of R) { if (r.item || r.roul > 0 || r.done) continue; const dx = r.x - b.x, dz = r.z - b.z; if (dx * dx + dz * dz < 3.6) { b.t = 3.5; b.m.visible = false; r.item = rollItem(r); r.roul = r.isP ? 1.1 : 0; r.useT = rand(1, 4.5); burst(b.x, 1.3, b.z, pick([0xff2bd6, 0xffd23a, 0x1ef2ff]), 26, 8, 0.5); if (r.isP) play('pick', 0.8); break; } } }
  for (const p of pads) for (const r of R) { if (r.padT > 0) continue; const dx = r.x - p.x, dz = r.z - p.z; if (dx * dx + dz * dz < 9) { r.padT = 1.5; r.boostT = Math.max(r.boostT, 1.15); if (r.isP) { play('pad', 0.8); banner('BOOST'); } } }
  for (const c of coins) { if (c.t > 0) { c.t -= dt; if (c.t <= 0) c.m.visible = true; continue; } c.m.rotation.y = G.t * 3.4; const dx = me.x - c.x, dz = me.z - c.z; if (!me.done && dx * dx + dz * dz < 3.2) { c.t = 14; c.m.visible = false; G.coins++; G.meter++; play('coin', 0.36, 1 + G.meter * 0.05); burst(c.x, 1.1, c.z, 0xffd23a, 8, 5, 0.35); if (G.meter >= 10) { G.meter = 0; me.boostT = Math.max(me.boostT, 1.7); banner('COIN NITRO', '10 COINS'); play('surge', 0.7); } } }
  if (me.roul > 0) { me.roul -= dt; if (me.roul <= 0) { play('confirm', 0.7); banner(ITEM[me.item].name, G.mode === 'link' ? (G.ctl === 'click' ? 'WHEEL CLICK TO USE' : 'LEFT CLICK TO USE') : isTouch ? 'TAP THE ITEM' : 'E OR CLICK TO USE'); } }
  for (const r of R) { if (r.isP && !r.done) continue; if (!r.item) continue; r.useT -= dt; if (r.useT > 0) continue; if (r.item === 'rocket' && !ahead(r) && r.useT > -6) continue; if (r.item === 'wave' && r.useT > -8 && !R.some((o) => o !== r && Math.hypot(o.x - r.x, o.z - r.z) < 15)) continue; if (r.item === 'shield' && r.place > 4 && r.useT > -3) continue; useItem(r); }
  for (let i = rockets.length - 1; i >= 0; i--) { const k = rockets[i]; k.prog += 64 * dt; k.life -= dt; if (k.target) k.lat = lerp(k.lat, k.target.lat, Math.min(1, dt * 5)); const s = ((k.prog % LEN) + LEN) % LEN, idx = Math.floor(s / SEG) % N; at(idx, k.lat, tmp); k.m.position.set(tmp.x, 1, tmp.z); k.m.rotation.y = HD[idx]; if (Math.random() < 0.8) burst(tmp.x, 1, tmp.z, 0xff7a1a, 1, 2, 0.3);
    let got = null; for (const o of R) { if (o === k.owner || o.done) continue; const d = o.prog - k.prog; if (d < 1.2 && d > -4.5 && Math.abs(o.lat - k.lat) < 2.4) { got = o; break; } }
    if (got) hit(got, k.owner); if (got || k.life <= 0) { scene.remove(k.m); rockets.splice(i, 1); } }
  for (let i = rings.length - 1; i >= 0; i--) { const g = rings[i]; g.t += dt; g.m.scale.setScalar(1 + g.t * 44); g.m.material.opacity = 0.9 * (1 - g.t / 0.4); if (g.t > 0.4) { scene.remove(g.m); g.m.material.dispose(); rings.splice(i, 1); } }
}

/* ---------- race flow ---------- */
function grid() {
  const order = [...R.filter((r) => !r.isP).sort(() => Math.random() - 0.5), me];
  order.forEach((r, k) => { const row = Math.floor(k / 2), i = N - 5 - row * 5, lat = (k % 2 ? -1 : 1) * 2.7; at(i, lat, tmp); Object.assign(r, { x: tmp.x, z: tmp.z, h: HD[i], v: 0, steer: 0, idx: i, lap: 0, lat, item: null, roul: 0, boostT: 0, shield: 0, spinT: 0, stuck: 0, done: false, time: 0, drift: 0, driftT: 0, padT: 0, wrongT: 0, off: lat, offT: rand(2, 5), place: k + 1 }); r.prog = -LEN + i * SEG; });
  const base = DIFF[G.diff] * (G.mode === 'link' ? 0.985 : 1), bots = R.filter((r) => !r.isP).sort(() => Math.random() - 0.5); bots.forEach((r, k) => { r.base = base + (k / 6 - 0.5) * 0.07; r.pace = r.base; r.skill = 1.05 + (k / 6) * 0.25; }); me.pace = me.base = clickMode() ? 0.93 : 1; me.skill = 1; me.steerIn = 0; if (hero) hero.userData.setMode('relax');
  for (const b of boxes) { b.t = 0; b.m.visible = true; } for (const c of coins) { c.t = 0; c.m.visible = true; } for (const k of rockets) scene.remove(k.m); rockets.length = 0;
  G.time = 0; G.coins = 0; G.meter = 0; G.lane = 2; G.finT = 0; G.shake = 0; camH = me.h; hudC.pos = hudC.lap = 0; hudC.coins = -1; hudC.item = 'x';
}
function start() {
  audioInit(); grid(); G.state = 'count'; G.count = 3.6; G.lastCount = 9; ui.menu.hidden = true; ui.end.hidden = true; ui.pause.hidden = true; ui.hud.hidden = false; ui.wrong.hidden = true; document.body.classList.add('playing');
  ui.steer.hidden = !(cursorMode() || isTouch); ui.lanes.hidden = !clickMode(); drawMap(); ui.itemHow.textContent = isTouch ? 'tap here' : clickMode() ? 'wheel click' : G.mode === 'link' ? 'left click' : 'E or click'; hud();
}
function pause() { if (G.state !== 'race' && G.state !== 'count') return; G.prev = G.state; G.state = 'pause'; ui.pause.hidden = false; if (AC) AC.suspend(); }
function resume() { if (G.state !== 'pause') return; G.state = G.prev; ui.pause.hidden = true; if (AC) AC.resume(); last = performance.now(); }
function toMenu() { G.state = 'menu'; grid(); ui.end.hidden = true; ui.pause.hidden = true; ui.hud.hidden = true; ui.menu.hidden = false; document.body.classList.remove('playing'); if (AC) AC.resume(); showBest(); }
function ranking() { return [...R].sort((a, b) => (a.done && b.done ? a.time - b.time : a.done ? -1 : b.done ? 1 : b.prog - a.prog)); }
function finish() {
  G.state = 'over'; const list = ranking(); list.forEach((r) => { if (!r.done) r.est = G.time + (LAPS * LEN - r.prog) / (VMAX * r.base * 0.9); });
  const place = list.indexOf(me) + 1, key = G.mode + (G.mode === 'link' ? '.' + G.ctl : ''), best = (G.best || {})[key], isBest = !best || me.time < best; if (isBest) { G.best = { ...(G.best || {}), [key]: me.time }; store.set('dmr.kart.best', G.best); }
  $('#ePlace').textContent = ord(place); $('#eTime').textContent = fmtT(me.time); $('#eCoins').textContent = G.coins; $('#endTitle').textContent = place === 1 ? 'YOU WIN' : place <= 3 ? 'PODIUM' : 'FINISHED'; $('#endKicker').textContent = G.mode === 'link' ? 'RACE OVER · NEURALINK MODE' : 'RACE OVER';
  $('#eList').innerHTML = list.map((r, i) => `<li class="${r.isP ? 'is-me' : ''}"><b>${i + 1}</b><span>${r.name}</span><span>${fmtT(r.done ? r.time : r.est)}</span></li>`).join('');
  $('#endMsg').textContent = isBest ? 'New best time. Nothing stops the roll.' : `Best time: ${fmtT(best)}.`; ui.end.hidden = false; ui.hud.hidden = true; document.body.classList.remove('playing'); play(place <= 3 ? 'surge' : 'lose', 0.6); G.place = place;
}
function share() { const mode = G.mode === 'link' ? ` in Neuralink mode (${G.ctl === 'click' ? 'three clicks' : 'cursor only'}, no hands)` : ''; const text = `I finished ${ord(G.place)} of 8 in Rolln GP${mode} with a ${fmtT(me.time)} race.\n\nBeat that. $DMR`; window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://www.deadmanrolln.fun/kart'), '_blank', 'noopener'); }
function showBest() { const b = (G.best || {})[G.mode + (G.mode === 'link' ? '.' + G.ctl : '')]; $('#menuBest').textContent = b ? fmtT(b) : '—'; }

/* ---------- one step of the world ---------- */
let camH = 0; const camPos = new THREE.Vector3(0, 6, 0), camLook = new THREE.Vector3();
function tick(dt) {
  const st = G.state; G.t += dt;
  if (st === 'count') { G.count -= dt; const n = Math.ceil(G.count - 0.6); if (n !== G.lastCount) { G.lastCount = n; if (n > 0 && n <= 3) { banner(String(n)); tone('square', 440, 440, 0.18, 0.12); } else if (n <= 0) { banner('GO!', isTouch ? 'HOLD A THUMB LEFT OR RIGHT TO STEER' : G.mode === 'link' ? (G.ctl === 'click' ? 'CLICK TO CHANGE LANE' : 'MOVE THE CURSOR TO STEER') : ''); tone('square', 880, 880, 0.5, 0.14); G.state = 'race'; } } }
  const racing = G.state === 'race' || st === 'fin' || st === 'over';
  if (racing) {
    if (G.state === 'race' || st === 'fin') G.time += dt;
    for (const r of R) {
      let inp; if (r.isP && !r.done) inp = playerInput(dt); else { if (r.isP) { r.base = 0.8; } inp = botInput(r, dt); if (r.done) inp[1] = r.v > VMAX * 0.45 ? 0 : 1; }
      const lapWas = r.lap; drive(r, dt, inp[0], inp[1], inp[2]);
      if (r.lap > lapWas && !r.done) { if (r.lap > LAPS) { r.done = true; r.time = G.time; if (r.isP) { G.state = 'fin'; G.finT = 0; const p = ranking().indexOf(me) + 1; banner(p === 1 ? 'WINNER!' : ord(p) + ' PLACE', 'FINISH'); play('confirm', 0.9); flash('#ffd23a'); if (hero) hero.userData.setMode(p <= 3 ? 'cheer' : 'relax'); ui.wrong.hidden = true; } } else if (r.isP && r.lap > 1) { banner(r.lap === LAPS ? 'FINAL LAP' : 'LAP ' + r.lap, r.lap === LAPS ? 'GIVE IT EVERYTHING' : ''); play('confirm', 0.6, 1.2); } }
      /* stuck or lost: put the racer back on the road */
      if (!r.done && r.spinT <= 0 && (!r.isP || G.mode === 'link')) { r.stuck = Math.abs(r.v) < 3 ? r.stuck + dt : 0; if (r.stuck > 2.2) rescue(r); }
    }
    /* karts push each other apart */
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 2.2 && d > 0.001) { const p = (2.2 - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; a.v *= 0.992; b.v *= 0.992; if ((a.isP || b.isP) && p > 0.08 && G.shake < 0.15) { G.shake = 0.2; tone('square', 120, 70, 0.08, 0.05); } } }
    tickItems(dt);
    const order = ranking(); order.forEach((r, i) => { r.place = i + 1; });
    if (G.state === 'race') { const wrong = Math.cos(wrap(HD[me.idx] - me.h)) < -0.2 && me.v > 4; me.wrongT = wrong ? me.wrongT + dt : 0; ui.wrong.hidden = me.wrongT < 0.9; }
    if (st === 'fin') { G.finT += dt; if (G.finT > 3.2) finish(); }
    if (!ui.hud.hidden) { hud(); drawMap(); }
  } else if (st === 'menu' || st === 'load') { /* idle on the grid */ }

  /* pose everything */
  for (const r of R) {
    r.g.position.set(r.x, 0, r.z); r.g.rotation.y = r.h; const spin = r.spinT > 0 ? (1.15 - r.spinT) / 1.15 * Math.PI * 4 * r.spinDir : 0, drift = r.drift ? -r.drift * 0.38 : 0;
    r.b.rotation.y = lerp(r.b.rotation.y, spin || drift, spin ? 1 : Math.min(1, dt * 8)); r.b.rotation.z = lerp(r.b.rotation.z, r.steer * clamp(r.v / VMAX, 0, 1) * 0.14, Math.min(1, dt * 8)); r.bubble.visible = r.shield > 0; if (r.shield > 0) r.bubble.scale.setScalar(1 + Math.sin(G.t * 7) * 0.04);
    if (r.kart) { const U = r.kart.userData; for (const w of U.wheels) w.rotation.x += r.v * dt / 0.33; for (const s of U.steerers) s.rotation.y = -r.steer * 0.45; U.flame.visible = r.boostT > 0; if (U.flame.visible) U.flame.scale.set(1, 1, 0.7 + Math.random() * 0.7); }
    if (r.boostT > 0 && Math.random() < 0.5 && near(r, 90)) burst(r.x - Math.sin(r.h) * 1.4, 0.6, r.z - Math.cos(r.h) * 1.4, pick([0xff7a1a, 0xffd23a]), 1, 3, 0.3);
    if (Math.abs(r.lat) > W + 0.9 && Math.abs(r.v) > 8 && Math.random() < 0.4 && near(r, 60)) burst(r.x, 0.2, r.z, 0x7a5a2c, 1, 3, 0.4);
  }
  if (hero) { const U = hero.userData; U.headYaw = clamp(-me.steer * 0.5, -0.5, 0.5); U.aimPitch = lerp(U.aimPitch, -0.1, Math.min(1, dt * 4)); armsBack(); U.tick(dt); armsKeep(); if (U.mode === 'relax') restArms();
    for (const w of U.wheels) w.rotation.x += me.v * dt / 0.36; const fl = me.boostT > 0 ? 2.6 : 0.3 + clamp(me.v / VMAX, 0, 1) * 0.9; for (const f of U.flames) { f.scale.z += (fl * (0.8 + Math.random() * 0.4) - f.scale.z) * 0.4; f.visible = f.scale.z > 0.06; } }
  tickParts(dt);
  if (engGain) { const on = racing && G.state !== 'over'; engGain.gain.value = on ? 0.05 + clamp(Math.abs(me.v) / VMAX, 0, 1.4) * 0.09 : 0; engSrc.playbackRate.value = 0.6 + clamp(Math.abs(me.v) / VMAX, 0, 1.4) * 0.9; }

  /* camera: behind the chair; circles the grid in the menu and after the finish */
  const portrait = camera.aspect < 0.8, fov = (portrait ? 80 : 62) + clamp((me.v - 18) / 22, 0, 1) * 11; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 3)); camera.updateProjectionMatrix(); }
  const orbit = st === 'menu' || st === 'load' || st === 'over' || st === 'fin';
  if (orbit) { const a = me.h + Math.PI + 0.9 + Math.sin(G.t * 0.25) * 0.5, d = st === 'menu' || st === 'load' ? 7.5 : 8.5; vA.set(me.x + Math.sin(a) * d, 3.1, me.z + Math.cos(a) * d); camPos.lerp(vA, Math.min(1, dt * (st === 'menu' ? 2 : 3))); camLook.set(me.x, 1.5, me.z); camH = me.h; }
  else { camH += wrap(me.h - camH) * Math.min(1, dt * 5.5); const d = portrait ? 10.5 : 8.2; camPos.set(me.x - Math.sin(camH) * d, portrait ? 4.8 : 3.9, me.z - Math.cos(camH) * d); camLook.set(me.x + Math.sin(me.h) * 7, 1.5, me.z + Math.cos(me.h) * 7); }
  G.shake = Math.max(0, G.shake - dt * 2.2); const sh = G.shake * G.shake * 0.6; camera.position.set(camPos.x + (Math.random() - 0.5) * sh, camPos.y + (Math.random() - 0.5) * sh, camPos.z + (Math.random() - 0.5) * sh); camera.lookAt(camLook);
}
let last = performance.now();
function frame(now) { requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (G.state !== 'pause') tick(dt); renderer.render(scene, camera); }

/* ---------- input ---------- */
const onUi = (e) => !!(e.target && e.target.closest && e.target.closest('button, a, input, .ov'));
function lane(d) { const to = clamp(G.lane + d, 0, 4); if (to !== G.lane) { G.lane = to; tone('sine', 520, 880, 0.09, 0.05); } else tone('square', 140, 90, 0.08, 0.04); }
addEventListener('pointermove', (e) => { G.px = e.clientX; });
addEventListener('pointerdown', (e) => {
  G.px = e.clientX; if (onUi(e)) return; if (e.pointerType === 'touch') { G.down = true; return; }
  if (G.state !== 'race') return; e.preventDefault();
  if (clickMode()) { if (e.button === 0) lane(-1); else if (e.button === 2) lane(1); else useItem(me); }
  else if (e.button === 2 && G.mode === 'link') rescue(me); else useItem(me);
});
addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') G.down = false; });
addEventListener('pointercancel', () => { G.down = false; });
addEventListener('mousedown', (e) => { if (e.button === 1 && !onUi(e)) e.preventDefault(); });
addEventListener('auxclick', (e) => { if (!onUi(e)) e.preventDefault(); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault(); if (e.repeat) return; keys.add(c);
  if (c === 'Escape' || c === 'KeyP') { if (G.state === 'pause') resume(); else pause(); return; }
  if (c === 'Enter') { if (G.state === 'menu' && !$('#btnPlay').disabled) return start(); if (G.state === 'over') return start(); }
  if (G.state !== 'race') return;
  if (c === 'KeyE' || c === 'ShiftLeft' || c === 'ShiftRight' || c === 'Enter') useItem(me); else if (c === 'KeyR') rescue(me);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (G.state === 'race') pause(); });
addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---------- buttons ---------- */
function labels() {
  $('#btnSound').textContent = `Sound: ${soundOn ? 'on' : 'off'}`; $('#btnMusic').textContent = `Music: ${musicOn ? 'on' : 'off'}`; $('#btnMusicMenu').textContent = `♪ Music: ${musicOn ? 'on' : 'off'}`;
  $('#btnCtl').textContent = `Steering: ${G.ctl === 'click' ? 'three clicks' : 'cursor'}`; $('#btnSens').textContent = `Sensitivity: ${G.sens}`; $('#btnDiff').textContent = `Rivals: ${G.diff}`;
  $('#linkOpts').hidden = G.mode !== 'link' || isTouch; $('#btnSens').classList.toggle('is-off', G.ctl === 'click');
  $('#linkHow').textContent = isTouch ? 'hold a thumb left or right of centre = steer · tap the item box = use item' : G.ctl === 'click' ? 'left click = one lane left · right click = one lane right · wheel click = use item' : 'cursor left or right of centre = steer · left click = use item · right click = back on track';
  for (const b of document.querySelectorAll('.mode')) b.setAttribute('aria-checked', b.dataset.mode === G.mode); showBest();
}
const cycle = (o, v) => { const k = Object.keys(o); return k[(k.indexOf(v) + 1) % k.length]; };
for (const b of document.querySelectorAll('.mode')) b.addEventListener('click', () => { G.mode = b.dataset.mode; store.set('dmr.kart.mode', G.mode); labels(); });
$('#btnCtl').addEventListener('click', () => { G.ctl = G.ctl === 'click' ? 'cursor' : 'click'; store.set('dmr.kart.ctl', G.ctl); labels(); });
$('#btnSens').addEventListener('click', () => { G.sens = cycle(SENS, G.sens); store.set('dmr.kart.sens', G.sens); labels(); });
$('#btnDiff').addEventListener('click', () => { G.diff = cycle(DIFF, G.diff); store.set('dmr.kart.diff', G.diff); labels(); });
$('#btnPlay').addEventListener('click', start); $('#btnAgain').addEventListener('click', start); $('#btnRestart').addEventListener('click', () => { if (AC) AC.resume(); start(); });
$('#btnResume').addEventListener('click', resume); $('#btnPause').addEventListener('click', pause); $('#btnMenu').addEventListener('click', toMenu); $('#btnMenuP').addEventListener('click', toMenu); $('#btnShare').addEventListener('click', share);
$('#kItem').addEventListener('click', () => useItem(me));
$('#btnSound').addEventListener('click', () => { soundOn = !soundOn; store.set('dmr.sound', soundOn); if (master) master.gain.value = soundOn ? 0.9 : 0; labels(); });
const toggleMusic = () => { musicOn = !musicOn; store.set('dmr.music', musicOn); if (musGain) musGain.gain.value = musicOn ? 0.3 : 0; labels(); };
$('#btnMusic').addEventListener('click', toggleMusic); $('#btnMusicMenu').addEventListener('click', () => { audioInit(); toggleMusic(); });
labels(); grid(); requestAnimationFrame(frame);

/* ---------- the hero ---------- */
Promise.all([loadHero(), sceneryReady]).then(([h]) => { hero = h; h.rotation.order = 'YXZ'; h.scale.setScalar(0.92); me.b.add(h);
  for (const m of h.userData.muzzles) { let g = m; while (g.parent && !g.parent.isBone) g = g.parent; g.visible = false; } h.userData.setMode('relax'); const bn = (n) => h.getObjectByName(n); arms = { l: [bn('upperarm_l'), bn('lowerarm_l'), bn('hand_l')], r: [bn('upperarm_r'), bn('lowerarm_r'), bn('hand_r')] }; arms.all = arms.l.concat(arms.r); if (arms.all.some((b) => !b)) arms = null; else armsKeep();
  G.state = 'menu'; $('#btnPlay').disabled = false; $('#loadNote').textContent = 'Ready. Three laps, eight racers.'; })
  .catch((e) => { console.error(e); $('#loadNote').textContent = 'Could not load the game. Reload the page to try again.'; });

window.__kart = { G, R, me, keys, tick, start, finish, useItem, rescue, LEN, N, CURV, PX, PZ, camera, scene, renderer, get hero() { return hero; } };
