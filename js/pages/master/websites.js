import { siteStatus } from '../../utils/site.js';
import { html, mount, badge, empty, paginate, pagerHtml, busy, copyLine } from '../../components/ui.js';
import { confirmDialog } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { listAllEvents } from '../../services/data.js';
import { call } from '../../services/api.js';
import { fmtDate } from '../../utils/format.js';
import { eventUrl } from '../../utils/share.js';
import { fail, ok } from '../../components/toast.js';

export async function render({ outlet, props, rerender }) {
  const all = await listAllEvents(); let q = '', page = 1, status = props.status || 'ALL';
  const PENDING = ['PENDING_ACTIVATION', 'PENDING_VERIFICATION', 'ACTIVATION_REJECTED'];
  const draw = () => {
    const rows = all.filter(e => (status === 'ALL' || e.status === status || (status === 'PENDING' && PENDING.includes(e.status))) && `${e.name} ${e.organizerName} ${e.slug}`.toLowerCase().includes(q)); const pg = paginate(rows, page);
    mount(outlet, html`<h2>${t('nav.master.events')}</h2><div class="row between"><div class="tabs">${['ALL', 'ACTIVE', 'PENDING', 'SUSPENDED'].map(x => html`<a href="#" data-st="${x}" class="${x === status ? 'active' : ''}">${x === 'ALL' ? t('common.all') : t('status.' + x)}</a>`)}</div><input id="q" type="search" placeholder="${t('common.search')}" value="${q}" style="max-width:260px"></div>
    ${rows.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('f.eventName')}</th><th>${t('ma.organizer')}</th><th>${t('f.date')}</th><th>${t('f.status')}</th><th>${t('org.publicUrl')}</th><th></th></tr></thead><tbody>${pg.rows.map(e => html`<tr><td><b>${e.name}</b><div class="small muted">${e.category}</div></td><td>${e.organizerName}</td><td>${fmtDate(e.startAt)}</td><td>${badge(siteStatus(e))}</td><td>${['ACTIVE', 'SUSPENDED'].includes(e.status) ? copyLine(eventUrl(e.slug)) : '—'}</td><td class="right">${e.status === 'ACTIVE' ? html`<button class="btn danger sm" data-set="SUSPENDED" data-id="${e.id}">${t('ma.suspend')}</button>` : ''}${e.status === 'SUSPENDED' ? html`<button class="btn success sm" data-set="ACTIVE" data-id="${e.id}">${t('ma.reactivate')}</button>` : ''}</td></tr>`)}</tbody></table></div>${pagerHtml(pg)}` : empty(t('ma.noSites'), '')}`);
    outlet.querySelectorAll('[data-st]').forEach(a => a.onclick = ev => { ev.preventDefault(); status = a.dataset.st; page = 1; draw(); });
    const qi = outlet.querySelector('#q'); qi.oninput = () => { q = qi.value.toLowerCase(); page = 1; draw(); const n = outlet.querySelector('#q'); n.focus(); n.setSelectionRange(q.length, q.length); };
    outlet.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { page = +b.dataset.pg; draw(); });
    outlet.querySelectorAll('[data-set]').forEach(b => b.onclick = async () => {
      const e = all.find(x => x.id === b.dataset.id); if (!await confirmDialog({ title: t('ma.confirmTitle'), message: `${e.name}: ${t('status.' + b.dataset.set)}?`, danger: b.dataset.set === 'SUSPENDED' })) return;
      try { await busy(b, () => call('setEventStatus', { eventId: e.id, status: b.dataset.set })); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
    });
  };
  draw();
}
