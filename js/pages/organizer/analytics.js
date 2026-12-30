import { html, mount, empty, barsHtml, stat } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { store } from '../../store.js';
import { listMyEvents, listCategories } from '../../services/data.js';
import { money } from '../../utils/format.js';

export async function render({ outlet }) {
  const events = (await listMyEvents(store.user.uid)).filter(e => e.status === 'ACTIVE');
  if (!events.length) return mount(outlet, empty(t('an.none'), t('an.noneText')));
  const data = await Promise.all(events.map(async e => { const cats = await listCategories(e.id); return { e, cats, sold: cats.reduce((a, c) => a + (c.sold || 0), 0), cap: cats.reduce((a, c) => a + c.quantity, 0), rev: cats.reduce((a, c) => a + (c.sold || 0) * c.price, 0) }; }));
  const totalSold = data.reduce((a, x) => a + x.sold, 0);
  const revenueByCurrency = Object.entries(data.reduce((a, x) => { const c = x.e.currency || 'TZS'; a[c] = (a[c] || 0) + x.rev; return a; }, {}));
  const revenueLabel = revenueByCurrency.map(([c, n]) => money(n, c)).join(' · ');
  mount(outlet, html`<h2>${t('nav.organizer.analytics')}</h2><div class="grid g3">${stat(t('org.activeSites'), events.length)}${stat(t('org.ticketsSold'), totalSold)}${stat(t('an.revenue'), revenueLabel || '—')}</div>
  <div class="card" style="margin-top:1rem"><h3>${t('an.revenueByEvent')}</h3>${barsHtml(data.map(x => ({ label: `${x.e.name} (${x.e.currency || 'TZS'})`, value: x.rev, currency: x.e.currency || 'TZS' })), (v, row) => money(v, row.currency))}</div>
  <div class="card" style="margin-top:1rem"><h3>${t('an.soldVsCap')}</h3>${barsHtml(data.map(x => ({ label: x.e.name, value: x.sold })), v => String(v))}<p class="small muted">${data.map(x => `${x.e.name}: ${x.sold}/${x.cap}`).join(' · ')}</p></div>`);
}
