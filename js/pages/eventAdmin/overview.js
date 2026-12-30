import { html, mount, stat, badge, ico, safeUrl } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { store } from '../../store.js';
import { listCategories, listBookings, listTickets } from '../../services/data.js';
import { money, available, fmtDate } from '../../utils/format.js';
import { typeLabel } from '../../utils/types.js';
import { loadEvent, inactiveNotice } from './common.js';

export async function render({ outlet }) {
  const ev = await loadEvent(); const [cats, bks, tix] = await Promise.all([listCategories(ev.id), listBookings(ev.id), listTickets(ev.id)]);
  const by = s => bks.filter(b => b.status === s);
  const revenue = by('APPROVED').reduce((a, b) => a + b.total, 0);
  mount(outlet, html`<section class="card accent ea-banner"><div class="ea-poster" style="${safeUrl(ev.posterUrl) ? `background-image:url('${safeUrl(ev.posterUrl)}')` : ''}"></div><div style="min-width:0;flex:1"><div class="row gap-sm">${badge(ev.status)}<span class="small muted">${typeLabel(ev.category)}</span></div><h2 style="margin:.3rem 0">${ev.name}</h2><div class="row gap-sm small muted"><span>${ico('calendar')} ${fmtDate(ev.startAt)} · ${ev.startTime}–${ev.endTime}</span><span>${ico('pin')} ${ev.venueName}</span></div></div><a class="btn" href="#/event-admin/scanner">${ico('scan')} ${t('nav.eventAdmin.scanner')}</a></section>${inactiveNotice(ev)}
  <div class="grid g4" style="margin-top:1rem">${stat(t('ea.ticketsSold'), cats.reduce((a, c) => a + (c.sold || 0), 0))}${stat(t('ea.totalBookings'), bks.length)}${stat(t('ea.pendingPay'), by('PENDING_VERIFICATION').length)}${stat(t('ea.approved'), by('APPROVED').length)}${stat(t('ea.rejected'), by('REJECTED').length)}${stat(t('ea.revenue'), money(revenue, ev.currency))}${stat(t('ea.checkedIn'), tix.filter(x => x.status === 'CHECKED_IN').length)}${stat(t('ea.remaining'), cats.reduce((a, c) => a + available(c), 0))}</div>
  ${by('PENDING_VERIFICATION').length ? html`<div class="alert warning" style="margin-top:1rem">${t('ea.pendingBanner', { n: by('PENDING_VERIFICATION').length })} <a href="#/event-admin/payments">${t('ma.review')}</a></div>` : ''}`);
}
