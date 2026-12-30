import { fmtPlainDate, fmtTime } from './invite.js';

const S = 2, W = 900, H = 470;
export const loadImg = src => new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
export const hex = h => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0x2563eb; return [n >> 16, (n >> 8) & 255, n & 255]; };
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
const mask = p => { const s = String(p || ''); return s.length > 7 ? s.slice(0, 4) + ' ' + s.slice(4, 5) + '•• ••• ' + s.slice(-3) : s; };

export function spaced(ctx, text, x, y, gap = 2, align = 'left') {
  const chars = [...String(text)]; const widths = chars.map(c => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
  let cx = align === 'right' ? x - total : align === 'center' ? x - total / 2 : x;
  ctx.textAlign = 'left'; chars.forEach((c, i) => { ctx.fillText(c, cx, y); cx += widths[i] + gap; });
  return total;
}
export function fit(ctx, text, font, maxW, size, min) {
  let s = size; do { ctx.font = font(s); if (ctx.measureText(text).width <= maxW) return s; s -= 1; } while (s >= min);
  return min;
}
export function lines(ctx, text, maxW, max) {
  const out = []; let line = '';
  for (const w of String(text).split(/\s+/)) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/.{0,2}$/, '…'); }
  return out;
}

export async function loadTicketFonts() {
  if (!document.fonts?.load) return;
  await Promise.allSettled(['italic 600 36px "Playfair Display"', '600 16px "Playfair Display"', '600 16px Poppins', '500 16px Poppins', '700 16px Poppins'].map(f => document.fonts.load(f)));
}

