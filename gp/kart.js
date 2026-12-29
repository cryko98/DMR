/* Rolln GP — the $DMR kart race. Three laps, seven rival karts, one rocket chair.
   Neuralink mode drives forward by itself: the cursor's sideways position steers (or three clicks pick the lane),
   and a click uses the item. Nothing has to be held.
   Online (gp/net.js, server/src/kart.js): two to eight people in one race, alone or with computer karts in the free places. */
import * as THREE from 'three';
import { GLTFLoader } from '../game/vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../game/vendor/meshopt_decoder.module.js';
import { loadHero } from '../game/hero.js';
import { bake } from '../game/bake.js';
import { Net, Track, F, BOT0, BOX_MS, SEATS, SEND_MS, pack, unpack, newCode } from './net.js';

const $ = (s) => document.querySelector(s);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const isTouch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;

/* ---------- tuning ---------- */
const W = 7.5, WALL = W + 5.4, LAPS = 3, VMAX = 31, ACCEL = 17, TURN = 2.35, GRIP_A = 42;
const LANES = [5, 2.5, 0, -2.5, -5]; /* lateral offsets, left to right */
const DIFF = { easy: 0.89, normal: 0.95, hard: 1.0 }, SENS = { low: 0.19, normal: 0.13, high: 0.09 };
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
const SOLO = [...R]; /* the line-up of a race alone; online R holds whoever is in the race */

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
const G = { state: 'load', mode: store.get('dmr.kart.mode') === 'kb' ? 'kb' : 'link', ctl: store.get('dmr.kart.ctl') === 'click' ? 'click' : 'cursor', diff: DIFF[store.get('dmr.kart.diff')] ? store.get('dmr.kart.diff') : 'normal', sens: SENS[store.get('dmr.kart.sens')] ? store.get('dmr.kart.sens') : 'normal', best: store.get('dmr.kart.best') || null, t: 0, time: 0, count: 0, lastCount: 9, shake: 0, coins: 0, meter: 0, lane: 2, px: null, py: 0, down: false, finT: 0, order: [], net: false, now: 0, goAt: 0, till: 0, menu: false, chair: 'zach', chairKb: store.get('dmr.kart.chair') === 'billy' ? 'billy' : 'zach' };
/* ?as=billy: Billy's link. Neuralink mode in his own chair, nothing to choose; what is stored on this computer stays as it is */
{ let c = ''; try { c = localStorage.getItem('dmr.chair'); } catch (e) { /* private mode */ } G.chair = c === 'billy' ? 'billy' : 'zach'; if (new URLSearchParams(location.search).get('as') === 'billy') { G.chair = 'billy'; G.mode = 'link'; } }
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
const ui = { hud: $('#khud'), menu: $('#menu'), pause: $('#pause'), end: $('#end'), pos: $('#kPos'), ord: $('#kOrd'), lap: $('#kLap'), time: $('#kTime'), item: $('#kItem'), itemName: $('#kItemName'), itemHow: $('#kItemHow'), coins: $('#kCoins'), coinBar: $('#kCoinBar'), banner: $('#kBanner'), wrong: $('#kWrong'), steer: $('#kSteer'), dot: $('#kSteerDot'), ring: $('#kRing'), lanes: $('#kLanes'), flash: $('#kFlash'), map: $('#kMap') };
const ORD = ['st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th'], ord = (n) => n + ORD[n - 1];
const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
function banner(a, b = '') { const el = ui.banner; el.hidden = true; el.firstElementChild.textContent = a; el.lastElementChild.textContent = b; void el.offsetWidth; el.hidden = false; }
function flash(color) { ui.flash.style.setProperty('--fc', color); ui.flash.classList.add('is-on'); requestAnimationFrame(() => requestAnimationFrame(() => ui.flash.classList.remove('is-on'))); }
const hudC = { n: 8, pos: 0, lap: 0, item: '', coins: -1, time: '' };
function hud() {
  if (R.length !== hudC.n) { hudC.n = R.length; $('#kOf').textContent = '/ ' + R.length; }
  if (me.place !== hudC.pos) { hudC.pos = me.place; ui.pos.textContent = me.place; ui.ord.textContent = ORD[me.place - 1]; }
  const lap = clamp(me.lap, 1, LAPS); if (lap !== hudC.lap) { hudC.lap = lap; ui.lap.textContent = lap; }
  const t = fmtT(me.done ? me.time : G.time).slice(0, -1); if (t !== hudC.time) { hudC.time = t; ui.time.textContent = fmtT(me.done ? me.time : G.time); }
  const it = me.roul > 0 ? 'r' + Math.floor(G.t * 12) % 4 : me.item || ''; if (it !== hudC.item) { hudC.item = it; const k = me.roul > 0 ? Object.keys(ITEM)[Math.floor(G.t * 12) % 4] : me.item; ui.itemName.textContent = k ? ITEM[k].name : '—'; ui.item.style.setProperty('--c', k ? ITEM[k].c : '#ffffff33'); ui.item.classList.toggle('is-ready', !!me.item && me.roul <= 0); }
  if (G.coins !== hudC.coins) { hudC.coins = G.coins; ui.coins.textContent = G.coins; ui.coinBar.style.transform = `scaleX(${G.meter / 10})`; }
  ui.ring.hidden = !cursorMode() || isTouch || me.done || auto(); if (cursorMode() || isTouch) ui.dot.style.transform = `translateX(${(me.steerIn || 0) * (ui.steer.clientWidth / 2 - 13)}px)`;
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
  const gap = G.net ? netGap(r) : r.prog - me.prog; r.pace = r.base * (gap > 70 ? 0.94 : gap < -70 ? 1.07 : 1); const target = Math.min(topSpeed(r), cornerSpeed(r, r.skill));
  return [autoSteer(r), r.v < target ? 1 : r.v > target + 4 ? -0.4 : 0];
}
/* The steering circle is a joystick that can only go so far: when the cursor would leave it, the circle comes along,
   so turning back works from the first pixel. It waits in the middle for the cursor, and after a second it goes to it. */
