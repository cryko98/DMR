/* Rolln Rush — the $DMR endless roll. Three lanes, three inputs: left, jump, right.
   Neuralink mode: the cursor's sideways position picks the lane and any of the three clicks jumps. Nothing is held.
   Standard mode: keys, or left click, wheel click and right click. */
import * as THREE from 'three';
import { EffectComposer } from '../game/vendor/post/EffectComposer.js';
import { RenderPass } from '../game/vendor/post/RenderPass.js';
import { UnrealBloomPass } from '../game/vendor/post/UnrealBloomPass.js';
import { OutputPass } from '../game/vendor/post/OutputPass.js';
import { loadHero } from '../game/hero.js';

const $ = (s) => document.querySelector(s);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const isTouch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;

/* ---------- tuning ---------- */
const LW = 2.7, JUMP_V = 13.4, GRAV = 32, BAR_H = 0.95, FLY_Y = 5.2;
const PACE = { link: { v0: 13.5, vmax: 28, ramp: 2600, gap0: 1.65, gap1: 1.08 }, kb: { v0: 17, vmax: 40, ramp: 1900, gap0: 1.3, gap1: 0.8 } };
const POW = { magnet: { c: 0xff2bd6, t: 8, name: 'MAGNET', say: 'COINS COME TO YOU' }, shield: { c: 0x1ef2ff, t: 0, name: 'SHIELD', say: 'ONE FREE HIT' }, x2: { c: 0xffd23a, t: 10, name: 'DOUBLE', say: 'SCORE X2' }, boost: { c: 0xff7a1a, t: 5, name: 'ROCKETS', say: 'FLY OVER EVERYTHING' } };

/* ---------- renderer and scene ---------- */
const canvas = $('#game'), renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isTouch ? 1.5 : 1.75)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
scene.fog = new THREE.Fog(0x1a0a33, 55, 205);
const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.2, ...o });
const glow = (color, k = 1.6) => new THREE.MeshStandardMaterial({ color: 0x08060f, emissive: color, emissiveIntensity: k, roughness: 0.4 });
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
let composer = null;
if (!isTouch) { composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.38, 0.5, 0.92)); composer.addPass(new OutputPass()); }
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); if (composer) composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* sky: a dusk gradient, a striped sun on the horizon and a few stars */
scene.background = tex(16, 512, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#04020d'); g.addColorStop(0.42, '#150a3a'); g.addColorStop(0.62, '#3b1466'); g.addColorStop(0.74, '#a3257f'); g.addColorStop(0.82, '#ff5fa0'); g.addColorStop(0.9, '#ffb35c'); g.addColorStop(1, '#1a0a33'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
const sun = new THREE.Mesh(new THREE.CircleGeometry(70, 64), new THREE.MeshBasicMaterial({ fog: false, transparent: true, map: tex(512, 512, (c) => { const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#fff2a8'); g.addColorStop(0.45, '#ffb347'); g.addColorStop(1, '#ff2bd6'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) { const y = 250 + i * 30, t = 5 + i * 2.6; c.fillRect(0, y, 512, t); } }) }));
sun.position.set(0, 26, -420); scene.add(sun);
{ const n = 500, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = rand(-520, 520); p[i * 3 + 1] = rand(70, 330); p[i * 3 + 2] = rand(-470, -300); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, fog: false, transparent: true, opacity: 0.85 }))); }
scene.add(new THREE.HemisphereLight(0xc9b8ff, 0x1c0b33, 1.7));
const key = new THREE.DirectionalLight(0xffd6f2, 2.1); key.position.set(-6, 14, 9); scene.add(key);
const rim = new THREE.PointLight(0x9fdcff, 9, 9, 2); rim.position.set(0, 2.6, -2.5); scene.add(rim);

/* road, ground grid and curbs. One texture tile is TILE metres long, so scrolling the offset moves the world */
const TILE = 10, SPAN = 300, roadTex = tex(512, 512, (c, w, h) => {
  c.fillStyle = '#0c0919'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${150 + Math.random() * 80},${130 + Math.random() * 70},255,${Math.random() * 0.05})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  const line = (x, col, lw, dash) => { c.strokeStyle = col; c.lineWidth = lw; c.shadowColor = col; c.shadowBlur = 16; c.setLineDash(dash); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); };
  line(w / 3, '#1ef2ff', 5, [150, 106]); line(2 * w / 3, '#1ef2ff', 5, [150, 106]); line(12, '#ff2bd6', 9, []); line(w - 12, '#ff2bd6', 9, []);
  c.setLineDash([]); c.shadowBlur = 0; c.fillStyle = 'rgba(255,255,255,.05)'; for (const x of [w / 6, w / 2, 5 * w / 6]) { c.beginPath(); c.moveTo(x, 300); c.lineTo(x - 22, 350); c.lineTo(x + 22, 350); c.fill(); }
}, [1, SPAN / TILE]);
const road = new THREE.Mesh(new THREE.PlaneGeometry(LW * 3 + 0.9, SPAN), new THREE.MeshStandardMaterial({ map: roadTex, emissiveMap: roadTex, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.82, metalness: 0.05 }));
road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -SPAN / 2 + 24); scene.add(road);
const gridTex = tex(256, 256, (c, w, h) => { c.fillStyle = '#07040f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#b02bff'; c.lineWidth = 3; c.shadowColor = '#ff2bd6'; c.shadowBlur = 10; c.strokeRect(0, 0, w, h); }, [60, SPAN / TILE]);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, SPAN), new THREE.MeshBasicMaterial({ map: gridTex })); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.06, -SPAN / 2 + 24); scene.add(ground);
for (const s of [-1, 1]) { scene.add(box(0.22, 0.3, SPAN, glow(0x1ef2ff, 1.15), s * (LW * 1.5 + 0.6), 0.17, -SPAN / 2 + 24)); scene.add(box(4.6, 0.16, SPAN, std(0x130d28, { roughness: 0.9 }), s * (LW * 1.5 + 3.1), 0.08, -SPAN / 2 + 24)); }

