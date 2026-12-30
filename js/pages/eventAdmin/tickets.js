import { html, mount, badge, empty, paginate, pagerHtml, stat } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listCategories, listTickets } from '../../services/data.js';
import { money, fmtDateTime, available } from '../../utils/format.js';
import { loadEvent, inactiveNotice } from './common.js';

export async function render({ outlet }) {
  const ev = await loadEvent(); const [cats, tix] = await Promise.all([listCategories(ev.id), listTickets(ev.id)]); let q = '', page = 1;
  const draw = () => {
    const rows = tix.filter(x => `${x.ticketCode} ${x.customerName} ${x.categoryName}`.toLowerCase().includes(q)); const pg = paginate(rows, page);
    mount(outlet, html`<h2>${t('nav.eventAdmin.tickets')}</h2>${inactiveNotice(ev)}
    <div class="table-wrap"><table><thead><tr><th>${t('book.category')}</th><th>${t('tix.price')}</th><th>${t('tc.quantity')}</th><th>${t('ea.sold')}</th><th>${t('ea.reserved')}</th><th>${t('event.available')}</th><th>${t('ea.revenue')}</th></tr></thead><tbody>${cats.map(c => html`<tr><td><b>${c.name}</b></td><td>${money(c.price, ev.currency)}</td><td>${c.quantity}</td><td>${c.sold || 0}</td><td>${c.reserved || 0}</td><td>${available(c)}</td><td>${money((c.sold || 0) * c.price, ev.currency)}</td></tr>`)}</tbody></table></div>
    <div class="row between" style="margin:1.5rem 0 .75rem"><h3 style="margin:0">${t('ea.issued')} (${tix.length})</h3><input id="q" type="search" placeholder="${t('common.search')}" value="${q}" style="max-width:240px"></div>
    ${rows.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('tix.id')}</th><th>${t('tix.holder')}</th><th>${t('book.category')}</th><th>${t('f.status')}</th><th>${t('ea.checkedAt')}</th></tr></thead><tbody>${pg.rows.map(x => html`<tr><td class="mono">${x.ticketCode}</td><td>${x.customerName}</td><td>${x.categoryName}</td><td>${badge(x.status)}</td><td class="small">${x.checkedInAt ? fmtDateTime(x.checkedInAt) : '—'}</td></tr>`)}</tbody></table></div>${pagerHtml(pg)}` : empty(t('ea.noTickets'), '')}`);
    const qi = outlet.querySelector('#q'); qi.oninput = () => { q = qi.value.toLowerCase(); page = 1; draw(); const n = outlet.querySelector('#q'); n.focus(); n.setSelectionRange(q.length, q.length); };
    outlet.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { page = +b.dataset.pg; draw(); });
  };
  draw();
}