const ring = { x: 0, y: 0, on: false, t: 0 };
function reel(dt) {
  const r = innerWidth * SENS[G.sens]; if (!ring.on) { ring.x = innerWidth / 2; ring.y = innerHeight * 0.56; }
  if (G.px !== null) { if (Math.abs(G.px - ring.x) <= r || (ring.t += dt) > 1) ring.on = true; if (ring.on) { ring.x = clamp(clamp(ring.x, G.px - r, G.px + r), r, innerWidth - r); ring.y = clamp(clamp(ring.y, G.py - r * 0.8, G.py + r * 0.8), innerHeight * 0.4, innerHeight * 0.66); } }
  const x = G.px === null ? 0 : clamp((G.px - ring.x) / r, -1, 1), S = ui.ring.style, y = G.px === null ? 0 : clamp((G.py - ring.y) / r, -1, 1) * Math.sqrt(1 - x * x);
  S.width = S.height = r * 2 + 'px'; S.transform = `translate(${ring.x - r}px,${ring.y - r}px)`; ui.ring.firstElementChild.style.transform = `translate(${x * r}px,${y * r}px)`; return x;
}
function playerInput(dt) {
  const kl = keys.has('ArrowLeft') || keys.has('KeyA'), kr = keys.has('ArrowRight') || keys.has('KeyD'); let steer = (kr ? 1 : 0) - (kl ? 1 : 0), thr = 1, drifting = false;
  if (auto()) { /* online the race goes on while the menu is open or the page is hidden: the chair rolls on by itself */ me.off = lerp(me.off, 0, Math.min(1, dt)); me.steerIn = 0; me.drift = 0; me.driftT = 0; return [autoSteer(me), me.v > cornerSpeed(me, 1) + 2 ? 0 : 1, false]; }
  if (G.mode === 'kb' && !isTouch) { thr = keys.has('KeyS') || keys.has('ArrowDown') ? -1 : keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0; drifting = keys.has('Space') && Math.abs(steer) > 0 && me.v > 12; }
  else if (clickMode()) { me.off = LANES[G.lane]; if (!steer) steer = autoSteer(me); thr = me.v > cornerSpeed(me, 1.1) + 2 ? 0 : 1; }
  else { /* cursor (or thumb) position steers; the chair follows the road by itself and takes over near the edge */
    const stick = isTouch ? (G.px !== null && G.down ? (G.px - innerWidth / 2) / (innerWidth * 0.19) : 0) : reel(dt);
    if (!steer) { const x = stick, a = Math.abs(x); steer = a < 0.07 ? 0 : Math.sign(x) * Math.min(1, Math.pow((a - 0.07) / 0.93, 1.25)); }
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
/* seen: online, what happened to somebody else's kart ('hit', 'shield', 'none'). Gives back what happened */
function hit(r, by, seen) { if (r.done && !seen) return 'none'; if (seen ? seen === 'shield' : r.shield > 0) { r.shield = 0; burst(r.x, 1.2, r.z, 0x1ef2ff, 40, 9, 0.6); if (r.isP) { banner('SHIELD BROKEN', 'STILL ROLLING'); flash('#1ef2ff'); play('hit', 0.9); } return 'shield'; } if (seen ? seen === 'none' : r.spinT > 0) return 'none'; r.spinT = 1.15; r.spinDir = Math.random() < 0.5 ? -1 : 1; r.v *= 0.55; r.boostT = 0; burst(r.x, 1.2, r.z, 0xff2b4f, 36, 9, 0.6); if (near(r)) play('boom', r.isP ? 0.9 : 0.4); if (r.isP) { G.shake = 0.9; flash('#ff2b4f'); banner('SPUN OUT', by ? 'BY ' + by.name : ''); } else if (by && by.isP) banner('HIT', r.name); return 'hit'; }
function rollItem(r) { const p = r.place, x = Math.random(); return p <= 2 ? (x < 0.42 ? 'shield' : x < 0.75 ? 'wave' : 'nitro') : p <= 5 ? (x < 0.34 ? 'nitro' : x < 0.7 ? 'rocket' : x < 0.85 ? 'shield' : 'wave') : (x < 0.45 ? 'nitro' : x < 0.9 ? 'rocket' : 'wave'); }
function ahead(r) { let best = null, bd = 170; for (const o of R) { if (o === r || o.done) continue; const d = o.prog - r.prog; if (d > 0 && d < bd) { bd = d; best = o; } } return best; }
function waveRing(x, z) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.9, depthWrite: false })); m.position.set(x, 0.6, z); scene.add(m); rings.push({ m, t: 0 }); }
function useItem(r) {
  if (!r.item || r.roul > 0 || r.spinT > 0 || r.done) return; if (G.net) return netUse(r); const k = r.item; r.item = null;
  if (k === 'nitro') { r.boostT = Math.max(r.boostT, 2.5); if (r.isP) { play('surge', 0.8); banner('NITRO', ITEM.nitro.say); } }
  else if (k === 'shield') { r.shield = 12; if (r.isP) { play('pick', 0.9); banner('SHIELD', ITEM.shield.say); } }
  else if (k === 'wave') { waveRing(r.x, r.z); for (const o of R) if (o !== r && Math.hypot(o.x - r.x, o.z - r.z) < 18) hit(o, r); if (near(r)) play('boom', 0.6, 1.5); if (r.isP) { flash('#ff2bd6'); G.shake = 0.5; } }
  else if (k === 'rocket') { const m = new THREE.Mesh(rocketGeo, rocketMat); scene.add(m); rockets.push({ m, owner: r, target: ahead(r), prog: r.prog + 3, lat: r.lat, life: 5 }); if (near(r)) play('rocket', r.isP ? 0.8 : 0.4); }
}
function tickItems(dt) {
  for (let bi = 0; bi < boxes.length; bi++) { const b = boxes[bi]; if (b.t > 0) { b.t -= dt; if (b.t <= 0) b.m.visible = true; continue; } b.m.rotation.y = G.t * 1.6; b.m.rotation.x = G.t * 1.1; b.m.position.y = 1.3 + Math.sin(G.t * 3 + b.i) * 0.15;
    for (const r of R) { if (r.item || r.roul > 0 || r.done || r.rem || (G.net && asking(r))) continue; const dx = r.x - b.x, dz = r.z - b.z; if (dx * dx + dz * dz < 3.6) { b.t = 3.5; b.m.visible = false; if (G.net) netBox(r, bi); else { r.item = rollItem(r); r.roul = r.isP ? 1.1 : 0; r.useT = rand(1, 4.5); } burst(b.x, 1.3, b.z, pick([0xff2bd6, 0xffd23a, 0x1ef2ff]), 26, 8, 0.5); if (r.isP) play('pick', 0.8); break; } } }
  for (const p of pads) for (const r of R) { if (r.padT > 0 || r.rem) continue; const dx = r.x - p.x, dz = r.z - p.z; if (dx * dx + dz * dz < 9) { r.padT = 1.5; r.boostT = Math.max(r.boostT, 1.15); if (r.isP) { play('pad', 0.8); banner('BOOST'); } } }
  for (const c of coins) { if (c.t > 0) { c.t -= dt; if (c.t <= 0) c.m.visible = true; continue; } c.m.rotation.y = G.t * 3.4; const dx = me.x - c.x, dz = me.z - c.z; if (!me.done && dx * dx + dz * dz < 3.2) { c.t = 14; c.m.visible = false; G.coins++; G.meter++; play('coin', 0.36, 1 + G.meter * 0.05); burst(c.x, 1.1, c.z, 0xffd23a, 8, 5, 0.35); if (G.meter >= 10) { G.meter = 0; me.boostT = Math.max(me.boostT, 1.7); banner('COIN NITRO', '10 COINS'); play('surge', 0.7); } } }
  if (me.roul > 0) { me.roul -= dt; if (me.roul <= 0 && !me.item) me.roul = asking(me) ? 0.02 : 0; else if (me.roul <= 0) { play('confirm', 0.7); banner(ITEM[me.item].name, isTouch ? 'TAP THE ITEM' : G.mode === 'link' ? (G.ctl === 'click' ? 'WHEEL CLICK TO USE' : 'LEFT CLICK TO USE') : isTouch ? 'TAP THE ITEM' : 'E OR CLICK TO USE'); } }
  for (const r of R) { if ((r.isP && !r.done) || r.rem) continue; if (!r.item) continue; r.useT -= dt; if (r.useT > 0) continue; if (r.item === 'rocket' && !ahead(r) && r.useT > -6) continue; if (r.item === 'wave' && r.useT > -8 && !R.some((o) => o !== r && Math.hypot(o.x - r.x, o.z - r.z) < 15)) continue; if (r.item === 'shield' && r.place > 4 && r.useT > -3) continue; useItem(r); }
  for (let i = rockets.length - 1; i >= 0; i--) { const k = rockets[i]; if (k.n) { k.last = k.prog; k.prog = Math.max(k.prog, k.p0 + 64 * (G.now - k.at) / 1000); k.life = 5 - (G.now - k.at) / 1000; if (k.target && k.target.rem && k.prog > k.target.prog + 1) k.m.visible = false; /* the other screen decides if it hit */ } else { k.prog += 64 * dt; k.life -= dt; } if (k.target) k.lat = lerp(k.lat, k.target.lat, Math.min(1, dt * 5)); const s = ((k.prog % LEN) + LEN) % LEN, idx = Math.floor(s / SEG) % N; at(idx, k.lat, tmp); k.m.position.set(tmp.x, 1, tmp.z); k.m.rotation.y = HD[idx]; if (k.m.visible && Math.random() < 0.8) burst(tmp.x, 1, tmp.z, 0xff7a1a, 1, 2, 0.3);
    let got = null; for (const o of R) { if (o === k.owner || o.done || o.rem) continue; const d = o.prog - k.prog; if (d < 1.2 && o.prog - (k.n ? k.last : k.prog) > -4.5 && Math.abs(o.lat - k.lat) < 2.4) { got = o; break; } }
    if (got && k.n) netHit(got, k.owner, k.n); else if (got) hit(got, k.owner); if (got || k.life <= 0) { scene.remove(k.m); rockets.splice(i, 1); } }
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
  if (G.net) return; audioInit(); grid(); G.state = 'count'; G.count = 3.6; G.lastCount = 9; raceUi();
}
function raceUi() {
  ui.menu.hidden = true; ui.end.hidden = true; ui.pause.hidden = true; ui.hud.hidden = false; ui.wrong.hidden = true; document.body.classList.add('playing');
  ring.on = false; ring.t = 0; ui.steer.hidden = !(cursorMode() || isTouch); ui.lanes.hidden = !clickMode(); drawMap(); ui.itemHow.textContent = isTouch ? 'tap here' : clickMode() ? 'wheel click' : G.mode === 'link' ? 'left click' : 'E or click'; hud();
}
function pause() { if (G.net) return netMenu(true); if (G.state !== 'race' && G.state !== 'count') return; G.prev = G.state; G.state = 'pause'; ui.pause.hidden = false; if (AC) AC.suspend(); }
function resume() { if (G.net) return netMenu(false); if (G.state !== 'pause') return; G.state = G.prev; ui.pause.hidden = true; if (AC) AC.resume(); last = performance.now(); }
function toMenu() { if (G.net) return leaveNet(); G.state = 'menu'; grid(); ui.end.hidden = true; ui.pause.hidden = true; ui.hud.hidden = true; ui.menu.hidden = false; document.body.classList.remove('playing'); if (AC) AC.resume(); showBest(); }
function ranking() { return [...R].sort((a, b) => (a.done && b.done ? a.time - b.time : a.done ? -1 : b.done ? 1 : b.prog - a.prog)); }
function finish() {
  G.state = 'over'; const list = ranking(); list.forEach((r) => { if (!r.done) r.est = G.time + (LAPS * LEN - r.prog) / (VMAX * r.base * 0.9); });
  const place = list.indexOf(me) + 1, key = G.mode + (G.mode === 'link' ? '.' + G.ctl : ''), best = (G.best || {})[key], isBest = !best || me.time < best; if (isBest) { G.best = { ...(G.best || {}), [key]: me.time }; store.set('dmr.kart.best', G.best); }
  $('#ePlace').textContent = ord(place); $('#eTime').textContent = fmtT(me.time); $('#eCoins').textContent = G.coins; $('#endTitle').textContent = place === 1 ? 'YOU WIN' : place <= 3 ? 'PODIUM' : 'FINISHED'; $('#endKicker').textContent = G.mode === 'link' ? 'RACE OVER · NEURALINK MODE' : 'RACE OVER';
  $('#eList').innerHTML = list.map((r, i) => `<li class="${r.isP ? 'is-me' : ''}"><b>${i + 1}</b><span>${r.name}</span><span>${fmtT(r.done ? r.time : r.est)}</span></li>`).join('');
  $('#endMsg').textContent = isBest ? 'New best time. Nothing stops the roll.' : `Best time: ${fmtT(best)}.`; ui.end.hidden = false; ui.hud.hidden = true; document.body.classList.remove('playing'); play(place <= 3 ? 'surge' : 'lose', 0.6); G.place = place;
}
function share() { const mode = G.mode === 'link' ? ` in Neuralink mode (${G.ctl === 'click' ? 'three clicks' : 'cursor only'}, no hands)` : ''; const text = `I finished ${ord(G.place)} of ${G.net ? G.of : 8} in ${G.net ? 'an online ' : ''}Rolln GP${G.net ? ' race' : ''}${mode} with a ${fmtT(me.time)} race.\n\nBeat that. $DMR`; window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://www.deadmanrolln.fun/kart'), '_blank', 'noopener'); }
function showBest() { const b = (G.best || {})[G.mode + (G.mode === 'link' ? '.' + G.ctl : '')]; $('#menuBest').textContent = b ? fmtT(b) : '—'; }

/* ---------- one step of the world ---------- */
let camH = 0; const camPos = new THREE.Vector3(0, 6, 0), camLook = new THREE.Vector3();
function tick(dt) {
  const st = G.state; G.t += dt;
  if (st === 'count') { if (G.net) G.count = (G.goAt - G.now) / 1000 + 0.6; else G.count -= dt; const n = Math.ceil(G.count - 0.6); if (n !== G.lastCount) { G.lastCount = n; if (n > 0 && n <= 3) { banner(String(n)); tone('square', 440, 440, 0.18, 0.12); } else if (n <= 0) { banner('GO!', isTouch ? 'HOLD A THUMB LEFT OR RIGHT TO STEER' : G.mode === 'link' ? (G.ctl === 'click' ? 'CLICK TO CHANGE LANE' : 'MOVE THE CURSOR TO STEER') : ''); tone('square', 880, 880, 0.5, 0.14); G.state = 'race'; } } }
  const racing = G.state === 'race' || st === 'fin' || st === 'over';
  if (racing) {
    if (G.state === 'race' || st === 'fin') G.time = G.net ? (G.now - G.goAt) / 1000 : G.time + dt;
    for (const r of R) {
      if (r.rem) { follow(r, dt); continue; }
      let inp; if (r.isP && !r.done) inp = playerInput(dt); else { if (r.isP) { r.base = 0.8; } inp = botInput(r, dt); if (r.done) inp[1] = r.v > VMAX * 0.45 ? 0 : 1; }
      const lapWas = r.lap; drive(r, dt, inp[0], inp[1], inp[2]);
      if (r.lap > lapWas && !r.done) { if (r.lap > LAPS) { r.done = true; r.time = G.time; if (G.net) netCross(r); if (r.isP) { G.state = 'fin'; G.finT = 0; const p = ranking().indexOf(me) + 1; banner(p === 1 ? 'WINNER!' : ord(p) + ' PLACE', 'FINISH'); play('confirm', 0.9); flash('#ffd23a'); if (hero) hero.userData.setMode(p <= 3 ? 'cheer' : 'relax'); ui.wrong.hidden = true; } } else if (r.isP && r.lap > 1) { banner(r.lap === LAPS ? 'FINAL LAP' : 'LAP ' + r.lap, r.lap === LAPS ? 'GIVE IT EVERYTHING' : ''); play('confirm', 0.6, 1.2); } }
      /* stuck or lost: put the racer back on the road */
      if (!r.done && r.spinT <= 0 && (!r.isP || G.mode === 'link')) { r.stuck = Math.abs(r.v) < 3 ? r.stuck + dt : 0; if (r.stuck > 2.2) rescue(r); }
    }
    /* karts push each other apart */
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 2.2 && d > 0.001) { const p = (2.2 - d) / 2, nx = dx / d, nz = dz / d; if (!a.rem) { a.x -= nx * p; a.z -= nz * p; a.v *= 0.992; } if (!b.rem) { b.x += nx * p; b.z += nz * p; b.v *= 0.992; } if ((a.isP || b.isP) && p > 0.08 && G.shake < 0.15) { G.shake = 0.2; tone('square', 120, 70, 0.08, 0.05); } } }
    tickItems(dt);
    const order = ranking(); order.forEach((r, i) => { r.place = i + 1; });
    if (G.state === 'race') { const wrong = Math.cos(wrap(HD[me.idx] - me.h)) < -0.2 && me.v > 4; me.wrongT = wrong ? me.wrongT + dt : 0; ui.wrong.hidden = me.wrongT < 0.9; }
    if (st === 'fin') { G.finT += dt; if (G.finT > 3.2 && !G.net) finish(); }
    if (!ui.hud.hidden) { hud(); drawMap(); if (G.net) drawWho(); }
  } else if (st === 'menu' || st === 'load') { /* idle on the grid */ }

  /* pose everything */
  for (const r of R) {
    r.g.position.set(r.x, 0, r.z); r.g.rotation.y = r.h; const spin = r.spinT > 0 ? (1.15 - r.spinT) / 1.15 * Math.PI * 4 * r.spinDir : 0, drift = r.drift ? -r.drift * 0.38 : 0;
    r.b.rotation.y = lerp(r.b.rotation.y, spin || drift, spin ? 1 : Math.min(1, dt * 8)); r.b.rotation.z = lerp(r.b.rotation.z, r.steer * clamp(r.v / VMAX, 0, 1) * 0.14, Math.min(1, dt * 8)); r.bubble.visible = r.shield > 0; if (r.shield > 0) r.bubble.scale.setScalar(1 + Math.sin(G.t * 7) * 0.04);
    if (r.kart) { const U = r.kart.userData; for (const w of U.wheels) w.rotation.x += r.v * dt / 0.33; for (const s of U.steerers) s.rotation.y = -r.steer * 0.45; U.flame.visible = r.boostT > 0; if (U.flame.visible) U.flame.scale.set(1, 1, 0.7 + Math.random() * 0.7); }
    if (r.tag) { const d = clamp(Math.hypot(r.x - camera.position.x, r.z - camera.position.z) * 0.075, 1, 4.5); r.tag.scale.set(3.4 * d, 0.744 * d, 1); r.tag.position.y = 2.9 + 0.45 * d; }
    if (r.model) { const far = near(r, r.far ? 26 : 30) ? 0 : 1; if (far !== r.far) { r.far = far; for (const m of r.small) m.visible = !far; for (const m of r.big) m.visible = !!far; } for (const w of r.wheels) w.rotation.x += r.v * dt / 0.36; const fl = r.boostT > 0 ? 2.6 : 0.3 + clamp(r.v / VMAX, 0, 1) * 0.9; for (const f of r.flames) { f.scale.z += (fl * (0.8 + Math.random() * 0.4) - f.scale.z) * 0.4; f.visible = !far || r.boostT > 0; } }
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
function frame(now) { requestAnimationFrame(frame); if (G.net) { netRun(); renderer.render(scene, camera); return; } const dt = Math.min(0.05, (now - last) / 1000); last = now; if (G.state !== 'pause') tick(dt); renderer.render(scene, camera); }

/* ---------- input ---------- */
const onUi = (e) => !!(e.target && e.target.closest && e.target.closest('button, a, input, .ov'));
function lane(d) { const to = clamp(G.lane + d, 0, 4); if (to !== G.lane) { G.lane = to; tone('sine', 520, 880, 0.09, 0.05); } else tone('square', 140, 90, 0.08, 0.04); }
if (isTouch) ui.steer.querySelector('small').textContent = 'HOLD A THUMB LEFT OR RIGHT TO STEER';
addEventListener('pointermove', (e) => { G.px = e.clientX; G.py = e.clientY; });
addEventListener('pointerdown', (e) => {
  G.px = e.clientX; G.py = e.clientY; if (onUi(e)) return; if (e.pointerType === 'touch') { G.down = true; return; }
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
  if (e.target && e.target.tagName === 'INPUT') return;
  const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault(); if (e.repeat) return; keys.add(c);
  if (c === 'Escape' || c === 'KeyP') { if (G.state === 'pause' || G.menu) resume(); else pause(); return; }
  if (c === 'Enter') { if (G.state === 'menu' && !ui.menu.hidden && !$('#btnPlay').disabled) return start(); if (G.state === 'over' && !G.net) return start(); }
  if (G.state !== 'race') return;
  if (c === 'KeyE' || c === 'ShiftLeft' || c === 'ShiftRight' || c === 'Enter') useItem(me); else if (c === 'KeyR') rescue(me);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (G.state === 'race' && !G.net) pause(); });
addEventListener('visibilitychange', () => { if (document.hidden && !G.net) pause(); });

/* ---------- buttons ---------- */
function labels() {
  $('#btnSound').textContent = `Sound: ${soundOn ? 'on' : 'off'}`; $('#btnMusic').textContent = `Music: ${musicOn ? 'on' : 'off'}`; $('#btnMusicMenu').textContent = `♪ Music: ${musicOn ? 'on' : 'off'}`;
  $('#btnCtl').textContent = `Steering: ${G.ctl === 'click' ? 'three clicks' : 'cursor'}`; $('#btnSens').textContent = `Sensitivity: ${G.sens}`; $('#btnDiff').textContent = `Rivals: ${G.diff}`;
  $('#linkOpts').hidden = G.mode !== 'link' || isTouch; $('#btnSens').classList.toggle('is-off', G.ctl === 'click'); $('#btnChair').textContent = `Chair: ${G.chair === 'billy' ? 'Billy' : 'DeadManRolln'}`;
  $('#linkHow').textContent = isTouch ? 'hold a thumb left or right of centre = steer · tap the item box = use item' : G.ctl === 'click' ? 'left click = one lane left · right click = one lane right · wheel click = use item' : 'cursor left or right in the circle = steer · left click = use item · right click = back on track';
  for (const b of document.querySelectorAll('.mode[data-mode]')) b.setAttribute('aria-checked', b.dataset.mode === G.mode); showBest();
}
const cycle = (o, v) => { const k = Object.keys(o); return k[(k.indexOf(v) + 1) % k.length]; };
for (const b of document.querySelectorAll('.mode[data-mode]')) b.addEventListener('click', () => { G.mode = b.dataset.mode; store.set('dmr.kart.mode', G.mode); labels(); wear(); });
$('#btnCtl').addEventListener('click', () => { G.ctl = G.ctl === 'click' ? 'cursor' : 'click'; store.set('dmr.kart.ctl', G.ctl); labels(); });
$('#btnSens').addEventListener('click', () => { G.sens = cycle(SENS, G.sens); store.set('dmr.kart.sens', G.sens); labels(); });
$('#btnDiff').addEventListener('click', () => { G.diff = cycle(DIFF, G.diff); store.set('dmr.kart.diff', G.diff); labels(); });
$('#btnPlay').addEventListener('click', start); $('#btnAgain').addEventListener('click', () => { if (G.net) flip(); else start(); }); $('#btnRestart').addEventListener('click', () => { if (AC) AC.resume(); start(); });
$('#btnResume').addEventListener('click', resume); $('#btnPause').addEventListener('click', pause); $('#btnMenu').addEventListener('click', toMenu); $('#btnMenuP').addEventListener('click', toMenu); $('#btnShare').addEventListener('click', share);
$('#kItem').addEventListener('click', () => useItem(me));
$('#btnSound').addEventListener('click', () => { soundOn = !soundOn; store.set('dmr.sound', soundOn); if (master) master.gain.value = soundOn ? 0.9 : 0; labels(); });
const toggleMusic = () => { musicOn = !musicOn; store.set('dmr.music', musicOn); if (musGain) musGain.gain.value = musicOn ? 0.3 : 0; labels(); };
$('#btnMusic').addEventListener('click', toggleMusic); $('#btnMusicMenu').addEventListener('click', () => { audioInit(); toggleMusic(); });

/* ================================================================ ONLINE
   Everybody drives their own chair on their own screen and tells the others where it is; the room server (server/src/kart.js) keeps the clock,
   hands out the items and decides the finish. Racers with r.rem are driven by somebody else: follow() moves them. */
const NET = new Net(), guests = new Map(), Q = new URLSearchParams(location.search), AS = Q.get('as') === 'billy' ? 'billy' : '', RED = '#ff4a3d', CYAN = '#1ef2ff';
const TINT = ['#ffd23a', '#3dff8a', '#ff8a1e', '#c07bff', '#5aa6ff', '#ff6be0', '#ffffff', '#7dffcf'], ZNAME = 'DeadManRolln';
const net = { no: 0, sent: 0, list: 0, who: '', shots: Math.floor(Math.random() * 1e6), k: {}, asked: 0 };
const raw = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
/* a page may only make sound after the first click */
const sound = () => { if (!navigator.userActivation || navigator.userActivation.hasBeenActive) audioInit(); };
SOLO.forEach((r, i) => { r.id = i ? BOT0 + i - 1 : 0; });
const byId = (id) => R.find((r) => r.id === id), isBot = (r) => r.id >= BOT0, botName = (id) => RIVALS[id - BOT0][0];
const myMode = () => (isTouch && !AS ? 'touch' : G.mode), myChair = () => (G.mode === 'link' ? G.chair : G.net || !$('#online').hidden ? G.chairKb : 'zach');
const colOf = (p) => (p.mode === 'link' ? (p.chair === 'billy' ? RED : CYAN) : TINT[(p.id - 1) % 8]);
if (!raw('dmr.kart.name')) store.set('dmr.kart.name', pick(['Neon', 'Turbo', 'Rocket', 'Moon', 'Laser', 'Chrome', 'Lucky', 'Golden', 'Atomic', 'Cosmic']) + pick(['Roller', 'Wheels', 'Rider', 'Pilot', 'Racer', 'Drifter', 'Comet']) + Math.floor(10 + Math.random() * 90));
/* the name DeadManRolln belongs to one account on Rolln Island: without its token the server gives a guest name, so another one is sent */
const fixedName = () => (G.mode === 'link' ? (G.chair === 'billy' ? 'Billy' : raw('rolln-island') ? ZNAME : '') : ''), myName = () => fixedName() || store.get('dmr.kart.name') || 'Roller';
const meNow = () => ({ name: myName(), mode: myMode(), chair: myChair(), acct: raw('rolln-island') });

/* ---------- the chairs of the others: one frozen copy per character, shared by everybody who drives it ---------- */
const kits = {}, vq = new THREE.Vector3(), vr = new THREE.Vector3();
/* a rough version for far away: all corners inside one small cube become one, triangles that vanish are left out. Shares the vertices */
function rough(g, cell) {
  const p = g.attributes.position, seen = new Map(), to = new Uint32Array(p.count), I = g.index, n = I ? I.count : p.count, out = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) / cell) + ',' + Math.round(p.getY(i) / cell) + ',' + Math.round(p.getZ(i) / cell); if (!seen.has(k)) seen.set(k, i); to[i] = seen.get(k); }
  for (const k in g.attributes) out.setAttribute(k, g.attributes[k]); const done = new Set();
  for (const gr of g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }]) { const from = ix.length; for (let i = gr.start; i < Math.min(n, gr.start + gr.count); i += 3) { const a = to[I ? I.getX(i) : i], b = to[I ? I.getX(i + 1) : i + 1], c = to[I ? I.getX(i + 2) : i + 2]; if (a === b || b === c || a === c) continue; const m = Math.min(a, b, c), key = a === m ? a + ',' + b + ',' + c : b === m ? b + ',' + c + ',' + a : c + ',' + a + ',' + b; if (done.has(key)) continue; done.add(key); ix.push(a, b, c); } if (g.groups.length) out.addGroup(from, ix.length - from, gr.materialIndex); }
  out.setIndex(ix); return out;
}
function freeze(h) {
  h.updateMatrixWorld(true); const U = h.userData, out = new THREE.Group(), inv = h.matrixWorld.clone().invert(), moving = [...U.wheels, ...U.flames], small = [], big = [], still = new THREE.Group(), rel = (o) => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
  const put = (o) => { const hold = new THREE.Group(); hold.applyMatrix4(rel(o.parent)); hold.add(o.clone(true)); out.add(hold); };
  const walk = (o) => {
    if (!o.visible || moving.includes(o)) return;
    if (o.isMesh) {
      let m; if (o.isSkinnedMesh) {
        const g = o.geometry.clone(), p = g.attributes.position, n = g.attributes.normal, P = new Float32Array(p.count * 3), NN = new Float32Array(p.count * 3), M = rel(o);
        for (let i = 0; i < p.count; i++) { vq.fromBufferAttribute(p, i); vr.fromBufferAttribute(n, i).multiplyScalar(0.01).add(vq); o.applyBoneTransform(i, vq); o.applyBoneTransform(i, vr); vq.applyMatrix4(M).toArray(P, i * 3); vr.applyMatrix4(M).sub(vq).normalize().toArray(NN, i * 3); }
        g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(NN, 3)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.boundingSphere = g.boundingBox = null; m = new THREE.Mesh(g, o.material);
      } else { m = new THREE.Mesh(o.geometry, o.material); m.applyMatrix4(rel(o)); m.renderOrder = o.renderOrder; } still.add(m);
    }
    for (const c of o.children) walk(c);
  };
  walk(h); bake(still); out.add(still); for (const o of moving) put(o);
  /* far away the small parts are not drawn */
  still.updateMatrixWorld(true); [...still.children].forEach((m, i) => {
    const g = m.geometry, k = new THREE.Vector3().setFromMatrixScale(m.matrixWorld).x; g.computeBoundingSphere(); if (g.boundingSphere.radius * k < 0.42 || m.material.transparent) small.push(i);
    else if ((g.index || g.attributes.position).count > 1500) { const lo = new THREE.Mesh(rough(g, 0.06 / k), m.material); lo.applyMatrix4(m.matrix); lo.visible = false; small.push(i); big.push(still.children.length); still.add(lo); } });
  return { out, small, big, nw: U.wheels.length };
}
function chairFor(r, who) {
  if (r.who === who) return; r.who = who; (kits[who] || (kits[who] = getHero(who).then((h) => { const alone = !h.parent; if (alone) scene.add(h); poseRest(h); const k = freeze(h); if (alone) scene.remove(h); return k; }))).then((k) => {
    if (r.who !== who || !r.g.parent) return; if (r.model) r.b.remove(r.model); const c = r.model = k.out.clone(true); c.scale.setScalar(0.92); r.b.add(c); const [still, ...mov] = c.children;
    r.wheels = mov.slice(0, k.nw).map((h) => h.children[0]); r.flames = mov.slice(k.nw).map((h) => h.children[0]); r.small = k.small.map((i) => still.children[i]); r.big = k.big.map((i) => still.children[i]); r.far = null;
  }).catch((e) => { console.error(e); delete kits[who]; r.who = ''; });
}
function untag(r) { if (r.tag) { r.tag.material.map.dispose(); r.tag.material.dispose(); r.g.remove(r.tag); } }
function nameTag(r, name, col) {
  untag(r); const t = tex(512, 112, (c, w, h) => { let fs = 60; c.font = `900 ${fs}px "Unbounded", "Arial Black", sans-serif`; while (c.measureText(name).width > w - 70) c.font = `900 ${fs -= 3}px "Unbounded", "Arial Black", sans-serif`; const tw = c.measureText(name).width + 48; c.fillStyle = 'rgba(8,6,20,.78)'; c.beginPath(); c.roundRect((w - tw) / 2, 8, tw, h - 16, 26); c.fill(); c.strokeStyle = col; c.lineWidth = 6; c.stroke(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, h / 2 + 4); });
  r.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); r.g.add(r.tag);
}
/* one racer for every other person in the room */
function people(room) {
  const ids = new Set(room.players.map((p) => p.id)); for (const [id, r] of guests) if (!ids.has(id)) { scene.remove(r.g); untag(r); guests.delete(id); const i = R.indexOf(r); if (i >= 0) R.splice(i, 1); }
  for (const p of room.players) {
    const col = colOf(p); if (p.id === NET.id) { me.id = p.id; me.name = p.name; me.col = col; continue; }
    let r = guests.get(p.id); if (!r) { r = addRacer(p.name, false, col); R.pop(); r.g.children[1].scale.set(0.8, 1.1, 1); r.g.visible = false; r.id = p.id; r.rem = true; r.base = 0.8; r.skill = 1; r.trk = new Track(); guests.set(p.id, r); }
    const key = p.name + col; if (r.key !== key) { r.key = key; r.name = p.name; r.col = col; nameTag(r, p.name, col); } r.on = p.on; r.mode = p.mode; chairFor(r, p.chair);
  }
}
/* in the room everybody stands on the grid */
function lobbyGrid(room) { R.length = 0; R.push(me, ...guests.values()); for (const r of SOLO) if (r !== me) r.g.visible = false; room.players.forEach((p, k) => { const r = byId(p.id); if (r) { ready(r, k); r.g.visible = true; } }); }
function ready(r, k) {
  const row = Math.floor(k / 2), i = N - 5 - row * 5, lat = (k % 2 ? -1 : 1) * 2.7; at(i, lat, tmp);
  Object.assign(r, { x: tmp.x, z: tmp.z, h: HD[i], v: 0, steer: 0, idx: i, lap: 0, lat, item: null, roul: 0, ask: 0, boostT: 0, shield: 0, spinT: 0, spinAt: -1e9, stuck: 0, done: false, time: 0, drift: 0, driftT: 0, padT: 0, wrongT: 0, off: lat, offT: rand(2, 5), place: k + 1, useT: 0, finAt: 0, finOk: false }); r.prog = -LEN + i * SEG; if (r.trk) r.trk.clear();
}
function putAt(r, s) { r.x = s.x; r.z = s.z; r.h = s.h; r.v = s.v; r.prog = s.prog; r.lap = Math.floor(s.prog / LEN + 1e-4) + 1; r.idx = Math.round((((s.prog % LEN) + LEN) % LEN) / SEG) % N; locate(r); }

