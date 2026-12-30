import { html, mount, empty, paginate, pagerHtml, ico } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listTickets } from '../../services/data.js';
import { fmtDateTime, toDate, toCsv, downloadText } from '../../utils/format.js';
import { loadEvent, inactiveNotice } from './common.js';

export async function render({ outlet }) {
  const ev = await loadEvent(); const all = (await listTickets(ev.id)).filter(x => x.status === 'CHECKED_IN').sort((a, b) => (toDate(b.checkedInAt) || 0) - (toDate(a.checkedInAt) || 0)); let page = 1;
  const draw = () => {
    const pg = paginate(all, page, 15);
    mount(outlet, html`<div class="row between"><h2>${t('nav.eventAdmin.attendees')} (${all.length})</h2><button class="btn secondary" id="csv" ${all.length ? '' : 'disabled'}>${ico('download')} CSV</button></div>${inactiveNotice(ev)}
    ${all.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('tix.id')}</th><th>${t('tix.holder')}</th><th>${t('book.category')}</th><th>${t('ea.checkedAt')}</th></tr></thead><tbody>${pg.rows.map(x => html`<tr><td class="mono">${x.ticketCode}</td><td>${x.customerName}</td><td>${x.categoryName}</td><td>${fmtDateTime(x.checkedInAt)}</td></tr>`)}</tbody></table></div>${pagerHtml(pg)}` : empty(t('ea.noAttendees'), '')}`);
    outlet.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { page = +b.dataset.pg; draw(); });
    outlet.querySelector('#csv').onclick = () => downloadText(`attendees-${ev.slug}.csv`, toCsv([['Ticket', 'Name', 'Category', 'Checked in'], ...all.map(x => [x.ticketCode, x.customerName, x.categoryName, fmtDateTime(x.checkedInAt)])]));
  };
  draw();
}