/* scenery that scrolls past and wraps around: towers, lamps, holo boards, gates */
const scenery = [], CITY = 288;
const winTex = (a, b) => tex(128, 256, (c, w, h) => { c.fillStyle = '#0a0717'; c.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) { const r = Math.random(); if (r < 0.42) { c.fillStyle = r < 0.3 ? a : b; c.globalAlpha = 0.45 + Math.random() * 0.55; c.fillRect(x, y, 9, 10); } } c.globalAlpha = 1; });
const WINS = [winTex('#1ef2ff', '#ffd23a'), winTex('#ff2bd6', '#1ef2ff'), winTex('#ffd23a', '#ff7a1a'), winTex('#b98cff', '#ff2bd6')];
function tower(w, h, d, i) {
  const t = WINS[i % WINS.length].clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 12))); t.needsUpdate = true;
  const g = new THREE.Group(), body = box(w, h, d, new THREE.MeshStandardMaterial({ color: 0x0b0818, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.7 }), 0, h / 2, 0);
  const col = [0x1ef2ff, 0xff2bd6, 0xffd23a, 0x7a3cff][i % 4]; g.add(body, box(w + 0.3, 0.3, d + 0.3, glow(col, 2), 0, h + 0.15, 0)); if (i % 3 === 0) g.add(box(0.2, h * 0.28, 0.2, glow(0xff2b4f, 2.4), 0, h + h * 0.14, 0));
  return g;
}
for (let i = 0; i < 36; i++) { const side = i % 2 ? 1 : -1, w = rand(8, 13), h = rand(12, 46), d = rand(10, 14), g = tower(w, h, d, i); g.position.set(side * (LW * 1.5 + 6.4 + w / 2 + rand(0, 5)), 0, 24 - Math.floor(i / 2) * 16 - rand(0, 3)); scene.add(g); scenery.push(g); }
for (let i = 0; i < 12; i++) { const side = i % 2 ? 1 : -1, w = rand(14, 22), h = rand(50, 95), g = tower(w, h, 16, i + 1); g.position.set(side * (44 + rand(0, 26)), 0, 24 - i * 24); scene.add(g); scenery.push(g); }
for (let i = 0; i < 18; i++) { const side = i % 2 ? 1 : -1, g = new THREE.Group(); g.add(box(0.16, 5.2, 0.16, std(0x1a1430), 0, 2.6, 0), box(1.5, 0.12, 0.16, std(0x1a1430), -side * 0.7, 5.2, 0), box(0.7, 0.14, 0.3, glow(i % 4 < 2 ? 0x1ef2ff : 0xff2bd6, 3), -side * 1.25, 5.08, 0)); g.position.set(side * (LW * 1.5 + 1.5), 0, 24 - Math.floor(i / 2) * 32); scene.add(g); scenery.push(g); }
const SIGNS = ['$DMR', 'NO HANDS', 'ROLL ON', 'MOVED BY THOUGHT', 'NEVER STOP', 'ROLLN RUSH'];
SIGNS.forEach((txt, i) => {
  const side = i % 2 ? 1 : -1, col = ['#1ef2ff', '#ff2bd6', '#ffd23a'][i % 3], g = new THREE.Group();
  const t = tex(512, 192, (c, w, h) => { c.fillStyle = 'rgba(8,5,20,.92)'; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 10; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 24; c.textAlign = 'center'; c.textBaseline = 'middle'; let fs = 110; c.font = `900 ${fs}px "Unbounded", "Arial Black", sans-serif`; while (c.measureText(txt).width > w - 60) c.font = `900 ${fs -= 6}px "Unbounded", "Arial Black", sans-serif`; c.fillText(txt, w / 2, h / 2 + 4); });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), new THREE.MeshBasicMaterial({ map: t, transparent: true })); panel.position.y = 8.4; panel.rotation.y = -side * 0.5;
  g.add(panel, box(0.3, 7, 0.3, std(0x1a1430), 0, 3.5, -0.3)); g.position.set(side * (LW * 1.5 + 5.6), 0, -20 - i * 48); scene.add(g); scenery.push(g);
});
for (let i = 0; i < 2; i++) { const g = new THREE.Group(), col = i ? 0xff2bd6 : 0x1ef2ff, x = LW * 1.5 + 1.1; g.add(box(0.6, 9, 0.6, std(0x151027), -x, 4.5, 0), box(0.6, 9, 0.6, std(0x151027), x, 4.5, 0), box(x * 2 + 0.6, 0.7, 0.7, glow(col, 2.4), 0, 9, 0), box(0.2, 9, 0.2, glow(col, 2), -x + 0.42, 4.5, 0.2), box(0.2, 9, 0.2, glow(col, 2), x - 0.42, 4.5, 0.2)); g.position.set(0, 0, -60 - i * (CITY / 2)); scene.add(g); scenery.push(g); }
const streaks = []; { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }); for (let i = 0; i < 26; i++) { const s = box(0.05, 0.05, rand(5, 11), m); s.userData.k = rand(1.5, 2.6); streaks.push(s); scene.add(s); } }
const placeStreak = (s, far) => s.position.set((Math.random() < 0.5 ? -1 : 1) * rand(5.5, 15), rand(0.6, 9), far ? rand(-160, 10) : rand(-170, -120));
streaks.forEach((s) => placeStreak(s, true));

/* ---------- particles ---------- */
const PN = 320, pPos = new Float32Array(PN * 3).fill(-999), pCol = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN), pGeo = new THREE.BufferGeometry(); let pNext = 0;
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const parts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: tex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }) })); parts.frustumCulled = false; scene.add(parts);
const tc = new THREE.Color();
function burst(x, y, z, color, n, speed, life = 0.6) { tc.set(color); for (let i = 0; i < n; i++) { const k = pNext = (pNext + 1) % PN, a = Math.random() * 6.283, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b), sp = speed * rand(0.35, 1); pPos[k * 3] = x; pPos[k * 3 + 1] = y; pPos[k * 3 + 2] = z; pVel[k * 3] = Math.cos(a) * r * sp; pVel[k * 3 + 1] = Math.abs(b) * sp + 1; pVel[k * 3 + 2] = Math.sin(a) * r * sp; pCol[k * 3] = tc.r; pCol[k * 3 + 1] = tc.g; pCol[k * 3 + 2] = tc.b; pLife[k] = life * rand(0.6, 1); } }
function tickParts(dt, dz) { for (let k = 0; k < PN; k++) { if (pLife[k] <= 0) continue; pLife[k] -= dt; if (pLife[k] <= 0) { pPos[k * 3 + 1] = -999; continue; } pVel[k * 3 + 1] -= 14 * dt; pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt + dz; } pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; }

