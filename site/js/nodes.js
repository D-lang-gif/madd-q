/* MADD-Q · fondo de constelación de nodos (canvas, sin dependencias).
   Nodos que flotan, se enlazan por cercanía, pulsos de datos sobre los enlaces y reacción al dedo/mouse.
   Respeta «reducir movimiento», se pausa con la pestaña oculta y baja la carga en celulares. */
(function () {
  'use strict';
  const cv = document.getElementById('nodes');
  if (!cv) return;
  const ctx = cv.getContext('2d', { alpha: true });
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const CY = [76, 201, 240], GD = [243, 210, 122], BL = [90, 140, 255];
  let W = 0, H = 0, dpr = 1, nodes = [], pulses = [], raf = 0, last = 0, enabled = true, ptr = { x: -9999, y: -9999, on: false };

  function sprite(rgb, r) {
    const s = r * 8, c = document.createElement('canvas'); c.width = c.height = s;
    const g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(.12, `rgba(${rgb},.85)`); gr.addColorStop(.35, `rgba(${rgb},.22)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, s, s); return c;
  }
  const SP = { cy: sprite(CY.join(','), 6), gd: sprite(GD.join(','), 6), bl: sprite(BL.join(','), 6) };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.max(26, Math.min(coarse ? 44 : 84, Math.round(W * H / (coarse ? 14000 : 17000))));
    while (nodes.length < n) nodes.push(make());
    nodes.length = n;
    if (reduce || !raf) draw(0);
  }
  function make() {
    const t = Math.random();
    return { x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .22, vy: (Math.random() - .5) * .22,
      r: 1 + Math.random() * 1.6, k: t < .62 ? 'cy' : t < .86 ? 'gd' : 'bl', ph: Math.random() * 6.28, big: Math.random() < .12 };
  }
  const LINK = () => (coarse ? 112 : 150);

  function step(dt) {
    const k = dt / 16.7;
    for (const n of nodes) {
      n.x += n.vx * k; n.y += n.vy * k;
      if (n.x < -20) n.x = W + 20; else if (n.x > W + 20) n.x = -20;
      if (n.y < -20) n.y = H + 20; else if (n.y > H + 20) n.y = -20;
      if (ptr.on) { const dx = ptr.x - n.x, dy = ptr.y - n.y, d2 = dx * dx + dy * dy; if (d2 < 22000 && d2 > 1) { const f = .012 * k; n.x += dx * f; n.y += dy * f; } }
    }
    for (const p of pulses) p.t += dt / p.dur;
    pulses = pulses.filter(p => p.t < 1);
    if (pulses.length < (coarse ? 4 : 9) && Math.random() < .05 * k) {
      const a = nodes[(Math.random() * nodes.length) | 0], L = LINK();
      const near = nodes.filter(b => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < L);
      if (near.length) pulses.push({ a, b: near[(Math.random() * near.length) | 0], t: 0, dur: 900 + Math.random() * 900 });
    }
  }

  function draw(time) {
    ctx.clearRect(0, 0, W, H);
    const L = LINK(), L2 = L * L;
    ctx.lineWidth = 1;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < L2) {
          const al = (1 - Math.sqrt(d2) / L) * .38, gold = a.k === 'gd' || b.k === 'gd';
          ctx.strokeStyle = gold ? `rgba(${GD},${al * .9})` : `rgba(${CY},${al})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      if (ptr.on) { const dx = a.x - ptr.x, dy = a.y - ptr.y, d2 = dx * dx + dy * dy; if (d2 < 26000) { ctx.strokeStyle = `rgba(${GD},${(1 - d2 / 26000) * .55})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(ptr.x, ptr.y); ctx.stroke(); } }
    }
    for (const p of pulses) {
      const x = p.a.x + (p.b.x - p.a.x) * p.t, y = p.a.y + (p.b.y - p.a.y) * p.t, s = 34;
      ctx.globalAlpha = Math.sin(p.t * Math.PI); ctx.drawImage(SP.gd, x - s / 2, y - s / 2, s, s); ctx.globalAlpha = 1;
    }
    for (const n of nodes) {
      const tw = .65 + .35 * Math.sin(time / 900 + n.ph), s = (n.big ? 30 : 20) * (n.r / 1.8 + .5);
      ctx.globalAlpha = tw; ctx.drawImage(SP[n.k], n.x - s / 2, n.y - s / 2, s, s); ctx.globalAlpha = 1;
    }
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(64, t - last || 16);
    if (coarse && dt < 30) return;           // ~30 fps en celular
    last = t; step(dt); draw(t);
  }
  function start() { if (reduce || !enabled || raf || document.hidden) return; last = 0; raf = requestAnimationFrame(loop); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  window.addEventListener('resize', () => { clearTimeout(resize.t); resize.t = setTimeout(resize, 150); });
  window.addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true; }, { passive: true });
  window.addEventListener('pointerleave', () => { ptr.on = false; });
  window.addEventListener('touchend', () => { ptr.on = false; }, { passive: true });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());

  window.MADDQ_NODES = {
    setEnabled(v) { enabled = v; cv.style.display = v ? '' : 'none'; v ? start() : stop(); },
    stop
  };
  resize(); start();
})();
