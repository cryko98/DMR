/* MIND VS HANDS - draws the carrier "FLATTOP". Where things stand comes from deck.js, shapes from assets/deck_ship.glb and deck_props.glb (made by promo/duel-lab/map_*.py).
   const M = await buildMap(scene, { tier })      after loadMats()
   M.group  M.tick(dt, t, camPos)  M.setTier(tier)  M.warm(renderer, camera) compiles the shaders
   M.smoke  [{p:[x,y,z], size}] places where fx.js should let smoke rise */
import * as THREE from 'three';
import { GLTFLoader } from '../game/vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../game/vendor/meshopt_decoder.module.js';
import { mat, MU } from './mats.js';
import { BOX, PROPS, FAR, FIT, HANGAR, L1, TOWER } from './deck.js';

const LAMP = new THREE.Color(1.0, .86, .66).multiplyScalar(1.15);      // colour of the light that is baked into the geometry
const rnd = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- plate and panel lines, drawn once: r tone, g b slope ---------- */
function plates(S, kind) {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), r = rnd(kind === 'jet' ? 5 : 11), k = S / 1024;
  const tone = document.createElement('canvas'); tone.width = tone.height = S; const y = tone.getContext('2d', { willReadFrequently: true }); x.fillStyle = y.fillStyle = '#808080'; x.fillRect(0, 0, S, S); y.fillRect(0, 0, S, S);
  const line = (a, b, u, v, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(u, v); x.stroke(); };
  const dot = (a, b, q, col) => { x.fillStyle = col; x.beginPath(); x.arc(a, b, q, 0, 7); x.fill(); };
  const panel = (a, b, w, h, d) => {
    if (d > 0 && (w > 330 * k || h > 330 * k) || (d > 1 && r() < .55 && w > 150 * k && h > 150 * k)) { const t = .35 + r() * .3; if (w > h) { panel(a, b, w * t, h, d - 1); panel(a + w * t, b, w * (1 - t), h, d - 1); } else { panel(a, b, w, h * t, d - 1); panel(a, b + h * t, w, h * (1 - t), d - 1); } return; }
    const g = 128 + (r() - .5) * 26 | 0; y.fillStyle = `rgb(${g},${g},${g})`; y.fillRect(a, b, w, h);
    if (kind === 'jet') { x.strokeStyle = '#181818'; x.lineWidth = 3 * k; x.strokeRect(a, b, w, h); y.strokeStyle = 'rgba(20,20,22,.75)'; y.lineWidth = 3 * k; y.strokeRect(a, b, w, h); const st = 20 * k; for (let i = a + st * .7; i < a + w - st * .4; i += st) { dot(i, b + 9 * k, 2 * k, '#5c5c5c'); dot(i, b + h - 9 * k, 2 * k, '#5c5c5c'); } for (let i = b + st; i < b + h - st * .5; i += st) { dot(a + 9 * k, i, 2 * k, '#5c5c5c'); dot(a + w - 9 * k, i, 2 * k, '#5c5c5c'); }
      if (r() < .4 && w > 90 * k && h > 90 * k) { const u = a + w * (.25 + r() * .3), v = b + h * (.25 + r() * .3), s = (26 + r() * 40) * k; x.lineWidth = 2.4 * k; x.strokeStyle = '#222'; x.beginPath(); x.roundRect(u, v, s * 1.6, s, 7 * k); x.stroke(); y.fillStyle = 'rgba(80,80,84,.35)'; y.fillRect(u, v, s * 1.6, s); } }
    else { line(a, b, a + w, b, 9 * k, '#b4b4b4'); line(a, b, a, b + h, 9 * k, '#b4b4b4'); y.strokeStyle = 'rgba(40,38,36,.38)'; y.lineWidth = 5 * k; y.strokeRect(a, b, w, h); const gr = y.createLinearGradient(0, b, 0, b + h); gr.addColorStop(0, 'rgba(60,45,35,.28)'); gr.addColorStop(.5, 'rgba(60,45,35,0)'); y.fillStyle = gr; y.fillRect(a, b, w, h); }
  };
  if (kind === 'jet') for (let j = 0; j < 4; j++) panel(0, j * S / 4, S, S / 4, 5); else for (let j = 0; j < 3; j++) { const o = [0, .22, .4][j] * S; for (const [p, w] of [[o, .5], [o + S * .5, .5]]) for (const q of [p, p - S]) panel(q, j * S / 3, w * S, S / 3, 0); }
  const h = x.getImageData(0, 0, S, S).data, t = y.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S * 4), at = (i, j) => h[(((j + S) % S) * S + (i + S) % S) * 4];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const n = (j * S + i) * 4; out[n] = t[n]; out[n + 1] = 128 + (at(i - 1, j) - at(i + 1, j)) * .5; out[n + 2] = 128 + (at(i, j - 1) - at(i, j + 1)) * -.5; out[n + 3] = 255; }
  const o = new THREE.DataTexture(out, S, S); o.wrapS = o.wrapT = THREE.RepeatWrapping; o.magFilter = THREE.LinearFilter; o.minFilter = THREE.LinearMipmapLinearFilter; o.generateMipmaps = true; o.anisotropy = 8; o.needsUpdate = true; return o;
}