/* ---------- things on the road: obstacles, coins, power-ups (pooled per kind) ---------- */
const label = (txt, col, w = 256, h = 128, sub = '') => tex(w, h, (c) => { c.fillStyle = 'rgba(6,3,14,.9)'; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 18; c.textAlign = 'center'; c.textBaseline = 'middle'; let fs = h * 0.46; c.font = `900 ${fs}px "Unbounded", "Arial Black", sans-serif`; while (c.measureText(txt).width > w - 36) c.font = `900 ${fs -= 3}px "Unbounded", "Arial Black", sans-serif`; c.fillText(txt, w / 2, sub ? h * 0.42 : h / 2 + 3); if (sub) { c.font = `700 ${h * 0.14}px "JetBrains Mono", monospace`; c.fillText(sub, w / 2, h * 0.78); } });
const face = (t, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: 0xb8b8b8 }));
const M = { wallBody: std(0x4a0a1a, { emissive: 0xff2b4f, emissiveIntensity: 0.16, roughness: 0.5 }), wallEdge: glow(0xff2b4f, 1.7), wallTex: null, barBeam: null, post: std(0x1b1533, { metalness: 0.7, roughness: 0.35 }), truck: std(0x1d1640, { roughness: 0.5, metalness: 0.4 }), truckTrim: glow(0x7a3cff, 2.2), tail: glow(0xff2b4f, 3), dark: std(0x0a0814, { roughness: 0.8 }) };
const MAKE = {
  wall() { /* a red candle: change lane */
    M.wallTex = M.wallTex || tex(256, 384, (c, w, h) => { c.fillStyle = '#2a0410'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ff2b4f'; c.lineWidth = 10; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#ff5b78'; c.shadowColor = '#ff2b4f'; c.shadowBlur = 22; c.textAlign = 'center'; c.font = '900 62px "Unbounded", "Arial Black", sans-serif'; c.fillText('SELL', w / 2, 110); c.fillText('WALL', w / 2, 180); c.beginPath(); c.moveTo(w / 2 - 54, 236); c.lineTo(w / 2 + 54, 236); c.lineTo(w / 2, 320); c.fill(); });
    const g = new THREE.Group(), f = face(M.wallTex, 2.0, 2.9); f.position.set(0, 1.55, 0.86);
    g.add(box(2.15, 3.0, 1.7, M.wallBody, 0, 1.5, 0), f, box(2.25, 0.12, 1.8, M.wallEdge, 0, 3.06, 0), box(2.25, 0.1, 1.8, M.wallEdge, 0, 0.05, 0), box(0.14, 1.1, 0.14, M.wallEdge, 0, 3.6, 0)); return g;
  },
  bar() { /* a low striped barrier: jump it */
    M.barBeam = M.barBeam || new THREE.MeshStandardMaterial({ color: 0x0a0612, emissiveMap: tex(256, 32, (c, w, h) => { c.fillStyle = '#ff2bd6'; c.fillRect(0, 0, w, h); c.fillStyle = '#12061c'; for (let x = -32; x < w; x += 48) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 24, h); c.lineTo(x + 48, 0); c.lineTo(x + 24, 0); c.fill(); } }), emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.4 });
    const g = new THREE.Group(), f = face(label('FUD', '#ffd23a', 128, 64), 0.8, 0.4); f.position.set(0, 0.42, 0.14);
    g.add(box(2.4, 0.3, 0.24, M.barBeam, 0, BAR_H - 0.15, 0), box(2.3, 0.1, 0.12, glow(0xff2bd6, 1.8), 0, 0.42, 0), f, box(0.2, BAR_H + 0.1, 0.3, M.post, -1.15, (BAR_H + 0.1) / 2, 0), box(0.2, BAR_H + 0.1, 0.3, M.post, 1.15, (BAR_H + 0.1) / 2, 0), box(0.26, 0.12, 0.36, glow(0xffd23a, 2.6), -1.15, BAR_H + 0.16, 0), box(0.26, 0.12, 0.36, glow(0xffd23a, 2.6), 1.15, BAR_H + 0.16, 0)); return g;
  },
  truck() { /* a long hauler: the lane is closed for its whole length */
    const g = new THREE.Group(), L = 14, f = face(label('RUG PULL', '#b98cff', 256, 256, 'LOGISTICS · DO NOT FOLLOW'), 2.0, 2.0); f.position.set(0, 1.85, L / 2 + 0.02);
    g.add(box(2.2, 2.6, L, M.truck, 0, 1.75, 0), f, box(2.26, 0.12, L, M.truckTrim, 0, 3.08, 0), box(2.26, 0.1, L, M.truckTrim, 0, 0.5, 0), box(0.5, 0.2, 0.06, M.tail, -0.78, 0.72, L / 2 + 0.03), box(0.5, 0.2, 0.06, M.tail, 0.78, 0.72, L / 2 + 0.03));
    for (const z of [-L / 2 + 1.6, -L / 2 + 3.2, L / 2 - 1.6, L / 2 - 3.2]) for (const x of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 16), M.dark); w.rotation.z = Math.PI / 2; w.position.set(x * 1.0, 0.46, z); g.add(w); }
    return g;
  },
  coin() {
    M.coin = M.coin || [std(0xd9a300, { metalness: 0.9, roughness: 0.25, emissive: 0x8a5a00, emissiveIntensity: 0.5 }), new THREE.MeshStandardMaterial({ map: tex(128, 128, (c) => { const g = c.createRadialGradient(50, 44, 6, 64, 64, 64); g.addColorStop(0, '#fff6c2'); g.addColorStop(0.55, '#ffd23a'); g.addColorStop(1, '#c98a00'); c.fillStyle = g; c.beginPath(); c.arc(64, 64, 63, 0, 7); c.fill(); c.strokeStyle = '#a06c00'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.stroke(); c.fillStyle = '#7a4d00'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 34px "Unbounded", "Arial Black", sans-serif'; c.fillText('DMR', 64, 67); }), metalness: 0.6, roughness: 0.3, emissive: 0xffc21a, emissiveIntensity: 0.22 })];
    M.coinGeo = M.coinGeo || new THREE.CylinderGeometry(0.46, 0.46, 0.1, 24).rotateX(Math.PI / 2);
    return new THREE.Mesh(M.coinGeo, [M.coin[0], M.coin[1], M.coin[1]]);
  },
  pow() { const g = new THREE.Group(), core = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), glow(0xffffff, 2.4)), ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.06, 8, 32), glow(0xffffff, 2.4)), icon = face(null, 0.9, 0.9); icon.position.y = 1.35; g.add(core, ring, icon); g.userData = { core, ring, icon }; return g; },
};
const ICON = {}; const iconTex = (k) => ICON[k] || (ICON[k] = tex(128, 128, (c) => { const col = '#' + POW[k].c.toString(16).padStart(6, '0'); c.fillStyle = 'rgba(6,3,14,.85)'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 8; c.stroke(); c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 52px "Unbounded", "Arial Black", sans-serif'; c.fillText({ magnet: 'M', shield: 'S', x2: 'x2', boost: '▲' }[k], 64, 68); }));
const HALF = { wall: 0.85, bar: 0.25, truck: 7, coin: 0.5, pow: 0.7 }, pools = {}, things = [];
function spawn(kind, lane, s, extra) {
  const pool = pools[kind] || (pools[kind] = []), mesh = pool.pop() || MAKE[kind](); mesh.visible = true; mesh.position.set(lane * LW, 0, -999); mesh.rotation.set(0, 0, 0); mesh.scale.setScalar(1); scene.add(mesh);
  const t = { kind, lane, s, mesh, half: HALF[kind], y: 0, got: false, ...extra }; if (kind === 'pow') { const U = mesh.userData, col = POW[t.pow].c; U.core.material.emissive.set(col); U.ring.material.emissive.set(col); U.icon.material.map = iconTex(t.pow); U.icon.material.needsUpdate = true; t.y = 1.25; } things.push(t); return t;
}
function recycle(t) { t.mesh.visible = false; scene.remove(t.mesh); pools[t.kind].push(t.mesh); }
function clearThings() { for (const t of things) recycle(t); things.length = 0; }

/* ---------- the row generator ---------- */
const ROWS = [
  { tier: 0, w: 4, f: () => { const a = pick([-1, 0, 1]); return [[a, 'wall']]; } },
  { tier: 0, w: 3, f: () => { const a = pick([-1, 0, 1]); return [[a, 'bar']]; } },
  { tier: 0, w: 3, f: () => { const a = pick([-1, 0, 1]); return [-1, 0, 1].filter((l) => l !== a).map((l) => [l, 'wall']); } },
  { tier: 1, w: 3, f: () => [[-1, 'bar'], [0, 'bar'], [1, 'bar']] },
  { tier: 1, w: 3, f: () => { const a = pick([-1, 0, 1]); return [-1, 0, 1].map((l) => [l, l === a ? 'bar' : 'wall']); } },
  { tier: 1, w: 3, f: () => { const a = pick([-1, 0, 1]); return [[a, 'truck']]; } },
  { tier: 2, w: 3, f: () => { const a = pick([-1, 0, 1]); return [-1, 0, 1].filter((l) => l !== a).map((l) => [l, 'truck']); } },
  { tier: 2, w: 3, f: () => { const a = pick([-1, 0, 1]), b = pick([-1, 0, 1].filter((l) => l !== a)); return [[a, 'truck'], [b, 'bar']]; } },
  { tier: 2, w: 2, f: () => { const a = pick([-1, 0, 1]); return [-1, 0, 1].map((l) => [l, l === a ? 'wall' : 'bar']); } },
  { tier: 3, w: 3, f: () => { const a = pick([-1, 0, 1]), o = [-1, 0, 1].filter((l) => l !== a); return [[a, 'truck'], [o[0], 'wall'], [o[1], 'bar']]; } },
];
const tierAt = (s) => (s < 220 ? 0 : s < 700 ? 1 : s < 1500 ? 2 : 3);
let nextRow = 0, nextPow = 0, lastSafe = 0;
function pace() { return PACE[G.mode === 'link' ? 'link' : 'kb']; }
const speedAt = (s) => { const p = pace(); return p.v0 + (p.vmax - p.v0) * (1 - Math.exp(-s / p.ramp)); };
function genRow() {
  const s = nextRow, tier = tierAt(s), opts = ROWS.filter((r) => r.tier <= tier); let tot = 0; for (const r of opts) tot += r.w * (r.tier === tier ? 1.5 : 1); let k = Math.random() * tot, row = opts[0]; for (const r of opts) { k -= r.w * (r.tier === tier ? 1.5 : 1); if (k <= 0) { row = r; break; } }
  const cells = row.f(), v = speedAt(s), p = pace(), hasTruck = cells.some((c) => c[1] === 'truck');
  for (const [lane, kind] of cells) spawn(kind, lane, kind === 'truck' ? s + 7 : s);
  /* coins: a line down an open lane, or an arc over a barrier */
  const kindOf = (l) => (cells.find((c) => c[0] === l) || [0, 'free'])[1], open = [-1, 0, 1].filter((l) => kindOf(l) === 'free'), bars = [-1, 0, 1].filter((l) => kindOf(l) === 'bar');
  const safe = open.length ? pick(open) : pick(bars); lastSafe = safe;
  if (Math.random() < 0.78) {
    const lane = bars.length && (!open.length || Math.random() < 0.45) ? pick(bars) : safe;
    if (kindOf(lane) === 'bar') { const D = v * (2 * JUMP_V / GRAV), n = 7; for (let i = 0; i < n; i++) { const u = i / (n - 1); spawn('coin', lane, s - D / 2 + D * u, { y: 1.0 + 4 * 0.84 * JUMP_V * JUMP_V / (2 * GRAV) * u * (1 - u) }); } }
    else { const n = hasTruck ? 9 : 6, step = 2.3, from = hasTruck ? s + 1 : s - (n - 1) * step / 2; for (let i = 0; i < n; i++) spawn('coin', lane, from + i * step, { y: 1.0 }); }
  }
  const gap = v * Math.max(2 * JUMP_V / GRAV + 0.02, lerp(p.gap0, p.gap1, clamp(s / 2400, 0, 1)) * rand(0.92, 1.22)) /* never closer than one whole jump */ + (hasTruck ? 14 : 0);
  if (s >= nextPow) { nextPow = s + rand(380, 560); spawn('pow', safe, s + (hasTruck ? 7 : 0) + gap * 0.5, { pow: pick(['magnet', 'shield', 'x2', 'boost', 'magnet', 'x2']) }); }
  else if (Math.random() < 0.3) { const lane = pick([-1, 0, 1]), from = s + (hasTruck ? 14 : 0) + gap * 0.3; for (let i = 0; i < 4; i++) spawn('coin', lane, from + i * 2.3, { y: 1.0 }); }
  nextRow = s + gap;
}

/* ---------- player ---------- */
const player = new THREE.Group(); player.scale.setScalar(1.18); scene.add(player);
const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.05, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; scene.add(shadow);
const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.55, 28, 18), new THREE.MeshBasicMaterial({ color: 0x1ef2ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false })); bubble.position.y = 1.2; bubble.visible = false; player.add(bubble);
let hero = null, arms = null;
/* hands on the armrests: the seated clip rests them on the thighs, so each frame both arms are bent (shoulder, then elbow) until the
   wrist sits on its armrest. The mixer only rewrites a bone when its clip value changes, so the clip's own pose is put back first. */
const ARM = { x: 0.59, y: 1.66, z: 0.24, flat: 0.3, pole: [0.5, -0.35, -1] }, qd = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion();
const vS = new THREE.Vector3(), vE = new THREE.Vector3(), vW = new THREE.Vector3(), vT = new THREE.Vector3(), vN = new THREE.Vector3(), vP = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vO = new THREE.Vector3();
function applyWorld(bone) { bone.getWorldQuaternion(qb); bone.parent.getWorldQuaternion(qp); bone.quaternion.copy(qp.invert().multiply(qd).multiply(qb)); bone.updateMatrixWorld(true); }
function aimBone(bone, from, to, at) { vA.copy(from).sub(at).normalize(); vB.copy(to).sub(at).normalize(); qd.setFromUnitVectors(vA, vB); applyWorld(bone); }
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
const P = { lane: 0, x: 0, y: 0, vy: 0, grounded: true, coyote: 0, buffer: 0, lean: 0, pitch: 0, ghost: 0, shield: false, t: { magnet: 0, x2: 0, boost: 0 }, spin: 0 };
const G = { state: 'load', mode: store.get('dmr.run.mode') === 'kb' || isTouch ? 'kb' : 'link', s: 0, v: 8, score: 0, coins: 0, best: +store.get('dmr.run.best') || 0, time: 0, shake: 0, deadT: 0, chain: 0, chainT: 0, mile: 0, newBest: false };
if (!['link', 'kb'].includes(G.mode)) G.mode = 'link';
const cursorMode = () => G.mode === 'link' && !isTouch;

/* ---------- sound ---------- */
let AC = null, master = null, musGain = null, musSrc = null, soundOn = store.get('dmr.sound') !== false, musicOn = store.get('dmr.music') !== false; const samples = {};
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = AC.createGain(); master.gain.value = soundOn ? 0.9 : 0; master.connect(AC.destination); musGain = AC.createGain(); musGain.gain.value = musicOn ? 0.34 : 0; musGain.connect(AC.destination);
  for (const f of ['coin.wav', 'pick.ogg', 'boom.ogg', 'land.ogg', 'lose.ogg', 'pad.ogg', 'surge.ogg', 'confirm.ogg', 'hit.ogg', 'music.ogg'])
    fetch(new URL('../game/assets/sfx/' + f, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => AC.decodeAudioData(b)).then((buf) => { samples[f.split('.')[0]] = buf; if (f === 'music.ogg') startMusic(); }).catch(() => {});
}
function startMusic() { if (!AC || musSrc || !samples.music) return; musSrc = AC.createBufferSource(); musSrc.buffer = samples.music; musSrc.loop = true; musSrc.connect(musGain); musSrc.start(); }
function play(name, vol = 1, rate = 1) { if (!AC || !samples[name]) return; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = samples[name]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(master); s.start(); }
function tone(type, f0, f1, dur, vol) { if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02); }
function labels() { $('#btnSound').textContent = `Sound: ${soundOn ? 'on' : 'off'}`; $('#btnMusic').textContent = `Music: ${musicOn ? 'on' : 'off'}`; $('#btnMusicMenu').textContent = `♪ Music: ${musicOn ? 'on' : 'off'}`; }
function toggleMusic() { musicOn = !musicOn; store.set('dmr.music', musicOn); if (musGain) musGain.gain.value = musicOn ? 0.34 : 0; labels(); }
function toggleSound() { soundOn = !soundOn; store.set('dmr.sound', soundOn); if (master) master.gain.value = soundOn ? 0.9 : 0; labels(); }