/* ---------- a race starts, or I come back into one ---------- */
function startNet(m) {
  sound(); const room = NET.room; net.no = m.no || room.no; people(room); R.length = 0; for (const r of [...SOLO, ...guests.values()]) r.g.visible = false; const byNo = (id) => (id === NET.id ? me : id >= BOT0 ? SOLO[id - BOT0 + 1] : guests.get(id)), n = m.bots.length;
  m.order.forEach((id, k) => { const r = byNo(id); if (!r) return; ready(r, k); r.g.visible = true; R.push(r); if (r !== me && !isBot(r)) r.rem = true; if (isBot(r)) { const j = m.bots.indexOf(id), u = n > 1 ? j / (n - 1) : 0.5; r.base = r.pace = DIFF[m.diff] * (m.link ? 0.985 : 1) + (u - 0.5) * 0.07; r.skill = 1.05 + u * 0.25; r.trk = r.trk || new Track(); r.trk.clear(); } });
  me.pace = me.base = clickMode() ? 0.93 : 1; me.skill = 1; me.steerIn = 0; if (hero) hero.userData.setMode('relax'); for (const c of coins) { c.t = 0; c.m.visible = true; } for (const k of rockets) scene.remove(k.m); rockets.length = 0;
  Object.assign(G, { goAt: m.goAt, till: m.till, time: 0, coins: 0, meter: 0, lane: 2, finT: 0, shake: 0, lastCount: 9, state: 'count', menu: false }); hudC.pos = hudC.lap = 0; hudC.coins = -1; hudC.item = 'x'; simNow(NET.room.sim); catchUp(m);
  if (m.me) { const s = unpack(m.me); if (s) { putAt(me, s); me.off = me.lat; } } if (NET.time() > m.goAt) { G.state = me.done ? 'fin' : 'race'; G.finT = me.done ? 9 : 0; } camH = me.h; net.sent = 0; net.who = '';
  screen(''); raceUi(); $('#kWait').hidden = $('#kBack').hidden = true; $('#kWho').hidden = false; pauseMode(true);
}
/* what the server knows and I may have missed */
function catchUp(m) {
  boxes.forEach((b, i) => { b.t = m.boxes[i] / 1000; b.m.visible = b.t <= 0; }); for (const [id, t] of m.fins) { const r = byId(id); if (r) { r.done = r.finOk = true; r.time = t; } } G.till = m.till;
  for (const [id, ...a] of m.last) { const r = byId(id), s = unpack(a); if (r && s && r.rem && !r.trk.last) { r.trk.add(s, NET.time()); putAt(r, s); } } me.item = m.item; me.ask = 0; if (!me.item) me.roul = 0;
}
/* the computer karts are driven here, or somewhere else */
function simNow(id, l) { const mine = id === NET.id; for (const r of R) if (isBot(r)) { const was = r.rem; r.rem = !mine; if (mine && was) { const b = l && l.find((x) => x.id === r.id); if (b) r.item = b.item; r.ask = 0; r.useT = rand(1, 3); r.off = clamp(r.lat, -4.6, 4.6); r.offT = rand(1, 3); r.stuck = 0; } else if (!mine && !was && r.trk) r.trk.clear(); } }

