// Real motion-capture clips for the robots (CMU mocap, free for any use), packed by promo/mind/moves.mjs.
//   const moves = await loadMoves(), a = moves.pose();
//   moves.sample('walk', t, a)   ->  a.q  15 joints * xyzw, CHARACTER-SPACE bone rotations (not local ones)
//                                    a.p  hips offset in metres from the standing hips (height 0.95)
//                                    a.travel  forward metres since the start of a one-shot (0 for loops)
//   moves.blend(a, b, k, out)    ->  out = a..b (out may be a or b)
// Rest pose = all quaternions identity: faces +Z, +X is its left, legs and arms straight down, palms to the thighs.
// Loops wrap (any t, also negative), one-shots clamp. Gait loops (phase 0) all start at the left foot strike, so
// t = cycle * clip.dur keeps different gaits in step. clip.dir = [x, z] direction of the travel of a loop.
export const JOINTS = ['hips', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
const NQ = 60, ROW = 64, PS = 1 / 4000;

export function parseMoves(buf) {
  const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const data = new Int16Array(buf, 4 + len), clips = head.clips;
  for (const n in head.alias) clips[n] = clips[head.alias[n]];
  const pose = () => { const q = new Float32Array(NQ); for (let i = 3; i < NQ; i += 4) q[i] = 1; return { q, p: new Float32Array(3), travel: 0 }; };
  // k-mix of two quaternions at a[i..], b[j..], shortest way, normalised
  const mix = (a, i, b, j, k, o, at) => {
    const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -k : k, r = 1 - k;
    const x = a[i] * r + b[j] * s, y = a[i + 1] * r + b[j + 1] * s, z = a[i + 2] * r + b[j + 2] * s, w = a[i + 3] * r + b[j + 3] * s;
    const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
    o[at] = x * l; o[at + 1] = y * l; o[at + 2] = z * l; o[at + 3] = w * l;
  };
  function sample(name, t, out) {
    const c = clips[name]; if (!c) throw new Error('no clip ' + name);
    let u, i, j;
    if (c.loop) { u = t / c.dur; u = (u - Math.floor(u)) * c.n; i = Math.floor(u); u -= i; i %= c.n; j = (i + 1) % c.n; }
    else { u = Math.min(1, Math.max(0, t / c.dur)) * (c.n - 1); i = Math.min(c.n - 2, Math.floor(u)); u -= i; j = i + 1; }
    i = c.at + i * ROW; j = c.at + j * ROW;
    for (let k = 0; k < NQ; k += 4) mix(data, i + k, data, j + k, u, out.q, k);
    for (let k = 0; k < 3; k++) out.p[k] = (data[i + NQ + k] * (1 - u) + data[j + NQ + k] * u) * PS;
    out.travel = (data[i + 63] * (1 - u) + data[j + 63] * u) * PS;
    return out;
  }
  function blend(a, b, k, out, n = 15) {
    for (let i = 0; i < n * 4; i += 4) mix(a.q, i, b.q, i, k, out.q, i);
    if (n < 15) return out; for (let i = 0; i < 3; i++) out.p[i] = a.p[i] * (1 - k) + b.p[i] * k;
    out.travel = (a.travel || 0) * (1 - k) + (b.travel || 0) * k;
    return out;
  }
  return { clips, joints: JOINTS, pose, sample, blend };
}
export async function loadMoves(url = new URL('./assets/moves.bin', import.meta.url)) {
  const r = await fetch(url); if (!r.ok) throw new Error('moves.bin ' + r.status);
  return parseMoves(await r.arrayBuffer());
}