/* ---------- HUD ---------- */
const ui = { hud: $('#rhud'), menu: $('#menu'), pause: $('#pause'), end: $('#end'), score: $('#rScore'), coins: $('#rCoins'), mult: $('#rMult'), best: $('#rBest'), pows: $('#rPows'), banner: $('#rBanner'), flash: $('#rFlash'), keys: $('#rKeys'), aim: $('#rAim'), dot: $('#rAimDot') };
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
function banner(a, b = '') { const el = ui.banner; el.hidden = true; el.firstElementChild.textContent = a; el.lastElementChild.textContent = b; void el.offsetWidth; el.hidden = false; }
function flash(color) { ui.flash.style.setProperty('--fc', color); ui.flash.classList.add('is-on'); requestAnimationFrame(() => requestAnimationFrame(() => ui.flash.classList.remove('is-on'))); }
const powEls = {};
function hudPows() { for (const k of ['magnet', 'x2', 'boost']) { const left = P.t[k]; let el = powEls[k]; if (left > 0) { if (!el) { el = powEls[k] = document.createElement('div'); el.className = 'r-pow'; el.style.setProperty('--c', '#' + POW[k].c.toString(16).padStart(6, '0')); el.innerHTML = `<span>${POW[k].name}</span><u><i></i></u>`; ui.pows.append(el); } el.querySelector('i').style.transform = `scaleX(${clamp(left / POW[k].t, 0, 1)})`; } else if (el) { el.remove(); powEls[k] = null; } }
  let sh = powEls.shield; if (P.shield && !sh) { sh = powEls.shield = document.createElement('div'); sh.className = 'r-pow'; sh.style.setProperty('--c', '#1ef2ff'); sh.innerHTML = '<span>SHIELD</span><u><i></i></u>'; ui.pows.append(sh); } else if (!P.shield && sh) { sh.remove(); powEls.shield = null; } }
