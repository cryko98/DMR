/* Hands-free lab: a cursor driven by head and eye direction from the webcam, inside one small arena.
   Everything runs in the browser. The camera picture is never sent anywhere. */
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const $ = (s) => document.querySelector(s);
const arena = $('#arena'), layer = $('#layer'), cur = $('#cur'), video = $('#video'), view = $('#camView'), vctx = view.getContext('2d');
const scr = { intro: $('#scrIntro'), load: $('#scrLoad'), calib: $('#scrCalib'), ready: $('#scrReady'), done: $('#scrDone') };
const opt = { sens: $('#sens'), blink: $('#optBlink'), dwell: $('#optDwell'), eyes: $('#optEyes') };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const S = {
  src: 'none',            // 'cam' | 'mouse'
  phase: 'intro',         // intro | load | calib | ready | run | done
  x: 0.5, y: 0.5,         // pointer, 0..1 inside the arena
  tx: 0.5, ty: 0.5,       // where the tracker wants it
  face: false, shut: false, shutAt: 0, fx: 0.5, fy: 0.5,
  neutral: null, calib: null,
  over: null, dwell: 0, dwellLock: null,
  task: -1, t0: 0, time: 0, miss: 0, clicks: 0,
};
let landmarker = null, stream = null, lastVideoT = -1, lastT = performance.now();

function show(name) { for (const k in scr) scr[k].hidden = k !== name; S.phase = name || 'run'; }
function status(txt, cls) { const el = $('#status'); el.className = 'status' + (cls ? ' ' + cls : ''); $('#statusTxt').textContent = txt; }

/* ---------- camera + model ---------- */
async function startCamera() {
  $('#introErr').hidden = true; show('load');
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video.srcObject = stream; await video.play(); $('#camOff').hidden = true;
    if (!landmarker) {
      const { FaceLandmarker, FilesetResolver } = await import(MP + '/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(MP + '/wasm');
      const make = (delegate) => FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true });
      try { landmarker = await make('GPU'); } catch (e) { landmarker = await make('CPU'); }
    }
    S.src = 'cam'; cur.hidden = false; beginCalib();
  } catch (e) {
    stopCamera(); show('intro'); const el = $('#introErr'); el.hidden = false;
    el.textContent = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'The camera was blocked. Allow it in the address bar and try again.' : e && (e.name === 'NotFoundError' || e.message === 'nocam') ? 'No camera was found on this device. You can still preview with the mouse.' : 'The tracker could not start. Check your connection and try again.';
  }
}
function stopCamera() {
  if (stream) for (const t of stream.getTracks()) t.stop(); stream = null; video.srcObject = null; S.face = false;
  if (S.src === 'cam') { S.src = 'none'; cur.hidden = true; clearTask(); show('intro'); }
  $('#camOff').hidden = false; vctx.clearRect(0, 0, view.width, view.height); status('Not tracking');
}
function beginCalib() { S.calib = { n: 0, hx: 0, hy: 0, ex: 0, ey: 0, t: 0 }; S.neutral = S.neutral || null; show('calib'); $('#calibMsg').textContent = 'Hold still…'; }

