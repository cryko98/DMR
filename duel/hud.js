/* MIND VS HANDS: everything drawn over the picture while playing. Builds its own DOM inside the given element.
   The DOM is only touched when a value really changed. */
import { input, cur, wheel, clicked, switched, strip, ctl, CLICKS, ACTIONS, plain, doing, nextOf, switchClick, intent, stick, act } from './input.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const NS = 'http://www.w3.org/2000/svg', svg = (vb, body, cls) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls); s.innerHTML = body; return s; };
export const clock = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/* simple solid icons, drawn for this game */
const ICON = {
  fire: '<circle cx="12" cy="12" r="3.4"/><path d="M11 1h2v6h-2zM11 17h2v6h-2zM1 11h6v2H1zM17 11h6v2h-6z"/>', scope: '<path d="M12 3a9 9 0 100 18 9 9 0 000-18zm0 2.4a6.6 6.6 0 110 13.2 6.6 6.6 0 010-13.2z"/><path d="M11.1 6h1.8v12h-1.8zM6 11.1h12v1.8H6z"/>',
  jump: '<path d="M12 2l8 9h-5v5H9v-5H4zM8 18h8v3H8z"/>', duck: '<path d="M12 18l8-9h-5V4H9v5H4zM5 20h14v2.4H5z"/>', reload: '<path d="M12 4a8 8 0 107.6 10.5h-2.7A5.5 5.5 0 1112 6.5c1.5 0 2.8.6 3.8 1.6L13 11h8V3l-3.4 3.3A8 8 0 0012 4z"/>', swap: '<path d="M3 7h13V3l6 5.5-6 5.5v-4H3zM21 17H8v4l-6-5.5L8 10v4h13z"/>',
  trick: '<path d="M12 1.5l3 7 7.500.6-5.700 5 1.700 7.400L12 17.600 5.500 21.500l1.700-7.400-5.700-5 7.500-.6z"/>', grapple: '<path d="M10.800 2h2.400v11.500c2.600-.4 4.500-2 4.900-4.500l-2.300 1L19.500 5l2.700 6.500-2-.6c-.5 4.600-3.700 7.300-7 7.500V22h-2.400v-3.600c-3.300-.2-6.500-2.900-7-7.500l-2 .6L4.500 5l3.700 5-2.300-1c.4 2.500 2.300 4.100 4.900 4.500z"/>', menu: '<path d="M4 5h16v2.600H4zM4 10.700h16v2.600H4zM4 16.400h16V19H4z"/>',
};
const icon = (n) => svg('0 0 24 24', ICON[n]);