let hudScore = -1, hudCoins = -1;
function hud() { const sc = Math.floor(G.score); if (sc !== hudScore) { hudScore = sc; ui.score.textContent = fmt(sc); } if (G.coins !== hudCoins) { hudCoins = G.coins; ui.coins.textContent = G.coins; } const hot = P.t.x2 > 0; ui.mult.textContent = hot ? 'x2' : 'x1'; ui.mult.classList.toggle('is-hot', hot); hudPows(); }
function keyHint(k) { const el = ui.keys.querySelector(`[data-k="${k}"]`); if (!el) return; el.classList.add('is-on'); setTimeout(() => el.classList.remove('is-on'), 130); }
function keyLabels() { ui.keys.hidden = cursorMode(); ui.aim.hidden = !cursorMode(); const t = isTouch ? ['swipe left', 'swipe up', 'swipe right'] : ['A · ← · left click', 'space · wheel click', 'D · → · right click']; ui.keys.querySelectorAll('small').forEach((s, i) => { s.textContent = t[i]; }); }

/* ---------- the three inputs ---------- */
/* Neuralink mode: the bar at the bottom is 48% of the screen wide, a third for each lane, and its dot sits right under the cursor.
   A lane is only left when the cursor is clearly past the line, so a trembling cursor does not flip between two lanes. */
