/* Sky, sun, ocean and everything far away. Sky = CC0 photo panorama whose clouds drift, plus our own sun, light shafts and rain curtains.
   const S = await initSky(renderer, scene, tier);  S.tick(dt, camera);  S.sun = direction to the sun;  S.setHull({x0,x1,z0,z1}) for foam and wake */
import * as THREE from 'three';
import { MU } from './mats.js';

const ASSET = new URL('./assets/', import.meta.url).href;
export const SUN = new THREE.Vector3(.80, .47, .44).normalize();       // low, from port ahead: the island and the people are lit from the side
export const SUN_COLOR = new THREE.Color(1, .80, .56);
const az = Math.atan2(SUN.z, SUN.x);
export const SU = { tSky: { value: null }, tMini: { value: null }, uT: { value: 0 }, uSun: { value: SUN }, uSunC: { value: SUN_COLOR }, uNoise: MU.uNoise, tWave: { value: null }, uHull: { value: new THREE.Vector4(-26.5, 24, -170, 150) }, uEnv: { value: 0 } };

/* reading the panorama: the file holds c / (1 + c) so that bright clouds survive 8 bits */
const SKY = `uniform sampler2D tSky, tMini, uNoise; uniform float uT, uEnv; uniform vec3 uSun, uSunC;
vec2 suv(vec3 d){ return vec2(fract((atan(d.z, d.x) - ${az.toFixed(4)}) / 6.2831853 + 0.60107), clamp(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, 0.006, 0.994)); }
vec3 unpack(vec3 s){ s = pow(s, vec3(2.2)); return s / (1.03 - s) * 1.8; }
/* storm grade: deeper dark clouds, cool shade, warm side towards the sun */
vec3 grade(vec3 c, float m){ float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(vec3(l), c, 1.28); c *= mix(0.62, 1.12, smoothstep(0.45, 1.35, l)); return c * mix(vec3(0.90, 0.97, 1.06), vec3(1.22, 1.02, 0.80), m); }
vec3 glow(float m){ float a = max(m, 0.0); return uSunC * (0.95 * pow(a, 14.0) + 0.22 * pow(a, 3.0)); }
vec3 skyLow(vec3 d){ float m = dot(d, uSun); return grade(unpack(texture2D(tMini, suv(d)).rgb), pow(max(m * 0.5 + 0.5, 0.0), 3.0)) + glow(m); }
`;
const DOME = SKY + `varying vec3 vD;
vec3 drift(vec3 d, float k){ float h = max(d.y, 0.0) + 0.10; vec2 p = d.xz / h + vec2(0.55, 0.83) * k; return normalize(vec3(p.x * h, d.y, p.y * h)); }
void main(){
  vec3 d = normalize(vD); float m = dot(d, uSun);
  if (uEnv > 0.5 && d.y < -0.02) { gl_FragColor = vec4(mix(vec3(0.20, 0.20, 0.20), vec3(0.34, 0.29, 0.23), 0.5 + 0.5 * m), 1.0); return; }
  /* two copies slide along the wind and hand over to each other, so the clouds never stop and never jump */
  float a = fract(uT / 74.0), b = fract(a + 0.5); vec2 j = (fract(sin(vec2(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)), dot(gl_FragCoord.xy, vec2(39.346, 11.135)))) * 43758.5453) - 0.5) * vec2(2.2 / 3072.0, 1.8 / 768.0); /* the jitter hides the steps of the 8 bit file */
  vec3 c1 = texture2D(tSky, suv(drift(d, (a - 0.5) * 0.17)) + j).rgb, c2 = texture2D(tSky, suv(drift(d, (b - 0.5) * 0.17)) - j).rgb;
  vec3 c = unpack(mix(c1, c2, abs(a * 2.0 - 1.0)));
  float h = max(d.y, 0.0) + 0.10; vec2 q = d.xz / h; float n1 = texture2D(uNoise, q * 0.021 + uT * 0.0007).r, n2 = texture2D(uNoise, q * 0.11 + uT * 0.0016).g;
  /* a second, lower and faster deck of ragged storm cloud, thin where the sun breaks through */
  float cov = smoothstep(0.47, 0.80, n1 * 0.72 + n2 * 0.38 - 0.13 * smoothstep(0.4, 1.0, m)) * smoothstep(0.02, 0.2, d.y), lit = texture2D(uNoise, (q + uSun.xz * 0.22) * 0.021 + uT * 0.0007).r;
  c = grade(c, pow(max(m * 0.5 + 0.5, 0.0), 3.0)); vec3 low = mix(vec3(0.30, 0.34, 0.41), vec3(0.98, 0.93, 0.88), clamp((n1 - lit) * 2.6 + 0.32 + 0.25 * n2, 0.0, 1.0)); low += uSunC * pow(max(m, 0.0), 6.0) * 0.55 * (1.0 - cov); c = mix(c, low, cov * 0.72);
  float open = 1.0 - 0.75 * cov; c += glow(m) * open;
  if (uEnv < 0.5) {
    c += uSunC * (22.0 * smoothstep(0.99984, 0.99992, m) + 3.2 * pow(max(m, 0.0), 900.0) + 1.1 * pow(max(m, 0.0), 120.0)) * open;
    /* shafts: light and shade by the angle around the sun */
    if (m > 0.3) { vec3 e1 = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), e2 = cross(e1, uSun); float an = atan(dot(d, e1), dot(d, e2)); float s = texture2D(uNoise, vec2(an * 0.9549297, uT * 0.0022)).g * texture2D(uNoise, vec2(an * 0.3183099 + 0.3, uT * 0.0013)).r; c += uSunC * smoothstep(0.24, 0.55, s) * smoothstep(0.45, 0.93, m) * (1.0 - smoothstep(0.93, 1.0, m)) * 0.5; }
    /* rain under the far clouds */
    float ra = atan(d.z, d.x), rn = smoothstep(0.56, 0.74, texture2D(uNoise, vec2(ra * 0.3183099 + uT * 0.0004, 0.31)).r) * (1.0 - smoothstep(0.03, 0.17, d.y)) * (1.0 - smoothstep(0.55, 0.9, m)); float st = texture2D(uNoise, vec2(ra * 3.0239439 + d.y * 1.3, d.y * 0.6 + uT * 0.004)).g; c = mix(c, vec3(0.36, 0.41, 0.48) * (0.86 + 0.28 * st), rn * 0.72);
  }
  if (uEnv > 0.5) c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.55);
  gl_FragColor = vec4(min(c, vec3(24.0)), 1.0);
}`;