/* ---------- the shared materials of mats.js with what only the map needs: baked lamp light, plates, worn deck paint ---------- */
const kept = new Map();
function dress(base, key, { plate, size = 6, worn, mix } = {}) {
  let m = kept.get(key); if (m) return m; m = base.clone(); m.name = 'map-' + key; m.defines = { ...base.defines }; m.vertexColors = true; m.defaultAttributeValues = { color: [1, 1, 1, 0], aLamp: [0], aMix: [1, 1, 1, 0] };
  m.onBeforeCompile = (s, rd) => {
    base.onBeforeCompile(s, rd); s.uniforms.uLampC = { value: LAMP }; if (plate) { s.uniforms.uPlate = { value: plate }; s.uniforms.uPs = { value: 1 / size }; }
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aLamp; varying float vLamp;\nvoid main() { vLamp = aLamp;').replace('#include <project_vertex>', '#include <project_vertex>\nvLamp += vColor.a;');
    if (mix) s.vertexShader = s.vertexShader.replace('attribute float aLamp;', 'attribute float aLamp; attribute vec4 aMix; varying float vMix;').replace('vLamp += vColor.a;', 'vLamp += vColor.a; vTint *= aMix.rgb * aMix.rgb; vMix = aMix.a;');
    let f = s.fragmentShader.replace('void main() {', `varying float vLamp; uniform vec3 uLampC;${plate ? ' uniform sampler2D uPlate; uniform float uPs;' : ''}\nvoid main() {`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLampC * vLamp * (1.0 - gMetal * 0.5);');
    if (mix) f = f.replace('varying float vLamp;', 'varying float vLamp, vMix;').replace('gMetal = uK.z;', 'gMetal = vMix < 0.8 ? vMix : 0.0;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vMix > 0.8) { diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vTint * 3.4; }');
    if (plate) f = f.replace('gNrm = normalize(', '{ vec3 pl = texture2D(uPlate, q * uPs).rgb; base *= clamp(pl.r * 2.0, 0.0, 1.5); nn += (pl.gb * 2.0 - 1.0) * 0.55; gRough = clamp(gRough + (0.5 - pl.r) * 0.3, 0.05, 1.0); }\n  gNrm = normalize(');
    if (worn) f = f.replace('gNrm = normalize(', 'if (texture2D(uNoise, q * 0.8).b * 0.5 + cl.g * 0.5 - (s.r - 0.5) * 0.55 > 0.70) discard; base *= 0.9;\n  gNrm = normalize(');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'map|' + (plate ? 'p' : '') + (worn ? 'w' : '') + (mix ? 'm' : '') + (base.defines.LOCAL ? 'l' : '') + Object.keys(m.defines).join();
  if (worn) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
  kept.set(key, m); return m;
}
let texJet, texShip;
const TABLE = {
  deck: () => dress(mat('deck'), 'deck'), tarp: () => dress(mat('tarp'), 'tarp'), wood: () => dress(mat('wood'), 'wood'), tread: () => dress(mat('tread'), 'tread'), crate: () => dress(mat('crate', { color: 0xffffff }), 'crate'), glass: () => mat('glass'),
};
const PAINT = { white: 0xd6d6cf, yellow: 0xd7a01c, red: 0xa93420 };

/* painted things differ only in colour and metal, so they share one material and carry [colour, metal] in the attribute aMix; metal 1 = it glows */
const MIX = { steel: [0x8b969d, 0], white: [0xd9dbd8, 0], dark: [0x3c4146, .5], yellow: [0xd99a16, 0], red: [0xa8281c, 0], black: [0x24272a, 0], teal: [0x2b7f86, 0], teal2: [0x5b7577, 0], orange: [0xe0621a, 0], rubber: [0x222427, 0], jet: [0x8d979e, 0], jetdark: [0x59626a, 0], lamp: [0xffecc8, 1], screen: [0x3aa8b8, 1] };
const mixMat = (local) => dress(mat('hullGrey', local ? { color: 0xffffff, local: true } : { color: 0xffffff }), local ? 'mixL' : 'mix', { plate: local ? texJet : texShip, size: local ? 3.6 : 7, mix: true });
const paintMat = () => dress(mat('deck', { color: 0xffffff }), 'paint', { worn: true, mix: true });
function tint(a, [hex, metal]) { const c = new THREE.Color(hex), q = [c.r, c.g, c.b].map((v) => Math.round(Math.sqrt(v) * 255)), n = a.p.length / 3; a.m = new Uint8Array(n * 4); for (let i = 0; i < n; i++) a.m.set([q[0], q[1], q[2], metal * 255], i * 4); return a; }

/* ---------- geometry ---------- */
/* one mesh of the file as plain arrays in the place where it belongs */
function take(mesh) {
  mesh.updateWorldMatrix(true, false); const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, n = P.count, p = new Float32Array(n * 3), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), nn = new Int8Array(n * 4), cc = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld).toArray(p, i * 3); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nn[i * 4] = Math.round(v.x * 127); nn[i * 4 + 1] = Math.round(v.y * 127); nn[i * 4 + 2] = Math.round(v.z * 127); cc[i * 4] = Math.round(C.getX(i) * 255); cc[i * 4 + 1] = Math.round(C.getY(i) * 255); cc[i * 4 + 2] = Math.round(C.getZ(i) * 255); cc[i * 4 + 3] = Math.round(C.getW(i) * 255); }
  return { p, n: nn, c: cc, i: Array.from(g.index.array) };
}
function geometry(list) {
  let nv = 0, ni = 0; for (const l of list) { nv += l.p.length / 3; ni += l.i.length; }
  const p = new Float32Array(nv * 3), n = new Int8Array(nv * 4), c = new Uint8Array(nv * 4), ix = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let a = 0, b = 0;
  for (const l of list) { p.set(l.p, a * 3); n.set(l.n, a * 4); c.set(l.c, a * 4); for (let k = 0; k < l.i.length; k++) ix[b + k] = l.i[k] + a; a += l.p.length / 3; b += l.i.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); if (list[0].m) { const m = new Uint8Array(nv * 4); let k = 0; for (const l of list) { m.set(l.m, k); k += l.m.length; } g.setAttribute('aMix', new THREE.BufferAttribute(m, 4, true)); } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/* cuts a piece into areas along the ship, so that what is behind you is not drawn */
function split(a, area) {
  const out = {}; for (let t = 0; t < a.i.length; t += 3) { const x = a.i[t], y = a.i[t + 1], z = a.i[t + 2], k = area((a.p[x * 3] + a.p[y * 3] + a.p[z * 3]) / 3, (a.p[x * 3 + 1] + a.p[y * 3 + 1] + a.p[z * 3 + 1]) / 3, (a.p[x * 3 + 2] + a.p[y * 3 + 2] + a.p[z * 3 + 2]) / 3); (out[k] ||= []).push(x, y, z); }
  return Object.entries(out).map(([k, idx]) => { const m = new Map(), o = []; for (const i of idx) { let q = m.get(i); if (q === undefined) m.set(i, q = m.size); o.push(q); } const p = new Float32Array(m.size * 3), n = new Int8Array(m.size * 4), c = new Uint8Array(m.size * 4); for (const [i, q] of m) { p.set(a.p.subarray(i * 3, i * 3 + 3), q * 3); n.set(a.n.subarray(i * 4, i * 4 + 4), q * 4); c.set(a.c.subarray(i * 4, i * 4 + 4), q * 4); } let mm; if (a.m) { mm = new Uint8Array(m.size * 4); for (const [i, q] of m) mm.set(a.m.subarray(i * 4, i * 4 + 4), q * 4); } return [k, { p, n, c, m: mm, i: o }]; });
}
const AREA = (x, y, z) => (z < -56 || z > 56 ? 'far' : z < -19 ? 'aft' : z > 19 ? 'bow' : 'mid');

/* ---------- nets: a real knotted mesh in the texture, thin enough to shoot through ---------- */
function nets() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 9; for (const o of [0, S / 2, S]) { x.beginPath(); x.moveTo(o, 0); x.lineTo(o, S); x.moveTo(0, o); x.lineTo(S, o); x.stroke(); } x.fillStyle = '#fff'; for (const a of [0, S / 2, S]) for (const b of [0, S / 2, S]) { x.beginPath(); x.arc(a, b, 9, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; const p = [], u = [], ix = [], quad = (a, b, d, e, w, h) => { const k = p.length / 3; p.push(...a, ...b, ...d, ...e); u.push(0, 0, w, 0, w, h, 0, h); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const b of BOX) if (b.tag === 'net') { const [X, Y, Z] = b.c, [a, h, d] = b.h; if (b.look === 'barricade') quad([X - a, Y - h, Z], [X + a, Y - h, Z], [X + a, Y + h, Z], [X - a, Y + h, Z], a * 2 / .6, h * 2 / .6); else quad([X - a, Y, Z - d], [X + a, Y, Z - d], [X + a, Y, Z + d], [X - a, Y, Z + d], a * 2 / .3, d * 2 / .3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3a3b36, roughness: .95, alphaMap: t, transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.receiveShadow = true; m.name = 'nets'; return m;
}
/* the flag on the mast: plain dark with white letters, no stripes, so that it is nobody's country */
function flag() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#0b0d0f'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#f2f2ee'; x.font = '900 84px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('DMR', 128, 84, 210);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.PlaneGeometry(2.4, 1.5, 12, 4); g.translate(1.2, 0, 0); const uT = { value: 0 }, m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .9 });
  m.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vec2(gl_FrontFacing ? vMapUv.x : 1.0 - vMapUv.x, vMapUv.y));'); s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fx = position.x / 2.4; transformed.z += sin(position.x * 3.4 - uT * 7.0 + position.y) * 0.16 * fx; transformed.y += sin(position.x * 2.0 - uT * 5.0) * 0.06 * fx - fx * 0.12;'); };
  const o = new THREE.Mesh(g, m); o.position.set(-19.85, 20.6, .2); o.rotation.y = 1.9; o.name = 'flag'; o.tick = (dt) => { uT.value = (uT.value + dt) % 1000; }; return o;
}