const ZONE = 0.08, HOLD = 0.018; let px = null;
function aim() {
  if (!cursorMode() || px === null) return; const x = px / innerWidth - 0.5, side = P.lane; let to = side;
  if (side === 0) to = x > ZONE + HOLD ? 1 : x < -ZONE - HOLD ? -1 : 0; else if (side * x < ZONE - HOLD) to = side * x < -ZONE - HOLD ? -side : 0;
  ui.dot.style.left = clamp(50 + x / (ZONE * 6) * 100, 0, 100) + '%';
  if (G.state === 'play' && to !== P.lane) { P.lane = to; tone('sine', 520, 880, 0.09, 0.05); }
  [...ui.aim.children].forEach((el, i) => { if (el.tagName === 'SPAN') el.classList.toggle('is-on', i === P.lane + 1); });
}
function act(a) {
  if (G.state !== 'play') return;
  if (a === 'l' || a === 'r') { const to = clamp(P.lane + (a === 'l' ? -1 : 1), -1, 1); if (to !== P.lane) { P.lane = to; tone('sine', 520, 880, 0.09, 0.05); } else { G.shake = Math.max(G.shake, 0.12); tone('square', 140, 90, 0.08, 0.04); } }
  else if (a === 'j') P.buffer = 0.16;
  keyHint(a);
}
const onUi = (e) => !!(e.target && e.target.closest && e.target.closest('button, a, input, summary, .ov'));
let touch = null;
addEventListener('pointerdown', (e) => {
  if (onUi(e)) return;
  if (e.pointerType === 'touch') { touch = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false }; return; }
  if (G.state !== 'play') return; e.preventDefault(); if (cursorMode()) { px = e.clientX; aim(); if (e.button <= 2) act('j'); return; } act(e.button === 0 ? 'l' : e.button === 1 ? 'j' : e.button === 2 ? 'r' : '');
});
addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { px = e.clientX; aim(); } });
addEventListener('pointermove', (e) => { if (!touch || touch.done || e.pointerId !== touch.id) return; const dx = e.clientX - touch.x, dy = e.clientY - touch.y; if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) { touch.done = true; act(dx < 0 ? 'l' : 'r'); } else if (dy < -26) { touch.done = true; act('j'); } });
addEventListener('pointerup', (e) => { if (!touch || e.pointerId !== touch.id) return; if (!touch.done) { const x = e.clientX / innerWidth; act(x < 0.34 ? 'l' : x > 0.66 ? 'r' : 'j'); } touch = null; });
addEventListener('pointercancel', () => { touch = null; });
addEventListener('mousedown', (e) => { if (e.button === 1 && !onUi(e)) e.preventDefault(); }); /* no auto-scroll puck on wheel click */
addEventListener('auxclick', (e) => { if (!onUi(e)) e.preventDefault(); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (e.repeat) return; const c = e.code;
  if (c === 'Escape' || c === 'KeyP') { if (G.state === 'play') pause(); else if (G.state === 'pause') resume(); return; }
  if (c === 'Enter' || c === 'Space') { if (G.state === 'menu' && !$('#btnPlay').disabled) { e.preventDefault(); return start(); } if (G.state === 'over') { e.preventDefault(); return start(); } }
  if (G.state !== 'play') return;
  if (c === 'ArrowLeft' || c === 'KeyA') act('l'); else if (c === 'ArrowRight' || c === 'KeyD') act('r'); else if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); act('j'); }
});