/* nose position against the eye line gives head turn; the eye-look blendshapes add where the eyes point */
function read(res) {
  const lm = res.faceLandmarks && res.faceLandmarks[0]; if (!lm) return null;
  const a = lm[33], b = lm[263], nose = lm[1], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;
  const o = { hx: (nose.x - mx) / d, hy: (nose.y - my) / d, ex: 0, ey: 0, blink: 0, lm };
  const cats = res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories;
  if (cats) {
    const g = {}; for (const c of cats) g[c.categoryName] = c.score;
    const left = ((g.eyeLookOutLeft || 0) + (g.eyeLookInRight || 0)) / 2, right = ((g.eyeLookInLeft || 0) + (g.eyeLookOutRight || 0)) / 2;
    o.ex = left - right; o.ey = ((g.eyeLookDownLeft || 0) + (g.eyeLookDownRight || 0)) / 2 - ((g.eyeLookUpLeft || 0) + (g.eyeLookUpRight || 0)) / 2;
    o.blink = Math.min(g.eyeBlinkLeft || 0, g.eyeBlinkRight || 0);
  }
  return o;
}
function track(now, dt) {
  if (!landmarker || !stream || video.readyState < 2 || video.currentTime === lastVideoT) return;
  lastVideoT = video.currentTime;
  let o = null; try { o = read(landmarker.detectForVideo(video, now)); } catch (e) { /* a dropped frame */ }
  drawCam(o);
  S.face = !!o; if (!o) { status('No face in view', 'is-warn'); return; }
  status(S.phase === 'calib' ? 'Calibrating' : 'Tracking', 'is-on');
  if (S.calib) {
    const c = S.calib; c.n++; c.hx += o.hx; c.hy += o.hy; c.ex += o.ex; c.ey += o.ey; c.t += dt;
    if (c.t > 1.3 && c.n > 12) { S.neutral = { hx: c.hx / c.n, hy: c.hy / c.n, ex: c.ex / c.n, ey: c.ey / c.n }; S.calib = null; S.x = S.tx = 0.5; S.y = S.ty = 0.5; if (S.task < 0 || S.phase === 'calib') { if (S.task >= 0 && S.task < TASKS.length) show(''); else show('ready'); } }
    return;
  }
  if (!S.neutral) return;
  /* a long blink is the click: freeze the ring while the eyes are closed so it does not drift */
  const shut = opt.blink.checked && o.blink > 0.55;
  if (shut && !S.shut) { S.shut = true; S.shutAt = now; S.fx = S.x; S.fy = S.y; }
  else if (!shut && S.shut) { S.shut = false; const held = now - S.shutAt; if (held > 230 && held < 1500) click(S.fx, S.fy); }
  cur.classList.toggle('is-shut', S.shut && now - S.shutAt > 230);
  if (S.shut) { S.tx = S.fx; S.ty = S.fy; return; }
  const n = S.neutral, k = +opt.sens.value, eye = opt.eyes.checked ? 1 : 0;
  S.tx = clamp(0.5 - (o.hx - n.hx) * 2.3 * k - (o.ex - n.ex) * 0.22 * eye * k, 0, 1);
  S.ty = clamp(0.5 + (o.hy - n.hy) * 3.4 * k + (o.ey - n.ey) * 0.2 * eye * k, 0, 1);
}
function drawCam(o) {
  const w = view.width, h = view.height; vctx.save(); vctx.translate(w, 0); vctx.scale(-1, 1); vctx.drawImage(video, 0, 0, w, h);
  if (o) {
    vctx.fillStyle = 'rgba(30,242,255,.85)'; for (let i = 0; i < o.lm.length && i < 468; i += 3) vctx.fillRect(o.lm[i].x * w - 0.8, o.lm[i].y * h - 0.8, 1.6, 1.6);
    vctx.fillStyle = '#ff2bd6'; for (let i = 468; i < o.lm.length; i++) vctx.fillRect(o.lm[i].x * w - 1.5, o.lm[i].y * h - 1.5, 3, 3);
  }
  vctx.restore();
}

/* ---------- pointer, hover and clicks ---------- */
function targets() { return [...arena.querySelectorAll('.hit, [data-face]')].filter((el) => el.offsetParent !== null); }
function under(px, py) {
  const r0 = arena.getBoundingClientRect(); let best = null;
  for (const el of targets()) { const r = el.getBoundingClientRect(), x = px + r0.left, y = py + r0.top, pad = 6; if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) best = el; }
  return best;
}
function click(nx, ny) {
  if (S.phase === 'intro' || S.phase === 'load' || S.phase === 'calib') return;
  const el = under(nx * arena.clientWidth, ny * arena.clientHeight);
  cur.classList.remove('is-click'); void cur.offsetWidth; cur.classList.add('is-click');
  if (S.phase === 'run') S.clicks++;
  if (el) { if (el._hit) el._hit(); else el.click(); } else if (S.phase === 'run' && TASKS[S.task] && TASKS[S.task].clicks) S.miss++;
}
function pointer(dt) {
  if (S.src === 'none') return;
  const dx = S.tx - S.x, dy = S.ty - S.y, dist = Math.hypot(dx, dy), a = S.src === 'mouse' ? 1 : clamp(dist * 9, 0.07, 0.55); /* small moves are smoothed hard, big moves follow fast */
  S.x += dx * a; S.y += dy * a;
  const px = S.x * arena.clientWidth, py = S.y * arena.clientHeight; cur.style.transform = `translate(${px}px, ${py}px)`;
  const el = under(px, py);
  if (el !== S.over) { if (S.over) S.over.classList.remove('is-over'); if (el) el.classList.add('is-over'); S.over = el; S.dwell = 0; if (el !== S.dwellLock) S.dwellLock = null; }
  /* hold to click: stay on one target for a second */
  if (el && opt.dwell.checked && el !== S.dwellLock && !S.shut && (S.phase === 'run' || S.phase === 'ready' || S.phase === 'done')) {
    S.dwell += dt; if (S.dwell >= 1) { S.dwell = 0; S.dwellLock = el; click(S.x, S.y); }
  } else if (!el) S.dwell = 0;
  cur.style.setProperty('--dw', el && opt.dwell.checked && el !== S.dwellLock ? S.dwell.toFixed(3) : 0);
}

