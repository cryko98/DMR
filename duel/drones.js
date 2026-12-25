/* MIND VS HANDS: the practice drones. One draw call for all bodies, one for all rotors. */
import * as THREE from 'three';
import { mergeGeometries } from '../game/vendor/BufferGeometryUtils.js';

const paint = (g, hex, glow = 0) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r * (1 + glow); a[i * 3 + 1] = c.g * (1 + glow); a[i * 3 + 2] = c.b * (1 + glow); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const ARMS = [[.3, .24], [-.3, .24], [.3, -.24], [-.3, -.24]];
function bodyGeo() {
  const L = [], add = (g, c, x = 0, y = 0, z = 0, k) => L.push(paint(g.translate(x, y, z), c, k));
  add(new THREE.SphereGeometry(.15, 20, 12).scale(1, .55, 1.5), 0x2b3238); add(new THREE.SphereGeometry(.11, 16, 10).scale(1, .5, 1.3), 0xdfe5e8, 0, .055, -.02); add(new THREE.BoxGeometry(.12, .05, .2), 0x15191c, 0, -.1, 0);
  add(new THREE.SphereGeometry(.055, 16, 12), 0x0b0d0f, 0, -.05, .22); add(new THREE.TorusGeometry(.05, .008, 8, 20), 0xff7a1c, 0, -.05, .262, 4);
  for (const [x, z] of ARMS) {
    const arm = new THREE.CylinderGeometry(.016, .024, Math.hypot(x, z), 8).rotateZ(Math.PI / 2).rotateY(-Math.atan2(z, x)); add(arm, 0x3a4249, x / 2, .02, z / 2); add(new THREE.CylinderGeometry(.034, .038, .07, 14), 0x15191c, x, .04, z);
    add(new THREE.TorusGeometry(.17, .011, 8, 28).rotateX(Math.PI / 2), 0xe8edef, x, .05, z); add(new THREE.SphereGeometry(.014, 8, 6), z > 0 ? 0xff7a1c : 0x35e6ff, x, -.005, z, 5);
  }
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.008, .008, .4, 6).rotateX(Math.PI / 2), 0x3a4249, s * .11, -.19, 0); for (const z of [-.12, .12]) add(new THREE.CylinderGeometry(.007, .007, .12, 6), 0x3a4249, s * .11, -.135, z); }
  return mergeGeometries(L);
}
function rotorGeo() { const L = []; for (let i = 0; i < 3; i++) L.push(paint(new THREE.BoxGeometry(.15, .004, .022).translate(.078, 0, 0).rotateY(i * Math.PI * 2 / 3), 0x101315)); return mergeGeometries(L); }

export class Drones {
  constructor(scene, max = 8) {
    this.max = max; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .35 }); this.body = new THREE.InstancedMesh(bodyGeo(), m, max); this.rot = new THREE.InstancedMesh(rotorGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, transparent: true, opacity: .6 }), max * 4);
    for (const o of [this.body, this.rot]) { o.frustumCulled = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o); } this.o = new THREE.Object3D(); this.r = new THREE.Object3D(); this.last = Array.from({ length: max }, () => [0, 0, 0, 0]); this.t = 0;
  }
  /* list = [{p, alive}] */
  tick(list, dt) {
    this.t += dt; let n = 0; const o = this.o, r = this.r;
    for (let i = 0; i < Math.min(list.length, this.max); i++) {
      const d = list[i], L = this.last[i]; if (!d.alive) { L[0] = d.p[0]; L[2] = d.p[2]; continue; } const vx = dt > 0 ? (d.p[0] - L[0]) / dt : 0, vz = dt > 0 ? (d.p[2] - L[2]) / dt : 0; L[0] = d.p[0]; L[2] = d.p[2];
      if (vx * vx + vz * vz > .2 && vx * vx + vz * vz < 400) { const a = Math.atan2(vx, vz) - L[3]; L[3] += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 5); } o.position.set(d.p[0], d.p[1], d.p[2]); o.rotation.set(.16, L[3], Math.sin(this.t * 2 + i) * .06, 'YXZ'); o.scale.setScalar(1.05); o.updateMatrix(); this.body.setMatrixAt(n, o.matrix);
      for (let k = 0; k < 4; k++) { r.position.set(ARMS[k][0], .08, ARMS[k][1]); r.rotation.y = this.t * 47 * (k & 1 ? 1 : -1) + k; r.updateMatrix(); r.matrix.premultiply(o.matrix); this.rot.setMatrixAt(n * 4 + k, r.matrix); } n++;
    }
    this.body.count = n; this.rot.count = n * 4; if (n) this.body.instanceMatrix.needsUpdate = this.rot.instanceMatrix.needsUpdate = true;
  }
}
