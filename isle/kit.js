/* Rolln Island — building blocks: shared light uniforms, patched materials and a small mesh builder
   that melts hundreds of coloured shapes into one draw call per area. */
import * as THREE from 'three';
import { HALF_X, Z0, Z1 } from './shared.js';

export const U = { uTime: { value: 0 }, uNight: { value: 0 }, uLamp: { value: null }, uNoise: { value: null }, uFlash: { value: new THREE.Color(0, 0, 0) }, uCloud: { value: 1 } };

function noiseTexture(S = 256) {
  let s = 71237; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, d = new Uint8Array(S * S * 4);
  [[4, 6], [8, 4], [32, 3], [6, 2]].forEach(([per0, oct], ch) => {
    const out = new Float32Array(S * S); let amp = 0.5, per = per0;
    for (let o = 0; o < oct; o++) {
      const g = Float32Array.from({ length: per * per }, rnd);
      for (let y = 0; y < S; y++) { const fy = y / S * per, y0 = Math.floor(fy), v = fy - y0, sv = v * v * (3 - 2 * v), a = y0 * per, b = ((y0 + 1) % per) * per; for (let x = 0; x < S; x++) { const fx = x / S * per, x0 = Math.floor(fx), u = fx - x0, su = u * u * (3 - 2 * u), q = (x0 + 1) % per; out[y * S + x] += amp * ((g[a + x0] * (1 - su) + g[a + q] * su) * (1 - sv) + (g[b + x0] * (1 - su) + g[b + q] * su) * sv); } }
      amp *= 0.5; per *= 2;
    }
    let lo = 9, hi = -9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < out.length; i++) d[i * 4 + ch] = (out[i] - lo) / (hi - lo) * 255;
  });
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 1; t.needsUpdate = true; return t;
}
U.uNoise.value = noiseTexture();

