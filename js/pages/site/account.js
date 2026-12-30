import { html, mount, empty, ico } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getEventBySlug } from '../../services/data.js';
import { call } from '../../services/api.js';
import { confirmDialog } from '../../components/modal.js';
import { fail, ok } from '../../components/toast.js';
import { siteFrame, wireSiteChrome } from '../../components/eventSite.js';
import { money, fmtDateTime } from '../../utils/format.js';
import { eventStarted } from '../../utils/site.js';

const STAGE = { PENDING_PAYMENT: 1, PENDING_VERIFICATION: 2, APPROVED: 4 };
const TONE = { APPROVED: 'success', PENDING_PAYMENT: 'warning', PENDING_VERIFICATION: 'warning', REJECTED: 'danger', EXPIRED: 'danger', CANCELLED: 'danger' };

export async function render({ outlet, params, navigate, user, rerender }) {
  const data = await getEventBySlug(params.slug);
  if (!data || data.unavailable) return mount(outlet, empty(t('event.unavailable'), t('event.unavailableText')));
  const ev = data.event, slug = ev.slug;
  if (user?.role !== 'customer') return navigate(`/e/${slug}/login?next=${encodeURIComponent(`/e/${slug}/account`)}`, { replace: true });
  const { bookings } = await call('listMyBookings', { slug });
  const done = bookings.filter(b => b.status === 'APPROVED');
  const steps = ['site.step.placed', 'site.step.paid', 'site.step.verified', 'site.step.ready'];
  const order = b => { const n = STAGE[b.status] || 0; const dead = ['REJECTED', 'EXPIRED', 'CANCELLED'].includes(b.status);
    return html`<article class="es-order"><div class="es-order-h"><div><b>${b.quantity} × ${b.categoryName}</b><div class="small muted">${b.reference} · ${fmtDateTime(b.createdAt)}</div></div><span class="es-pill ${TONE[b.status] || ''}">${t('status.' + b.status)}</span></div>
      ${dead ? html`<p class="small muted" style="margin:0">${b.status === 'REJECTED' ? `${t('pay.rejected')} ${b.reviewNote || ''}` : b.status === 'CANCELLED' ? t('site.cancelled') : t('pay.expired')}</p>` : html`<div class="es-track">${steps.map((k, i) => html`<div class="${i < n ? 'on' : ''}"><i></i>${t(k)}</div>`)}</div>`}
      <div class="row between"><b>${money(b.total, ev.currency)}</b><span class="row">${['PENDING_PAYMENT', 'PENDING_VERIFICATION'].includes(b.status) ? html`<button class="es-btn sm ghost" data-cancel="${b.reference}">${t('site.cancel')}</button>` : ''}${b.status === 'APPROVED' ? html`<a class="es-btn sm" href="#/e/${slug}/tickets/${b.reference}">${ico('ticket')} ${t('site.viewTickets')}</a>` : ['PENDING_PAYMENT', 'PENDING_VERIFICATION'].includes(b.status) ? html`<a class="es-btn sm ghost" href="#/e/${slug}/pay/${b.reference}">${b.status === 'PENDING_PAYMENT' ? t('site.payNow') : t('site.track')}</a>` : ''}</span></div></article>`; };
  mount(outlet, siteFrame(ev, html`<div class="es-card"><h2>${t('site.hello', { name: (user.profile?.fullName || '').split(' ')[0] })}</h2>
      <div class="es-stats"><div class="es-stat"><b>${bookings.length}</b><span>${t('site.orders')}</span></div><div class="es-stat"><b>${done.reduce((a, b) => a + (b.quantity || 0), 0)}</b><span>${t('site.myTickets')}</span></div><div class="es-stat"><b>${money(done.reduce((a, b) => a + (b.total || 0), 0), ev.currency)}</b><span>${t('site.spent')}</span></div></div>
      ${eventStarted(ev) ? '' : html`<a class="es-btn block" href="#/e/${slug}/book">${ico('ticket')} ${t('site.buyMore')}</a>`}</div>
    <h3 style="margin:1.4rem 0 .8rem">${t('site.myOrders')}</h3>
    ${bookings.length ? html`<div class="stack">${bookings.map(order)}</div>` : html`<p class="muted">${t('site.noOrders')}</p>`}`, { user }));
  wireSiteChrome(outlet, rerender);
  outlet.querySelectorAll('[data-cancel]').forEach(btn => btn.onclick = async () => {
    if (!await confirmDialog({ title: t('site.cancel'), message: t('site.cancelConfirm') })) return;
    try { await call('cancelBooking', { slug, reference: btn.dataset.cancel }); ok(t('site.cancelled')); rerender(); } catch (x) { fail(x.message); }
  });
}
