/* Rolln Island — sand, grass, paths and the sea */
import * as THREE from 'three';
import { U, patch, HEAD } from './kit.js';
import { HALF_X, Z0, Z1, POND, POOL, PLAZA, FLOOR, BAR, FIRE, ISLET, COURT, inland, height, inPool } from './shared.js';

const W = 2 * HALF_X, D = Z1 - Z0, sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/* how grassy a place is, 0..1 (0.5 is the edge) */
export const grassy = (x, z) => {
  const isl = Math.hypot(x - ISLET.x, z - ISLET.z); if (isl < 22) return sm(12, 5, isl) * 0.8;
  let g = sm(5, 12, inland(x, z)); g *= 1 - sm(20, 27, z); g = Math.min(g, sm(0.5, 4, Math.hypot(x - POND.x, z - POND.z) - POND.r));
  g *= 1 - sm(4, 0, Math.max(Math.abs(x - POOL.x) - POOL.w / 2 - 3, Math.abs(z - POOL.z) - POOL.d / 2 - 3)); g *= sm(11, 15, Math.hypot(x - FIRE.x, z - FIRE.z)); g *= 1 - sm(3, 0, Math.max(Math.abs(x - COURT.x) - COURT.w / 2, Math.abs(z - COURT.z) - COURT.d / 2)); return g;
};
export const PATHS = [ /* width, then points */
  [5.2, -62, -18.5, -40, -19.5, 0, -19, 40, -19.5, 66, -17], [3.4, 0, -18, 0, 4], [3, 2, 6, 6, 14, 9, 20], [3, 6, 5, 16, 8, 24, 13], [3, -6, 6, -12, 9, -17, 10], [2.6, -54, 27.5, -34, 28.5, -12, 27.5, 9, 28.5, 28, 28, 42, 30, 50, 34], [2.8, -34, 27, -34, 36], [3, 66, -17, 76, -10, 82, -4], [2.6, -62, -18.5, -70, -14, -73, -9], [2.4, -28, -20, -30, -34, -10, -37, 0, -37, 22, -36, 28, -30, 22, -20], [2.4, -40, 16, -47, 18], [2.4, 9, 20, 9, 28], [2.6, 32, 20, 34, 28], [2.8, -52, 27.5, -60, 27, -65, 29],
];
export function makeGround() {
  const cw = 960, ch = 800, k = cw / W, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.fillRect(0, 0, cw, ch);
  c.save(); c.scale(k, k); c.translate(HALF_X, -Z0); c.filter = 'blur(3px)'; c.strokeStyle = c.fillStyle = '#fff'; c.lineCap = c.lineJoin = 'round';
  for (const [w, ...p] of PATHS) { c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length - 2; i += 2) c.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); c.lineTo(p[p.length - 2], p[p.length - 1]); c.stroke(); }
  const disc = (x, z, r) => { c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); }; disc(PLAZA.x, PLAZA.z, PLAZA.r); disc(BAR.x, BAR.z, 5.6); c.fillRect(POOL.x - POOL.w / 2 - 3.4, POOL.z - POOL.d / 2 - 5.2, POOL.w + 6.8, POOL.d + 10.6); c.fillRect(FLOOR.x - 9, 3, 18, 19); c.restore();
  const im = c.getImageData(0, 0, cw, ch), d = im.data; for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = (y * cw + x) * 4; d[i + 1] = d[i]; d[i] = grassy((x + 0.5) / k - HALF_X, (y + 0.5) / k + Z0) * 255; d[i + 3] = 255; }
  const ctl = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), cw, ch); ctl.magFilter = ctl.minFilter = THREE.LinearFilter; ctl.needsUpdate = true;

  const g = new THREE.PlaneGeometry(W, D, W, D).rotateX(-Math.PI / 2).translate(0, 0, (Z0 + Z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  /* sea floor far out is never seen: drop those triangles */
  const idx = []; for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i), b = g.index.getX(i + 1), e = g.index.getX(i + 2); if (Math.max(p.getY(a), p.getY(b), p.getY(e)) > -2.6) idx.push(a, b, e); } g.setIndex(idx);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }); mat.userData.uniforms = { uCtl: { value: ctl } };
  patch(mat, { cut: false, head: 'uniform sampler2D uCtl; vec3 sr(vec3 c){ return pow(c, vec3(2.2)); }', body: `
    vec2 p = vW.xz; if (abs(p.x - ${POOL.x.toFixed(1)}) < ${(POOL.w / 2).toFixed(1)} && abs(p.y - ${POOL.z.toFixed(1)}) < ${(POOL.d / 2).toFixed(1)}) discard;
    vec4 cm = texture2D(uCtl, mapUv(p)), n1 = texture2D(uNoise, p * 0.021), n2 = texture2D(uNoise, p * 0.13), n3 = texture2D(uNoise, p * 0.55); float h = vW.y;
    float grain = n3.b * 0.6 + n2.b * 0.4;
    float rip = sin(p.y * 5.2 + p.x * 1.1 + n2.r * 9.0) * 0.5 + 0.5;
    vec3 sand = mix(sr(vec3(0.99, 0.93, 0.80)), sr(vec3(0.94, 0.84, 0.66)), n1.r) * (0.9 + 0.2 * grain); sand *= 1.0 - 0.07 * rip * smoothstep(0.35, 0.7, n1.g);
    float wet = smoothstep(0.24 + n2.g * 0.1, 0.02, h); sand = mix(sand, sand * vec3(0.66, 0.6, 0.55), wet);
    if (h < 0.0) { float dp = clamp(-h, 0.0, 3.0); vec2 q = p * 0.16; float a = texture2D(uNoise, q + uTime * vec2(0.018, 0.011)).g, b = texture2D(uNoise, q * 1.27 - uTime * vec2(0.013, 0.019)).g; float ca = pow(1.0 - abs(a - b), 14.0);
      sand = mix(sand, sr(vec3(0.86, 0.93, 0.83)), 0.4); sand += ca * vec3(0.5, 0.55, 0.42) * smoothstep(0.05, 0.5, dp) * smoothstep(3.0, 1.0, dp) * (1.0 - uNight * 0.85); float reef = smoothstep(0.6, 0.68, n1.r + (n2.g - 0.5) * 0.25) * smoothstep(0.7, 1.5, dp); sand = mix(sand, sr(vec3(0.28, 0.45, 0.38)) * (0.7 + 0.6 * n3.r), reef * 0.75); }
    float ge = cm.r + (n2.g - 0.5) * 0.34 + (n3.b - 0.5) * 0.2, gr = smoothstep(0.44, 0.54, ge);
    vec3 grass = mix(sr(vec3(0.36, 0.64, 0.26)), sr(vec3(0.60, 0.80, 0.33)), n1.g * 0.6 + n2.r * 0.4); grass *= 0.8 + 0.4 * grain; grass = mix(grass, sr(vec3(0.72, 0.79, 0.42)), smoothstep(0.62, 0.8, n1.b) * 0.35);
    vec3 col = mix(sand, grass, gr); col *= 1.0 - 0.2 * smoothstep(0.36, 0.44, ge) * (1.0 - gr);
    /* coral-stone paving */
    float pe = cm.g + (n3.b - 0.5) * 0.12, pv = smoothstep(0.42, 0.5, pe);
    vec2 u = p * vec2(0.92, 1.25); float row = floor(u.y); u.x += mod(row, 2.0) * 0.5 + fract(sin(row * 17.3) * 43.7) * 0.3; vec2 id = vec2(floor(u.x), row), f = fract(u); float rnd = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
    float edge = min(min(f.x, 1.0 - f.x) / 0.92, min(f.y, 1.0 - f.y) / 1.25), gap = smoothstep(0.02, 0.06, edge);
    vec3 stone = mix(sr(vec3(0.95, 0.87, 0.78)), sr(vec3(0.91, 0.76, 0.68)), rnd); stone = mix(stone, sr(vec3(0.86, 0.90, 0.88)), step(0.86, fract(rnd * 7.0))); stone *= 0.88 + 0.2 * grain; stone = mix(sr(vec3(0.74, 0.64, 0.52)), stone, gap);
    col = mix(col, stone, pv); col *= 1.0 - 0.25 * smoothstep(0.32, 0.42, pe) * (1.0 - pv);
    diffuseColor.rgb = col;` });
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1; /* after the props, so hidden ground is never shaded */ return m;
}

