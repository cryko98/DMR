/* DMR: Last Man Rolln — world: terrain, town, trees, sky, storm wall */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';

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
    const wv = Math.sin(t * d * 0.05 + o.x) * 4 * Math.min(1, t * 5, (1 - t) * 5), px = a * s[0] + b * t0[0] + c * e[0] + dd * t1[0], pz = a * s[1] + b * t0[1] + c * e[1] + dd * t1[1];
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
  const world = { boxes: [], trees: [], pads: [], update: null };
  const lowFx = !!opts.low;

  /* ----- sky: gradient atmosphere, sun disc with halo, drifting procedural clouds ----- */
  const SUN_DIR = new THREE.Vector3(80, 140, 60).normalize(), FOG_COL = new THREE.Color(0xcfe6f7);
  const NOISE = `
    float hash21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
    float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y); }
    float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*vnoise(p); p=p*2.03+vec2(17.0,9.0); a*=0.5; } return v; }`;
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uT: { value: 0 }, uSun: { value: SUN_DIR }, uFog: { value: FOG_COL } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform float uT; uniform vec3 uSun, uFog;${NOISE}
      void main(){
        vec3 d = normalize(vP); float h = d.y;
        vec3 zen = vec3(0.05,0.22,0.62), mid = vec3(0.22,0.50,0.88);
        vec3 c = mix(mid, zen, smoothstep(0.0,0.75,h));
        c = mix(uFog*0.92, c, smoothstep(-0.02,0.14,h));
        float sd = max(dot(d,uSun),0.0);
        c += vec3(1.0,0.82,0.55)*pow(sd,8.0)*0.22 + vec3(1.0,0.9,0.7)*pow(sd,90.0)*0.5;
        c += vec3(1.0,0.97,0.88)*smoothstep(0.9993,0.9997,sd)*2.0;
        if (h > 0.02) {
          vec2 uv = d.xz/(h+0.12); float t = uT*0.006;
          float n = fbm(uv*1.15+vec2(t,t*0.4)), n2 = fbm(uv*2.7-vec2(t*1.6,0.0));
          float cl = smoothstep(0.56,0.80,n*0.72+n2*0.28);
          float lit = smoothstep(0.35,0.85, fbm(uv*1.15+vec2(t,t*0.4)+uSun.xz*0.18));
          vec3 cc = mix(vec3(0.58,0.66,0.80), vec3(0.90,0.90,0.88), 1.0-lit*0.75) + vec3(1.0,0.85,0.6)*pow(sd,6.0)*0.25;
          c = mix(c, cc, cl*smoothstep(0.02,0.22,h)*0.85);
        }
        c = mix(c, vec3(0.06,0.30,0.50), smoothstep(0.0,-0.2,h));
        gl_FragColor = vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), skyMat);
  scene.add(sky);
  scene.fog = new THREE.Fog(FOG_COL.getHex(), 190, 820);

  /* ----- lights ----- */
  scene.add(new THREE.HemisphereLight(0xcfeaff, 0x4a7a3a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  sun.position.set(80, 140, 60);
  if (!lowFx) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 400;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
  }
  scene.add(sun, sun.target);
  world.sun = sun;

  /* ----- terrain ----- */
  const SIZE = 620, SEG = 150;
  const tg = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const cSand = new THREE.Color(0xf1dc9c), cGrass = new THREE.Color(0x5cae45), cGrass2 = new THREE.Color(0x3f8f3c),
    cRock = new THREE.Color(0x8d8fa8), cSnow = new THREE.Color(0xf4f7ff), cSea = new THREE.Color(0xcdb98a);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z);
    pos.setY(i, h);
    const j = hash(x * 3.3, z * 2.7);
    if (h < 0.2) c.copy(cSea);
    else if (h < 2.0) c.copy(cSand);
    else if (h < 34) c.copy(cGrass).lerp(cGrass2, j);
    else if (h < 62) c.copy(cRock).lerp(cGrass2, clamp((40 - h) / 8, 0, 1));
    else c.copy(cSnow);
    c.offsetHSL(0, 0, (j - 0.5) * 0.05);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tg.computeVertexNormals();
  /* painted ground detail: blotchy grass/dirt noise multiplied over the height colours */
  const groundTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const x = rnd() * w, y = rnd() * h, r = 4 + rnd() * 26, v = 170 + Math.floor(rnd() * 85); g.fillStyle = 'rgba(' + v + ',' + v + ',' + Math.floor(v * 0.94) + ',0.16)'; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, 6.3); g.fill(); } }
    for (let i = 0; i < 9000; i++) { const x = rnd() * w, y = rnd() * h, v = 120 + Math.floor(rnd() * 135); g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.35)'; g.fillRect(x, y, 1.2, 2 + rnd() * 3); }
  });
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(46, 46); groundTex.anisotropy = 8;
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, map: groundTex, roughness: 0.95, metalness: 0 }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  /* ----- water: depth-tinted, animated ripples, sun glitter, foam along the shore ----- */
  const HN = 256, HSPAN = 760, hData = new Uint8Array(HN * HN * 4);
  for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) { const hx = (i / (HN - 1) - 0.5) * HSPAN, hz = (j / (HN - 1) - 0.5) * HSPAN, v = clamp((heightAt(hx, hz) + 14) / 18, 0, 1) * 255; hData.set([v, v, v, 255], (j * HN + i) * 4); }
  const hTex = new THREE.DataTexture(hData, HN, HN); hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true;
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, fog: false,
    uniforms: { uT: { value: 0 }, uSun: { value: SUN_DIR }, uFog: { value: FOG_COL }, uH: { value: hTex }, uSpan: { value: HSPAN } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform float uT, uSpan; uniform vec3 uSun, uFog; uniform sampler2D uH;${NOISE}
      float wave(vec2 p){ return fbm(p*0.16+vec2(uT*0.09,uT*0.05)) + 0.5*fbm(p*0.42-vec2(uT*0.12,uT*0.07)); }
      void main(){
        vec2 p = vW.xz; vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        float e = 0.9, w0 = wave(p), wx = wave(p+vec2(e,0.0)), wz = wave(p+vec2(0.0,e));
        float amp = 0.9*clamp(1.0-dist/420.0, 0.15, 1.0);
        vec3 N = normalize(vec3((w0-wx)*amp, 1.0, (w0-wz)*amp));
        vec2 huv = p/uSpan+0.5; float inside = step(0.0,huv.x)*step(huv.x,1.0)*step(0.0,huv.y)*step(huv.y,1.0);
        float ground = mix(-14.0, texture2D(uH, huv).r*18.0-14.0, inside), depth = clamp(-ground, 0.0, 14.0);
        vec3 shallow = vec3(0.10,0.62,0.66), deep = vec3(0.015,0.16,0.40);
        vec3 col = mix(shallow, deep, smoothstep(0.2,7.0,depth));
        float fres = pow(1.0-max(dot(N,V),0.0), 4.0);
        vec3 R = reflect(-V,N); vec3 skyc = mix(uFog*0.8, vec3(0.12,0.34,0.74), smoothstep(0.0,0.5,R.y));
        col = mix(col, skyc, 0.06+fres*0.6);
        col += vec3(1.0,0.93,0.75)*pow(max(dot(R,uSun),0.0), 180.0)*1.4 + vec3(1.0,0.9,0.7)*pow(max(dot(R,uSun),0.0), 24.0)*0.12;
        float fn = fbm(p*0.9+vec2(uT*0.25,-uT*0.18));
        float foam = smoothstep(1.3,0.0,depth)*smoothstep(0.35,0.75, fn+0.35*sin(depth*5.0-uT*1.6));
        col = mix(col, vec3(1.0), clamp(foam,0.0,1.0)*0.85);
        float alpha = mix(0.55, 0.96, smoothstep(0.0,3.0,depth)); alpha = max(alpha, clamp(foam,0.0,1.0));
        col = mix(col, uFog, smoothstep(260.0,900.0,dist));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1400, 64).rotateX(-Math.PI / 2), waterMat);
  water.position.y = WATER_Y;
  scene.add(water);

  /* ----- roads ----- */
  const roadTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#3b3d4a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e9e9f2'; g.fillRect(4, 0, 4, h); g.fillRect(w - 8, 0, 4, h);
    g.fillStyle = '#ffd23a'; g.fillRect(w / 2 - 7, 20, 5, 110); g.fillRect(w / 2 + 2, 20, 5, 110);
  });
  roadTex.wrapT = THREE.RepeatWrapping;
  const mkRoad = ({ x, z, len, rot, y }) => {
    const t = roadTex.clone(); t.needsUpdate = true; t.repeat.set(1, len / 16);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, len).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t }));
    m.position.set(x, y + 0.06, z); m.rotation.y = rot; m.receiveShadow = true; scene.add(m);
  };
  ROADS.forEach(mkRoad);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(9, 28).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x33354a }));
  plaza.position.set(0, TOWN_Y + 0.08, 0); plaza.receiveShadow = true; scene.add(plaza);
  const plazaRing = new THREE.Mesh(new THREE.RingGeometry(8.2, 9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1ef2ff }));
  plazaRing.position.set(0, TOWN_Y + 0.1, 0); scene.add(plazaRing);

  /* ----- dirt tracks: ribbons draped over the terrain ----- */
  const trackTex = canvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(150,118,78,0)'); gr.addColorStop(0.28, 'rgba(158,126,84,0.95)'); gr.addColorStop(0.72, 'rgba(158,126,84,0.95)'); gr.addColorStop(1, 'rgba(150,118,78,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(96,74,48,0.22)' : 'rgba(206,178,130,0.22)'; g.fillRect(12 + Math.random() * 40, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 4); }
    g.fillStyle = 'rgba(110,86,56,0.28)'; g.fillRect(21, 0, 5, h); g.fillRect(38, 0, 5, h);
  });
  trackTex.wrapT = THREE.RepeatWrapping;
  const trackMat = new THREE.MeshLambertMaterial({ map: trackTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  /* height of the drawn terrain mesh (flat triangles between grid points), which near slopes differs from the smooth height function */
  const meshH = (x, z) => {
    const cs = SIZE / SEG, fx = (x + SIZE / 2) / cs, fz = (z + SIZE / 2) / cs, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, X = ix * cs - SIZE / 2, Z = iz * cs - SIZE / 2;
    const a = heightAt(X, Z), b = heightAt(X, Z + cs), c2 = heightAt(X + cs, Z + cs), d = heightAt(X + cs, Z);
    return Math.max(u + v <= 1 ? a + (d - a) * u + (b - a) * v : c2 + (b - c2) * (1 - u) + (d - c2) * (1 - v), WATER_Y + 0.15);
  };
  world.surf = (x, z) => Math.max(meshH(x, z), groundAt(x, z));
  for (const coarse of PATHS) {
    /* resample finely so the ribbon follows every terrain facet instead of cutting under it */
    const pts = []; for (let i = 0; i < coarse.length - 1; i++) { const a = coarse[i], b = coarse[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.1)); for (let k = 0; k < n; k++) pts.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }); } pts.push(coarse[coarse.length - 1]);
    const ACROSS = [-3.2, -1.6, 0, 1.6, 3.2], pos = [], uv = [], idx = [];
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, dl = Math.hypot(dx, dz) || 1, nx = -dz / dl, nz = dx / dl; ACROSS.forEach((o, k) => { const x = p.x + nx * o, z = p.z + nz * o; pos.push(x, Math.max(meshH(x, z), groundAt(x, z)) + 0.2, z); uv.push(k / 4, i * 0.15); }); });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 5; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const tgm = new THREE.BufferGeometry(); tgm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tgm.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tgm.setIndex(idx); tgm.computeVertexNormals();
    const tm = new THREE.Mesh(tgm, trackMat); tm.receiveShadow = true; tm.renderOrder = 1; scene.add(tm);
  }

  /* ----- houses ----- */
  const wallCols = [0xe8554e, 0x3f7fd9, 0xf2c14e, 0x9b6bd6, 0x39b6a5, 0xef8a3c, 0xe9e3d3, 0xd9577f];
  const roofCols = [0x2c3350, 0x7a2f3a, 0x35506e, 0x4a3a2e, 0x283a34];
  const winTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#0003'; g.fillRect(0, 118, 128, 10);
    const win = (x, y) => { g.fillStyle = '#f7f7ff'; g.fillRect(x - 3, y - 3, 34, 40); g.fillStyle = '#7fd4ff'; g.fillRect(x, y, 28, 34); g.fillStyle = '#f7f7ff'; g.fillRect(x + 12, y, 3, 34); g.fillRect(x, y + 15, 28, 3); };
    win(14, 16); win(86, 16); win(14, 70);
    g.fillStyle = '#f7f7ff'; g.fillRect(82, 62, 36, 58); g.fillStyle = '#5b3a29'; g.fillRect(86, 66, 28, 54); g.fillStyle = '#ffd23a'; g.fillRect(107, 92, 4, 4);
  });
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
    pole.castShadow = !lowFx; scene.add(pole, arm, bulb); }

  /* ----- landmarks: one unmistakable structure and a floating name over every outpost ----- */
  const lmTicks = [];
  { const neon = (c) => new THREE.MeshBasicMaterial({ color: c }), mat = (c, em = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: em });
    const nameSign = (g, name, y) => { const t = canvasTex(512, 128, (c) => { c.clearRect(0, 0, 512, 128); c.font = '900 62px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ff2bd6'; c.fillText(name, 259, 68); c.fillStyle = '#fff'; c.fillText(name, 256, 64); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(22, 5.5, 1); s.position.y = y; g.add(s); };
    for (const o of SITES) {
      if (o.main) continue;
      /* the emptiest spot inside the flattened part of the settlement: as far as possible from houses, cars and the street */
      const gap = (x, z) => { let d = 99; for (const bx of world.boxes) d = Math.min(d, Math.max(bx.minX - x, x - bx.maxX, bx.minZ - z, z - bx.maxZ)); return onRoad(x, z, 8) ? -1 : d; };
      let gx = o.x, gz = o.z, bestGap = -9; for (let rd = 13; rd <= 23; rd += 2) for (let k = 0; k < 20; k++) { const a = k * 0.31416, x = o.x + Math.cos(a) * rd, z = o.z + Math.sin(a) * rd, q = Math.min(gap(x, z), 14) - rd * 0.05; if (q > bestGap) { bestGap = q; gx = x; gz = z; } }
      const y0 = o.y, g = new THREE.Group(); g.position.set(gx, y0, gz); scene.add(g); o.lm = { x: gx, z: gz, gap: bestGap };
      const blk = (wd, h, d, x, y, z, m, solid) => { const ms = new THREE.Mesh(new THREE.BoxGeometry(wd, h, d), m); ms.position.set(x, y + h / 2, z); ms.castShadow = !lowFx && solid; ms.receiveShadow = true; g.add(ms); if (solid) addBox(gx + x, gz + z, wd / 2, d / 2, y0, y0 + y + h); return ms; };
      const cont = (x, y, z, c, turn) => { const wd = turn ? 2.5 : 6, d = turn ? 6 : 2.5; blk(wd, 2.6, d, x, y, z, mat(c), true); blk(wd + 0.06, 0.14, d + 0.06, x, y + 2.5, z, mat(0x20222e)); blk(wd + 0.06, 0.14, d + 0.06, x, y, z, mat(0x20222e)); };
      if (o.kind === 'tower') {
        blk(3.4, 0.7, 3.4, 0, 0, 0, mat(0x2a2d3c), true); blk(0.9, 25, 0.9, 0, 0.7, 0, mat(0x3a3e52), false);
        for (const y of [7, 13, 19]) blk(3.4 - y * 0.06, 0.25, 3.4 - y * 0.06, 0, y, 0, mat(0x565b74));
        for (const [x, z] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) blk(0.14, 25, 0.14, x, 0.7, z, neon(0x1ef2ff));
        const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 0.25, 0.9, 18, 1, true), new THREE.MeshLambertMaterial({ color: 0xe6e6f2, side: THREE.DoubleSide })); dish.position.set(1.3, 21.5, 0); dish.rotation.z = -1.1; g.add(dish);
        const bc = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), neon(0xff2b4a)); bc.position.y = 26.3; g.add(bc); lmTicks.push((t) => { bc.scale.setScalar(Math.sin(t * 4) > 0.2 ? 1.5 : 0.6); });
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
        for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 0.14), mat(0x8a6200)); sp.position.set(0, 2.5, 5.14); sp.rotation.z = i * 0.785; g.add(sp); lmTicks.push((t) => { sp.rotation.z = i * 0.785 + t * 0.3; }); }
        for (const [x, z, n] of [[-6.4, 3, 4], [6.2, 3.4, 3], [6.9, 1.6, 2]]) { const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, n * 0.3, 18), mat(0xffc93a, 0x6a4400)); stack.position.set(x, n * 0.15, z); stack.castShadow = !lowFx; g.add(stack); addBox(gx + x, gz + z, 0.7, 0.7, y0, y0 + n * 0.3); }
        nameSign(g, o.name, 10.5);
      } else {
        cont(-3.5, 0, 2.6, 0x2e6fb8); cont(3.3, 0, 2.6, 0xb8402e); cont(-0.2, 2.6, 2.6, 0x3c8f5a);
        blk(0.9, 13, 0.9, -4.5, 0, -3.5, mat(0xd8a531), true); blk(0.9, 13, 0.9, 4.5, 0, -3.5, mat(0xd8a531), true); blk(15, 0.9, 0.9, 1.5, 13, -3.5, mat(0xd8a531)); blk(0.12, 5.4, 0.12, 6.5, 7.6, -3.5, mat(0x20222e));
        const hang = blk(3.2, 1.7, 1.7, 6.5, 5.9, -3.5, mat(0xd24a8a)); lmTicks.push((t) => { hang.rotation.y = Math.sin(t * 0.7) * 0.25; });
        blk(1.6, 1.2, 1.6, 4.5, 13.9, -3.5, mat(0x2a2d3c)); blk(0.5, 0.5, 0.5, -6, 13.2, -3.5, neon(0xff2b4a));
        nameSign(g, o.name, 17.5);
      }
    }
  }

  /* ----- cover props (Quaternius Sci-Fi Essentials Kit, CC0): crates and barrels stacked around each settlement ----- */
  const propSpots = [];
  { const free = (x, z, r) => !onRoad(x, z, r + 1) && !world.boxes.some(bx => x > bx.minX - r - 1.2 && x < bx.maxX + r + 1.2 && z > bx.minZ - r - 1.2 && z < bx.maxZ + r + 1.2) && !propSpots.some(p => Math.hypot(p.x - x, p.z - z) < 2.6);
    for (const o of SITES) { let made = 0, tries = 0; const want = o.main ? 12 : 6; while (made < want && tries++ < 200) { const a = rnd() * 6.28, rd = rr(6, o.r - 3), x = o.x + Math.cos(a) * rd, z = o.z + Math.sin(a) * rd; if (!free(x, z, 1.2)) continue; const kind = made % 3; propSpots.push({ x, z, y: o.y, kind, rot: Math.floor(rnd() * 4) * Math.PI / 2 + rr(-0.15, 0.15) }); made++; if (kind === 0 && rnd() < 0.6) { const x2 = x + rr(1.5, 1.9), z2 = z + rr(-0.5, 0.5); if (free(x2, z2, 0.8)) propSpots.push({ x: x2, z: z2, y: o.y, kind: 2, rot: rnd() * 6.28 }); } } }
    for (const p of propSpots) { const hw = p.kind === 1 ? 1.25 : p.kind === 0 ? 0.85 : 0.55; p.h = p.kind === 1 ? 1.9 : p.kind === 0 ? 1.5 : 1.45; p.w = hw * 2; /* crates and barrels can be shot apart: each keeps its own collider and health */
      p.box = { minX: p.x - hw, maxX: p.x + hw, minZ: p.z - hw, maxZ: p.z + hw, minY: p.y - 2, maxY: p.y + p.h, prop: p }; world.boxes.push(p.box); p.max = p.kind === 1 ? 120 : p.kind === 0 ? 60 : 25; p.hp = p.max; p.alive = true; } }
  world.props = propSpots;
  world.resetProps = () => { for (const p of propSpots) { if (!p.alive) { p.alive = true; world.boxes.push(p.box); } p.hp = p.max; if (p.mesh) { p.mesh.visible = true; p.mesh.scale.setScalar(1); } } };
  const propsReady = (async () => {
    const pl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), names = ['Prop_Crate', 'Prop_Crate_Tarp_Large', 'Prop_Barrel1'];
    const src = await Promise.all(names.map((n) => new Promise((res, rej) => pl.load(new URL('./assets/props/' + n + '.glb', import.meta.url).href, res, undefined, rej))));
    src[2].scene.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.material.color.setRGB(1, 0.36, 0.24); q.material.emissive = new THREE.Color(0x5a0c00); } }); /* explosive barrels read as red */
    for (const p of propSpots) { const m = src[p.kind].scene.clone(true); m.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()), k = Math.min(p.w / Math.max(sz.x, sz.z), p.h / sz.y);
      m.traverse((q) => { if (q.isMesh) { q.castShadow = !lowFx; q.receiveShadow = true; } }); m.position.set(-c.x, -bb.min.y, -c.z); const g = new THREE.Group(), h = new THREE.Group(); h.add(m); h.scale.setScalar(k); g.add(h); g.position.set(p.x, p.y, p.z); g.rotation.y = p.rot; g.visible = p.alive; p.mesh = g; scene.add(g); }
  })();

  const townReady = (async () => {
    const tgl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), turl = (f) => new URL('./assets/town/' + f, import.meta.url).href, tl = new THREE.TextureLoader();
    const ld = (n) => new Promise((res, rej) => tgl.load(turl(n + '.glb'), res, undefined, rej));
    const tx = (n) => { const t = tl.load(turl(n + '.webp')); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    const HN = ['2Story_GableRoof', '1Story_GableRoof', '2Story_Balcony', '2Story_Sidehouse', '1Story_Sign', '2Story_Stairs', '2Story_Columns', '3Story_Small'];
    const mats = ['Blue', 'Red', 'Yellow', 'Green', 'Light', 'DarkPurple'].map(n => new THREE.MeshStandardMaterial({ map: tx('tex_' + n), roughness: 0.85, metalness: 0 }));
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
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 3.2, 12, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x1ef2ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(0, TOWN_Y + 6, 0); scene.add(beam);

  const boardTex = canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1a0638'); gr.addColorStop(1, '#05030d'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1ef2ff'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.font = '900 110px Unbounded, Arial Black, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ff2bd6'; g.fillText('$DMR', w / 2 + 4, 132); g.fillStyle = '#fff'; g.fillText('$DMR', w / 2, 128);
    g.font = '700 30px JetBrains Mono, monospace'; g.fillStyle = '#1ef2ff'; g.fillText('MOVED BY THOUGHT', w / 2, 200);
  });
  const mkBoard = (x, z, rot) => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 0.4), [0, 0, 0, 0, 1, 1].map(i => i ? new THREE.MeshBasicMaterial({ map: boardTex }) : new THREE.MeshLambertMaterial({ color: 0x15151f })));
    b.position.y = 8; const pm = new THREE.MeshLambertMaterial({ color: 0x2a2a38 });
    for (const px of [-4, 4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 0.5), pm); p.position.set(px, 2.6, 0); g.add(p); }
    b.castShadow = true; g.add(b); g.position.set(x, groundAt(x, z), z); g.rotation.y = rot; scene.add(g);
  };
  mkBoard(50, 20, -Math.PI / 2); mkBoard(-50, -20, Math.PI / 2);
  SITES.forEach((o, n) => { if (!o.main && n % 2) mkBoard(o.x - Math.sin(o.rot) * 27, o.z - Math.cos(o.rot) * 27, o.rot); });

  /* ----- jump pads ----- */
  const padTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#1ef2ff'; g.lineWidth = 9; g.lineJoin = 'round';
    for (const y of [92, 62, 32]) { g.beginPath(); g.moveTo(24, y + 16); g.lineTo(64, y - 14); g.lineTo(104, y + 16); g.stroke(); }
    g.strokeStyle = '#ff2bd6'; g.lineWidth = 6; g.strokeRect(5, 5, 118, 118);
  });
  const mkPad = (x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.2, 4.5).translate(0, -0.45, 0), [0, 0, 1, 0, 0, 0].map(i => i ? new THREE.MeshBasicMaterial({ map: padTex }) : new THREE.MeshLambertMaterial({ color: 0x12121c })));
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
  async function place(name, list, height, o = {}) {
    if (!list.length) return; const g = await loadN(name); g.scene.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g.scene), k = height / (bb.max.y - bb.min.y), d = new THREE.Object3D(), base = new THREE.Matrix4();
    const rots = list.map(() => rnd() * 6.28), scl = list.map(p => (p.s || 1) * (0.8 + rnd() * 0.45));
    /* one instanced batch per map cell, so whole groves are frustum-culled (main pass and shadow pass) */
    const CS = o.far ? 60 : 70, cells = new Map(); list.forEach((p, i) => { const key = Math.floor((p.x + 400) / CS) + ':' + Math.floor((p.z + 400) / CS); (cells.get(key) || cells.set(key, []).get(key)).push(i); });
    g.scene.traverse((m) => {
      if (!m.isMesh) return; base.copy(m.matrixWorld);
      if (m.material.map) m.material.map.anisotropy = 4; m.material.alphaTest = m.material.alphaTest || (m.material.transparent ? 0.5 : 0); m.material.transparent = false; if (m.material.alphaTest) m.material.side = THREE.DoubleSide;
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
  const grass = scatter(lowFx ? 500 : 1300, (x, z, h) => h < 30 && clear(x, z, 1)), flowers = scatter(lowFx ? 80 : 260, (x, z, h) => h < 26 && clear(x, z, 1)), ferns = scatter(lowFx ? 60 : 200, (x, z, h) => h < 30 && clear(x, z, 1));
  const wild = (x, z) => clear(x, z, 1.5) && !SITES.some(o => Math.hypot(x - o.x, z - o.z) < o.r);
  const dead = scatter(lowFx ? 8 : 15, (x, z, h) => h > 6 && wild(x, z)), plants = scatter(lowFx ? 60 : 170, (x, z, h) => h < 28 && clear(x, z, 1)), shrooms = scatter(lowFx ? 30 : 110, (x, z, h) => h < 30 && wild(x, z)), pebbles = scatter(lowFx ? 80 : 240, (x, z) => clear(x, z, 0.5));
  world.ready = Promise.all([townReady, propsReady, place('DeadTree_2', dead, 9, { collide: 0.7 }), place('Plant_7_Big', plants, 1.1, { noShadow: true, far: 150 }), place('Mushroom_Common', shrooms, 0.5, { noShadow: true, far: 120 }), place('Pebble_Round_3', pebbles, 0.35, { noShadow: true, far: 120 }),
    place('Pine_1', pines[0], 11, { collide: 0.5, sink: 0.25 }), place('Pine_3', pines[1], 12.5, { collide: 0.5, sink: 0.25 }),
    place('CommonTree_1', leafy[0], 9, { collide: 0.5, sink: 0.25 }), place('CommonTree_3', leafy[1], 10, { collide: 0.5, sink: 0.25 }),
    place('Rock_Medium_1', rocks[0], 2.2, { collide: 1.2, sink: 0.3 }), place('Rock_Medium_2', rocks[1], 2.8, { collide: 1.4, sink: 0.3 }), place('Rock_Medium_3', rocks[2], 1.8, { collide: 1.1, sink: 0.3 }),
    place('Bush_Common', bushes[0], 1.0, { sink: 0.08, far: 170 }), place('Bush_Common_Flowers', bushes[1], 1.0, { sink: 0.08, far: 170 }),
    place('Grass_Common_Tall', grass, 0.8, { noShadow: true, far: 85 }), place('Flower_3_Group', flowers, 0.7, { noShadow: true, far: 90 }), place('Fern_1', ferns, 0.9, { noShadow: true, far: 150 })
  ]);

  /* ----- clouds + floating islands (decor) ----- */
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x8fa6c4, emissiveIntensity: 0.35 });
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group(), n = 3 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(rr(10, 22), 1), cloudMat); s.position.set(k * 16 - n * 8, rr(-3, 4), rr(-8, 8)); s.scale.y = 0.55; g.add(s); }
    const a = rnd() * 6.28, r = rr(120, 520); g.position.set(Math.cos(a) * r, rr(150, 240), Math.sin(a) * r); g.visible = false; clouds.push(g);
  }
  const fiTop = new THREE.MeshLambertMaterial({ color: 0x58c94a, flatShading: true }), fiRock = new THREE.MeshLambertMaterial({ color: 0x77708f, flatShading: true });
  const floaters = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group(), R = rr(9, 18);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.9, 2.4, 9), fiTop);
    const bot = new THREE.Mesh(new THREE.ConeGeometry(R * 0.92, R * 1.5, 8), fiRock); bot.rotation.x = Math.PI; bot.position.y = -R * 0.75 - 1.2;
    g.add(top, bot);
    for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.ConeGeometry(1.8, 5, 6), new THREE.MeshLambertMaterial({ color: 0x2f8f47, flatShading: true })); t.position.set(rr(-R, R) * 0.5, 3.6, rr(-R, R) * 0.5); g.add(t); }
    const a = i / 7 * 6.28 + 0.4, r = rr(170, 300); g.position.set(Math.cos(a) * r, rr(70, 130), Math.sin(a) * r); g.userData.y0 = g.position.y; g.userData.ph = rnd() * 6;
    scene.add(g); floaters.push(g);
  }

  /* ----- storm wall ----- */
  const stormMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT; varying vec2 vUv;
      void main(){
        float a = vUv.x * 6.2831853;
        float w = sin(a*24.0 + uT*1.3 + sin(vUv.y*30.0 - uT*2.0)*1.4)*0.5+0.5;
        float l = pow(sin(a*46.0 - uT*3.0 + vUv.y*26.0)*0.5+0.5, 14.0);
        float fade = smoothstep(1.0,0.25,vUv.y) * (0.35 + 0.65*smoothstep(0.0,0.08,vUv.y));
        vec3 c = mix(vec3(0.48,0.16,1.0), vec3(1.0,0.17,0.84), w) + vec3(0.2,0.95,1.0)*l;
        gl_FragColor = vec4(c, (0.07 + 0.13*w + l*0.22) * fade);
      }`
  });
  const storm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 190, 96, 1, true), stormMat);
  storm.position.y = 80; storm.renderOrder = 5; scene.add(storm);
  world.storm = storm;

  world.update = (t, dt) => {
    for (const f of lmTicks) f(t);
    coin.rotation.y = t * 0.9; coin.position.y = TOWN_Y + 17 + Math.sin(t * 1.3) * 0.6;
    stormMat.uniforms.uT.value = t; skyMat.uniforms.uT.value = t; waterMat.uniforms.uT.value = t;
    for (const c of clouds) { c.position.x += dt * 2.2; if (c.position.x > 640) c.position.x = -640; }
    for (const f of floaters) f.position.y = f.userData.y0 + Math.sin(t * 0.5 + f.userData.ph) * 3;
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
    if (onRoad(wx, wz, 1.5)) { r = 70; gg = 72; b = 90; } else if (h > 2 && onPath(wx, wz, 0)) { r = 176; gg = 150; b = 104; }
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = '#ffd23a'; for (const o of SITES) { const px = (o.x / R / 2 + 0.5) * size, py = (o.z / R / 2 + 0.5) * size, q = o.main ? 3 : 2; g.fillRect(px - q, py - q, q * 2, q * 2); }
  return c;
}
export const MAP_R = 300;
