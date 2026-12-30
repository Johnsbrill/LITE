import { loadImg, hex, mix, rr, spaced, fit, lines, loadTicketFonts, canvasBlob, downloadFile } from './ticketImage.js';
import { fmtLongDate, money } from './format.js';

const S = 2, W = 960, H = 480;
const serif = '"Playfair Display", Georgia, serif', sans = 'Poppins, "Segoe UI", Arial, sans-serif', gold = '#E2BF6B';

export async function renderEventTicket(ev, holder, tk, qrUrl, { index = 1, total = 1 } = {}) {
  await loadTicketFonts();
  const c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
  const ctx = c.getContext('2d'); ctx.scale(S, S);
  const accent = /^#[0-9a-fA-F]{6}$/.test(ev.accentColor) ? ev.accentColor : '#2563EB';
  const deep = mix(accent, '#000000', .8), mid = mix(accent, '#000000', .6), tint = mix(accent, '#ffffff', .75);
  const PW = 400, SX = 700;

  ctx.save(); rr(ctx, 0, 0, W, H, 20); ctx.clip();
  const bg = ctx.createLinearGradient(0, 0, W, H); bg.addColorStop(0, mid); bg.addColorStop(1, deep); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * .7, H * .2, 10, W * .7, H * .2, 420); glow.addColorStop(0, 'rgba(255,255,255,.10)'); glow.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  const img = ev.posterUrl ? await loadImg(ev.posterUrl) : null;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, PW, H); ctx.clip();
  if (img) {
    const r = Math.max(PW / img.width, H / img.height), w = img.width * r, h = img.height * r;
    ctx.drawImage(img, (PW - w) / 2, (H - h) * .3, w, h);
    const v = ctx.createLinearGradient(0, H * .6, 0, H); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)'); ctx.fillStyle = v; ctx.fillRect(0, 0, PW, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, PW, H); g.addColorStop(0, accent); g.addColorStop(1, deep); ctx.fillStyle = g; ctx.fillRect(0, 0, PW, H);
    ctx.fillStyle = 'rgba(255,255,255,.07)'; for (let y = 14; y < H; y += 26) for (let x = (y / 26) % 2 ? 14 : 27; x < PW; x += 26) { ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
    const ini = String(ev.name || 'E').split(/[\s&]+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('');
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.font = `italic 600 130px ${serif}`; ctx.textAlign = 'center'; ctx.fillText(ini, PW / 2, H / 2 + 44);
  }
  const fade = ctx.createLinearGradient(PW - 80, 0, PW, 0); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, mid); ctx.fillStyle = fade; ctx.fillRect(PW - 80, 0, 80, H);
  ctx.restore();

  const X = 428, R = SX - 24;
  ctx.fillStyle = gold; ctx.font = `600 10px ${sans}`; spaced(ctx, (tk.categoryName || 'TICKET').toUpperCase() + '  ·  ENTRY PASS', X, 40, 2.4);
  const tsize = fit(ctx, ev.name || '', s => `italic 600 ${s}px ${serif}`, R - X, 36, 22);
  ctx.font = `italic 600 ${tsize}px ${serif}`; ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
  let y = 78; lines(ctx, ev.name || '', R - X, 2).forEach(l => { ctx.fillText(l, X, y); y += tsize + 2; });
  y += 4; ctx.fillStyle = '#fff'; ctx.font = `600 15px ${sans}`; ctx.fillText(fmtLongDate(ev.startAt), X, y);
  y += 22; ctx.fillStyle = gold; ctx.font = `600 14px ${sans}`; ctx.fillText(`${ev.startTime} – ${ev.endTime}`, X, y);
  y += 22; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `400 12px ${sans}`;
  const vl = lines(ctx, [ev.venueName, ev.location].filter(Boolean).join(' · '), R - X, 2); vl.forEach(l => { ctx.fillText(l, X, y); y += 16; });
  y += 4; ctx.strokeStyle = 'rgba(226,191,107,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X, y); ctx.lineTo(R, y); ctx.stroke();
  const row = (label, value, yy, big) => {
    ctx.fillStyle = tint; ctx.font = `500 8.5px ${sans}`; spaced(ctx, label, X, yy, 1.8);
    ctx.fillStyle = '#fff'; const sz = fit(ctx, value, s => `600 ${s}px ${sans}`, R - X, big ? 20 : 14, 11); ctx.font = `600 ${sz}px ${sans}`; ctx.fillText(value, X, yy + (big ? 24 : 18));
  };
  row('TICKET HOLDER  ·  MMILIKI', holder, y + 26, true);
  row('TICKET ID', tk.ticketCode, y + 76);
  const pill = `${money(tk.price, ev.currency)}  ·  PAID`; ctx.font = `700 10.5px ${sans}`;
  const pw = ctx.measureText(pill).width + 26 + pill.length, py = H - 56;
  const pg = ctx.createLinearGradient(X, 0, X + pw, 0); pg.addColorStop(0, '#F3D98B'); pg.addColorStop(1, '#C9A24B'); ctx.fillStyle = pg; rr(ctx, X, py, pw, 30, 15); ctx.fill();
  ctx.fillStyle = '#2a2208'; spaced(ctx, pill, X + 13, py + 19.5, 1);
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = `500 8px ${sans}`; spaced(ctx, `${index} / ${total}`, X + pw + 14, py + 19, 1.4);

  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(SX, 0, W - SX, H);
  ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(226,191,107,.7)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(SX, 14); ctx.lineTo(SX, H - 14); ctx.stroke(); ctx.setLineDash([]);
  const qs = 176, qx = SX + (W - SX - qs) / 2, qy = 96;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
  const qg = ctx.createLinearGradient(qx - 14, qy - 14, qx + qs + 14, qy + qs + 14); qg.addColorStop(0, '#F3D98B'); qg.addColorStop(1, '#C9A24B'); ctx.fillStyle = qg; rr(ctx, qx - 14, qy - 14, qs + 28, qs + 28, 16); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#fff'; rr(ctx, qx - 9, qy - 9, qs + 18, qs + 18, 12); ctx.fill();
  const qr = await loadImg(qrUrl); if (qr) { ctx.imageSmoothingEnabled = false; ctx.drawImage(qr, qx, qy, qs, qs); ctx.imageSmoothingEnabled = true; }
  const cx = SX + (W - SX) / 2;
  ctx.fillStyle = gold; ctx.font = `600 10px ${sans}`; spaced(ctx, 'SCAN AT ENTRANCE', cx, 50, 2.2, 'center');
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `500 9px ${sans}`; spaced(ctx, tk.ticketCode, cx, qy + qs + 38, 1.4, 'center');
  ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.font = `500 8px ${sans}`; spaced(ctx, 'LIGHTON EVENTS', cx, H - 22, 2.2, 'center');
  ctx.restore();
  ctx.strokeStyle = 'rgba(226,191,107,.7)'; ctx.lineWidth = 1.2; rr(ctx, 7, 7, W - 14, H - 14, 14); ctx.stroke();
  return c;
}

export const eventTicketFile = async (canvas, tk) => new File([await canvasBlob(canvas)], `ticket-${tk.ticketCode}.png`, { type: 'image/png' });
export { downloadFile };