export async function renderTicket(inv, guest, qrUrl, { lang = 'en' } = {}) {
  await loadTicketFonts();
  const c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
  const ctx = c.getContext('2d'); ctx.scale(S, S);
  const accent = /^#[0-9a-fA-F]{6}$/.test(inv.accent) ? inv.accent : '#2563EB';
  const deep = mix(accent, '#000000', .78), mid = mix(accent, '#000000', .62), tint = mix(accent, '#ffffff', .72), gold = '#E2BF6B';
  const serif = '"Playfair Display", Georgia, serif', sans = 'Poppins, "Segoe UI", Arial, sans-serif';

  ctx.save(); rr(ctx, 0, 0, W, H, 18); ctx.clip();
  const bg = ctx.createLinearGradient(0, 0, W, H); bg.addColorStop(0, mid); bg.addColorStop(1, deep); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * .78, H * .25, 10, W * .78, H * .25, 380); glow.addColorStop(0, 'rgba(255,255,255,.10)'); glow.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  const PW = 392;
  const img = inv.coverUrl ? await loadImg(inv.coverUrl) : null;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, PW, H); ctx.clip();
  if (img) {
    const r = Math.max(PW / img.width, H / img.height), w = img.width * r, h = img.height * r;
    ctx.drawImage(img, (PW - w) / 2, (H - h) * .35, w, h);
    const v = ctx.createLinearGradient(0, H * .55, 0, H); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = v; ctx.fillRect(0, 0, PW, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, PW, H); g.addColorStop(0, accent); g.addColorStop(1, deep); ctx.fillStyle = g; ctx.fillRect(0, 0, PW, H);
    ctx.fillStyle = 'rgba(255,255,255,.07)'; for (let y = 14; y < H; y += 26) for (let x = (y / 26) % 2 ? 14 : 27; x < PW; x += 26) { ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
    const ini = String(inv.title || 'L').split(/[\s&]+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('');
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.font = `italic 600 120px ${serif}`; ctx.textAlign = 'center'; ctx.fillText(ini, PW / 2, H / 2 + 40);
  }
  const fade = ctx.createLinearGradient(PW - 90, 0, PW, 0); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, mid); ctx.fillStyle = fade; ctx.fillRect(PW - 90, 0, 90, H);
  ctx.restore();

  const X = 428, R = W - 34;
  ctx.fillStyle = gold; ctx.font = `600 10px ${sans}`; spaced(ctx, 'GUEST PASS  ·  PASI YA MGENI', X, 42, 2.6);
  const tsize = fit(ctx, inv.title || '', s => `italic 600 ${s}px ${serif}`, R - X, 40, 24);
  ctx.font = `italic 600 ${tsize}px ${serif}`; ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
  const tl = lines(ctx, inv.title || '', R - X, 2); let y = 82; tl.forEach(l => { ctx.fillText(l, X, y); y += tsize + 2; }); y -= tsize - 22;
  ctx.fillStyle = tint; ctx.font = `600 10px ${sans}`; spaced(ctx, String(inv.eventType || 'EVENT').toUpperCase() + (/celebration|party/i.test(inv.eventType || '') ? '' : '  CELEBRATION'), X, y, 2.4);
  y += 32; ctx.fillStyle = '#fff'; ctx.font = `600 19px ${sans}`; ctx.fillText(fmtPlainDate(inv.date, lang, 'full'), X, y);
  y += 24; ctx.fillStyle = gold; ctx.font = `600 17px ${sans}`; ctx.fillText(fmtTime(inv.time, lang), X, y);
  y += 24; ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.font = `400 12px ${sans}`;
  ctx.fillText([inv.venueName, inv.location].filter(Boolean).join(' · ').slice(0, 58), X, y);
  y += 14; ctx.strokeStyle = 'rgba(226,191,107,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X, y); ctx.lineTo(R, y); ctx.stroke();
  ctx.fillStyle = gold; ctx.save(); ctx.translate(R - 107, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-4, -4, 8, 8); ctx.restore();

  const row = (label, value, yy, big) => {
    ctx.fillStyle = tint; ctx.font = `500 8.5px ${sans}`; spaced(ctx, label, X, yy, 1.8);
    ctx.fillStyle = '#fff'; ctx.font = big ? `600 22px ${sans}` : `500 13px ${sans}`;
    const sz = big ? fit(ctx, value, s => `600 ${s}px ${sans}`, 196, 22, 13) : 13; ctx.font = big ? `600 ${sz}px ${sans}` : `500 13px ${sans}`;
    ctx.fillText(value, X, yy + (big ? 26 : 17));
  };
  const divY = y, top = y + 26;
  row('GUEST  ·  MGENI', guest.name, top, true);
  let ry = top + 52;
  if (guest.attendAs) { row('ATTENDING AS', guest.attendAs, ry); ry += 40; }
  row('PHONE  ·  SIMU', mask(guest.phone), ry); ry += 40;
  if (guest.tableName) {
    ctx.fillStyle = tint; ctx.font = `500 8.5px ${sans}`; spaced(ctx, 'TABLE  ·  MEZA', X, ry, 1.8);
    ctx.fillStyle = gold; ctx.font = `600 19px ${serif}`; ctx.fillText(guest.tableName, X, ry + 24);
  }

  const qs = 178, qx = R - qs - 18, qy = divY + 26;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
  const qg = ctx.createLinearGradient(qx - 14, qy - 14, qx + qs + 14, qy + qs + 14); qg.addColorStop(0, '#F3D98B'); qg.addColorStop(1, '#C9A24B');
  ctx.fillStyle = qg; rr(ctx, qx - 14, qy - 14, qs + 28, qs + 28, 16); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#fff'; rr(ctx, qx - 9, qy - 9, qs + 18, qs + 18, 12); ctx.fill();
  const qr = await loadImg(qrUrl); if (qr) { ctx.imageSmoothingEnabled = false; ctx.drawImage(qr, qx, qy, qs, qs); ctx.imageSmoothingEnabled = true; }
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = `500 8px ${sans}`; spaced(ctx, 'SCAN AT ENTRANCE', qx + qs / 2, qy + qs + 30, 1.6, 'center');

  const n = guest.partySize || guest.seats || 1, kind = n === 1 ? 'SINGLE' : n === 2 ? 'DOUBLE' : 'GROUP';
  const pill = `${kind}  ·  ${n} ${n === 1 ? 'GUEST' : 'GUESTS'}`, sw = n === 1 ? 'Mgeni mmoja' : n === 2 ? 'Wageni wawili' : `Wageni ${n}`;
  ctx.font = `700 10.5px ${sans}`; const pw = ctx.measureText(pill).width + 26 + pill.length * 1.1, py = H - 52;
  const pg = ctx.createLinearGradient(X, 0, X + pw, 0); pg.addColorStop(0, '#F3D98B'); pg.addColorStop(1, '#C9A24B');
  ctx.fillStyle = pg; rr(ctx, X, py, pw, 30, 15); ctx.fill();
  ctx.fillStyle = '#2a2208'; spaced(ctx, pill, X + 13, py + 19.5, 1.1);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `400 11px ${sans}`; ctx.textAlign = 'left'; if (X + pw + 12 + ctx.measureText(sw).width < qx - 30) ctx.fillText(sw, X + pw + 12, py + 19);
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = `500 8px ${sans}`; spaced(ctx, 'LIGHTON EVENTS', R - 14, H - 14, 2.4, 'right');
  ctx.restore();

  ctx.strokeStyle = 'rgba(226,191,107,.7)'; ctx.lineWidth = 1.2; rr(ctx, 7, 7, W - 14, H - 14, 13); ctx.stroke();
  return c;
}

const fname = g => `ticket-${String(g.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'guest'}.png`;
export const canvasBlob = c => new Promise(r => c.toBlob(r, 'image/png'));

export async function ticketFile(canvas, guest) { return new File([await canvasBlob(canvas)], fname(guest), { type: 'image/png' }); }

export function downloadFile(file) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function downloadTicket(inv, guest, qrUrl, opts) { downloadFile(await ticketFile(await renderTicket(inv, guest, qrUrl, opts), guest)); }

export const canShareFile = file => !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] }));

export async function shareFile(file, title) {
  try { await navigator.share({ files: [file], title }); return true; } catch (e) { return e?.name === 'AbortError'; }
}