/* ---------- the others: smooth, and driven on along the road to where they are right now ---------- */
function follow(r, dt) {
  const k = r.trk && r.trk.at(G.now, net.k); r.spinT = Math.max(0, r.spinT - dt); if (!k) { r.v = 0; return; }
  /* no news for a while (a bad connection): it rolls on for a second, then slows down and waits */
  const old = k.ahead > 1600, late = clamp(k.ahead - 1000, 0, 600) / 1000, age = clamp(k.ahead, 0, 1000) / 1000 + late - late * late / 1.2, v = k.v * (1 - late / 0.6), s0 = ((k.prog % LEN) + LEN) % LEN, i0 = Math.round(s0 / SEG) % N, dx = k.x - PX[i0], dz = k.z - PZ[i0], e = wrap(k.h - HD[i0]);
  const wl = clamp(dx * LX[i0] + dz * LZ[i0] + k.v * Math.sin(e) * Math.min(age, 0.2), -WALL, WALL), goal = Math.round(k.prog / SEG) * SEG + dx * Math.sin(HD[i0]) + dz * Math.cos(HD[i0]) + k.v * Math.cos(e) * age, d = goal - r.prog, far = Math.abs(d) > 60;
  /* a mistake is worked off along the road: a bit faster or slower than real, never a jump and never backwards */
  const prog = far ? goal : r.prog + v * Math.cos(e) * dt + clamp((d - v * Math.cos(e) * dt) * (1 - Math.exp(-dt * 12)), -Math.max(v * 0.8, 2) * dt, Math.max(16, d * 1.8) * dt), lat = far ? wl : lerp(r.lat, wl, 1 - Math.exp(-dt * 10));
  const f = (((prog % LEN) + LEN) % LEN) / SEG, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f), h = wrap(HD[i] + wrap(HD[j] - HD[i]) * u + e * (1 - late / 0.6));
  r.x = lerp(PX[i] + LX[i] * lat, PX[j] + LX[j] * lat, u); r.z = lerp(PZ[i] + LZ[i] * lat, PZ[j] + LZ[j] * lat, u); r.h = far ? h : wrap(r.h + wrap(h - r.h) * (1 - Math.exp(-dt * 13)));
  r.v = v; r.steer = k.steer; r.lat = lat; r.prog = prog; r.idx = Math.round(f) % N; r.lap = Math.floor(prog / LEN) + 1; r.boostT = k.f & F.boost && !old ? 0.2 : 0; r.shield = k.f & F.shield ? 1 : 0; r.drift = k.f & F.left ? -1 : k.f & F.right ? 1 : 0;
  if (k.f & F.spin && r.spinT <= 0 && G.now - r.spinAt > 2200) { r.spinT = 1.15; r.spinAt = G.now; } if (old) r.spinT = 0;
}
const auto = () => G.net && (G.menu || document.hidden);
function netGap(r) { let lo = 1e9, hi = -1e9; for (const o of R) if (!isBot(o)) { lo = Math.min(lo, o.prog); hi = Math.max(hi, o.prog); } return r.prog - hi > 70 ? 71 : r.prog - lo < -70 ? -71 : 0; }
function netSend() {
  const T = G.now; if (!NET.online || !['count', 'race', 'fin'].includes(G.state) || T - net.sent < (G.state === 'count' ? 400 : SEND_MS)) return; net.sent = T;
  const fl = (r) => (r.boostT > 0 ? F.boost : 0) | (r.shield > 0 ? F.shield : 0) | (r.spinT > 0 ? F.spin : 0) | (r.drift < 0 ? F.left : r.drift > 0 ? F.right : 0) | (r.isP && auto() ? F.auto : 0); NET.send({ t: 's', a: pack(T, me, fl(me)) });
  if (NET.sim) { const l = R.filter((r) => isBot(r) && !r.rem).map((r) => [r.id, ...pack(T, r, fl(r))]); if (l.length) NET.send({ t: 'b', l }); }
  /* the finish must arrive, also over a bad connection */
  for (const r of R) if (r.finAt && !r.finOk && !r.rem && T - (r.finTry || 0) > 900) { r.finTry = T; NET.send({ t: 'fin', id: r.id, at: r.finAt }); }
}
function netCross(r) { r.finAt = Math.round(G.now - clamp((r.prog - LAPS * LEN) / Math.max(r.v, 8), 0, 0.1) * 1000); r.time = (r.finAt - G.goAt) / 1000; r.finTry = 0; r.finOk = false; }
/* a slow or hidden page catches up in small steps, so every kart keeps its speed */
function netRun() { const w = performance.now(), gap = Math.min(3, (w - last) / 1000), n = Math.max(1, Math.ceil(gap / 0.05)), T = NET.time(); last = w; for (let i = 1; i <= n && G.net; i++) { G.now = T - (n - i) * gap / n * 1000; tick(gap / n); netSend(); } }
/* a page in the background draws nothing: a timer and the messages of the others keep its race going */
const hiddenRun = () => { if (G.net && document.hidden && performance.now() - last > 60) netRun(); }; setInterval(hiddenRun, 500);