/* ---------- game flow ---------- */
function setMode(m) { G.mode = m; store.set('dmr.run.mode', m); for (const b of document.querySelectorAll('.mode')) b.setAttribute('aria-checked', b.dataset.mode === m); keyLabels(); }
function reset() {
  clearThings(); G.s = 0; G.score = 0; G.coins = 0; G.time = 0; G.shake = 0; G.deadT = 0; G.chain = 0; G.mile = 0; G.newBest = false; nextRow = 70; nextPow = rand(260, 380); lastSafe = 0;
  Object.assign(P, { lane: 0, x: 0, y: 0, vy: 0, grounded: true, coyote: 0, buffer: 0, lean: 0, pitch: 0, ghost: 0, shield: false, spin: 0 }); P.t.magnet = P.t.x2 = P.t.boost = 0; bubble.visible = false;
  player.rotation.set(0, 0, 0); player.position.set(0, 0, 0); if (hero) hero.visible = true;
}
function start() {
  audioInit(); reset(); G.state = 'play'; aim(); G.v = pace().v0; ui.menu.hidden = true; ui.end.hidden = true; ui.pause.hidden = true; ui.hud.hidden = false; ui.best.textContent = fmt(G.best); document.body.classList.add('playing'); hudScore = hudCoins = -1; hud();
  banner('ROLL OUT', cursorMode() ? 'MOVE THE CURSOR · CLICK TO JUMP' : isTouch ? 'SWIPE TO MOVE AND JUMP' : 'A D TO MOVE · SPACE TO JUMP'); play('confirm', 0.7);
}
function pause() { if (G.state !== 'play') return; G.state = 'pause'; ui.pause.hidden = false; if (AC) AC.suspend(); }
function resume() { if (G.state !== 'pause') return; G.state = 'play'; ui.pause.hidden = true; if (AC) AC.resume(); last = performance.now(); aim(); }
function toMenu() { G.state = 'menu'; clearThings(); reset(); ui.end.hidden = true; ui.pause.hidden = true; ui.hud.hidden = true; ui.menu.hidden = false; document.body.classList.remove('playing'); $('#menuBest').textContent = fmt(G.best); if (AC) AC.resume(); }
function crash(t) {
  G.state = 'dead'; G.deadT = 0; G.shake = 1; P.vy = 7; P.spin = (Math.random() < 0.5 ? -1 : 1) * 9; flash('#ff2b4f'); play('boom', 0.9); play('lose', 0.7); burst(P.x, 1.2, 0, 0xff2bd6, 60, 12, 0.9); burst(P.x, 1.2, 0, 0x1ef2ff, 50, 9, 0.8); burst(P.x, 1.0, -0.6, 0xffd23a, 30, 7, 0.7);
  if (t) t.mesh.userData.hitT = 0.3;
}
function finish() {
  G.state = 'over'; const score = Math.floor(G.score); G.newBest = score > G.best; if (G.newBest) { G.best = score; store.set('dmr.run.best', score); }
  $('#eScore').textContent = fmt(score); $('#eDist').textContent = fmt(G.s) + ' m'; $('#eCoins').textContent = G.coins; $('#endTitle').textContent = G.newBest ? 'NEW BEST' : 'WRECKED'; $('#endKicker').textContent = G.mode === 'link' ? 'ROLL OVER · NEURALINK MODE' : 'ROLL OVER';
  $('#endMsg').textContent = G.newBest ? 'Your longest roll yet. Nothing stops the roll.' : `Best so far: ${fmt(G.best)}. ${score > G.best * 0.8 ? 'So close.' : 'Roll again.'}`; ui.end.classList.toggle('is-best', G.newBest); ui.end.hidden = false; ui.hud.hidden = true; document.body.classList.remove('playing'); if (G.newBest) play('surge', 0.6);
}
function share() { const mode = G.mode === 'link' ? ' in Neuralink mode (cursor and a click, no hands)' : ''; const text = `I rolled ${fmt(G.s)} m and scored ${fmt(G.score)} in Rolln Rush${mode}.\n\nBeat that. $DMR`; window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://www.deadmanrolln.fun/run'), '_blank', 'noopener'); }
function givePow(k) {
  const d = POW[k]; banner(d.name, d.say); play('pick', 0.9); flash('#' + d.c.toString(16).padStart(6, '0')); burst(P.x, P.y + 1.3, 0, d.c, 36, 8, 0.6);
  if (k === 'shield') { P.shield = true; bubble.visible = true; return; }
  P.t[k] = d.t;
  if (k === 'boost') { play('surge', 0.8); P.grounded = false; const v = G.v; let lane = P.lane; for (let s = G.s + 14, i = 0; s < G.s + v * (d.t - 0.5); s += 2.5, i++) { if (i % 9 === 8) lane = clamp(lane + pick([-1, 1]), -1, 1); spawn('coin', lane, s, { y: FLY_Y + 1.0 }); } }
}

/* ---------- one step of the world ---------- */
const camPos = new THREE.Vector3(0, 4.4, 9.2), camLook = new THREE.Vector3(0, 1.6, -10);
function tick(dt) {
  const st = G.state, playing = st === 'play'; G.time += dt;
  const slow = st === 'dead' ? Math.max(0.12, 1 - G.deadT * 1.6) : 1, v = playing ? (G.v = speedAt(G.s) * (P.t.boost > 0 ? 1.55 : 1)) : st === 'dead' ? (G.v *= Math.pow(0.02, dt)) : st === 'menu' || st === 'load' ? (G.v = 9) : 0, ds = v * dt;
  if (playing || st === 'dead') G.s += ds;

  /* scroll the world */
  roadTex.offset.y += ds / TILE; gridTex.offset.y += ds / TILE;
  for (const o of scenery) { o.position.z += ds; if (o.position.z > 30) o.position.z -= CITY; }
  for (const s of streaks) { s.position.z += ds * s.userData.k + (v > 20 ? ds : 0); s.visible = v > 15; if (s.position.z > 16) placeStreak(s, false); }

  if (playing) {
    while (nextRow < G.s + 195) genRow();
    /* player: lanes, jump, rockets */
    const fly = P.t.boost > 0; P.x += (P.lane * LW - P.x) * Math.min(1, dt * 15); P.lean = lerp(P.lean, (P.lane * LW - P.x) * -0.16, Math.min(1, dt * 14));
    P.buffer -= dt; P.coyote = P.grounded ? 0.09 : P.coyote - dt;
    if (fly) { P.y = lerp(P.y, FLY_Y, Math.min(1, dt * 4.5)); P.vy = 0; P.grounded = false; if (Math.random() < 0.6) burst(P.x + rand(-0.4, 0.4), P.y + 0.5, 0.9, pick([0xff7a1a, 0xffd23a]), 1, 3, 0.35); }
    else {
      if (P.buffer > 0 && P.coyote > 0) { P.vy = JUMP_V; P.grounded = false; P.buffer = 0; P.coyote = 0; play('pad', 0.5, 1.25); burst(P.x, 0.2, 0.4, 0x1ef2ff, 10, 4, 0.3); }
      if (!P.grounded) { P.vy -= GRAV * dt; P.y += P.vy * dt; if (P.y <= 0) { P.y = 0; P.vy = 0; P.grounded = true; play('land', 0.45); burst(P.x, 0.15, 0, 0xffffff, 8, 3, 0.25); G.shake = Math.max(G.shake, 0.1); } }
    }
    P.pitch = lerp(P.pitch, fly ? -0.12 : clamp(-P.vy * 0.03, -0.3, 0.3), Math.min(1, dt * 10));
    for (const k of ['magnet', 'x2', 'boost']) if (P.t[k] > 0) { P.t[k] -= dt; if (P.t[k] <= 0) { P.t[k] = 0; if (k === 'boost') { P.ghost = 1.6; P.vy = 0; } } }
    P.ghost -= dt; G.chainT -= dt; if (G.chainT <= 0) G.chain = 0;
    const mult = P.t.x2 > 0 ? 2 : 1; G.score += ds * mult;
    const mile = Math.floor(G.s / 500); if (mile > G.mile) { G.mile = mile; banner(`${mile * 500} M`, 'THE CITY SPEEDS UP'); play('confirm', 0.5, 1.2); }

    /* things: move, collect, collide */
    const myLane = Math.round(P.x / LW), safe = fly || P.ghost > 0;
    for (let i = things.length - 1; i >= 0; i--) {
      const t = things[i], z = -(t.s - G.s), m = t.mesh;
      if (z - t.half > 2.4) { recycle(t); things.splice(i, 1); continue; }
      if (t.kind === 'coin') {
        if (t.pull || (P.t.magnet > 0 && z > -11 && z < 3)) { t.pull = true; const k = Math.min(1, dt * 11); t.mx = lerp(t.mx === undefined ? t.lane * LW : t.mx, P.x, k); t.y = lerp(t.y, P.y + 1.1, k); t.s = lerp(t.s, G.s, k * 0.9); }
        const cx = t.mx === undefined ? t.lane * LW : t.mx; m.position.set(cx, t.y, z); m.rotation.y = G.time * 4 + t.s * 0.3;
        if (Math.abs(z) < 1.15 && Math.abs(cx - P.x) < 1.35 && Math.abs(t.y - (P.y + 1.0)) < 1.6) { G.coins++; G.score += 10 * mult; G.chain = Math.min(G.chain + 1, 14); G.chainT = 0.5; play('coin', 0.34, 1 + G.chain * 0.045); burst(cx, t.y, 0, 0xffd23a, 6, 4, 0.3); recycle(t); things.splice(i, 1); }
        continue;
      }
      if (t.kind === 'pow') { m.position.set(t.lane * LW, t.y + Math.sin(G.time * 3 + t.s) * 0.18, z); m.userData.core.rotation.y = G.time * 2.4; m.userData.core.rotation.x = G.time * 1.3; m.userData.ring.rotation.x = Math.PI / 2 + Math.sin(G.time * 2) * 0.5; m.userData.ring.rotation.y = G.time * 1.7;
        if (Math.abs(z) < 1.3 && t.lane === myLane && P.y < 3.4) { givePow(t.pow); recycle(t); things.splice(i, 1); } continue; }
      m.position.set(t.lane * LW, 0, z);
      if (t.dead) { t.dead -= dt; m.scale.setScalar(Math.max(0.01, t.dead / 0.25)); if (t.dead <= 0) { recycle(t); things.splice(i, 1); } continue; }
      if (safe || t.lane !== myLane || z - t.half > 0.6 || z + t.half < -0.6) continue;
      if (t.kind === 'bar' && P.y > BAR_H - 0.12) continue;
      if (P.shield) { P.shield = false; bubble.visible = false; P.ghost = 1.1; t.dead = 0.25; flash('#1ef2ff'); play('hit', 0.9); play('boom', 0.5, 1.4); burst(t.lane * LW, 1.4, z, 0x1ef2ff, 46, 10, 0.7); G.shake = 0.6; banner('SHIELD BROKEN', 'STILL ROLLING'); continue; }
      crash(t); break;
    }
    hud();
  } else {
    for (let i = things.length - 1; i >= 0; i--) { const t = things[i], z = -(t.s - G.s); t.mesh.position.z = z; if (t.kind === 'coin') t.mesh.rotation.y = G.time * 4; if (z - t.half > 2.4) { recycle(t); things.splice(i, 1); } }
    if (st === 'dead') { G.deadT += dt; P.vy -= GRAV * 0.7 * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0 && P.vy < 0) { P.vy *= -0.35; P.spin *= 0.6; } player.rotation.x += P.spin * dt * 0.7; player.rotation.z += P.spin * dt * 0.35; if (G.deadT > 1.25) finish(); }
    else if (st === 'menu' || st === 'load') { P.x = Math.sin(G.time * 0.5) * LW * 0.9; P.lean = Math.cos(G.time * 0.5) * -0.07; P.y = 0; }
  }

  /* pose the hero */
  player.position.set(P.x, P.y, 0); if (st !== 'dead') player.rotation.set(P.pitch, 0, P.lean);
  shadow.position.x = P.x; shadow.scale.setScalar(clamp(1 - P.y * 0.11, 0.35, 1)); shadow.material.opacity = 0.5 * clamp(1 - P.y * 0.12, 0.2, 1); rim.position.x = P.x; rim.position.y = P.y + 2.6;
  bubble.scale.setScalar(1 + Math.sin(G.time * 6) * 0.03);
  if (hero) { const U = hero.userData; hero.visible = !(P.ghost > 0 && playing && Math.floor(G.time * 14) % 2 === 0); U.headYaw = clamp(-P.lean * 2.2, -0.5, 0.5); U.aimPitch = lerp(U.aimPitch, -0.1, Math.min(1, dt * 4)); armsBack(); U.tick(dt * slow); armsKeep(); restArms();
    for (const w of U.wheels) w.rotation.x += (P.grounded ? v : v * 0.3) * dt / 0.46;
    const fl = P.t.boost > 0 ? 2.4 : !P.grounded ? 1.5 : 0.35 + (v / 40) * 0.5; for (const f of U.flames) { f.scale.z += (fl * (0.8 + Math.random() * 0.4) - f.scale.z) * 0.4; f.visible = f.scale.z > 0.06; } }
  tickParts(dt, ds);

  /* camera */
  const portrait = camera.aspect < 0.8, fov = (portrait ? 78 : 60) + clamp((v - 14) / 26, 0, 1) * 12; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 3)); camera.updateProjectionMatrix(); }
  const menu = st === 'menu' || st === 'load', tx = menu ? -3.4 : P.x * 0.55, ty = (menu ? 2.6 : portrait ? 5.6 : 4.5) + P.y * 0.45, tz = menu ? 6.2 : portrait ? 11 : 9.2;
  camPos.x = lerp(camPos.x, tx, Math.min(1, dt * 6)); camPos.y = lerp(camPos.y, ty, Math.min(1, dt * 5)); camPos.z = lerp(camPos.z, tz, Math.min(1, dt * 3));
  camLook.set(lerp(camLook.x, menu ? P.x * 0.5 : P.x * 0.7, Math.min(1, dt * 6)), lerp(camLook.y, (menu ? 1.5 : 1.7) + P.y * 0.5, Math.min(1, dt * 5)), menu ? -2 : -11);
  G.shake = Math.max(0, G.shake - dt * 2.2); const sh = G.shake * G.shake * 0.5;
  camera.position.set(camPos.x + (Math.random() - 0.5) * sh, camPos.y + (Math.random() - 0.5) * sh, camPos.z); camera.lookAt(camLook);
}
function render() { if (composer) composer.render(); else renderer.render(scene, camera); }
let last = performance.now();
function frame(now) { requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (G.state !== 'pause') tick(dt); render(); }
requestAnimationFrame(frame);
addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') pause(); });
addEventListener('blur', () => { if (G.state === 'play') pause(); });