export const SEA = { uDeep: { value: new THREE.Color() }, uTint: { value: new THREE.Color(1, 1, 1) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uGlint: { value: new THREE.Color() } };
export function makeSea() {
  const w = 480, h = 400, a = new Uint16Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = THREE.DataUtils.toHalfFloat(height((x + 0.5) / w * W - HALF_X, (y + 0.5) / h * D + Z0));
  const t = new THREE.DataTexture(a, w, h, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...SEA, uH: { value: t } }, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: HEAD + `uniform sampler2D uH; uniform vec3 uTint, uSun, uGlint; vec3 sr(vec3 c){ return pow(c, vec3(2.2)); }
    void main(){ vec2 p = vW.xz; float t = uTime; vec4 n1 = texture2D(uNoise, p * 0.012 + t * 0.002); vec2 wv = texture2D(uNoise, p * 0.06 + t * vec2(0.012, 0.008)).rg + texture2D(uNoise, p * 0.11 - t * vec2(0.01, 0.015)).gr - 1.0;
      float hh = texture2D(uH, mapUv(p + wv * 0.5)).r, swell = 0.05 * sin(t * 0.9 + p.x * 0.11 + n1.r * 6.0), dp = -hh + swell; if (dp < -0.02) discard;
      vec3 c0 = sr(vec3(0.62, 0.98, 0.92)), c1 = sr(vec3(0.16, 0.84, 0.86)), c2 = sr(vec3(0.03, 0.56, 0.78)), c3 = sr(vec3(0.02, 0.33, 0.62));
      vec3 col = mix(c0, c1, smoothstep(0.0, 0.9, dp)); col = mix(col, c2, smoothstep(0.7, 2.3, dp + (n1.g - 0.5) * 0.9)); col = mix(col, c3, smoothstep(2.2, 4.1, dp + (n1.r - 0.5) * 1.4)); col *= 1.0 + wv.x * 0.28;
      float al = mix(0.34, 0.97, smoothstep(0.0, 2.3, dp));
      vec3 N = normalize(vec3(wv.x * 1.1, 1.0, wv.y * 1.1)), V = normalize(cameraPosition - vW), H = normalize(V + normalize(uSun)); float sp = pow(max(dot(N, H), 0.0), 160.0);
      float s1 = texture2D(uNoise, p * 0.31 + t * vec2(0.03, 0.02)).b, s2 = texture2D(uNoise, p * 0.27 - t * vec2(0.025, 0.03)).b, spark = smoothstep(0.78, 0.98, s1 * s2 * 1.75) * smoothstep(0.3, 1.2, dp);
      col *= cloudShade(p) * uTint; col += uGlint * (sp * 0.26 + spark * 0.2);
      /* foam: a lace edge that breathes, and two lines of breakers rolling in */
      float fn = texture2D(uNoise, p * 0.23 + t * 0.01).g * 0.6 + texture2D(uNoise, p * 0.7).b * 0.4;
      float edge = smoothstep(0.17, 0.02, dp + (fn - 0.5) * 0.16), ph = dp * 5.2 + t * 0.62 + n1.r * 5.0, br = smoothstep(0.86, 0.99, sin(ph)) * smoothstep(1.5, 0.25, dp) * smoothstep(0.36, 0.56, fn);
      float foam = clamp(max(edge, br * 0.85), 0.0, 1.0); col = mix(col, vec3(0.96) * mix(vec3(1.0), uTint, 0.85), foam); al = max(al, foam * 0.95);
      vec3 lm = texture2D(uLamp, mapUv(p + wv * 2.5)).rgb; col += lm * uNight * 0.38 * (0.55 + 0.9 * fn) + uFlash * 0.5 * (0.4 + spark);
      gl_FragColor = vec4(col, al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), mat); m.position.set(0, 0, 0); m.renderOrder = 1; return m;
}
export function makePool() {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...SEA }, vertexShader: 'varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: HEAD + `varying vec2 vU; uniform vec3 uTint, uGlint; void main(){ vec2 p = vW.xz; float t = uTime; float a = texture2D(uNoise, p * 0.1 + t * vec2(0.02, 0.012)).g, b = texture2D(uNoise, p * 0.13 - t * vec2(0.015, 0.02)).g, ca = pow(1.0 - abs(a - b), 16.0);
      vec3 col = mix(vec3(0.05, 0.62, 0.78), vec3(0.16, 0.85, 0.9), a); col = col * uTint * cloudShade(p) + ca * uGlint * 0.55; col += vec3(0.05, 0.55, 0.75) * uNight * (0.55 + ca * 1.3);
      gl_FragColor = vec4(col, 0.66 + ca * 0.2);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(POOL.w, POOL.d).rotateX(-Math.PI / 2), mat); m.position.set(POOL.x, 0.46, POOL.z); m.renderOrder = 1; return m;
}
export { inPool };
