/* Mind over Mars — waking the line: four turntables decide where a load goes. One click turns the one under the cursor.
   First crystal to the press, then to the furnace, then crystal and clean steel have to be told apart. Nothing can be lost. */
import * as THREE from 'three';
import { mat, merge } from './gfx.js';
import { m4, Flock } from './ch3-kit.js';
const { sin, cos, abs, min, max, hypot, PI } = Math, H = PI / 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), damp = THREE.MathUtils.damp, R = (a, b) => a + Math.random() * (b - a);
export function makeLine(A, W) {
  const { G, me, M, fx, sfx, at, say, goal, tip, COL } = A, L = W.LINE, J = L.J, F = W.F, PW = W.setPower;
  /* each turntable: what lies straight on (n) and to the right of the picture (w): [belt, next table or end] */
  const MAP = [{ n: ['b2', 2], w: ['b1', 1] }, { n: ['b3', 3], w: ['b8', 'scrap'] }, { n: ['b5', 'press'], w: ['b4', 3] }, { n: ['b6', 'furn'], w: ['b7', 'out'] }], END = { press: V(L.press.x, .9, L.press.z), furn: V(L.furn.x, .9, L.furn.z), out: V(L.out.x, .9, L.out.z), scrap: V(L.scrap.x, .5, L.scrap.z) };
  const STAGE = [{ goal: 'Send the crystal to the press', need: 3, every: 3.1, want: () => 'press', mix: () => 'c', line: 'Ten tons of steel. It listens like a cursor.', done: 'Press. Good morning.', pow: ['B2'] }, { goal: 'Send the crystal to the furnace', need: 3, every: 3.0, want: () => 'furn', mix: () => 'c', line: 'Now the furnace. It looks hungry.', done: 'That is a good sound.', pow: ['B3'] }, { goal: 'Crystal to the furnace, clean steel to the exit', need: 6, every: 4.4, want: (q) => q.k === 'c' ? 'furn' : 'out', alt: (q) => q.k === 'c' ? 'press' : '', mix: (n) => n % 4 < 2 ? 'c' : 's', line: 'Steel goes out. Crystal burns. I can sort that.', done: '' }];
  const cg = merge([['crystal2', m4(0, -.3, 0, 0, .55)], ['crystal2', m4(.16, -.3, .1, 2, .42, .35)], ['crystal2', m4(-.18, -.3, -.08, 4, .44, -.3)], ['crystal2', m4(.02, -.3, -.2, 1, .36, -.5)], ['crystal2', m4(-.05, -.3, .22, 5.4, .36, .5)]]), rock = new Flock(cg, mat({ glow: 9 }), 24), steel = F.flock.torso;
  const S = { on: false, st: -1, n: 0, t: 0, T: 0, wait: 0, hint: 0, hov: null, made: 0, state: [0, 0, 0, 0], rot: [0, 0, 0, 0], fire: 0, good: 0, over: false }, I = []; /* state 0 = straight on, 1 = to the right */
  /* where a load would end up now */
  const route = (from = 0) => { const P = ['b0']; let j = from; for (let i = 0; i < 6; i++) { const [b, to] = MAP[j][S.state[j] ? 'w' : 'n']; P.push(b); if (typeof to === 'string') return [P, to]; j = to; } return [P, '']; };
  const proj = V(), c1 = V(), pick = () => { let b = null, bd = .42; const asp = innerWidth / innerHeight; J.forEach((j, i) => { proj.set(j.x, .95, j.z).project(A.camera); const d = hypot((proj.x - M.x) * asp, proj.y - M.y); if (d < bd) { bd = d; b = i; } }); return b; };
  function turn(i) { S.state[i] ^= 1; S.hint = 0; sfx('clang', { vol: .45, pitch: 1.25 + i * .06 }); sfx('grab', { vol: .4 }); const j = J[i]; fx.ring(j.x, 1.0, j.z, 2, COL.CY, .35); fx.sparks(j.x, .9, j.z, 10, COL.CY, 4); S.seen = (S.seen || 0) + 1; }
  function begin(st = 0) { S.st = st; S.n = 0; S.wait = .3; S.hint = 0; S.pause = 0; goal(STAGE[st].goal + ': ' + STAGE[st].need + ' left'); if (st === 0) tip('Click a turntable to turn it. Lead the lit belt to the press.', 10); if (st === 2) tip('Red blocks: furnace. Grey bodies: exit, on the right.', 9); }
  function enter() { S.on = true; S.over = false; I.length = 0; S.state = [1, 1, 1, 1]; S.rot = [-H, -H, -H, -H]; S.made = 0; S.fire = 0; for (let i = 0; i < 10; i++) F.belts['b' + i].want = i === 9 ? 0 : 1.7; begin(0); say(STAGE[0].line); }
  function leave() { S.on = false; I.length = 0; }
  const spark = (p, c, n = 20) => { fx.sparks(p.x, p.y + .2, p.z, n, c, 7); };
  function arrive(q, end) { const s = STAGE[max(0, S.st)], ok = end === s.want(q) || s.alt && end === s.alt(q), p = END[end]; q.gone = true;
    if (end === 'press') { L.P.strike(.12); } if (end === 'furn') { S.fl = 1; sfx('whoosh', { vol: .6, pitch: .6 }); spark(c1.set(p.x, 1.4, p.z - 2.2), COL.OR, 26); A.light(0xff8a30, p.x, 1.8, p.z - 3, 60, 16); } if (end === 'scrap') { sfx('clang', { vol: .6, pitch: .7 }); fx.puff(p.x, .7, p.z, 5, .7, [.14, .13, .12], .35, 1.5); }
    if (!S.on) return; if (!ok) { if (!S.bad && S.pause <= 0) { S.bad = 1; say(end === 'scrap' ? 'Into the bin. That was mine.' : 'Wrong way. I have more.', 2.4); } sfx('click', { vol: .6 }); return; } if (S.pause > 0) return;
    S.n++; S.hint = 0; sfx('node', { pitch: 1 + S.n * .1 }); const left = s.need - S.n; goal(s.goal + (left ? ': ' + left + ' left' : '')); if (!left) won(); }
  function won() { const s = STAGE[S.st]; S.pause = 2.6; sfx('upgrade'); A.shake(.6); for (const g of s.pow || []) { PW(g, 1); sfx('lampOn'); } if (s.done) say(s.done); if (S.st === 0) line.onStage?.(0); if (S.st === 1) line.onStage?.(1); if (S.st === 2) { S.over = true; A.after(1.4, () => { if (S.on) line.onDone?.(); }); } }
  const speed = () => [2.1, 2.7, 3.2][A.cfg.hard];
  /* loads ride from point to point; at a table they wait for it to finish turning */
  function ride(dt) {
    const v = speed(); for (const q of I) { if (q.gone) continue; let m = v * dt; while (m > 0 && !q.gone) { const dx = q.to.x - q.p.x, dz = q.to.z - q.p.z, d = hypot(dx, dz); if (d > m) { q.p.x += dx / d * m; q.p.z += dz / d * m; q.ry += Math.atan2(sin(Math.atan2(dx, dz) - q.ry), cos(Math.atan2(dx, dz) - q.ry)) * min(1, dt * 6); m = 0; } else { q.p.x = q.to.x; q.p.z = q.to.z; m -= d; if (q.end) { arrive(q, q.end); break; } const j = q.j; if (abs(S.rot[j] - (S.state[j] ? -H : 0)) > .12) { m = 0; break; } const [, to] = MAP[j][S.state[j] ? 'w' : 'n']; if (typeof to === 'string') { q.end = to; q.to = END[to]; } else { q.j = to; q.to = J[to]; } } } }
    for (let i = I.length - 1; i >= 0; i--) if (I[i].gone && !(I[i].end === 'out' && (I[i].p.z += dt * v) < 121)) I.splice(i, 1);
  }
  const fake = []; /* after the puzzle the line keeps running on its own */
  function tick(dt, awake) {
    S.t += dt; if (S.on) { S.hint += dt; if (S.pause > 0) { S.pause -= dt; if (S.pause <= 0 && !S.over) { begin(S.st + 1); say(STAGE[S.st].line); } } S.wait -= dt; if (S.wait <= 0 && !S.over) { S.wait = STAGE[S.st].every * [1.25, 1, .85][A.cfg.hard]; const k = STAGE[S.st].mix(S.made++); I.push({ k, p: V(L.src.x - .6, 0, L.src.z), to: J[0], j: 0, ry: -H, r0: R(0, 6) }); } ride(dt); if (!M.ui && !(M.x === 0 && M.y === 0)) S.hov = pick(); }
    else if (awake) { if ((S.wait -= dt) <= 0) { S.wait = 3.4; const k = S.made++ % 3 ? 'c' : 's'; S.state = k === 'c' ? [S.made % 2 ? 0 : 1, 0, 0, 0] : S.state; I.push({ k: 'c', p: V(L.src.x - .6, 0, L.src.z), to: J[0], j: 0, ry: -H, r0: R(0, 6) }); } const was = S.n; S.st = 0; S.pause = 9; ride(dt); S.n = was; }
    if (!S.on && !awake && !I.length) { rock.begin(); rock.end(); }
    J.forEach((j, i) => { const to = S.state[i] ? -H : 0; S.rot[i] = damp(S.rot[i], to, 11, dt); j.o.rotation.y = S.rot[i]; const h = S.on && S.hov === i && !A.film, a = S.on || awake ? 1 : 0; j.k = damp(j.k || 0, h ? 1 : 0, 12, dt); const b = a * (.8 + j.k * 2.2 + (S.on && S.hint > 14 && hintFor() === i ? 1.5 + sin(S.t * 7) * 1.5 : 0)); j.ring.material.color.setRGB(.1 * b, .75 * b, .95 * b); j.ring.scale.setScalar(1 + j.k * .05); j.am.color.setRGB(.35 + b * .9, .28 + b * .62, .1 + b * .12); });
    if (S.on || awake) { const [P, end] = route(), good = S.st >= 0 && S.on && end === (STAGE[S.st].want({ k: lead() })); for (let i = 0; i < 10; i++) { const k = 'b' + i, b = F.belts[k], lit = P.includes(k); b.gw = lit ? 1 : .07; b.col = good || awake ? [.15, 1.7, 2] : [1.9, 1.15, .25]; } F.belts.b9.gw = end === 'out' ? 1 : .1; }
    if (S.on || awake) { rock.begin(); if (S.on || awake) steel.begin(); for (const q of I) { const y = .9; if (q.k === 'c') rock.put(m4(q.p.x, y + .3, q.p.z, q.ry + q.r0)); else steel.put(m4(q.p.x, y + .17, q.p.z, q.ry, 1, -H)); } rock.end(); steel.end(); }
    S.fl = max(0, (S.fl || 0) - dt); L.fire.material.uniforms.k.value = damp(L.fire.material.uniforms.k.value, (W.power.fire ? .8 : 0) + S.fl * .5, 4, dt); L.P.tick(dt, () => { at('slam', c1.set(L.press.x, 1, L.press.z)); A.shake(.35); spark(c1.set(L.press.x, 1.0, L.press.z), COL.RD, 30); fx.puff(L.press.x, 1, L.press.z, 7, 1.2, [.16, .15, .16], .4, 2.4); });
  }
  const lead = () => { const q = I.find((e) => !e.gone && !e.end && e.j <= 1) || I.find((e) => !e.gone && !e.end); return q ? q.k : 'c'; };
  /* which table is in the way of the next load */
  const SOL = { press: [[0, 0], [2, 0]], furn: [[0, 1], [1, 0], [3, 0]], furn2: [[0, 0], [2, 1], [3, 0]], out: [[0, 1], [1, 0], [3, 1]], out2: [[0, 0], [2, 1], [3, 1]] };
  function hintFor() { if (S.st < 0) return -1; const w = STAGE[S.st].want({ k: lead() }); const k = w !== 'press' && !S.state[0] ? w + '2' : w; const s = SOL[k].find(([j, v]) => S.state[j] !== v); return s ? s[0] : -1; }
  const line = { S, I, enter, leave, tick, route, turn, hintFor, label: () => ({ attack: 'Turn', dash: '', force: 'Turn' }), input() { const c = M.x === 0 && M.y === 0 ? S.hov : pick(); if (c == null) { sfx('click', { vol: .4 }); return; } S.hov = c; turn(c); },
    view(c, l) { c.set(5.2 + M.x * .5, 15, 65.2); l.set(5.2, 0, 92.5); return innerWidth / innerHeight > 2 ? 46 : 52; }, seek: () => null,
    mark() { if (S.pause > 0) return null; if (S.hint > 14) { const i = hintFor(); if (i >= 0) return { p: c1.set(J[i].x, 1.2, J[i].z), t: 'TURN', s: '' }; } const w = STAGE[S.st]?.want({ k: lead() }); return w ? { p: c1.copy(END[w]).setY(w === 'out' ? 1.6 : 3.6), t: { press: 'PRESS', furn: 'FURNACE', out: 'EXIT' }[w], s: '' } : null; },
    auto(n) { if (n % 9) return; const i = hintFor(); if (i < 0) return; proj.set(J[i].x, .95, J[i].z).project(A.camera); M.x = proj.x; M.y = proj.y; A.Q.input('attack'); } };
  return line;
}