/* ---------- buttons ---------- */
for (const b of document.querySelectorAll('.mode')) b.addEventListener('click', () => setMode(b.dataset.mode));
$('#btnPlay').addEventListener('click', start); $('#btnAgain').addEventListener('click', start); $('#btnRestart').addEventListener('click', () => { if (AC) AC.resume(); start(); });
$('#btnResume').addEventListener('click', resume); $('#btnPause').addEventListener('click', pause); $('#btnMenu').addEventListener('click', toMenu); $('#btnShare').addEventListener('click', share);
$('#btnSound').addEventListener('click', toggleSound); $('#btnMusic').addEventListener('click', toggleMusic); $('#btnMusicMenu').addEventListener('click', () => { audioInit(); toggleMusic(); });
setMode(G.mode); labels(); $('#menuBest').textContent = fmt(G.best);

/* ---------- the hero ---------- */
loadHero().then((h) => { hero = h; h.rotation.order = 'YXZ'; h.rotation.y = Math.PI; player.add(h);
  /* no blasters in this game: put them away and rest the hands */
  for (const m of h.userData.muzzles) { let g = m; while (g.parent && !g.parent.isBone) g = g.parent; g.visible = false; } h.userData.setMode('relax'); const bn = (n) => h.getObjectByName(n); arms = { l: [bn('upperarm_l'), bn('lowerarm_l'), bn('hand_l')], r: [bn('upperarm_r'), bn('lowerarm_r'), bn('hand_r')] }; arms.all = arms.l.concat(arms.r); if (arms.all.some((b) => !b)) arms = null; else armsKeep(); G.state = 'menu'; $('#btnPlay').disabled = false; $('#loadNote').textContent = 'Ready. A cursor and one click is all it takes.'; })
  .catch((e) => { console.error(e); $('#loadNote').textContent = 'Could not load the hero. Reload the page to try again.'; });

window.__run = { ARM, G, P, things, tick, render, start, act, pause, resume, finish, givePow, spawn, camera, scene, get hero() { return hero; } };
