(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = (a, b) => a + Math.random() * (b - a);
  const MAG = '255,43,214', CY = '30,242,255';

  /* ---------- start ---------- */
  requestAnimationFrame(() => { document.body.classList.add('is-live'); typeLead(); startGhost(); });

  /* ---------- typed lead ---------- */
  function typeLead() {
    const el = $('#typed'); if (!el) return;
    const text = el.dataset.text;
    if (reduced) { el.textContent = text; return; }
    let i = 0;
    const tick = () => {
      el.textContent = text.slice(0, ++i);
      if (i < text.length) setTimeout(tick, text[i - 1] === '.' ? 420 : rand(18, 55));
    };
    setTimeout(tick, 500);
  }

  /* ---------- hero neural network ---------- */
  const net = $('#net'), hero = $('#hero');
  if (net) {
    const ctx = net.getContext('2d');
    let w, h, dpr, nodes = [], pulses = [], mouse = { x: -999, y: -999 }, visible = true, fired = 0;
    const LINK = 150;
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = net.clientWidth; h = net.clientHeight;
      net.width = w * dpr; net.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(120, Math.round((w * h) / 13000));
      nodes = Array.from({ length: n }, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(-.22, .22), vy: rand(-.22, .22), r: rand(1, 2.6), glow: 0, c: Math.random() < .5 ? MAG : CY }));
    };
    const neighbors = (a) => nodes.filter(b => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < LINK);
    const fire = (from) => {
      const nb = neighbors(from); if (!nb.length) return;
      const to = nb[(Math.random() * nb.length) | 0];
      pulses.push({ from, to, t: 0, hops: (rand(2, 7)) | 0, c: from.c });
      from.glow = 1; fired++;
    };
    const frame = () => {
      if (visible) {
        ctx.clearRect(0, 0, w, h);
        for (const n of nodes) {
          n.x += n.vx; n.y += n.vy;
          if (n.x < 0 || n.x > w) n.vx *= -1;
          if (n.y < 0 || n.y > h) n.vy *= -1;
          const dm = Math.hypot(n.x - mouse.x, n.y - mouse.y);
          if (dm < 130 && Math.random() < .03) fire(n);
          n.glow *= .94;
        }
        ctx.lineWidth = 1;
        for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < LINK) {
            ctx.strokeStyle = `rgba(150,120,255,${(1 - d / LINK) * .22})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        for (const n of nodes) {
          const dm = Math.hypot(n.x - mouse.x, n.y - mouse.y);
          if (dm < 190) {
            ctx.strokeStyle = `rgba(${CY},${(1 - dm / 190) * .6})`;
            ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
          }
          ctx.fillStyle = `rgba(${n.c},${.55 + n.glow * .45})`;
          ctx.shadowColor = `rgba(${n.c},1)`; ctx.shadowBlur = 6 + n.glow * 22;
          ctx.beginPath(); ctx.arc(n.x, n.y, n.r + n.glow * 3, 0, 6.283); ctx.fill();
        }
        for (let i = pulses.length - 1; i >= 0; i--) {
          const p = pulses[i]; p.t += .035;
          const x = p.from.x + (p.to.x - p.from.x) * p.t, y = p.from.y + (p.to.y - p.from.y) * p.t;
          ctx.strokeStyle = `rgba(${p.c},.85)`; ctx.lineWidth = 1.6;
          const tx = p.from.x + (p.to.x - p.from.x) * Math.max(0, p.t - .3), ty = p.from.y + (p.to.y - p.from.y) * Math.max(0, p.t - .3);
          ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.shadowColor = `rgba(${p.c},1)`; ctx.shadowBlur = 16;
          ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.283); ctx.fill();
          if (p.t >= 1) {
            p.to.glow = 1; pulses.splice(i, 1);
            if (p.hops > 0) { const nb = neighbors(p.to); if (nb.length) pulses.push({ from: p.to, to: nb[(Math.random() * nb.length) | 0], t: 0, hops: p.hops - 1, c: p.c }); }
          }
        }
        ctx.shadowBlur = 0;
        if (Math.random() < .06 && pulses.length < 40) fire(nodes[(Math.random() * nodes.length) | 0]);
      }
      requestAnimationFrame(frame);
    };
    resize(); addEventListener('resize', resize);
    hero.addEventListener('pointermove', e => { const r = net.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -999; });
    hero.addEventListener('pointerdown', () => { nodes.filter(n => Math.hypot(n.x - mouse.x, n.y - mouse.y) < 220).forEach(fire); });
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);
    if (!reduced) requestAnimationFrame(frame);

    // HUD numbers driven by the simulation
    const rate = $('#hudRate'), ch = $('#hudCh');
    setInterval(() => {
      if (rate) rate.textContent = (fired * 2 + rand(8, 14)).toFixed(1).padStart(4, '0');
      if (ch) ch.textContent = String(1024 - ((Math.random() * 4) | 0));
      fired = 0;
    }, 500);
  }

  /* ---------- electrode threads around the logo ---------- */
  const threads = $('#threads');
  if (threads) {
    let out = '';
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + rand(-.05, .05);
      const r1 = 262, r2 = rand(300, 345);
      const x1 = 300 + Math.cos(a) * r1, y1 = 300 + Math.sin(a) * r1;
      const x2 = 300 + Math.cos(a + rand(-.12, .12)) * r2, y2 = 300 + Math.sin(a + rand(-.12, .12)) * r2;
      const cx = 300 + Math.cos(a + rand(-.2, .2)) * ((r1 + r2) / 2), cy = 300 + Math.sin(a + rand(-.2, .2)) * ((r1 + r2) / 2);
      const d = rand(0, 3.2).toFixed(2);
      out += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" style="animation-delay:-${d}s"/><circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="2.4" style="animation-delay:-${d}s"/>`;
    }
    threads.innerHTML = out;
  }

  /* ---------- logo tilt ---------- */
  const tilt = $('#tilt');
  if (tilt && !reduced && matchMedia('(hover:hover)').matches) {
    hero.addEventListener('pointermove', e => {
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      tilt.style.transform = `perspective(900px) rotateY(${x * 16}deg) rotateX(${-y * 16}deg)`;
    });
    hero.addEventListener('pointerleave', () => { tilt.style.transform = ''; });
  }

  /* ---------- title glitch ---------- */
  const title = $('.title');
  if (title && !reduced) {
    const glitch = () => {
      title.classList.add('is-glitch');
      setTimeout(() => title.classList.remove('is-glitch'), rand(90, 220));
      setTimeout(glitch, rand(2200, 5200));
    };
    setTimeout(glitch, 2600);
  }

  /* ---------- thought-controlled ghost cursor ---------- */
  function startGhost() {
    const ghost = $('#ghost');
    if (!ghost || reduced) return;
    const stops = [
      { el: $('.title__b'), ox: .7, oy: .55 },
      { el: $('#ghostCa'), ox: .9, oy: .5, mark: $('#ghostCa') },
      { el: $('#tilt'), ox: .5, oy: .5 },
      { el: $('#ghostBuy'), ox: .55, oy: .55, mark: $('#ghostBuy') },
    ];
    let i = 0, userActive = false, idleT;
    hero.addEventListener('pointermove', () => {
      userActive = true; ghost.classList.remove('is-on'); clearTimeout(idleT);
      idleT = setTimeout(() => { userActive = false; }, 3500);
    });
    const go = () => {
      stops.forEach(s => s.mark && s.mark.classList.remove('is-ghosted'));
      if (!userActive && scrollY < innerHeight * .6) {
        const s = stops[i % stops.length]; i++;
        const hr = hero.getBoundingClientRect(), r = s.el.getBoundingClientRect();
        ghost.style.transform = `translate(${r.left - hr.left + r.width * s.ox}px, ${r.top - hr.top + r.height * s.oy}px)`;
        ghost.classList.add('is-on');
        if (s.mark) setTimeout(() => { if (!userActive) s.mark.classList.add('is-ghosted'); }, 1500);
      }
      setTimeout(go, 3000);
    };
    setTimeout(go, 1800);
  }

  /* ---------- spike raster ---------- */
  const raster = $('#raster');
  if (raster) {
    const ctx = raster.getContext('2d');
    const ROWS = 14; let w, h, dpr, spikes = [], wave = [], on = false, burst = 0, t = 0;
    const intents = ['MOVE CURSOR', 'CLICK', 'SCROLL', 'TYPE', 'LAUNCH $DMR', 'HOLD'];
    const intentEl = $('#intent b');
    const resize = () => { dpr = Math.min(devicePixelRatio || 1, 2); w = raster.clientWidth; h = raster.clientHeight; raster.width = w * dpr; raster.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); addEventListener('resize', resize);
    const draw = () => {
      if (on) {
        t++;
        ctx.clearRect(0, 0, w, h);
        const rasterH = h * .62, rowH = rasterH / ROWS;
        if (burst > 0) burst--;
        else if (Math.random() < .012) { burst = 26; if (intentEl) intentEl.textContent = intents[(Math.random() * intents.length) | 0]; }
        const p = burst > 0 ? .5 : .1;
        for (let r = 0; r < ROWS; r++) if (Math.random() < p) spikes.push({ x: w + 2, r, c: burst > 0 ? MAG : CY });
        for (let i = spikes.length - 1; i >= 0; i--) {
          const s = spikes[i]; s.x -= 2.4;
          if (s.x < -2) { spikes.splice(i, 1); continue; }
          ctx.fillStyle = `rgba(${s.c},${.35 + .65 * (s.x / w)})`;
          ctx.fillRect(s.x, 8 + s.r * rowH, 2, rowH * .68);
        }
        // decoded waveform
        wave.push((Math.sin(t * .09) * .35 + Math.sin(t * .023) * .3) * (burst > 0 ? 1.6 : .6) + rand(-.25, .25) * (burst > 0 ? 1.5 : .5));
        const max = Math.ceil(w / 2.4); if (wave.length > max) wave.splice(0, wave.length - max);
        const base = rasterH + (h - rasterH) / 2 + 4;
        ctx.strokeStyle = `rgba(${CY},.95)`; ctx.lineWidth = 1.5; ctx.shadowColor = `rgba(${CY},1)`; ctx.shadowBlur = 8;
        ctx.beginPath();
        wave.forEach((v, i) => { const x = w - (wave.length - i) * 2.4, y = base + v * 15; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.stroke(); ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(160,130,255,.18)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, rasterH + 6); ctx.lineTo(w, rasterH + 6); ctx.stroke();
      }
      requestAnimationFrame(draw);
    };
    new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(raster);
    if (!reduced) requestAnimationFrame(draw);
  }

  /* ---------- reveal on scroll + staggering ---------- */
  $$('.stats, .cards, .steps, .tl, .why__cols').forEach(g => $$('.reveal', g).forEach((el, i) => el.style.setProperty('--d', i * .09 + 's')));
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('is-in'); io.unobserve(e.target);
    const c = $('[data-count]', e.target); if (c) countUp(c);
  }), { threshold: .18, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach(el => io.observe(el));

  function countUp(el) {
    const to = +el.dataset.count, from = +(el.dataset.from || 0), pre = el.dataset.prefix || '';
    if (reduced) { el.textContent = pre + to; return; }
    const t0 = performance.now(), dur = 1400;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + Math.round(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------- statement: words light up as you scroll ---------- */
  const words = $('#words');
  let wordSpans = [];
  if (words) {
    const hot = ['create,', 'dream,', 'provide'];
    words.innerHTML = words.textContent.trim().split(/\s+/).map(wd => `<span class="${hot.includes(wd) ? 'hot' : ''}">${wd}</span>`).join(' ');
    wordSpans = $$('span', words);
    if (reduced) wordSpans.forEach(s => s.classList.add('on'));
  }

  /* ---------- scroll-driven bits ---------- */
  const nav = $('#nav'), progress = $('#progress'), heroBg = $('#heroBg'), whyImg = $('#whyImg'), why = $('#why');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    progress.style.width = (y / max) * 100 + '%';
    nav.classList.toggle('is-stuck', y > 40);
    if (reduced) return;
    if (y < innerHeight * 1.2) heroBg.style.transform = `translateY(${y * .18}px) scale(${1 + y * .00025})`;
    if (why && whyImg) { const r = why.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) whyImg.style.transform = `translateY(${(r.top / innerHeight) * -60}px)`; }
    if (words) {
      const r = words.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight * .85 - r.top) / (r.height + innerHeight * .35)));
      const n = Math.round(p * wordSpans.length);
      wordSpans.forEach((s, i) => s.classList.toggle('on', i < n));
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---------- copy CA ---------- */
  const CA = $('#caText').textContent.trim(), toast = $('#toast');
  let toastT;
  $$('[data-copy]').forEach(btn => btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(CA); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = CA; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    btn.textContent = 'Copied'; toast.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(() => { toast.classList.remove('is-on'); btn.textContent = 'Copy'; }, 1800);
  }));
})();

