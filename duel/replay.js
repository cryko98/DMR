/* MIND VS HANDS: the last shot again. A second behind the shooter, then along with the bullet in slow motion, then the hit.
   new Replay({shot:{o,d,gun,t0,ms,p}, by, id, tapes:{by,id}}) ; .tick(dt) -> false when it is over ; writes .cam {p,look,fov}, .time, .stage */
const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k), L3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const PRE = 1.15, FLY = 2.0, POST = 1.7;
export class Replay {
  constructor(o, clear) { Object.assign(this, o); this.t = 0; this.stage = 'aim'; this.time = this.shot.t0 - PRE; this.cam = { p: [0, 0, 0], look: [0, 0, 0], fov: 50 }; this.fired = this.landed = false; const s = this.shot; this.fly = s.ms / 1000; this.dir = s.d; this.side = [-s.d[2], 0, s.d[0]]; const l = Math.hypot(this.side[0], this.side[2]) || 1; this.side[0] /= l; this.side[2] /= l; this.dist = Math.hypot(s.p[0] - s.o[0], s.p[1] - s.o[1], s.p[2] - s.o[2]); this.clear = clear || (() => true); this.bullet = [...s.o]; }
  /* keep the camera out of the walls */
  safe(from, to) { for (const k of [1, .7, .45, .25]) { const q = L3(from, to, k); if (this.clear(from, q)) return q; } return from; }
  tick(dt) {
    this.t += dt; const s = this.shot, C = this.cam, d = this.dir, r = this.side, t = this.t;
    if (t < PRE) { this.time = s.t0 - PRE + t; const k = ease(t / PRE), A = this.at?.(this.time) || s.o, eye = [A[0], A[1], A[2]], to = [eye[0] - d[0] * lerp(3.3, 2.3, k) + r[0] * .95, eye[1] + .15 - d[1] * 1.6, eye[2] - d[2] * lerp(3.3, 2.3, k) + r[2] * .95]; C.p = this.safe(eye, to); C.look = [eye[0] + d[0] * 12, eye[1] + d[1] * 12, eye[2] + d[2] * 12]; C.fov = lerp(56, 46, k); this.stage = 'aim'; return true; }
    if (t < PRE + FLY) { const u = (t - PRE) / FLY, k = u < .12 ? u * u * 1.2 : lerp(.0173, 1, Math.pow((u - .12) / .88, 1.15)); this.stage = 'fly'; this.time = s.t0 + this.fly * k; const k0 = Math.min(2, this.dist * .4) / (this.dist || 1), q = this.bullet = L3(s.o, s.p, k0 + (1 - k0) * k) /* from the muzzle on, not out of the head */, a = lerp(-.6, 1.9, ease(u)), back = Math.cos(a) * .85, sd = Math.sin(a) * .5 + .28, to = [q[0] - d[0] * back + r[0] * sd, q[1] - d[1] * back + .13, q[2] - d[2] * back + r[2] * sd]; C.p = this.safe(q, to); C.look = [q[0] + d[0] * .35, q[1] + d[1] * .35, q[2] + d[2] * .35]; C.fov = 42; return true; }
    if (t < PRE + FLY + POST) { const u = (t - PRE - FLY) / POST; this.stage = 'hit'; this.time = s.t0 + this.fly + (t - PRE - FLY) * .35; const p = s.p, k = ease(Math.min(1, u * 1.3)), to = [p[0] - d[0] * lerp(1.5, 3.6, k) + r[0] * lerp(.8, 1.7, k), p[1] + .5 + k * .5, p[2] - d[2] * lerp(1.5, 3.6, k) + r[2] * lerp(.8, 1.7, k)]; C.p = this.safe([p[0] - d[0] * .5, p[1] + .2, p[2] - d[2] * .5], to); C.look = [p[0], p[1] - .15, p[2]]; C.fov = 48; return true; }
    return false;
  }
}
