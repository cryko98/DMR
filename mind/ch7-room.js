/* Mind over Mars — chapter seven, part four: the last memory. No fight and no click. Only the cursor moves, and the room answers. */
import * as THREE from 'three';
import { gfx } from './gfx.js';
import * as W from './world7.js';
import { R, T, atRoom, roomReset, roomTick, drawScreen } from './world7-room.js';
const { sin, min, max, hypot } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, damp = THREE.MathUtils.damp;
const v1 = V(), v2 = V(), HEAD = V(-.02, 301.63, -.06);
export function makeRoom(C) {
  const { A } = C, { G, me, M, sfx, say, goal } = A;
  const LINES = { lamp: ['Then a light.'], curtain: ['Then the window.', 'The red one up there does not blink.'], mobile: ['Somebody in this house likes rockets.'], photo: ['These are the people I do it for.'], draw: ['That is me. The one with the wheels.', 'Also the one with the antenna.'], robot: ['Hello, you.'] }, ORDER = ['lamp', 'curtain', 'photo', 'draw', 'robot', 'mobile'];
  const S = { on: false, st: 0, mv: 0, lx: 0, ly: 0, t: 0, idle: 0, lit: 0, done: false, face: 0, cam: 0, near: '', warm: 0 };
  const open = (day = 0) => { W.go('home'); W.air('room'); atRoom(true); roomReset(day); G.zv = true; C.chair(); if (A.zach) A.zach.visible = true; W.mode.air = me.p; me.p.set(0, 300, .9); me.bot.root.visible = false; A.Q.hidden = true; A.key(false); C.fit(); };
  const close = () => { atRoom(false); G.zv = false; if (A.zach) A.zach.visible = false; W.mode.air = null; me.bot.root.visible = true; A.Q.hidden = false; C.wisp.hide(); C.smile(0); };
  const room = { name: 'room', enter() { open(0); Object.assign(S, { on: true, st: 0, mv: 0, lx: M.px, ly: M.py, t: 0, idle: 0, lit: 0, done: false, face: 0, cam: 0, warm: 0 }); R.text = 'move'; G.fight = false; A.music('garage'); goal('Move the cursor'); document.body.classList.add('calm7'); },
    leave() { S.on = false; document.body.classList.remove('calm7'); close(); }, label: () => ({ attack: '', dash: '', force: '' }), input() { sfx('hover', { vol: .5 }); },
    view(cs, cl) { const k = S.cam, a = v1.set(.34 - M.x * .14, 301.78 + M.y * .05, 2.72), b = v2.set(-.25 - M.x * -.1, 301.27, -1); if (S.st === 0) { const q = clamp(S.mv / 5, 0, 1); cs.set(.98 - M.x * .05 - q * .06, 301.84, .66 + q * .12); cl.set(-.02, 301.30, -1.3); return 46; } cs.copy(a); cl.copy(b); if (k > 0) { cs.lerp(V(.62 - M.x * .05, 301.6, -1.02), k); cl.lerp(V(-.02, 301.55, -.05), k); } return lerp(56, 36, k); },
    tick(dt) {
      if (A.film) return; S.t += dt; const d = hypot(M.px - S.lx, M.py - S.ly) / innerHeight; S.lx = M.px; S.ly = M.py; R.dot[0] = damp(R.dot[0], clamp(.5 + M.x * .62, .05, .95), 16, dt); R.dot[1] = damp(R.dot[1], clamp(.5 - M.y * .62, .08, .92), 16, dt); drawScreen(G.t); S.idle += dt;
      /* the cursor is a light in the room */
      v1.set(M.x, M.y, .5).unproject(A.camera).sub(A.camera.position).normalize(); v2.copy(A.camera.position).addScaledVector(v1, S.st === 0 ? 1.6 : S.st === 2 ? .85 : 2.9); C.wisp.set(v2, (S.st === 2 ? .08 : S.st === 0 ? .24 : .36) * (1 + .06 * sin(G.t * 3))); C.wisp.m.color.setRGB(2.0, 1.75, 1.35);
      if (S.st === 0) { if (d > .002) { S.mv += min(d, .12) * 3; S.idle = 0; } R.screen = damp(R.screen, clamp(S.mv / 4, 0, 1), 3, dt); if (S.mv > .25 && !S.a) { S.a = 1; say('In the beginning there was only a dot.'); } if (S.mv > 2.2 && !S.b) { S.b = 1; say('I thought: move.'); say('And it moved.'); } if (S.mv > 4 && S.t > 7.5) { S.st = 1; S.t = 0; S.idle = 0; S.a = S.b = 0; R.text = ''; A.snap(); gfx.cut(0); sfx('boot', { vol: .5 }); goal('Touch the room with the light'); } return; }
      if (S.st === 1) { let b = null, bd = .17; for (const n of ORDER) { if (R[n] >= 1) continue; v1.copy(T[n]).project(A.camera); const q = hypot((v1.x - M.x) * innerWidth / innerHeight, v1.y - M.y) - (n === 'curtain' ? .22 : n === 'mobile' ? .06 : 0); if (q < bd) { bd = q; b = n; } } if (b !== S.near) { S.near = b; if (b) sfx('hover', { vol: .6 }); }
        for (const n of ORDER) { if (R[n] >= 1) continue; if (n === b) { R[n] = min(1, R[n] + dt * (n === 'curtain' ? .75 : n === 'draw' ? .6 : 1.1)); S.idle = 0; } else if (R[n] > 0) R[n] = max(0, R[n] - dt * .5); if (R[n] >= 1) { S.lit++; sfx(n === 'lamp' ? 'lampOn' : n === 'mobile' ? 'node' : n === 'robot' ? 'boot' : 'heal', { vol: .7 }); A.hush(); for (const l of LINES[n]) say(l); S.warm = S.lit / 6; } }
        if (S.lit >= 6) { S.end = (S.end || 0) + dt; if (S.end > 4.5) { S.st = 2; S.t = 0; S.end = 0; A.hush(); say('There is nothing here. It is a small room.', 3.4, 'still'); say('Look again.'); goal('And the one in the middle'); } } return; }
      S.cam = min(1, S.cam + dt * .45); if (S.cam < 1) return; v1.copy(HEAD).project(A.camera); const q = hypot((v1.x - M.x) * innerWidth / innerHeight, v1.y - M.y); if (q < .5) S.face = min(1, S.face + dt * .42); C.smile(S.face); R.door = 1 + S.face * .6; if (S.face >= 1) { S.end = (S.end || 0) + dt; if (S.end > .4 && !S.c) { S.c = 1; say('You took this room for the place where I ended.'); say('It is where I start. Every morning.'); } if (S.end > 7) { S.c = S.end = 0; S.done = true; } } },
    /* where to look next, when nothing happened for a while */
    mk() { if (S.st === 1 && S.idle > 5) { const n = ORDER.find((q) => R[q] < 1); return n ? { p: T[n].clone(), t: '', s: 'light' } : null; } if (S.st === 2 && S.cam >= 1 && S.face < .1 && S.t > 7) return { p: HEAD.clone().setY(301.8), t: '', s: 'Zach' }; return null; },
    auto(m, n, at2) { if (S.st === 0) m.put(innerWidth * (.5 + .3 * sin(n * .09)), innerHeight * (.5 + .2 * sin(n * .13))); else if (S.st === 1) { const q = ORDER.find((q) => R[q] < 1); if (q) at2(T[q]); } else at2(HEAD); }, mark: () => 'room' + S.st + S.lit };
  return { S, room, open, close, tick(dt) { if (R.on) { roomTick(dt, G.t); } } };
}