/* ---------- tournament banner: follows the clock on the island's server ---------- */
(async () => {
  const what = document.getElementById('cupWhat'), time = document.getElementById('cupTime'), go = document.getElementById('cupGo'); if (!what) return;
  const host = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? `http://${location.hostname}:8787` : 'https://dmr-rooms.dmr-rooms.workers.dev';
  let openAt = 0, ext = 0, skew = 0, C;
  try { C = await import('/isle/cup.js'); } catch { return; }
  const poll = async () => { try { const r = await (await fetch(host + '/island/cup')).json(); if (r.openAt) { openAt = r.openAt; ext = r.ext || 0; skew = r.now - Date.now(); draw(); } } catch { /* the banner keeps what it says */ } };
  const two = (n) => String(n).padStart(2, '0'), left = (t) => { const s = Math.max(0, Math.ceil((t - Date.now() - skew) / 1000)), h = Math.floor(s / 3600); return (h ? two(h) + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60); };
  const put = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  function draw() {
    if (!openAt) return; const p = C.phaseAt(openAt, Date.now() + skew, ext), close = openAt + C.JOIN_MS + ext;
    const [a, b, g] = openAt >= C.TBA ? ['Starting time', 'Coming soon', 'Enter the island'] : p === 'soon' ? ['Entries open in', left(openAt), 'Enter the island'] : p === 'open' ? ['Entries close in', left(close), 'Join now'] : p === 'gap' ? ['Starts in', left(close + C.GAP_MS), 'Watch live'] : p === 'live' ? ['On right now', 'Live', 'Watch live'] : ['The cup is over', 'Final result', 'See the winners'];
    put(what, a); put(time, b); put(go, g);
  }
  poll(); setInterval(draw, 500); setInterval(() => { if (!document.hidden) poll(); }, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
})();
