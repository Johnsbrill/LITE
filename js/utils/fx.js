const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const cssVar = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;

export function confetti({ count = 140, colors } = {}) {
  if (reduced() || !HTMLCanvasElement.prototype.getContext || navigator.userAgent.includes('jsdom')) return;
  const cols = colors || [cssVar('--primary', '#2563EB'), '#F59E0B', '#10B981', '#EC4899', '#8B5CF6', '#FACC15'];
  const c = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight });
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
  document.body.appendChild(c);
  const ctx = c.getContext('2d'), t0 = performance.now();
  const ps = Array.from({ length: count }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * .6, vx: (Math.random() - .5) * 16, vy: -(8 + Math.random() * 12), w: 6 + Math.random() * 6, h: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .4, col: cols[(Math.random() * cols.length) | 0] }));
  (function frame(now) {
    const age = now - t0; ctx.clearRect(0, 0, c.width, c.height);
    ps.forEach(p => { p.vy += .32; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - age / 3600); ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
    if (age < 3600) requestAnimationFrame(frame); else c.remove();
  })(t0);
}

export function ambientParticles(host, { count = 46 } = {}) {
  if (!host || reduced()) return () => {};
  const c = document.createElement('canvas'); c.className = 'fx-canvas'; host.prepend(c);
  const ctx = c.getContext('2d'); if (!ctx) { c.remove(); return () => {}; } let w = 0, h = 0, raf = 0, alive = true;
  const size = () => { const r = host.getBoundingClientRect(); w = c.width = r.width; h = c.height = r.height; };
  size(); const ro = typeof ResizeObserver === "function" ? new ResizeObserver(size) : { observe() {}, disconnect() {} }; ro.observe(host);
  const col = () => cssVar('--primary', '#2563EB');
  const ps = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, s: .00008 + Math.random() * .00022, d: Math.random() * 6.28, a: .15 + Math.random() * .4 }));
  (function frame() {
    if (!alive) return; ctx.clearRect(0, 0, w, h); const cl = col();
    ps.forEach(p => { p.y -= p.s * 16; p.d += .01; if (p.y < -.05) { p.y = 1.05; p.x = Math.random(); } const x = (p.x + Math.sin(p.d) * .015) * w, y = p.y * h; ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.283); ctx.fillStyle = cl; ctx.globalAlpha = p.a; ctx.fill(); });
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const a = ps[i], b = ps[j], dx = (a.x - b.x) * w, dy = (a.y - b.y) * h, dist = Math.hypot(dx, dy); if (dist < 110) { ctx.globalAlpha = (1 - dist / 110) * .12; ctx.strokeStyle = cl; ctx.beginPath(); ctx.moveTo(a.x * w, a.y * h); ctx.lineTo(b.x * w, b.y * h); ctx.stroke(); } }
    raf = requestAnimationFrame(frame);
  })();
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); c.remove(); };
}