/* evening light: a picture of every lamp's glow seen from above, read by all materials at once */
const LW = 480, LH = 400, lampCv = document.createElement('canvas'); lampCv.width = LW; lampCv.height = LH; const lampC = lampCv.getContext('2d'); lampC.fillStyle = '#000'; lampC.fillRect(0, 0, LW, LH); lampC.globalCompositeOperation = 'lighter';
export const HALOS = [];
export function lamp(x, z, r, color, y = 0, size = 0) {
  const px = (x + HALF_X) / (2 * HALF_X) * LW, pz = (z - Z0) / (Z1 - Z0) * LH, k = LW / (2 * HALF_X), c = new THREE.Color(color), g = lampC.createRadialGradient(px, pz, 0, px, pz, r * k), s = c.getStyle().replace('rgb', 'rgba');
  g.addColorStop(0, s.replace(')', ',0.95)')); g.addColorStop(0.35, s.replace(')', ',0.42)')); g.addColorStop(1, s.replace(')', ',0)')); lampC.fillStyle = g; lampC.fillRect(px - r * k, pz - r * k, r * k * 2, r * k * 2); if (size) HALOS.push([x, y, z, size, c]);
}
export const bakeLamps = () => { const t = new THREE.CanvasTexture(lampCv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; U.uLamp.value = t; };
U.uLamp.value = new THREE.CanvasTexture(lampCv);

export const HEAD = `varying vec3 vW; uniform float uTime, uNight, uCloud; uniform sampler2D uLamp, uNoise; uniform vec3 uFlash;
vec2 mapUv(vec2 p){ return vec2((p.x + ${HALF_X.toFixed(1)}) / ${(2 * HALF_X).toFixed(1)}, (p.y - ${Z0.toFixed(1)}) / ${(Z1 - Z0).toFixed(1)}); }
float cloudShade(vec2 p){ float c = texture2D(uNoise, p * 0.0042 + uTime * vec2(0.0022, 0.0011)).r; return mix(1.0, 0.7, smoothstep(0.54, 0.72, c) * uCloud * (1.0 - uNight)); }
`;
/* whatever stands between the camera and the player opens up around them */
U.uCutT = { value: new THREE.Vector3() }; U.uCutR = { value: 0 };
const CUT = `if (uCutR > 0.0 && vW.y > uCutT.y + 0.3) { vec3 ax = uCutT - cameraPosition; float L = length(ax); ax /= L; vec3 q = vW - cameraPosition; float t = dot(q, ax), d = length(q - ax * t); if (t < L - 1.0 && d < uCutR && smoothstep(uCutR * 0.72, uCutR, d) <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }\n`;
export function patch(m, { cut = true, wind = 0, body = '', head = '', lampK = 0.8 } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, m.userData.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (wind ? `{ float w = smoothstep(0.3, 6.0, position.y) * ${wind.toFixed(2)};
        #ifdef USE_INSTANCING
        vec2 ip = instanceMatrix[3].xz;
        #else
        vec2 ip = vec2(0.0);
        #endif
        transformed.x += sin(uTime * 1.25 + ip.x * 0.2 + ip.y * 0.13) * w + sin(uTime * 4.1 + position.x * 2.0 + ip.x) * w * 0.16; transformed.z += cos(uTime * 1.05 + ip.y * 0.21) * w * 0.7; transformed.y += sin(uTime * 3.3 + position.z * 1.7 + ip.y) * w * 0.12; }` : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        vW = (modelMatrix * wp4).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCutT; uniform float uCutR;\n' + HEAD + head).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + (cut ? CUT : ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + body + '\ndiffuseColor.rgb *= cloudShade(vW.xz);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (texture2D(uLamp, mapUv(vW.xz)).rgb * uNight * ${lampK.toFixed(2)} * (1.0 - 0.1 * clamp(vW.y - 1.0, 0.0, 7.0)) + uFlash);`);
  };
  m.customProgramCacheKey = () => 'isle' + cut + wind + lampK + body.length + head.length; return m;
}
export const M = {
  solid: patch(new THREE.MeshLambertMaterial({ vertexColors: true })),
  plant: patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { wind: 0.3 }),
  gloss: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 })),
};
M.held = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 }), { cut: false }); /* in somebody's hands: never see-through */
/* things that light up in the evening */
M.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
M.glow.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wp4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwp4 = instanceMatrix * wp4;\n#endif\nvW = (modelMatrix * wp4).xyz; }'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 uCutT; uniform float uCutR; uniform float uNight;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + CUT).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.62, 1.75, uNight);'); };

/* a box with soft edges: 108 triangles, smooth normals */
export function rbox(w, h, d, r = 0.06) {
  if (r < 0.025) return new THREE.BoxGeometry(w, h, d); /* too small to see the rounding */ r = Math.min(r, w / 2, h / 2, d / 2); const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, s = [w, h, d], v = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < p.count; i++) { let L = 0; for (let k = 0; k < 3; k++) { const a = p.getComponent(i, k), inn = s[k] / 2 - r; v[k] = Math.sign(a) * inn; q[k] = Math.abs(a) > 0.4 ? Math.sign(a) * r : 0; L += q[k] * q[k]; } L = Math.sqrt(L) || 1; for (let k = 0; k < 3; k++) { p.setComponent(i, k, v[k] + q[k] / L * r); n.setComponent(i, k, q[k] / L); } }
  return g;
}
export const cyl = (r0, r1, h, n = 14) => new THREE.CylinderGeometry(r0, r1, h, n);
export const ball = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);
export const cone = (r, h, n = 14) => new THREE.ConeGeometry(r, h, n);
export const torus = (R, r, a = 8, b = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, a, b, arc);
export const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
export function hip(w, h, d, e = 0) { /* four-sided roof; e = length of the ridge */
  const a = w / 2, b = d / 2, r = e / 2, v = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-r, h, 0], [r, h, 0]], f = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5], [2, 1, 5], [0, 3, 4], [0, 1, 2], [0, 2, 3]], p = []; for (const t of f) for (const i of t) p.push(...v[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}

const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _c = new THREE.Color(), _c2 = new THREE.Color();
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.st = [new THREE.Matrix4()]; }
  get top() { return this.st[this.st.length - 1]; }
  at(x, y, z, ry, fn, s = 1) { _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.setScalar(s)); this.st.push(this.top.clone().multiply(_m)); fn(this); this.st.pop(); return this; }
  /* color at the top, shade = how dark the bottom gets */
  put(g, color, x = 0, y = 0, z = 0, o = {}) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)), _s.set(o.sx || 1, o.sy || 1, o.sz || 1)); const m = this.top.clone().multiply(_m); _n.getNormalMatrix(m);
    const P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3, sh = o.shade ?? 0.22; let lo = 1e9, hi = -1e9; for (let i = 0; i < P.count; i++) { const v = P.getY(i); if (v < lo) lo = v; if (v > hi) hi = v; }
    _c.set(color); if (o.to) _c2.set(o.to);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i); const t = hi > lo ? (_v.y - lo) / (hi - lo) : 1, k = 1 - sh * (1 - t) * (1 - t), b = o.to ? t : 0; _v.applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z);
      if (o.to) this.c.push((_c2.r + (_c.r - _c2.r) * b) * k, (_c2.g + (_c.g - _c2.g) * b) * k, (_c2.b + (_c.b - _c2.b) * b) * k); else this.c.push(_c.r * k, _c.g * k, _c.b * k);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(base + i); return this;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
  mesh(mat = M.solid, cast = true, recv = true) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; return m; }
}
export const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
