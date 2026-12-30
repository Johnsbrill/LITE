import { html, mount, barsHtml, empty } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listCategories, listBookings } from '../../services/data.js';
import { money, toDate } from '../../utils/format.js';
import { loadEvent, inactiveNotice } from './common.js';

export async function render({ outlet }) {
  const ev = await loadEvent(); const [cats, bks] = await Promise.all([listCategories(ev.id), listBookings(ev.id)]);
  const statuses = ['PENDING_PAYMENT', 'PENDING_VERIFICATION', 'APPROVED', 'REJECTED', 'EXPIRED'];
  const approved = bks.filter(b => b.status === 'APPROVED'); const days = {};
  for (const b of approved) { const d = toDate(b.createdAt); if (d) { const k = d.toISOString().slice(0, 10); days[k] = (days[k] || 0) + b.quantity; } }
  mount(outlet, html`<h2>${t('nav.eventAdmin.analytics')}</h2>${inactiveNotice(ev)}
  <div class="grid g2"><div class="card"><h3>${t('ea.salesByCat')}</h3>${barsHtml(cats.map(c => ({ label: c.name, value: (c.sold || 0) * c.price })), money)}</div>
  <div class="card"><h3>${t('ea.bookingsByStatus')}</h3>${barsHtml(statuses.map(s => ({ label: t('status.' + s), value: bks.filter(b => b.status === s).length })))}</div></div>
  <div class="card" style="margin-top:1rem"><h3>${t('ea.ticketsPerDay')}</h3>${Object.keys(days).length ? barsHtml(Object.entries(days).sort().slice(-14).map(([k, v]) => ({ label: k, value: v }))) : empty(t('ea.noBookings'), '')}</div>`);
}