/* ---------- items ---------- */
function netBox(r, i) { r.ask = G.now; if (r.isP) r.roul = 1.1; NET.send({ t: 'box', id: r.id, i }); }
const asking = (r) => r.ask && G.now - r.ask < 1500;
function netUse(r) { const k = r.item, t = k === 'rocket' && ahead(r); net.shots = (net.shots + 1) % 1e8; r.item = null; const m = { t: 'use', id: r.id, k, n: net.shots * 10 + (NET.id % 10), at: Math.round(G.now), x: +r.x.toFixed(2), z: +r.z.toFixed(2), prog: +r.prog.toFixed(2), lat: +r.lat.toFixed(2), to: t ? t.id : 0 }; NET.send(m); used(r, m); }
function used(r, m) {
  const k = m.k; if (k === 'nitro') { if (!r.rem) r.boostT = Math.max(r.boostT, 2.5); if (r.isP) { play('surge', 0.8); banner('NITRO', ITEM.nitro.say); } }
  else if (k === 'shield') { if (!r.rem) r.shield = 12; if (r.isP) { play('pick', 0.9); banner('SHIELD', ITEM.shield.say); } }
  else if (k === 'wave') { waveRing(m.x, m.z); for (const o of R) if (o !== r && !o.rem && Math.hypot(o.x - m.x, o.z - m.z) < 18) netHit(o, r, m.n); if (near(r)) play('boom', 0.6, 1.5); if (r.isP) { flash('#ff2bd6'); G.shake = 0.5; } }
  else { const g = new THREE.Mesh(rocketGeo, rocketMat); scene.add(g); rockets.push({ m: g, owner: r, target: byId(m.to), n: m.n, at: m.at, p0: m.prog + 3, prog: m.prog + 3, last: m.prog + 3, lat: m.lat, life: 5 }); if (near(r)) play('rocket', r.isP ? 0.8 : 0.4); if (m.to === NET.id && !me.done) banner('ROCKET!', 'BEHIND YOU'); }
}
function netHit(r, by, n) { NET.send({ t: 'hit', id: r.id, n, e: hit(r, by) }); }