/* one tile of sea surface: rg slope, b height, a foam chance; summed from 56 waves on the graphics card */
const WAVE = `uniform float uSeed; vec2 h2(float n){ return fract(sin(vec2(n * 12.9898, n * 78.233)) * 43758.5453); }
void main(){ vec2 u = gl_FragCoord.xy / 512.0; float h = 0.0, e = 0.0; vec2 s = vec2(0.0);
  for (int i = 0; i < 56; i++) { float f = float(i); vec2 r = h2(f + 1.7), r2 = h2(f + 91.3); float len = 1.0 + pow(f / 55.0, 1.8) * 38.0, an = 0.9 + (r.x - 0.5) * 2.3; vec2 k = floor(vec2(cos(an), sin(an)) * len + 0.5); if (dot(k, k) < 0.5) k = vec2(1.0, 0.0); float L = length(k), A = 1.0 / pow(L, 1.42), p = dot(k, u) * 6.2831853 + r2.x * 6.2831853, sn = sin(p); h += A * (1.0 - 2.0 * pow(0.5 - 0.5 * sn, 1.35)); s += A * k * cos(p) * (1.35 * pow(0.5 - 0.5 * sn + 1e-4, 0.35)); e += A * A * 0.5; }
  gl_FragColor = vec4(s * 0.055 + 0.5, h / sqrt(e) * 0.16 + 0.5, smoothstep(0.9, 2.4, h / sqrt(e))); }`;
const G4 = [[.62, .78, 74, .50], [.93, .37, 41, .30], [-.2, .98, 27, .17], [.99, -.1, 17, .09]];   // direction, length, height of the big swell
const SEA_V = `uniform vec3 uCam; uniform float uT; uniform vec4 uHull; varying vec3 vP; varying float vH;
void main(){ vec3 p = vec3(position.x + uCam.x, -17.0, position.z + uCam.z); float d = length(position.xz), f = exp(-d / 420.0), y = 0.0; vec2 q = vec2(p.x, p.z + uT * 7.0);
  ${G4.map(([x, z, l, a]) => `{ float k = ${(6.28318 / l).toFixed(5)}, w = dot(q, vec2(${x.toFixed(2)}, ${z.toFixed(2)})) * k - uT * ${Math.sqrt(9.8 * 6.28318 / l).toFixed(4)}; y += ${a.toFixed(2)} * sin(w); p.xz += vec2(${x.toFixed(2)}, ${z.toFixed(2)}) * ${(a * .7).toFixed(3)} * cos(w) * f; }`).join('\n  ')}
  p.y += y * f; vH = y * f; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const SEA_F = SKY + `uniform sampler2D tWave; uniform vec3 uCam; uniform vec4 uHull; varying vec3 vP; varying float vH;