export function makeHud(root, cb = {}) {
  root.textContent = ''; root.className = 'hud'; const add = (p, ...c) => { p.append(...c); return p; }, D = {}, old = {};
  const put = (k, v) => { if (old[k] !== v) { old[k] = v; D[k].textContent = v; } }, cls = (k, c, on) => { const q = k + '.' + c; on = !!on; if (old[q] !== on) { old[q] = on; D[k].classList.toggle(c, on); } }, sty = (k, p, v) => { const q = k + '|' + p; if (old[q] !== v) { old[q] = v; D[k].style.setProperty(p, v); } }, show = (k, on) => { const q = k + '?'; on = !!on; if (old[q] !== on) { old[q] = on; D[k].hidden = !on; } };
  const mk = (k, tag = 'div', c = 'h-' + k, t) => (D[k] = el(tag, c, t));

  /* ---- top: both players and the clock */
  const top = mk('top'), sideBox = (s) => { const b = mk(s, 'div', 'h-side ' + s), n = mk(s + 'N', 'b', 'h-name'), k = mk(s + 'K', 'span', 'h-kind'), v = mk(s + 'S', 'strong', 'h-score'), p = mk(s + 'P', 'div', 'h-pips'); add(b, add(el('div', 'h-who'), n, k), v, p); return b; };
  add(top, sideBox('me'), add(mk('mid'), mk('time', 'b', 'h-time', '8:00'), mk('goal', 'span', 'h-goal')), sideBox('foe'));
  const right = mk('corner'); add(right, mk('ping', 'span', 'h-ping'), mk('specs', 'span', 'h-specs')); const menuB = mk('menuB', 'button', 'h-menu'); menuB.type = 'button'; menuB.setAttribute('aria-label', 'Menu'); menuB.append(icon('menu')); menuB.onclick = () => act('menu'); right.append(menuB);
  /* ---- middle */
  const mid = mk('aim'); const cross = mk('cross'); add(cross, el('i', 'cl'), el('i', 'cr'), el('i', 'ct'), el('i', 'cb'), el('u')); const hit = mk('hit'); hit.append(svg('0 0 40 40', '<path d="M6 6l9 9M34 6l-9 9M6 34l9-9M34 34l-9-9"/>')); const ring = mk('ring'); ring.append(svg('0 0 60 60', '<circle class="bg" cx="30" cy="30" r="26"/><circle class="fg" pathLength="100" cx="30" cy="30" r="26"/>'));
  add(mid, cross, ring, hit, mk('intent', 'div', 'h-intent'), mk('spin', 'div', 'h-spin'), mk('range', 'div', 'h-range')); const hurt = mk('hurt');
  /* ---- bottom */
  const life = mk('life'); add(life, mk('hp', 'strong', 'h-hp', '100'), add(el('div', 'h-bars'), add(el('div', 'h-bar'), mk('hpB', 'i')), add(mk('fuel', 'div', 'h-bar thin'), mk('fuelB', 'i'))), mk('stance', 'span', 'h-stance'));
  const gun = mk('gun'); add(gun, mk('gunN', 'b', 'h-gunname'), add(el('div', 'h-ammo'), mk('ammo', 'strong', ''), mk('mag', 'span', '')), mk('rounds', 'div', 'h-rounds'));
  const row = mk('strip'); D.f = CLICKS.map((n, i) => { const c = el('button', 'ck'), now = el('span'), e = el('em'), t = el('small'), nx = el('strong'); c.type = 'button'; c.tabIndex = -1; c.onclick = () => switchClick(i); /* resting on it; a real click is read by input.js */ e.append(t, nx); c.append(el('i'), el('b', '', n), now, e); row.append(c); return { c, now, t, nx }; });
  const stk = mk('stick'); stk.append(el('i')); const touch = mk('touch');
  /* ---- messages */
  add(root, hurt, mid, top, right, mk('map', 'canvas', 'h-map'), life, gun, row, mk('feed'), mk('call'), mk('board'), mk('wheel'), mk('back'), mk('final'), mk('spec'), mk('note'), stk, touch); D.note.setAttribute('role', 'status'); D.map.width = D.map.height = 264;
  add(D.call, mk('callT', 'b', ''), mk('callS', 'span', '')); add(D.back, mk('backT', 'b', ''), mk('backS', 'span', '')); add(D.spec, mk('specT', 'span', ''), mk('specN', 'b', '')); add(D.final, el('div', 'bar up'), add(el('div', 'bar low'), add(el('div', 'fin'), mk('finT', 'b', '', 'FINAL SHOT'), mk('finN', 'span', 'who')), add(el('div', 'fin r'), mk('finG', 'span', 'tags'), mk('finS', 'strong', '')))); for (const k of ['board', 'final', 'spec', 'back', 'call', 'wheel', 'touch', 'stick', 'map']) show(k, false);

  /* ---- the touch buttons: input.js listens to data-act */
  for (const [a, n] of [['fire', 'Fire'], ['scope', 'Scope'], ['jump', 'Jump'], ['duck', 'Duck'], ['reload', 'Reload'], ['swap', 'Next gun'], ['trick', 'Tricks'], ['grapple', 'Grapple']]) { const b = el('button', 'tb tb-' + a); b.type = 'button'; b.dataset.act = a; b.setAttribute('aria-label', n); b.append(icon(a)); touch.append(b); }

  /* ---- the wheel */
  let wDraw = null;
  function drawWheel() {
    show('wheel', wheel.on); if (!wheel.on) { wDraw = null; return; } const w = D.wheel, k = wheel.k; w.textContent = ''; w.style.setProperty('--k', k); w.style.left = wheel.cx + 'px'; w.style.top = wheel.cy + 'px'; let paths = ''; const r0 = 50, r1 = 168, p = (r, a) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
    for (let i = 0; i < 5; i++) { const a = (i - .5) / 5 * 6.2832 + .022, b = (i + .5) / 5 * 6.2832 - .022, c = .022 * r1 / r0 - .022; paths += `<path d="M${p(r1, a)}A${r1} ${r1} 0 0 1 ${p(r1, b)}L${p(r0, b - c)}A${r0} ${r0} 0 0 0 ${p(r0, a + c)}Z"/>`; } const s = svg('-180 -180 360 360', paths + '<circle r="46"/>'); w.append(s); const seg = [...s.children], lab = [];
    wheel.items.forEach((id, i) => { const a = i / 5 * 6.2832, sw = /^sw\d$/.test(id) ? +id[2] : -1, b = el('button', 'wl' + (sw >= 0 ? ' sw' : ''), sw >= 0 ? `${ACTIONS[id].s}: ${nextOf(sw) === ctl.cl[sw].indexOf(doing(sw)) ? 'STAYS' : plain(ctl.cl[sw][nextOf(sw)]).toUpperCase()}` : ACTIONS[id].s || 'EMPTY'); b.type = 'button'; b.dataset.act = 'w' + i; b.style.left = Math.sin(a) * 113 * k + 'px'; b.style.top = -Math.cos(a) * 113 * k + 'px'; if (id === ctl.trick) b.classList.add('armed'); w.append(b); lab.push(b); }); const m = el('button', 'wl wm', input.mode === 'link' ? (wheel.page < wheel.pages - 1 ? 'MORE' : 'CLOSE') : wheel.page ? 'CLOSE' : 'TRICKS'); m.type = 'button'; m.dataset.act = 'w5'; w.append(m); lab.push(m); if (wheel.free) w.append(el('div', 'wh', 'Click far outside to close')); const dot = el('i', 'wd'); w.append(dot); wDraw = { seg, lab, dot, i: -2 };
  }
  function tickWheel() { if (!wheel.on || !wDraw) return; if (wDraw.i !== wheel.i) { wDraw.seg.forEach((q, i) => q.classList.toggle('on', i === wheel.i)); wDraw.lab.forEach((q, i) => q.classList.toggle('on', i === wheel.i)); wDraw.i = wheel.i; } wDraw.dot.style.transform = `translate(${wheel.dx.toFixed(1)}px,${wheel.dy.toFixed(1)}px)`; }

  /* ---- the three clicks: what each one does now, and under it the switch with what comes next. Lights up on every click, viewers see how he does it */
  const word = (a) => (wheel.on ? 'Pick on the wheel' : a === 'scope' ? (input.scoped ? 'Leave the scope' : 'Use the scope') : a === 'duck' && input.ducked ? 'Stand up' : a === 'trick' ? (S.air ? `Trick: ${ACTIONS[ctl.trick].n.replace(/^Spin /, '')}` : 'Open the wheel') : plain(a));
  const again = (n, c) => { n.classList.remove('hit', 'new'); void n.offsetWidth; n.classList.add(c); };
  let stripKey = '', seen = 0, seenS = 0; function tickStrip() {
    const on = input.mode === 'link' && !S.watching; show('strip', on); if (root.classList.contains('lk') !== on) root.classList.toggle('lk', on); strip.on = on; if (!on) { strip.at = -1; seen = clicked.n; seenS = switched.n; return; }
    const lock = ctl.look === 'full', k = CLICKS.map((_, i) => doing(i) + nextOf(i)).join() + input.scoped + input.ducked + wheel.on + ctl.trick + S.air + lock + innerWidth + 'x' + innerHeight;
    if (k !== stripKey) {
      stripKey = k; D.f.forEach((f, i) => { const a = doing(i), n = ctl.cl[i][nextOf(i)]; f.now.textContent = word(a); f.t.textContent = lock ? 'On the wheel, next' : 'Switch to'; f.nx.textContent = n === a ? 'Stays' : plain(n); f.c.setAttribute('aria-label', `${CLICKS[i]}: ${plain(a)}. Switch to ${plain(n)}`); f.c.classList.toggle('act', (a === 'scope' && input.scoped) || (a === 'duck' && input.ducked)); f.c.classList.toggle('lock', lock); f.c.classList.toggle('off', wheel.on); });
      const q = D.f.map((f) => f.c.getBoundingClientRect()); strip.l = q[0].left; strip.r = q[2].right; strip.t = q[0].top; strip.b = q[0].bottom; q.forEach((b, i) => { strip.x[i] = b.left + b.width / 2; });
    }
    const at = lock ? -1 : strip.at; if (old.at !== at) { old.at = at; D.f.forEach((f, i) => f.c.classList.toggle('at', i === at)); }
    if (switched.n !== seenS) { seenS = switched.n; seen = clicked.n; again(D.f[switched.i].c, 'new'); api.note(`${CLICKS[switched.i]}: ${plain(doing(switched.i))}`, 1.6); } else if (clicked.n !== seen) { seen = clicked.n; if (strip.at < 0) again(D.f[clicked.i].c, 'hit'); }
  }

  /* ---- names of the own team, kept between frames */
  const tagE = new Map(), tagBox = mk('tags'); root.prepend(tagBox);
  function drawTags(l) {
    for (const [id, t] of tagE) if (!l?.some((q) => q.id === id)) { t.e.remove(); tagE.delete(id); }
    for (const q of l || []) { let t = tagE.get(q.id); if (!t) { const e = el('div', 'nt'), n = el('b'), h = el('i'); e.append(n, h); tagBox.append(e); tagE.set(q.id, t = { e, n, h, k: '' }); } const k = q.name + q.side + Math.round(q.hp); if (k !== t.k) { t.k = k; t.n.textContent = q.name; t.e.classList.toggle('mind', q.side === 'link'); t.e.classList.toggle('hands', q.side === 'hands'); t.h.style.transform = `scaleX(${clamp(q.hp / 100, 0, 1)})`; } t.e.style.transform = `translate(${(q.x * innerWidth).toFixed(1)}px,${(q.y * innerHeight).toFixed(1)}px) translate(-50%,-100%) scale(${clamp(1.12 - q.d / 130, .72, 1.05).toFixed(2)})`; }
  }

  /* ---- small map: the deck from above, turned with the player */
  let base = null, mapD = 0; const mctx = D.map.getContext('2d');
  function setMap(boxes, b) { const s = 4, c = document.createElement('canvas'); c.width = Math.ceil((b.x1 - b.x0) * s); c.height = Math.ceil((b.z1 - b.z0) * s); const g = c.getContext('2d'); for (const q of [...boxes].sort((m, n) => m.c[1] + m.h[1] - n.c[1] - n.h[1])) { const t = q.c[1] + q.h[1]; if (t < -3) continue; g.save(); g.translate((q.c[0] - b.x0) * s, (q.c[2] - b.z0) * s); g.rotate(-(q.yaw || 0)); g.fillStyle = t < .3 ? '#3a464e' : t < 3 ? '#6d7e88' : '#9fb0ba'; g.fillRect(-q.h[0] * s, -q.h[2] * s, q.h[0] * 2 * s, q.h[2] * 2 * s); g.restore(); } base = { c, s, b }; }
  function drawMap(m, dt) { const on = ctl.minimap && base && m; show('map', on); if (!on || (mapD -= dt) > 0) return; mapD = .05; const g = mctx, W = D.map.width, z = 1.1; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.clip(); g.fillStyle = '#0c1216cc'; g.fillRect(0, 0, W, W); g.translate(W / 2, W / 2); /* forward is up; right of the player is right on the map */ const ch = Math.cos(m.h) * z, sh = Math.sin(m.h) * z; g.transform(-ch, -sh, sh, -ch, 0, 0); const px = (x, zz) => [(x - m.x) * base.s, (zz - m.z) * base.s]; g.drawImage(base.c, ...px(base.b.x0, base.b.z0)); if (m.go) { const [x, y] = px(m.go[0], m.go[1]); g.strokeStyle = '#56dcff'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); } for (const f of m.mates || []) { const [x, y] = px(f[0], f[1]); g.fillStyle = m.warm ? '#56dcff' : '#ff9147'; g.fillRect(x - 7, y - 7, 14, 14); } for (const f of m.foes || []) { const [x, y] = px(f[0], f[1]); g.fillStyle = m.mates && !m.warm ? '#56dcff' : '#ff9147'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } g.restore(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(W / 2, W / 2 - 13); g.lineTo(W / 2 + 9, W / 2 + 10); g.lineTo(W / 2, W / 2 + 5); g.lineTo(W / 2 - 9, W / 2 + 10); g.fill(); }

  /* ------------------------------------------------------------ public */
  const S = { air: false, watching: false }; let hitT = 0, callT = 0, noteT = 0, spinShow = 0, pips = ['', '']; const later = (node, ms) => setTimeout(() => node.remove(), ms);
  /* a row of marks, one for every point of a short match */
  function pip(k, n, goal, i) { const key = n + '/' + goal; if (pips[i] === key) return; pips[i] = key; const p = D[k + 'P']; p.textContent = ''; if (goal > 0 && goal <= 15) for (let q = 0; q < goal; q++) p.append(el('i', q < n ? 'on' : '')); }
  function person(k, p, goal, i) { put(k + 'N', p?.name || (k === 'foe' ? 'Waiting' : 'You')); put(k + 'K', p?.tag || (p?.kind === 'link' ? 'Mind' : p?.kind === 'hands' ? 'Hands' : p?.kind === 'range' ? 'Free range' : '')); put(k + 'S', String(p?.score ?? 0)); const side = p?.side || p?.kind; cls(k, 'mind', side === 'link'); cls(k, 'hands', side === 'hands'); pip(k, p?.score || 0, goal, i); }
  const api = {
    root, visible(on) { root.hidden = !on; },
    /* once per frame with the state object (see the report). Missing fields are simply not shown */
    set(s, dt) {
      const m = s.me || {}; S.air = !!s.air; S.watching = !!s.watching; const link = input.mode === 'link', tch = input.mode === 'touch', free = link && ctl.look === 'cursor' && !input.scoped;
      person('me', m, s.goal, 0); show('foe', !!s.foe || !s.solo); if (s.foe || !s.solo) person('foe', s.foe, s.goal, 1); put('time', s.time === undefined ? '' : s.time === null ? 'FREE' : clock(s.time)); cls('time', 'low', s.time !== null && s.time < 31); put('goal', s.goalText || (s.goal ? `First to ${s.goal}` : ''));
      put('ping', s.ping === undefined || s.ping === null ? '' : `${Math.round(s.ping)} ms`); cls('ping', 'bad', s.ping > 120); put('specs', s.spectators ? `${s.spectators} watching` : ''); show('menuB', tch || (link && ctl.look === 'cursor') || !!s.watching);
      const alive = m.alive !== false && !s.watching; show('life', alive); show('gun', alive && !!m.gun); const hp = Math.max(0, Math.round(m.hp ?? 100)); put('hp', String(hp)); sty('hpB', 'transform', `scaleX(${clamp(hp / 100, 0, 1)})`); cls('life', 'low', hp < 36); show('fuel', m.fuel !== undefined && m.kind === 'link'); if (m.fuel !== undefined) sty('fuelB', 'transform', `scaleX(${clamp(m.fuel, 0, 1).toFixed(2)})`); put('stance', input.strafing ? 'Strafing' : input.ducked ? 'Ducked' : '');
      if (m.gun) { put('gunN', m.gun); put('ammo', String(m.ammo ?? 0)); put('mag', m.mag ? `/ ${m.mag}` : ''); cls('gun', 'empty', m.ammo === 0); const key = m.ammo + '|' + m.mag; if (old.rounds !== key) { old.rounds = key; D.rounds.textContent = ''; for (let i = 0; i < Math.min(m.mag || 0, 20); i++) D.rounds.append(el('i', i < m.ammo ? 'on' : '')); } }
      /* aim: the crosshair sits where the shot goes */
      const x = s.aimX ?? 0, y = s.aimY ?? 0, ax = free ? cur.fx : innerWidth * (.5 + x / 2), ay = free ? cur.fy : innerHeight * (.5 - y / 2); sty('aim', 'transform', `translate(${ax.toFixed(1)}px,${ay.toFixed(1)}px)`); const low = link && strip.on && ctl.look === 'cursor'; show('cross', alive && !m.scoped && !wheel.on && !(free && strip.at >= 0)); cls('intent', 'up', low && !m.scoped && ay > strip.t - 90); sty('cross', '--g', (4 + clamp(s.spread ?? .15, 0, 1) * 30).toFixed(1) + 'px'); cls('cross', 'on', s.onTarget); /* the lens and its reticle belong to guns.js, here is only the distance */ show('range', alive && !!m.scoped && s.range > 0); if (s.range > 0) put('range', `${Math.round(s.range)} m`);
      const rl = m.reload; show('ring', alive && rl > 0 && rl < 1); if (rl > 0) sty('ring', '--p', (100 - rl * 100).toFixed(0)); const it = alive && !(free && strip.at >= 0) ? s.intent ?? intent() : ''; put('intent', it); cls('intent', 'no', it.startsWith('NO WAY')); cls('intent', 'far', m.scoped);
      const deg = Math.round(Math.abs(s.spin || 0) / 10) * 10; if (deg >= 120 && s.air) { spinShow = .7; put('spin', deg + '°'); } else spinShow -= dt; cls('spin', 'on', spinShow > 0); cls('spin', 'big', deg >= 700);
      if (hitT > 0) { hitT -= dt; cls('hit', 'on', hitT > 0); } if (callT > 0 && (callT -= dt) <= 0) show('call', false); if (noteT > 0 && (noteT -= dt) <= 0) cls('note', 'on', false);
      show('back', m.alive === false && s.respawn > 0 && !s.final); if (s.respawn > 0) { put('backT', String(Math.ceil(s.respawn))); put('backS', s.respawnText || 'Back on deck'); } show('spec', !!s.watching); if (s.watching) { put('specT', 'Watching'); put('specN', s.watching); }
      show('touch', tch && alive); const sk = tch && stick.id !== null; show('stick', sk); if (sk) { sty('stick', 'left', stick.ox + 'px'); sty('stick', 'top', stick.oy + 'px'); D.stick.firstChild.style.transform = `translate(${stick.x * 40}px,${-stick.y * 40}px)`; } if (tch) cls('touch', 'scoped', input.scoped);
      tickWheel(); tickStrip(); drawMap(s.map, dt); drawTags(s.tags);
    },
    wheel: drawWheel, /* call from the input hook onWheel */ setMap,
    /* own shot landed: kind 'body' | 'head' | 'out' (tagged out) | 'drone' */
    hit(kind = 'body') { hitT = kind === 'out' ? .42 : .2; D.hit.className = 'h-hit ' + kind; old['hit.on'] = false; void D.hit.offsetWidth; cls('hit', 'on', true); },
    /* somebody shot at us: angle of the shooter seen from our view, 0 = in front, + = right, in radians */
    hurt(angle, amount = .5) { const a = el('i'); a.style.setProperty('--a', angle + 'rad'); a.style.setProperty('--o', clamp(.45 + amount, 0, 1)); D.hurt.append(a); later(a, 1100); },
    /* the trick feed. {tags:['720','NO-SCOPE'], score:950, dist:84} */
    trick(t) { const r = el('div', 'tr' + (t.score >= 800 ? ' big' : '')), g = el('div', 'tg'); const tags = [...(t.tags || [])]; if (t.dist > 40 && !tags.some((q) => /\d m$/.test(q))) tags.push(`${Math.round(t.dist)} m`); tags.forEach((q, i) => { const s = el('span', '', q); s.style.animationDelay = i * 70 + 'ms'; g.append(s); }); const v = el('strong', '', `+${t.score}`); v.style.animationDelay = tags.length * 70 + 'ms'; r.append(v, g); D.feed.prepend(r); while (D.feed.children.length > 3) D.feed.lastChild.remove(); setTimeout(() => r.classList.add('bye'), 3300); later(r, 3700); },
    /* a team match: who tagged whom. by = null: fell into the sea */
    kill(by, id, a = '', b = '') { const r = el('div', 'kl'); if (by) r.append(el('b', a === 'link' ? 'mind' : 'hands', by), el('span', '', 'tagged')); r.append(el('b', b === 'link' ? 'mind' : 'hands', id)); if (!by) r.append(el('span', '', 'fell overboard')); D.feed.append(r); while (D.feed.children.length > 5) D.feed.firstChild.remove(); setTimeout(() => r.classList.add('bye'), 4300); later(r, 4700); },
    /* big line in the upper middle: "TAGGED OUT" / "cryko" */
    call(title, sub = '', sec = 1.8, tone = '') { D.call.className = 'h-call ' + tone; put('callT', title); put('callS', sub); show('call', false); void D.call.offsetWidth; show('call', true); callT = sec; },
    note(text, sec = 2.2) { put('note', text); cls('note', 'on', true); noteT = sec; },
    /* the last shot again: black bars and who did it. final(null) ends it */
    final(f) { show('final', !!f); root.classList.toggle('cine', !!f); if (!f) return; put('finT', f.title || 'FINAL SHOT'); put('finN', f.name || ''); put('finG', (f.tags || []).join(' · ')); put('finS', f.score ? `+${f.score}` : ''); D.final.classList.toggle('mind', f.kind === 'link'); D.final.classList.toggle('hands', f.kind === 'hands'); },
    /* Tab: rows = [[label, mine, theirs], ...], people = [me, foe]; board(null) closes it. In a team match a row is one place on both lists */
    board(rows, people = []) { show('board', !!rows); if (!rows) return; const t = el('table'), hd = el('thead'), b = el('tbody'), r0 = el('tr'); r0.append(el('th', people[0]?.kind === 'link' ? 'mind' : 'hands', people[0]?.name || 'You'), el('th'), el('th', people[1]?.kind === 'link' ? 'mind' : 'hands', people[1]?.name || '')); hd.append(r0); for (const [l, x, y] of rows) { const r = el('tr'); r.append(el('td', '', x), el('th', '', l), el('td', '', y ?? '')); b.append(r); } t.append(hd, b); D.board.replaceChildren(t); },
    reset() { D.feed.textContent = D.hurt.textContent = ''; drawTags(null); hitT = callT = spinShow = 0; show('call', false); cls('hit', 'on', false); api.final(null); api.board(null); },
  };
  return api;
}