/* ---------- messages ---------- */
NET.on('room', (room) => { if (!G.net) return; people(room); if (room.phase !== 'race' && G.state === 'menu') lobbyGrid(room); drawRoom(); })
  .on('welcome', (m, again) => {
    const room = m.room, mid = ['count', 'race', 'fin'].includes(G.state); G.net = true; document.body.classList.add('k-net'); $('#kBack').hidden = true; if (document.hidden) NET.send({ t: 'away', v: true });
    if (m.race && m.race.order.includes(m.id)) { if (again && mid && net.no === room.no) { people(room); simNow(room.sim); catchUp(m.race); } else startNet(m.race); return; }
    if (again && mid && room.phase === 'end' && room.no === net.no) return netEnd(room.res); if (again && G.state === 'over') return drawRoom(); toLobby();
  })
  .on('go', (m) => startNet(m))
  .on('s', (m) => { const r = guests.get(m.i), s = unpack(m.a); if (r && s) r.trk.add(s, NET.time()); hiddenRun(); })
  .on('b', (m) => { for (const [id, ...a] of m.l) { const r = SOLO[id - BOT0 + 1], s = unpack(a); if (r && r.rem && r.trk && s) r.trk.add(s, NET.time()); } hiddenRun(); })
  .on('sim', (m) => { if (G.net && G.state !== 'menu' && G.state !== 'over') simNow(m.id, m.l); })
  .on('box', (m) => { const b = boxes[m.i], r = byId(m.id); if (!b || !r) return; if (b.m.visible) burst(b.x, 1.3, b.z, 0xffd23a, 18, 8, 0.5); b.t = BOX_MS / 1000; b.m.visible = false; r.item = m.k; r.ask = 0; r.useT = rand(1, 4.5); })
  .on('nobox', (m) => { const r = byId(m.id); if (r) { r.ask = 0; if (r.isP) r.roul = 0; } })
  .on('use', (m) => { const r = byId(m.id); if (r) { r.item = null; used(r, m); } })
  .on('hit', (m) => { const r = byId(m.id), i = rockets.findIndex((k) => k.n === m.n); if (i >= 0) { scene.remove(rockets[i].m); rockets.splice(i, 1); } if (r && r.rem) { hit(r, byId(m.by), m.e); r.spinAt = G.now; } })
  .on('fin', (m) => { const r = byId(m.id); if (!r) return; r.done = r.finOk = true; r.time = m.time; if (m.till) G.till = m.till; })
  .on('left', (m) => { const r = byId(m.id); if (r) burst(r.x, 1.2, r.z, 0xffffff, 30, 8, 0.6); })
  .on('end', (m) => { if (G.state !== 'menu') netEnd(m.res); })
  .on('status', (s, why) => { if (s === 'back') { $('#kBack').hidden = false; drawRoom(); } else if (s === 'off' && G.net) leaveNet(why); });