/* ---------- the three tasks ---------- */
function clearTask() { layer.replaceChildren(); S.over = null; S.dwell = 0; $('#taskLine').textContent = ''; }
function el(cls, x, y, size, txt) { const e = document.createElement('div'); e.className = cls; e.style.left = x * 100 + '%'; e.style.top = y * 100 + '%'; e.style.width = e.style.height = size + 'px'; if (txt) e.textContent = txt; layer.append(e); return e; }
function say(title, sub) { $('#hudTask').textContent = `Task ${S.task + 1}/${TASKS.length} · ${title}`; $('#taskLine').innerHTML = sub ? `<small>${sub}</small>` : ''; }
const unit = () => Math.min(arena.clientWidth, arena.clientHeight);
const near = (x, y, r) => Math.hypot((S.x - x) * arena.clientWidth, (S.y - y) * arena.clientHeight) < r; /* is the ring within r pixels of a spot given in arena units */
const TASKS = [
  { clicks: true, start() {
    const spots = [[0.22, 0.32], [0.78, 0.66], [0.5, 0.3], [0.2, 0.72], [0.8, 0.3], [0.5, 0.68]]; let i = 0;
    const next = () => { if (i >= spots.length) return nextTask(); say('Pop the targets', `Aim the ring and click · ${i}/${spots.length}`); const t = el('hit', spots[i][0], spots[i][1], unit() * 0.2, String(i + 1)); t._hit = () => { t.remove(); i++; next(); }; };
    next();
  } },
  { clicks: false, start() {
    const spots = [[0.3, 0.42], [0.7, 0.58]]; let i = 0, z = null, held = 0;
    const next = () => { if (z) z.remove(); if (i >= spots.length) { this.tick = null; return nextTask(); } say('Hold steady', `Keep the ring inside the circle · ${i}/${spots.length}`); z = el('zone', spots[i][0], spots[i][1], unit() * 0.36); z.append(document.createElement('i')); held = 0; };
    this.tick = (dt) => { if (!z) return; const r = z.getBoundingClientRect(), a = arena.getBoundingClientRect(), dx = S.x * a.width + a.left - (r.left + r.width / 2), dy = S.y * a.height + a.top - (r.top + r.height / 2), inside = Math.hypot(dx, dy) < r.width / 2; z.classList.toggle('is-in', inside); held = inside ? held + dt : Math.max(0, held - dt * 1.5); z.style.setProperty('--p', clamp(held / 2.5, 0, 1).toFixed(3)); if (held >= 2.5) { i++; next(); } };
    next();
  } },
  { clicks: false, start() {
    const spots = [[0.14, 0.72], [0.34, 0.3], [0.56, 0.7], [0.74, 0.28], [0.88, 0.66]], nodes = spots.map((p, n) => el('node', p[0], p[1], unit() * 0.17, String(n + 1))); let i = 0;
    const paint = () => { nodes.forEach((n, k) => { n.classList.toggle('is-next', k === i); n.classList.toggle('is-done', k < i); }); say('Run the gates', `Steer through the gates in order · ${i}/${spots.length}`); };
    this.tick = () => { if (near(spots[i][0], spots[i][1], unit() * 0.085)) { i++; if (i >= spots.length) { this.tick = null; return nextTask(); } paint(); } };
    paint();
  } },
  { clicks: false, start() {
    const total = 6; let i = 0, c = null, p = null;
    const spawn = () => { if (c) c.remove(); if (i >= total) { this.tick = null; return nextTask(); } say('Catch the coins', `Touch each coin with the ring · ${i}/${total}`); const a = Math.random() * Math.PI * 2, sp = 0.13 + i * 0.012; p = { x: 0.15 + Math.random() * 0.7, y: 0.22 + Math.random() * 0.56, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp }; if (Math.hypot(p.x - S.x, p.y - S.y) < 0.25) { p.x = 1 - p.x; p.y = 1 - p.y; } c = el('coin', p.x, p.y, unit() * 0.13, '$'); };
    this.tick = (dt) => { if (!c) return; p.x += p.vx * dt; p.y += p.vy * dt; if (p.x < 0.08 || p.x > 0.92) { p.vx *= -1; p.x = clamp(p.x, 0.08, 0.92); } if (p.y < 0.16 || p.y > 0.84) { p.vy *= -1; p.y = clamp(p.y, 0.16, 0.84); } c.style.left = p.x * 100 + '%'; c.style.top = p.y * 100 + '%'; if (near(p.x, p.y, unit() * 0.085)) { i++; spawn(); } };
    spawn();
  } },
  { clicks: false, start() {
    const need = 4, z = el('zone', 0.5, 0.5, unit() * 0.3); z.append(document.createElement('i')); let t = 0, held = 0;
    say('Follow the drone', 'Stay on the moving circle until it fills');
    this.tick = (dt) => { t += dt; const x = 0.5 + Math.sin(t * 0.7) * 0.3, y = 0.5 + Math.sin(t * 1.1 + 0.6) * 0.22; z.style.left = x * 100 + '%'; z.style.top = y * 100 + '%'; const inside = near(x, y, unit() * 0.15); z.classList.toggle('is-in', inside); held = inside ? held + dt : Math.max(0, held - dt * 0.5); z.style.setProperty('--p', clamp(held / need, 0, 1).toFixed(3)); if (held >= need) { this.tick = null; nextTask(); } };
  } },
  { clicks: true, start() {
    const want = 'DMR', keys = ['R', 'X', 'D', 'M', 'K', 'N']; let got = 0;
    const word = document.createElement('div'); word.className = 'word'; layer.append(word);
    const paint = () => { word.innerHTML = `<b>${want.slice(0, got)}</b>${'_'.repeat(want.length - got)}`; say('Spell DMR', `Click the letters in order · ${got}/${want.length}`); };
    keys.forEach((k, n) => { const b = el('hit key', 0.2 + (n % 3) * 0.3, 0.46 + Math.floor(n / 3) * 0.28, unit() * 0.2, k); b._hit = () => { if (k === want[got]) { b.classList.add('is-done'); got++; paint(); if (got === want.length) setTimeout(nextTask, 350); } else if (!b.classList.contains('is-done')) { S.miss++; b.classList.add('is-bad'); setTimeout(() => b.classList.remove('is-bad'), 350); } }; });
    paint();
  } },
];
function startRun() { S.task = -1; S.miss = 0; S.clicks = 0; S.time = 0; show(''); nextTask(); }
function nextTask() { clearTask(); S.task++; if (S.task >= TASKS.length) return finish(); TASKS[S.task].start(); }
function finish() {
  S.task = -1; clearTask(); $('#hudTask').textContent = 'Finished'; const t = S.time.toFixed(1), mouse = S.src === 'mouse';
  $('#doneTitle').textContent = mouse ? 'Done. Now try it for real.' : 'Done. No hands.'; $('#doneTime').textContent = t; $('#doneMiss').textContent = S.miss;
  $('#doneMsg').textContent = mouse ? 'That was the mouse preview. Enable the camera to do it with your face.' : S.time < 80 ? 'Fast. Zach does all of this by thought alone, every day.' : 'Harder than it looks, right? Zach does all of this by thought alone, every day.';
  const text = mouse ? 'Can you control a cursor without your hands? Try the $DMR hands-free challenge.' : `I controlled a cursor with my face in ${t}s. No hands. Zach does it with his mind. Beat my time:`;
  $('#btnShare').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://www.deadmanrolln.fun/handsfree');
  show('done');
}