void main(){
  vec3 e = uCam - vP; float D = length(e); vec3 V = e / D; vec2 w = vec2(vP.x, vP.z + uT * 7.0);
  vec4 a = texture2D(tWave, w / 67.0 + uT * vec2(-0.012, -0.017)), b = texture2D(tWave, vec2(w.y, -w.x) / 23.0 + uT * vec2(0.03, -0.022)), c = texture2D(tWave, w / 7.3 + uT * vec2(-0.05, -0.07)); 
  vec2 s = (a.rg - 0.5) * 1.25 + (vec2(-b.g, b.r) + vec2(0.5, -0.5)) * 1.0 + (c.rg - 0.5) * 0.7 * exp(-D / 90.0); s *= mix(1.0, 0.42, smoothstep(60.0, 900.0, D));
  /* the hull presses the water aside */
  float zc = (uHull.z + uHull.w) * 0.5, hz = (uHull.w - uHull.z) * 0.5, hx = (uHull.y - uHull.x) * 0.5, X = abs(vP.x - (uHull.x + uHull.y) * 0.5), Z = vP.z - zc, tp = hx * (1.0 - 0.96 * smoothstep(0.55, 1.0, Z / hz)); vec2 bx = vec2(X - tp, abs(Z) - hz); float sd = length(max(bx, 0.0)) + min(max(bx.x, bx.y), 0.0);
  float nf = b.b * 0.5 + c.b * 0.5, fo = texture2D(uNoise, w * 0.09).b * 0.5 + texture2D(uNoise, w * vec2(0.36, 0.23)).g * 0.6;
  float back = hz - Z, foam = 0.95 * exp(-max(sd, 0.0) / 2.6) + 0.5 * exp(-max(sd, 0.0) / 11.0);
  { float l = X - hx * 0.1 - back * 0.30; foam += 0.85 * exp(-abs(l) / (1.6 + back * 0.035)) * exp(-back / 130.0) * step(0.0, back); }
  { float st = -hz - Z; if (st > 0.0) foam += (1.0 - smoothstep(hx * 0.72, hx * 1.05 + st * 0.05, X)) * exp(-st / 420.0) * 0.8; }
  foam = smoothstep(0.42, 1.0, foam * 0.85 + fo * 0.62 * step(0.02, foam) - 0.12) ; float cap = smoothstep(0.60, 0.95, a.a * 0.62 + b.a * 0.35 + vH * 0.24 + (fo - 0.5) * 0.7); foam = max(foam, cap * 0.85 * exp(-D / 900.0));
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y)); float nv = max(dot(N, V), 0.0), fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0); fr *= mix(1.0, 0.62, smoothstep(40.0, 700.0, D)); vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.03; 
  vec3 sky = skyLow(normalize(R)); float up = clamp(vH * 0.7 + (a.b - 0.5) * 1.1 + 0.4, 0.0, 1.0), th = pow(max(dot(V, -vec3(uSun.x, 0.0, uSun.z)), 0.0), 2.0);
  vec3 body = mix(vec3(0.010, 0.040, 0.056), vec3(0.030, 0.125, 0.130), up * (0.45 + 0.55 * th)); vec3 col = mix(body, sky, fr);
  vec3 H = normalize(V + uSun); float nh = max(dot(N, H), 0.0); col += uSunC * (pow(nh, 420.0) * 26.0 + pow(nh, 60.0) * 0.55) * exp(-D / 5000.0);
  vec3 fc = vec3(0.70, 0.76, 0.80) * (0.62 + 0.55 * nf) + uSunC * 0.30 * nf; col = mix(col, fc, foam * (0.55 + 0.45 * nf));
  vec3 hz3 = skyLow(normalize(vec3(-V.x, 0.012, -V.z))); col = mix(col, hz3, 1.0 - exp(-pow(D / 2600.0, 1.4))); gl_FragColor = vec4(min(col, vec3(24.0)), 1.0);
}`;

const FULL = new THREE.BufferGeometry(); FULL.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
function bake(rd, w, h, fragmentShader, uniforms, o) { const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, ...o }), m = new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader, depthTest: false, depthWrite: false }), q = new THREE.Mesh(FULL, m), old = rd.getRenderTarget(); q.frustumCulled = false; rd.setRenderTarget(rt); rd.render(q, new THREE.Camera()); rd.setRenderTarget(old); m.dispose(); return rt.texture; }

/* rings of water around the camera, fine near and coarse far */
function seaGeo(seg, rings) {
  const p = [0, 0, 0], ix = []; let r = 5; const g = Math.pow(7500 / 5, 1 / (rings - 1));
  for (let i = 0; i < rings; i++, r *= g) for (let j = 0; j < seg; j++) { const a = (j + (i & 1) * .5) / seg * Math.PI * 2; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let j = 0; j < seg; j++) ix.push(0, 1 + (j + 1) % seg, 1 + j);
  for (let i = 0; i + 1 < rings; i++) for (let j = 0; j < seg; j++) { const a = 1 + i * seg + j, b = 1 + i * seg + (j + 1) % seg, c = a + seg, d = b + seg; if (i & 1) ix.push(a, d, c, a, b, d); else ix.push(a, b, c, b, d, c); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); return G;
}
/* far warships of the group: grey shapes in the haze */
function escorts() {
  const pos = [], nor = [], box = (o, x, y, z, w, h, l, tw = 1, tl = 1) => { const b = new THREE.BoxGeometry(w, h, l).toNonIndexed(), P = b.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) { P.setX(i, P.getX(i) * tw); P.setZ(i, P.getZ(i) * tl); } b.computeVertexNormals(); b.translate(x, y, z).applyMatrix4(o); pos.push(...b.attributes.position.array); nor.push(...b.attributes.normal.array); };
  for (const [x, z, h, k] of [[620, 760, .1, 1], [-980, 520, -.12, 1.1], [-520, -1350, .05, 1], [1500, -500, .2, 1.25]]) {
    const o = new THREE.Matrix4().compose(new THREE.Vector3(x, -17, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h), new THREE.Vector3(k, k, k));
    box(o, 0, 4, -6, 17, 8, 130, 1.12, 1); box(o, 0, 5, 68, 9, 8, 26, 1.3, 1.25); box(o, 0, 12, 22, 15, 9, 24, .8, .85); box(o, 0, 19, 26, 11, 7, 13, .72, .8); box(o, 0, 11, -22, 13, 7, 30, .85, .9); box(o, 0, 19, -10, 7, 11, 10, .75, .7); box(o, 0, 18, -30, 7, 8, 9, .75, .7); box(o, 0, 32, 20, 1.6, 22, 1.8, .4, .4); box(o, 0, 33, 20, 9, .6, .8); box(o, 0, 28, 20, 6, 2.2, 2.5); box(o, 0, 9.4, 50, 4, 3, 6, .7, .7); box(o, 0, 10.4, 55, .6, .6, 7);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: SU, vertexShader: 'varying vec3 vP, vN; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
    fragmentShader: SKY + 'varying vec3 vP, vN; void main(){ vec3 V = vP - cameraPosition; float D = length(V); V /= D; float l = max(dot(normalize(vN), uSun), 0.0); vec3 c = vec3(0.16, 0.18, 0.20) * (0.55 + 0.35 * vN.y) + vec3(0.30, 0.31, 0.32) * uSunC * l * 1.5; c *= 0.88 + 0.12 * step(0.45, fract(vP.y / 3.0)); vec3 h = skyLow(normalize(vec3(V.x, 0.02, V.z))); gl_FragColor = vec4(mix(c, h, 1.0 - exp(-D / 1500.0)), 1.0); }' })); m.frustumCulled = false; m.name = 'escorts'; return m;
}
/* gulls that circle the ship: the wings beat in the vertex shader */
function gulls(n) {
  const g = new THREE.InstancedBufferGeometry(), v = [0, 0, .28, .05, 0, -.05, -.05, 0, -.05, 0, 0, -.32, .05, 0, -.05, -.05, 0, -.05], tip = [0, 0, 0, 0, 0, 0];
  for (const s of [1, -1]) { v.push(.03 * s, 0, .1, .03 * s, 0, -.09, .34 * s, 0, .1, .03 * s, 0, -.09, .34 * s, 0, -.04, .34 * s, 0, .1, .34 * s, 0, .1, .34 * s, 0, -.04, .74 * s, 0, -.1); tip.push(0, 0, 1, 0, 1, 1, 1, 1, 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); const k = new Float32Array(n * 4); for (let i = 0; i < n; i++) k.set([(i * .618) % 1, (i * .381 + .2) % 1, (i * .271 + .5) % 1, (i * .733) % 1], i * 4); g.setAttribute('aK', new THREE.InstancedBufferAttribute(k, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: SU, vertexShader: `attribute float aTip; attribute vec4 aK; uniform float uT; varying float vS; void main(){ float sp = 0.16 + 0.1 * aK.y, dir = aK.w > 0.5 ? 1.0 : -1.0, a = (uT * sp + aK.x * 6.2832) * dir, R = 16.0 + 34.0 * aK.z; vec3 c = vec3((aK.y - 0.5) * 60.0 + cos(a) * R, 9.0 + 17.0 * aK.w + 2.5 * sin(uT * 0.3 + aK.x * 9.0), (aK.x - 0.5) * 120.0 + sin(a) * R); vec3 f = vec3(-sin(a), 0.0, cos(a)) * dir, r = vec3(f.z, 0.0, -f.x); float gl = smoothstep(-0.2, 0.5, sin(uT * 0.45 + aK.z * 20.0)), w = sin(uT * 7.5 + aK.x * 40.0) * gl; vec3 q = position * 1.5; float s = sign(q.x); q.y += aTip * (0.10 + 0.17 * w) * 1.3 - step(1.5, aTip) * (0.14 - 0.1 * w); float bank = 0.42 * dir; vec3 up = vec3(0.0, 1.0, 0.0) * cos(bank) + r * sin(bank) * -1.0, rr = r * cos(bank) + vec3(0.0, 1.0, 0.0) * sin(bank); vS = aTip; gl_Position = projectionMatrix * viewMatrix * vec4(c + rr * q.x + up * q.y + f * q.z, 1.0); }`,
    fragmentShader: 'varying float vS; void main(){ gl_FragColor = vec4(mix(vec3(0.78, 0.76, 0.74), vec3(0.16, 0.17, 0.19), smoothstep(1.3, 1.75, vS)), 1.0); }' })); m.frustumCulled = false; m.name = 'gulls'; return m;
}

export async function initSky(rd, scene, tier = 2) {
  const img = await createImageBitmap(await (await fetch(ASSET + 'sky_pano.webp')).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(img); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; rd.initTexture(t); SU.tSky.value = t; img.close?.();
  SU.tMini.value = bake(rd, 256, 64, 'uniform sampler2D t; void main(){ vec2 u = gl_FragCoord.xy / vec2(256.0, 64.0); vec4 s = vec4(0.0); for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) s += texture2D(t, u + (vec2(float(x), float(y)) / 6.0 - 0.42) * vec2(1.6 / 256.0, 1.6 / 64.0)); gl_FragColor = s / 36.0; }', { t: { value: t } }, { wrapS: THREE.RepeatWrapping });
  SU.tWave.value = bake(rd, 512, 512, WAVE, {}, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: tier > 1 ? 8 : 2 });
  const domeMat = new THREE.ShaderMaterial({ uniforms: SU, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 50.0, 1.0); gl_Position = p.xyww; }', fragmentShader: DOME });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), domeMat); dome.frustumCulled = false; dome.renderOrder = 90; dome.name = 'sky';
  const uCam = { value: new THREE.Vector3() }, sea = new THREE.Mesh(seaGeo(tier > 1 ? 112 : 72, tier > 1 ? 84 : 56), new THREE.ShaderMaterial({ uniforms: { ...SU, uCam }, vertexShader: SEA_V, fragmentShader: SEA_F })); sea.frustumCulled = false; sea.renderOrder = 80; sea.name = 'sea';
  const birds = gulls(tier > 0 ? 16 : 8), far = escorts(); birds.renderOrder = 60; far.renderOrder = 70; const group = new THREE.Group(); group.add(sea, dome, far, birds); scene.add(group); for (const o of group.children) o.matrixAutoUpdate = false;
  /* light from everywhere: the same sky with the deck below it */
  const pm = new THREE.PMREMGenerator(rd), es = new THREE.Scene(), ed = new THREE.Mesh(dome.geometry, new THREE.ShaderMaterial({ uniforms: { ...SU, uEnv: { value: 1 } }, side: THREE.BackSide, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 40.0, 1.0); }', fragmentShader: DOME })); ed.frustumCulled = false; es.add(ed);
  const env = pm.fromScene(es, 0, .1, 100).texture; pm.dispose(); ed.material.dispose();
  return { group, dome, sea, env, sun: SUN, setHull(h) { SU.uHull.value.set(h.x0, h.x1, h.z0, h.z1); }, tick(dt, cam) { SU.uT.value = (SU.uT.value + dt) % 7400; uCam.value.setFromMatrixPosition(cam.matrixWorld); } };
}
