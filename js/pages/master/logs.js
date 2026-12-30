import { html, mount, empty, paginate, pagerHtml } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listLogs } from '../../services/data.js';
import { fmtDateTime, logLabel } from '../../utils/format.js';

export async function render({ outlet }) {
  const all = await listLogs(300); let q = '', page = 1;
  const draw = () => {
    const rows = all.filter(l => `${l.action} ${l.summary} ${l.actorId} ${l.actorRole}`.toLowerCase().includes(q)); const pg = paginate(rows, page, 15);
    mount(outlet, html`<div class="row between"><h2>${t('nav.master.logs')}</h2><input id="q" type="search" placeholder="${t('common.search')}" value="${q}" style="max-width:260px"></div>
    ${rows.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('f.date')}</th><th>${t('log.action')}</th><th>${t('log.actor')}</th><th>${t('log.details')}</th></tr></thead><tbody>${pg.rows.map(l => html`<tr><td class="small" style="white-space:nowrap">${fmtDateTime(l.createdAt)}</td><td><b>${logLabel(l.action)}</b></td><td class="small mono">${l.actorRole}<br>${l.actorId}</td><td class="small">${l.summary}</td></tr>`)}</tbody></table></div>${pagerHtml(pg)}` : empty(t('log.none'), '')}`);
    const qi = outlet.querySelector('#q'); qi.oninput = () => { q = qi.value.toLowerCase(); page = 1; draw(); const n = outlet.querySelector('#q'); n.focus(); n.setSelectionRange(q.length, q.length); };
    outlet.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { page = +b.dataset.pg; draw(); });
  };
  draw();
}