const PAINTS = [0x2b6276, 0x8d3a22, 0x6f7a52, 0x9a8f7a, 0x35506e, 0xa4682a, 0x5d676d];     // containers
const SMALL = new Set(['cone', 'bottle']);
export async function buildMap(scene, { tier = 2 } = {}) {
  await MeshoptDecoder.ready; const ld = new GLTFLoader(); ld.setMeshoptDecoder(MeshoptDecoder); texJet ||= plates(tier > 0 ? 1024 : 512, 'jet'); texShip ||= plates(512, 'ship');
  const url = (n) => new URL('./assets/' + n, import.meta.url).href, [ship, props] = await Promise.all([ld.loadAsync(url('deck_ship.glb')), ld.loadAsync(url('deck_props.glb'))]), group = new THREE.Group(); group.name = 'flattop';
  const put = (o, cast = true) => { o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrix(); group.add(o); return o; };
  /* the ship: everything of one material in one area becomes one mesh */
  const bins = {}, spin = [], radar = new THREE.Group(); radar.name = 'radar'; radar.position.set(-19.9, 17.75, .2);
  ship.scene.traverse((o) => { if (!o.isMesh) return; const [name, m, tag] = o.userData.name?.split('|') || o.name.split('|'), a = take(o), pt = tag === 'paint', key = pt ? 'paint' : MIX[m] ? 'mix' : m; if (pt) tint(a, [PAINT[m], 0]); else if (MIX[m]) tint(a, MIX[m]); if (name === 'radar') { spin.push(a); return; } for (const [k, part] of split(a, name === 'hangar' || name === 'hramp' ? () => 'low' : name === 'far' ? () => 'far' : AREA)) (bins[key + '/' + k] ||= []).push(part); o.geometry.dispose(); });
  for (const [k, l] of Object.entries(bins)) { const [m, area] = k.split('/'), o = new THREE.Mesh(geometry(l), m === 'paint' ? paintMat() : m === 'mix' ? mixMat() : TABLE[m]()); o.name = k; put(o, m !== 'paint' && area !== 'far'); }
  radar.add(new THREE.Mesh(geometry(spin), mixMat()));
  group.add(radar);
  /* the props: every model once, placed many times */
  const kit = {}; props.scene.traverse((o) => { if (o.isMesh) { const [name, m] = o.name.split('|'); const k = (kit[name] ||= {}), a = take(o); if (MIX[m] || (m === 'tarp' && name.startsWith('jet'))) (k.mix ||= []).push(tint(a, MIX[m] || [0x59604a, 0])); else (k[m] ||= []).push(a); o.geometry.dispose(); } });
  const put2 = [...PROPS.map((p) => [...p, false]), ...FAR.map((p) => [kit[p[0] + 'lo'] ? p[0] + 'lo' : p[0], ...p.slice(1, 5), true])], M4 = new THREE.Matrix4(), col = new THREE.Color(), drops = [];
  for (const [name, parts] of Object.entries(kit)) {
    const at = put2.filter((p) => p[0] === name); if (!at.length) continue; const lamp = new Float32Array(at.map(([, x, y, z]) => (y < -1 ? (Math.abs(x - 14.5) < 7 && Math.abs(z) < 8 ? .10 : .26) : x < TOWER.x1 && x > TOWER.x0 && Math.abs(z) < TOWER.z1 && y < 6 ? .34 : 0)));
    for (const [m, list] of Object.entries(parts)) {
      const g = geometry(list); if (m !== 'glass') g.setAttribute('aLamp', new THREE.InstancedBufferAttribute(lamp, 1)); const o = new THREE.InstancedMesh(g, m === 'mix' ? mixMat(name.startsWith('jet')) : TABLE[m](), at.length); o.name = name + ':' + m;
      at.forEach(([, x, y, z, a], i) => { M4.makeRotationY(a).setPosition(x, y, z); if (name === 'jetblo' && z > 70) M4.multiply(new THREE.Matrix4().makeRotationZ(.09)).multiply(new THREE.Matrix4().makeRotationX(.05)); o.setMatrixAt(i, M4); if (name.startsWith('cont') && m === 'crate') o.setColorAt(i, col.setHex(PAINTS[(i * 5 + (i >> 1)) % PAINTS.length])); });
      o.computeBoundingSphere(); put(o, m !== 'glass' && !SMALL.has(name)); if (SMALL.has(name)) drops.push(o);
    }
  }
  const net = nets(), fl = flag(); put(net, false); group.add(fl); scene.add(group);
  const setTier = (t) => { for (const o of drops) o.visible = t > 0; fl.visible = t > 0; }; setTier(tier);
  return { group, radar, setTier, smoke: [{ p: [7.4, 2.6, 80.6], size: 2.6, dark: 1 }, { p: [-20.9, 11, -5.6], size: .8, dark: .25 }], warm: (rd, cam) => rd.compileAsync(scene, cam),
    tick(dt) { radar.rotation.y -= dt * 1.35; fl.tick(dt); } };
}
