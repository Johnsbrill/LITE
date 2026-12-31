import { html, mount, alertBox, busy, badge, copyLine, empty } from '../components/ui.js';
import { t } from '../i18n/i18n.js';
import { call } from '../services/api.js';
import { getEventBySlug } from '../services/data.js';
import { money, toDate } from '../utils/format.js';
import { formData, showErrors } from '../utils/validate.js';
import { fail, ok } from '../components/toast.js';
import { confirmDialog } from '../components/modal.js';
import { sendWithWhatsApp, waLink, waNumber } from '../utils/whatsapp.js';
import { siteFrame, wireSiteChrome } from '../components/eventSite.js';

export async function render({ outlet, params, navigate, cleanup, rerender, user }) {
  const { slug, reference } = params;
  const data = await getEventBySlug(slug);
  if (!data || data.unavailable) return mount(outlet, empty(t('event.unavailable'), t('event.unavailableText')));
  const site = data.event;
  if (user?.role !== 'customer') return navigate(`/e/${slug}/login?next=${encodeURIComponent(`/e/${slug}/pay/${reference}`)}`, { replace: true });
  const frame = inner => { mount(outlet, siteFrame(site, inner, { user })); wireSiteChrome(outlet, rerender); };
  let r; try { r = await call('lookupBooking', { slug, reference }); } catch (e) { return frame(html`<div class="es-card">${alertBox(e.message, 'danger')}<a class="es-btn ghost" href="#/e/${slug}/account">${t('es.myAccount')}</a></div>`); }
  const b = r.booking, ev = r.event;
  const doCancel = async () => { if (!await confirmDialog({ title: t('site.cancel'), message: t('site.cancelConfirm') })) return; try { await call('cancelBooking', { slug, reference }); ok(t('site.cancelled')); navigate(`/e/${slug}/account`); } catch (x) { fail(x.message); } };
  if (b.status === 'APPROVED') return navigate(`/e/${slug}/tickets/${reference}`, { replace: true });
  const head = html`<div class="row between"><h2>${t('pay.title')}</h2>${badge(b.status)}</div><p class="muted" style="margin:0">${ev.name} · ${b.quantity} × ${b.categoryName} · ${t('book.reference')}: <b class="mono">${reference}</b></p>`;
  if (b.status === 'PENDING_PAYMENT') {
    const p = r.payment;
    frame(html`<div class="es-card">${head}
      <div class="es-pay"><div class="muted small">${t('pay.amount')}</div><div class="amount">${money(b.total, ev.currency || b.currency)}</div>
        <div class="stack" style="margin-top:.8rem"><div><div class="small muted">${t('pay.method')}</div><b>${p.method}</b></div><div><div class="small muted">${t('pay.number')}</div>${copyLine(p.number)}</div><div><div class="small muted">${t('pay.holder')}</div><b>${p.holderName}</b></div>
        ${p.instructions ? html`<div><div class="small muted">${t('pay.instructions')}</div><p style="white-space:pre-line;margin:0">${p.instructions}</p></div>` : ''}</div></div>
      <p class="small muted" style="margin:0">${t('pay.holdNote')} <b id="left"></b></p>
      <form id="f" novalidate><div class="field"><label for="smsText">${t('pay.smsLabel')}</label><textarea id="smsText" name="smsText" placeholder="${t('pay.smsPlaceholder')}"></textarea><span class="hint">${t('pay.smsHint')}</span></div><button class="es-btn block" type="submit">${t('pay.submit')}</button></form><button type="button" class="es-btn ghost block" id="cancelBk">${t('site.cancel')}</button></div>`);
    const exp = toDate(b.expiresAt), left = outlet.querySelector('#left');
    const tick = () => { const s = Math.max(0, Math.floor((exp - Date.now()) / 1000)); left.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (!s) { clearInterval(id); rerender(); } };
    tick(); const id = setInterval(tick, 1000); id?.unref?.(); cleanup(() => clearInterval(id));
    const f = outlet.querySelector('#f');
    f.addEventListener('submit', async e => {
      e.preventDefault(); const d = formData(f); if (!showErrors(f, d.smsText.length < 15 ? { smsText: t('pay.smsShort') } : {})) return;
      try { await busy(f.querySelector('button'), () => sendWithWhatsApp(p.whatsapp || p.number, () => call('submitPaymentConfirmation', { slug, reference, smsText: d.smsText }), () => t('wa.ticketPaid', { event: ev.name, ref: reference, name: b.customerName, phone: b.phone || '', qty: b.quantity, cat: b.categoryName, amount: money(b.total, ev.currency || b.currency), sms: d.smsText }))); ok(t('pay.submitted')); rerender(); } catch (x) { fail(x.message); }
    });
    outlet.querySelector('#cancelBk').onclick = () => doCancel();
    return;
  }
  if (b.status === 'PENDING_VERIFICATION') {
    frame(html`<div class="es-card center">${head}${alertBox(t('pay.waiting'), 'success')}<div class="row" style="justify-content:center">${waNumber(r.payment?.whatsapp || r.payment?.number) ? html`<a class="es-btn" target="_blank" rel="noopener" href="${waLink(r.payment.whatsapp || r.payment.number, t('wa.ticketPaid', { event: ev.name, ref: reference, name: b.customerName, phone: b.phone || '', qty: b.quantity, cat: b.categoryName, amount: money(b.total, ev.currency || b.currency), sms: '-' }))}">${t('pay.whatsappSend')}</a>` : ''}<button class="es-btn ghost" id="chk">${t('pay.check')}</button><a class="es-btn ghost" href="#/e/${slug}/account">${t('es.myAccount')}</a><button class="es-btn ghost" id="cancelBk">${t('site.cancel')}</button></div></div>`);
    outlet.querySelector('#cancelBk').onclick = () => doCancel();
    outlet.querySelector('#chk').onclick = () => rerender();
    const id = setInterval(async () => { try { const x = await call('lookupBooking', { slug, reference }); if (x.booking.status !== 'PENDING_VERIFICATION') rerender(); } catch { /* transient */ } }, 20000); id?.unref?.(); cleanup(() => clearInterval(id));
    return;
  }
  frame(html`<div class="es-card center">${head}${alertBox(b.status === 'REJECTED' ? `${t('pay.rejected')} ${b.reviewNote || ''}` : b.status === 'CANCELLED' ? t('site.cancelled') : t('pay.expired'), 'danger')}<a class="es-btn" href="#/e/${slug}/book">${t('pay.tryAgain')}</a></div>`);
}
