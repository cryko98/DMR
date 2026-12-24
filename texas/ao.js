/* Rolln Texas — draws the town, then darkens the corners and the places where things touch */
import * as THREE from 'three';
import { Pass, FullScreenQuad } from '../game/vendor/post/Pass.js';
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class ScenePass extends Pass {
  constructor(scene, camera, samples) {
    super(); this.scene = scene; this.camera = camera; this.needsSwap = false; this.ao = true;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, samples }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.half = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.mA = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: this.rt.depthTexture }, uP: { value: new THREE.Vector4() }, uR: { value: new THREE.Vector2() } }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform highp sampler2D tD; uniform vec4 uP; uniform vec2 uR;
      float lz(vec2 u){ float d = texture2D(tD, u).x * 2.0 - 1.0; return 2.0 * uP.x * uP.y / (uP.y + uP.x - d * (uP.y - uP.x)); }
      vec3 vp(vec2 u){ float z = lz(u); return vec3((u * 2.0 - 1.0) * uP.zw * z, -z); }
      void main(){ vec3 p = vp(vUv); float z = -p.z; if (z > 130.0) { gl_FragColor = vec4(1.0); return; } vec3 l = p - vp(vUv - vec2(uR.x, 0.0)), r = vp(vUv + vec2(uR.x, 0.0)) - p, b = p - vp(vUv - vec2(0.0, uR.y)), t = vp(vUv + vec2(0.0, uR.y)) - p; vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, o = 0.0, R = mix(0.7, 2.6, clamp(z / 50.0, 0.0, 1.0)); vec2 k = min(vec2(0.16), R / (z * uP.zw * 2.0)); for (int i = 0; i < 12; i++) { float f = (float(i) + 0.5) / 12.0, an = a + float(i) * 2.39996; vec3 v = vp(vUv + vec2(cos(an), sin(an)) * k * f) - p; float d = length(v); o += max(0.0, dot(v, n) / (d + 1e-4) - 0.09) * smoothstep(R * 1.8, R * 0.4, d); } o = clamp(1.0 - o / 12.0 * 2.5, 0.0, 1.0); gl_FragColor = vec4(mix(o, 1.0, smoothstep(80.0, 130.0, z)), fract(z / 8.0), z / 140.0, 1.0); }` });
    this.mB = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: this.rt.texture }, tA: { value: this.half.texture }, uR: { value: new THREE.Vector2() }, uOn: { value: 1 } }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform sampler2D tC, tA; uniform vec2 uR; uniform float uOn;
      void main(){ vec4 c = texture2D(tC, vUv); if (uOn > 0.5) { vec4 m = texture2D(tA, vUv); float s = 0.0, w = 0.0; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec4 q = texture2D(tA, vUv + (vec2(float(x), float(y)) + 0.5) * uR); float k = exp(-abs(q.b - m.b) * 260.0 / (0.4 + m.b * 14.0)); s += q.r * k; w += k; } float a = s / max(w, 1e-4), l = dot(c.rgb, vec3(0.3, 0.6, 0.1)); a = mix(a, 1.0, smoothstep(0.9, 2.6, l)); c.rgb *= mix(vec3(a), vec3(1.0), 0.0) * vec3(1.0) + (1.0 - a) * a * vec3(0.10, 0.05, 0.02); } if (!(c.r + c.g + c.b < 1e5)) c.rgb = vec3(0.02); gl_FragColor = vec4(min(c.rgb, vec3(40.0)), 1.0); }` });
    this.q = new FullScreenQuad(this.mA);
  }
  /* how many samples smooth the edges; changing it needs a fresh buffer */
  setSamples(n) { if (this.rt.samples !== n) { this.rt.samples = n; this.rt.dispose(); } }
  setSize(w, h) { this.rt.setSize(w, h); const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.half.setSize(a, b); this.mA.uniforms.uR.value.set(1 / w, 1 / h); this.mB.uniforms.uR.value.set(1 / a, 1 / b); }
  render(rd, write, read) {
    const c = this.camera; if (this.direct) { rd.setRenderTarget(read); rd.clear(); rd.render(this.scene, c); return; } rd.setRenderTarget(this.rt); rd.clear(); rd.render(this.scene, c); const t = Math.tan(c.fov * Math.PI / 360); this.mA.uniforms.uP.value.set(c.near, c.far, t * c.aspect, t); this.mB.uniforms.uOn.value = this.ao ? 1 : 0;
    if (this.ao) { this.q.material = this.mA; rd.setRenderTarget(this.half); this.q.render(rd); } this.q.material = this.mB; rd.setRenderTarget(this.renderToScreen ? null : read); this.q.render(rd);
  }
}