/* ---------- screens ---------- */
function screen(id) { for (const s of ['menu', 'pause', 'end', 'online', 'lobby']) $('#' + s).hidden = s !== id; clearInterval(net.list); if (id === 'online') { drawList(); net.list = setInterval(drawList, 3000); } }
const say = (s) => { $('#onMsg').textContent = s; };
const WHY = { full: 'That room is full. Pick another one.', busy: 'All rooms are taken right now. Join one from the list or try again in a minute.', failed: 'Could not reach the race server. Try again.', lost: 'The connection was lost.', idle: 'The room was closed because nothing happened for a while.', replaced: 'You opened this room in another window.', 'old version': 'The game was updated. Reload the page.', 'bad code': 'A room code has four letters or digits.', 'too fast': 'The connection was closed.', 'bad data': 'The connection was closed.' };
function openOnline() { sound(); say(''); screen('online'); wear(); drawMe(); }
function drawMe() { const c = myChair(); for (const b of document.querySelectorAll('[data-chair]')) b.setAttribute('aria-checked', b.dataset.chair === c); $('#nameRow').hidden = !!fixedName(); if (document.activeElement !== $('#inName')) $('#inName').value = store.get('dmr.kart.name') || ''; }
function setChair(c) { if (G.mode === 'link') { G.chair = c; if (!AS) try { localStorage.setItem('dmr.chair', c); } catch (e) { /* private mode */ } } else { G.chairKb = c; store.set('dmr.kart.chair', c); } wear(); drawMe(); labels(); if (NET.in) NET.send({ t: 'opts', chair: c, name: myName() }); }
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
async function drawList() {
  if (document.hidden) return; const l = await NET.rooms(), box = $('#roomList'); if ($('#online').hidden) return; if (!l) return box.replaceChildren(el('p', 'The race server does not answer. Trying again…')); if (!l.rooms.length) return box.replaceChildren(el('p', 'No open rooms right now. Create one and send the link.'));
  box.replaceChildren(...l.rooms.sort((a, b) => (a.phase === 'race') - (b.phase === 'race') || (a.n >= a.max) - (b.n >= b.max)).map((r) => { const b = el('button', undefined, 'k-room'), full = r.n >= r.max; b.type = 'button'; b.disabled = full; b.append(el('b', `${r.host || 'Room'}'s race`), el('span', `${r.n} of ${r.max} · ${r.fill ? 'with rivals' : r.n > 2 ? 'only people' : '1v1'} · ${r.phase === 'race' ? 'racing now' : 'waiting'}`), el('i', full ? 'FULL' : 'JOIN')); b.addEventListener('click', () => enter(() => NET.join(r.code, meNow()))); return b; }));
}
async function enter(f) { if (net.asked) return; net.asked = 1; sound(); say('Connecting…'); try { await f(); } catch (e) { G.net = false; if ($('#online').hidden) screen('online'); drawMe(); say(WHY[e.message] || WHY.failed); } net.asked = 0; }
function toLobby() { G.state = 'menu'; G.menu = false; ui.hud.hidden = true; document.body.classList.remove('playing'); $('#lobLink').textContent = ''; wear(); people(NET.room); lobbyGrid(NET.room); screen('lobby'); drawRoom(); }
const linkOf = (billy) => { const u = new URL(location.pathname, location.origin); u.searchParams.set('room', NET.code); if (Q.get('srv')) u.searchParams.set('srv', Q.get('srv')); if (billy) u.searchParams.set('as', 'billy'); return u.href; };
async function copy(btn, text) { const was = btn.dataset.t || (btn.dataset.t = btn.textContent); let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { const t = el('textarea'); t.value = text; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch (x) { /* the link is shown below */ } t.remove(); } $('#lobLink').textContent = text; btn.textContent = ok ? 'Copied ✓' : 'The link is below'; clearTimeout(btn.tm); btn.tm = setTimeout(() => { btn.textContent = was; }, 1800); }
const MODES = { link: 'Neuralink', kb: 'Keyboard', touch: 'Touch' };
/* the big button: I am ready. It says who is still missing */
function readyText(room, alone, go) {
  const m = NET.self, on = room.players.filter((p) => p.on), miss = on.filter((p) => !p.ready && p.id !== NET.id).map((p) => p.name.toUpperCase()), s = room.startAt ? Math.max(0, Math.ceil((room.startAt - NET.time()) / 1000)) : 0; if (NET.status === 'back') return 'RECONNECTING…'; if (room.phase === 'race') return 'RACE RUNNING…';
  if (m && m.ready) return `READY ✓ WAITING FOR ${on.length < 2 ? 'A SECOND PLAYER' : miss.length === 1 ? miss[0] : miss.length + ' PLAYERS'}${s ? ' · ' + s : ''}`; return on.length < 2 && room.fill ? alone : s ? `${go} · ${s}` : go;
}
function drawRoom() {
  const room = NET.room, m = NET.self; if (!room || !m || !G.net) return; const host = NET.host, n = room.players.length, big = (g, a, b) => { g.textContent = readyText(room, a, b); g.disabled = room.phase === 'race' || !NET.online; g.classList.toggle('is-on', m.ready); };
  if (!$('#lobby').hidden) {
    $('#lobCode').textContent = room.code; $('#lobKick').textContent = room.phase === 'race' ? 'A RACE IS RUNNING · YOU ARE IN THE NEXT ONE' : `ROOM · ${n} OF ${SEATS}`; $('#btnBilly').hidden = !(m.mode === 'link' && m.chair !== 'billy');
    $('#lobList').replaceChildren(...room.players.map((p) => { const li = el('li', undefined, p.ready ? 'is-ready' : ''); li.style.setProperty('--c', colOf(p)); li.append(el('b', p.name + (p.id === NET.id ? ' (you)' : '')), el('span', `${p.chair === 'billy' ? "Billy's chair" : "Zach's chair"} · ${MODES[p.mode]}${p.id === room.host ? ' · host' : ''}${p.wins ? ' · ' + p.wins + (p.wins > 1 ? ' wins' : ' win') : ''}`), el('i', !p.on ? 'RECONNECTING' : p.in && room.phase === 'race' ? 'RACING' : p.ready ? 'READY ✓' : p.away ? 'AWAY' : 'NOT READY')); return li; }));
    $('#lobList').classList.toggle('is-many', n > 4); if (n < 2) $('#lobList').append(el('li', 'Send the link to bring a friend.', 'is-bots'));
    for (const b of document.querySelectorAll('[data-fill]')) { const on = b.dataset.fill === '1'; b.setAttribute('aria-checked', on === room.fill); b.disabled = !host || room.phase === 'race'; } $('#usName').textContent = n > 2 ? 'ONLY US' : '1v1'; $('#usHow').textContent = n > 2 ? `${n} people, no computer karts` : n === 2 ? `${room.players[0].name} against ${room.players[1].name}, nobody else` : 'Two people, no computer karts'; $('#botHow').textContent = `Filled up to ${SEATS} karts, level: ${room.diff}`;
    $('#btnLevel').textContent = `Rivals: ${room.diff}`; $('#btnLevel').hidden = !room.fill; $('#btnPub').textContent = room.pub ? 'Room: in the open list' : 'Room: only with the link'; $('#btnLevel').disabled = !host || room.phase === 'race'; $('#btnPub').disabled = !host; $('#lobHost').textContent = host ? '' : `${(room.players.find((p) => p.id === room.host) || {}).name || 'The host'} picks the kind of race.`;
    for (const b of document.querySelectorAll('[data-chair]')) b.setAttribute('aria-checked', b.dataset.chair === m.chair); big($('#btnReady'), 'START ALONE', 'READY');
  }
  if (!$('#end').hidden) big($('#btnAgain'), 'RACE AGAIN', 'REMATCH');
}
setInterval(() => { if (G.net && NET.room && NET.room.startAt) drawRoom(); }, 500);
const flip = () => { sound(); const m = NET.self; if (m) NET.send({ t: 'ready', v: !m.ready }); };
/* who is where, top right */
function drawWho() {
  const T = ranking().map((r) => { const g = guests.get(r.id); return [r.place, r.col, r.isP ? 'YOU' : r.name, r.done ? fmtT(r.time) : g && !g.on ? 'reconnecting' : '', r.isP, isBot(r)]; }), key = JSON.stringify(T); if (key !== net.who) { net.who = key; $('#kWho').replaceChildren(...T.map(([p, c, n, t, y, b]) => { const li = el('li', undefined, y ? 'is-me' : b ? 'is-bot' : ''); li.style.setProperty('--c', c); li.append(el('b', p), el('span', n), el('i', t)); return li; })); }
  const wait = $('#kWait'), left = G.till ? Math.max(0, Math.ceil((G.till - G.now) / 1000)) : 0, miss = R.filter((r) => !isBot(r) && !r.done).map((r) => r.name), show = left > 0 && miss.length > 0 && (!me.done || G.finT > 2.2), text = me.done ? `Waiting for ${miss.length === 1 ? miss[0] : miss.length + ' racers'} · ${left} s` : `The race ends in ${left} s`; wait.hidden = !show; if (show && wait.textContent !== text) wait.textContent = text;
}
function endMode(on) { $('#btnMenu').textContent = on ? 'Leave the room' : 'Change mode'; $('#btnRoom').hidden = !on; $('#eDuel').hidden = true; $('#btnAgain').disabled = false; $('#btnAgain').classList.remove('is-on'); if (!on) { $('#btnAgain').textContent = 'RACE AGAIN';  } }
/* the order comes from the server: the same on every screen. Two people = a duel with the gap and the running score */
function netEnd(res) {
  G.state = 'over'; G.menu = false; for (const r of R) { r.rem = false; r.done = true; r.base = r.base || 0.8; r.off = clamp(r.lat, -4.6, 4.6); } const mine = res.findIndex((r) => r.id === NET.id), M = res[mine], place = mine + 1; G.place = place || res.length; G.of = res.length; if (M && M.time) me.time = M.time; endMode(true);
  $('#ePlace').textContent = ord(G.place); $('#eTime').textContent = M && M.time ? fmtT(M.time) : '—'; $('#eCoins').textContent = G.coins; $('#endTitle').textContent = !M || !M.time ? 'TIME IS UP' : place === 1 ? 'YOU WIN' : place <= 3 && res.length > 3 ? 'PODIUM' : 'FINISHED'; $('#endKicker').textContent = `ROOM ${NET.code}${G.mode === 'link' ? ' · NEURALINK MODE' : ''}`;
  $('#eList').replaceChildren(...res.map((r, i) => { const li = el('li', undefined, (r.id === NET.id ? 'is-me' : '') + (r.id < BOT0 ? ' is-man' : '')); li.append(el('b', i + 1), el('span', r.id >= BOT0 ? botName(r.id) : r.name), el('span', r.time ? fmtT(r.time) : r.est ? '~' + fmtT(r.est) : 'not finished')); return li; })); $('#eList').style.setProperty('--rows', Math.max(1, Math.ceil(res.length / 2))); $('#endMsg').textContent = 'Same room, one click: rematch.';
  const two = res.filter((r) => r.id < BOT0); if (two.length === 2) { const [a, b] = two, gap = a.time && b.time ? `${(b.time - a.time).toFixed(2)} s ahead of ${b.name}` : a.time ? `${b.name} did not finish` : 'nobody finished', d = $('#eDuel'), L = [...two].sort((x, y) => x.id - y.id); d.hidden = false; d.replaceChildren(el('small', a.time ? `${a.name} beats ${b.name}` : 'No winner'), el('b', `${L[0].name}  ${L[0].wins} : ${L[1].wins}  ${L[1].name}`), el('span', gap)); if (res.length === 2 && a.time) $('#endTitle').textContent = a.id === NET.id ? 'YOU WIN' : `${a.name.toUpperCase()} WINS`; }
  ui.hud.hidden = true; document.body.classList.remove('playing'); screen('end'); drawRoom(); play(place === 1 || (place && place <= 3 && res.length > 3) ? 'surge' : 'lose', 0.6);
}
function leaveNet(why) {
  G.net = false; NET.leave(); G.menu = false; document.body.classList.remove('k-net'); for (const r of guests.values()) { scene.remove(r.g); untag(r); } guests.clear(); R.length = 0; R.push(...SOLO); for (const r of SOLO) { r.rem = false; r.g.visible = true; } me.id = 0;
  $('#kWho').hidden = $('#kWait').hidden = $('#kBack').hidden = true; endMode(false); pauseMode(false); screen('menu'); toMenu(); if (why !== undefined) { screen('online'); drawMe(); say(WHY[why] || ''); } wear(); labels();
}
function netMenu(on) { if (!['count', 'race', 'fin'].includes(G.state)) return; G.menu = on; ui.pause.hidden = !on; }
/* online the pause window is only a menu */
function pauseMode(on) { $('#pauseTitle').textContent = on ? 'MENU' : 'PAUSED'; $('#pauseNote').hidden = !on; $('#btnRestart').hidden = on; $('#btnResume').textContent = on ? 'BACK TO THE RACE' : 'RESUME'; $('#btnMenuP').textContent = on ? 'Leave the room' : 'Change mode'; }

