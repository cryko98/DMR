/* Rolln Cup — looks for hands that are not hands. A person is never exactly right: they aim a little beside the target and press a
   few thousandths of a second early or late, every time. A script is exact again and again. For each contest this counts how many
   of the deciding moments were machine-exact; one contest like that is shown to the host, two and the player is out. */
import { EVENTS, STORM, REEF, TPS } from '../../isle/cup.js';
const D = 1 / TPS, MIN = [8, 10, 12, 14], ax = (v) => (v % 1024) / 1023, ay = (v) => (Math.floor(v / 1024) % 1024) / 1023;
export class Judge {
  constructor(ev) { this.ev = ev; this.n = 0; this.exact = 0; this.last = []; }
  mark(ok) { this.n++; if (ok) this.exact++; }
  /* before the step is played: what is about to be decided, and how close was it */
  before(s, v) {
    const b = v >= 1048576;
    if (this.ev === 1) for (const q of s.shots) if (q.t === 1) { let d = 9; for (const o of s.list) if (o.kind !== 2) d = Math.min(d, Math.hypot(o.x + o.dir * o.v * D - q.x, o.d + o.y - q.d)); if (d < 1.6) this.mark(d < 0.16); }
    if (this.ev === 3 && b && !s.was && s.wait === 0) this.mark(Math.abs(s.p + s.dir * s.v * D * ((Math.floor(v / 1024) % 1024) / 1024)) < 0.04);
  }
  after(s, v) {
    if (this.ev === 0) for (const e of s.fx) if (e[0] === 'pearl' || e[0] === 'gold') this.mark(v >= 1048576 && Math.abs((ax(v) * 2 - 1) * STORM.W - e[1]) < 0.05 && Math.abs((ay(v) * 2 - 1) * STORM.H - e[2]) < 0.05);
    if (this.ev === 2) { /* a script may already be turning to the next gate, so the last few steps count too */ this.last.push(v); if (this.last.length > 4) this.last.shift(); for (const e of s.fx) if (e[0] === 'gate' || e[0] === 'mid') this.mark(this.last.some((q) => Math.abs((ax(q) * 2 - 1) * REEF.W - e[1]) < 0.03)); }
  }
  get odd() { return this.n >= MIN[this.ev] && this.exact / this.n >= 0.6; }
}
export const why = (f) => EVENTS.filter((e, i) => f & (1 << i)).map((e) => e.name);
export const count = (f) => EVENTS.filter((e, i) => f & (1 << i)).length;

/* Cloudflare Turnstile: "are you human" when entering. Only asked when both keys are set */
export async function human(env, tok) {
  if (!env.TURNSTILE_SECRET) return true; if (typeof tok !== 'string' || !tok || tok.length > 2100) return false;
  try { const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: tok }) }); const j = await r.json(); return j.success === true || badKey(j); } catch (e) { return false; }
}
/* our own key is wrong or missing: that must not lock every player out, so the check is skipped (the play itself is still judged) */
const badKey = (j) => (j['error-codes'] || []).some((c) => /-input-secret$/.test(c));
/* does Cloudflare accept our secret? Sent with a made-up answer: only a complaint about the secret itself means it is wrong */
export async function humanCheck(env) {
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_KEY) return 'off';
  try { const j = await (await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: 'check' }) })).json(); return badKey(j) ? 'wrong secret' : 'ok'; } catch (e) { return 'no answer'; }
}