/* ---------- loop + controls ---------- */
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  if (S.src === 'cam') track(now, dt);
  pointer(dt);
  if (S.phase === 'run') { S.time += dt; $('#hudTime').textContent = S.time.toFixed(1); const t = TASKS[S.task]; if (t && t.tick) t.tick(dt); }
  requestAnimationFrame(frame);
}
$('#btnCam').addEventListener('click', startCamera);
$('#btnMouse').addEventListener('click', () => { S.src = 'mouse'; cur.hidden = false; status('Mouse preview', 'is-warn'); show('ready'); });
arena.addEventListener('pointermove', (e) => { if (S.src !== 'mouse') return; const r = arena.getBoundingClientRect(); S.tx = clamp((e.clientX - r.left) / r.width, 0, 1); S.ty = clamp((e.clientY - r.top) / r.height, 0, 1); });
arena.addEventListener('pointerdown', (e) => { if (S.src !== 'mouse' || e.target.closest('button, a')) return; const r = arena.getBoundingClientRect(); click(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)); });
$('#btnStart').dataset.face = '1'; $('#btnAgain').dataset.face = '1';
$('#btnStart').addEventListener('click', startRun); $('#btnAgain').addEventListener('click', startRun);
$('#btnCenter').addEventListener('click', () => { if (S.src === 'cam') { const back = S.phase; S.calib = { n: 0, hx: 0, hy: 0, ex: 0, ey: 0, t: 0 }; if (back !== 'run') beginCalib(); } });
$('#btnStop').addEventListener('click', stopCamera);
addEventListener('pagehide', () => { if (stream) for (const t of stream.getTracks()) t.stop(); });
window.__hf = { S, TASKS, click, startRun, set(x, y) { S.tx = x; S.ty = y; } };
requestAnimationFrame(frame);
