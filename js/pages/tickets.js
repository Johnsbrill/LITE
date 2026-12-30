import { html, mount, alertBox, ico, empty } from '../components/ui.js';
import { t } from '../i18n/i18n.js';
import { call } from '../services/api.js';
import { getEventBySlug } from '../services/data.js';
import { siteFrame, wireSiteChrome } from '../components/eventSite.js';
import { qrDataUrl } from '../utils/qr.js';
import { renderEventTicket, eventTicketFile, downloadFile } from '../utils/eventTicketImage.js';
import { canShareFile, shareFile } from '../utils/ticketImage.js';
import { fail } from '../components/toast.js';

export async function render({ outlet, params, navigate, user, rerender }) {
  const { slug, reference } = params;
  const data = await getEventBySlug(slug);
  if (!data || data.unavailable) return mount(outlet, empty(t('event.unavailable'), t('event.unavailableText')));
  const site = data.event;
  if (user?.role !== 'customer') return navigate(`/e/${slug}/login?next=${encodeURIComponent(`/e/${slug}/tickets/${reference}`)}`, { replace: true });
  const frame = inner => { mount(outlet, siteFrame(site, inner, { user })); wireSiteChrome(outlet, rerender); };
  let r; try { r = await call('lookupBooking', { slug, reference }); } catch (e) { return frame(html`<div class="es-card">${alertBox(e.message, 'danger')}</div>`); }
  if (r.booking.status !== 'APPROVED') return navigate(`/e/${slug}/pay/${reference}`, { replace: true });
  const { booking: b, event: ev, tickets } = r;
  const canvases = [];
  frame(html`<div class="row between no-print" style="margin-bottom:1rem;flex-wrap:wrap"><div><h2 style="font-size:1.6rem">${t('tix.title')}</h2><p class="muted" style="margin:0">${ev.name} · ${tickets.length} ${t('tix.count')}</p></div>
    <div class="row"><button class="es-btn sm" id="all">${ico('download')} ${t('tix.downloadAll')}</button></div></div>
    <p class="small muted no-print">${t('tix.galleryHint')}</p>
    <div class="stack tk-list">${tickets.map((x, i) => html`<article class="tk-item"><div class="tk-img" data-slot="${i}"><span class="spinner"></span></div>
      <div class="row no-print tk-actions"><button class="es-btn sm" data-png="${i}">${ico('download')} ${t('tix.savePng')}</button><button class="es-btn sm ghost" data-share="${i}">${ico('external')} ${t('tix.share')}</button></div></article>`)}</div>`);
  const build = async i => {
    if (canvases[i]) return canvases[i];
    const x = tickets[i]; const qr = await qrDataUrl(x.qr, 420);
    return (canvases[i] = await renderEventTicket({ ...ev, startAt: ev.startAt }, b.customerName, { ...x, price: b.unitPrice }, qr, { index: i + 1, total: tickets.length }));
  };
  tickets.forEach(async (x, i) => {
    const slot = outlet.querySelector(`[data-slot="${i}"]`);
    try { const cv = await build(i); const im = new Image(); im.alt = `${ev.name} — ${x.ticketCode}`; im.src = cv.toDataURL('image/png'); slot.replaceChildren(im); }
    catch (e) { if (slot) slot.textContent = e.message; }
  });
  outlet.querySelector('#all').onclick = async () => { try { for (let i = 0; i < tickets.length; i++) { downloadFile(await eventTicketFile(await build(i), tickets[i])); await new Promise(r => setTimeout(r, 400)); } } catch (e) { fail(e.message); } };
  outlet.querySelectorAll('[data-png]').forEach(btn => btn.onclick = async () => { try { const i = +btn.dataset.png; downloadFile(await eventTicketFile(await build(i), tickets[i])); } catch (e) { fail(e.message); } });
  outlet.querySelectorAll('[data-share]').forEach(btn => btn.onclick = async () => {
    try { const i = +btn.dataset.share; const f = await eventTicketFile(await build(i), tickets[i]); if (canShareFile(f)) await shareFile(f, ev.name); else downloadFile(f); } catch (e) { fail(e.message); }
  });
}