$('#btnOnline').addEventListener('click', openOnline); $('#btnOnBack').addEventListener('click', () => { screen('menu'); wear(); labels(); });
$('#btnCreate').addEventListener('click', () => enter(() => NET.join(newCode(), meNow()))); $('#btnQuick').addEventListener('click', () => enter(() => NET.quick(meNow()))); { const typed = () => enter(() => NET.join($('#inCode').value, meNow())); $('#btnCode').addEventListener('click', typed); $('#inCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') typed(); }); }
$('#inName').addEventListener('change', () => { store.set('dmr.kart.name', $('#inName').value.replace(/[^A-Za-z0-9_ .\-]/g, '').trim().slice(0, 16) || 'Roller' + Math.floor(100 + Math.random() * 900)); drawMe(); });
for (const b of document.querySelectorAll('[data-chair]')) b.addEventListener('click', () => setChair(b.dataset.chair)); for (const b of document.querySelectorAll('[data-fill]')) b.addEventListener('click', () => NET.send({ t: 'opts', fill: b.dataset.fill === '1' }));
$('#btnReady').addEventListener('click', flip); $('#btnLeave').addEventListener('click', () => leaveNet('')); $('#btnRoom').addEventListener('click', toLobby); $('#btnLink').addEventListener('click', (e) => copy(e.currentTarget, linkOf(false))); $('#btnBilly').addEventListener('click', (e) => copy(e.currentTarget, linkOf(true)));
$('#btnLevel').addEventListener('click', () => NET.send({ t: 'opts', diff: cycle(DIFF, NET.room.diff) })); $('#btnPub').addEventListener('click', () => NET.send({ t: 'opts', pub: !NET.room.pub })); $('#btnChair').addEventListener('click', () => setChair(G.chair === 'billy' ? 'zach' : 'billy'));
addEventListener('visibilitychange', () => { if (G.net) NET.send({ t: 'away', v: document.hidden }); });

/* ---------- the hero: Zach or Billy ---------- */
const heroes = {}, getHero = (who) => heroes[who] || (heroes[who] = loadHero(who).then((h) => { h.rotation.order = 'YXZ'; h.scale.setScalar(0.92); for (const m of h.userData.muzzles) { let g = m; while (g.parent && !g.parent.isBone) g = g.parent; g.visible = false; } h.userData.setMode('relax'); return h; }, (e) => { delete heroes[who]; throw e; }));
function armsOf(h) { const bn = (n) => h.getObjectByName(n), a = { l: [bn('upperarm_l'), bn('lowerarm_l'), bn('hand_l')], r: [bn('upperarm_r'), bn('lowerarm_r'), bn('hand_r')] }; a.all = a.l.concat(a.r); return a.all.some((b) => !b) ? null : a; }
/* hands on the armrests, for the frozen copies */
function poseRest(h) { const was = [hero, arms], mode = h.userData.mode; hero = h; arms = armsOf(h); h.userData.setMode('relax'); if (was[0] === h) armsBack(); h.userData.tick(0); armsKeep(); restArms(); h.updateMatrixWorld(true); h.userData.setMode(mode); [hero, arms] = was; }
/* put me into the chosen chair */
let wearing = '';
function wear() {
  const who = myChair(); if (!G.net) { me.name = who === 'billy' ? 'BILLY' : 'DEADMANROLLN'; me.col = who === 'billy' ? RED : CYAN; } if (who === wearing) return Promise.resolve(); wearing = who;
  return getHero(who).then((h) => { if (wearing !== who || hero === h) return; if (hero) me.b.remove(hero); hero = h; me.b.add(h); arms = armsOf(h); if (arms) armsKeep(); }).catch((e) => { wearing = ''; if (!hero) throw e; console.error(e); });
}
labels(); grid(); requestAnimationFrame(frame);
Promise.all([wear(), sceneryReady]).then(() => {
  G.state = 'menu'; $('#btnPlay').disabled = $('#btnOnline').disabled = false; $('#loadNote').textContent = 'Ready. Three laps, eight racers.';
  if (Q.get('room')) { openOnline(); enter(() => NET.join(Q.get('room'), meNow())); } else if (Q.get('online') === '1') openOnline(); })
  .catch((e) => { console.error(e); $('#loadNote').textContent = 'Could not load the game. Reload the page to try again.'; });

window.__kart = { NET, guests, kits, netRun, G, R, me, keys, tick, start, finish, useItem, rescue, LEN, N, CURV, PX, PZ, camera, scene, renderer, get hero() { return hero; } };
