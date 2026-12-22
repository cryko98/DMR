/* DMR: Last Man Rolln — glue many small rigid meshes into a few, so a detailed model costs a handful of draw calls */
import * as THREE from 'three';

const M = new THREE.Matrix4(), INV = new THREE.Matrix4(), NM = new THREE.Matrix3(), V = new THREE.Vector3(), C = new THREE.Color();
const q1 = (n) => Math.round((n || 0) * 8) / 8;

/* Merges every opaque rigid mesh under root into one mesh per kind of surface; plain colours move into the vertices.
   keep: objects that are animated, hidden or swapped on their own and must stay as they are. */
export function bake(root, keep = []) {
  root.updateMatrixWorld(true); INV.copy(root.matrixWorld).invert();
  const groups = new Map();
  const walk = (o) => {
    if (keep.includes(o)) return;
    const m = o.material;
    if (o !== root && o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.visible && m && !Array.isArray(m) && !m.transparent && !m.isMeshPhysicalMaterial && !m.isShaderMaterial && !m.normalMap && !m.polygonOffset) {
      const e = m.emissive ? m.emissive.getHex() : 0;
      const k = [m.type, m.map ? m.map.uuid : 0, m.side, m.flatShading ? 1 : 0, q1(m.metalness), q1(m.roughness), e, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, m.fog ? 1 : 0].join('|');
      (groups.get(k) || groups.set(k, []).get(k)).push(o);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    let nv = 0, ni = 0; for (const o of list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const map = list[0].material.map, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), K = new Float32Array(nv * 3), U = map ? new Float32Array(nv * 2) : null, I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, i = 0;
    for (const o of list) {
      const g = o.geometry; if (!g.attributes.normal) g.computeVertexNormals();
      const p = g.attributes.position, n = g.attributes.normal, c = o.material.vertexColors ? g.attributes.color : null, uv = g.attributes.uv, cnt = p.count, base = v;
      M.multiplyMatrices(INV, o.matrixWorld); NM.getNormalMatrix(M); const flip = M.determinant() < 0;
      for (let k = 0; k < cnt; k++, v++) {
        V.fromBufferAttribute(p, k).applyMatrix4(M).toArray(P, v * 3); V.fromBufferAttribute(n, k).applyMatrix3(NM).normalize().toArray(N, v * 3);
        C.copy(o.material.color); if (c) { C.r *= c.getX(k); C.g *= c.getY(k); C.b *= c.getZ(k); } C.toArray(K, v * 3);
        if (U && uv) { U[v * 2] = uv.getX(k); U[v * 2 + 1] = uv.getY(k); }
      }
      const ix = g.index, m = ix ? ix.count : cnt;
      for (let k = 0; k < m; k += 3) { const a = base + (ix ? ix.getX(k) : k), b = base + (ix ? ix.getX(k + 1) : k + 1), d = base + (ix ? ix.getX(k + 2) : k + 2); I[i++] = a; I[i++] = flip ? d : b; I[i++] = flip ? b : d; }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const mat = list[0].material.clone(); mat.color.setRGB(1, 1, 1); mat.vertexColors = true;
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow;
    for (const o of list) { while (o.children.length) o.parent.attach(o.children[0]); o.parent.remove(o); }
    root.add(mesh);
  }
  return root;
}
