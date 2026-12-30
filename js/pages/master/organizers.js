import { html, mount, badge, empty, paginate, pagerHtml, busy } from '../../components/ui.js';
import { confirmDialog, openModal } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { listOrganizers, listMyEvents } from '../../services/data.js';
import { call } from '../../services/api.js';
import { fmtDateTime, fmtDate } from '../../utils/format.js';
import { fail, ok } from '../../components/toast.js';

const STATUSES = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'DISABLED', 'DELETED'];
export async function render({ outlet, props, rerender }) {
  const all = await listOrganizers(); let status = props.status || 'ALL', q = '', page = 1;
  const draw = () => {
    const rows = all.filter(o => (status === 'ALL' || o.status === status) && `${o.fullName} ${o.email} ${o.phone}`.toLowerCase().includes(q));
    const pg = paginate(rows, page);
    mount(outlet, html`<h2>${t('nav.master.organizers')}</h2><div class="row between"><div class="tabs">${STATUSES.map(s => html`<button type="button" data-st="${s}" class="${s === status ? 'active' : ''}">${s === 'ALL' ? t('common.all') : t('status.' + s)}</button>`)}</div><input id="q" type="search" placeholder="${t('common.search')}" value="${q}" style="max-width:260px"></div>
    ${rows.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('f.fullName')}</th><th>${t('f.email')}</th><th>${t('f.phone')}</th><th>${t('f.status')}</th><th>${t('f.registered')}</th><th></th></tr></thead><tbody>${pg.rows.map(o => html`<tr><td><b>${o.fullName}</b></td><td>${o.email}</td><td>${o.phone}</td><td>${badge(o.status)}</td><td class="small">${fmtDateTime(o.createdAt)}</td><td class="right" style="white-space:nowrap">
      ${o.status === 'PENDING' ? html`<button class="btn success sm" data-act="APPROVED" data-id="${o.id}">${t('ma.approve')}</button> <button class="btn danger sm" data-act="REJECTED" data-id="${o.id}">${t('ma.reject')}</button>` : ''}
      ${o.status === 'APPROVED' ? html`<button class="btn secondary sm" data-act="SUSPENDED" data-id="${o.id}">${t('ma.suspend')}</button> <button class="btn danger sm" data-act="DISABLED" data-id="${o.id}">${t('ma.disable')}</button>` : ''}
      ${['SUSPENDED', 'DISABLED'].includes(o.status) ? html`<button class="btn success sm" data-act="APPROVED" data-id="${o.id}">${t('ma.reactivate')}</button>` : ''}
      <button class="btn secondary sm" data-events="${o.id}">${t('ma.viewEvents')}</button> ${o.status !== 'DELETED' ? html`<button class="btn danger sm" data-delete="${o.id}">${t('ma.deleteAccount')}</button>` : html`<span class="small muted">${t('ma.deletedHint')}</span>`}</td></tr>`)}</tbody></table></div>${pagerHtml(pg)}` : empty(t('ma.noOrg'), '')}`);
    outlet.querySelectorAll('[data-st]').forEach(a => a.onclick = () => { status = a.dataset.st; page = 1; draw(); });
    const qi = outlet.querySelector('#q'); qi.oninput = () => { q = qi.value.toLowerCase(); page = 1; draw(); const n = outlet.querySelector('#q'); n.focus(); n.setSelectionRange(q.length, q.length); };
    outlet.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { page = +b.dataset.pg; draw(); });
    outlet.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
      const o = all.find(x => x.id === b.dataset.id); const act = b.dataset.act;
      if (!await confirmDialog({ title: t('ma.confirmTitle'), message: `${o.fullName}: ${t('status.' + act)}?`, danger: act !== 'APPROVED' })) return;
      try { await busy(b, () => call('setOrganizerStatus', { uid: o.id, status: act })); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
    });
    outlet.querySelectorAll('[data-events]').forEach(b => b.onclick = async () => {
      const o = all.find(x => x.id === b.dataset.events);
      try {
        const events = await listMyEvents(o.id);
        const modal = openModal(html`<div class="row between"><h3>Events created by ${o.fullName}</h3><button class="btn secondary sm" data-close>${t('common.close')}</button></div>
          <p class="muted small">Organizer: ${o.email} · ${events.length} event(s)</p>
          ${events.length ? html`<div class="stack">${events.map(e => html`<div class="card"><div class="row between"><div><b>${e.name}</b><div class="small muted">${fmtDate(e.startAt)} · ${e.venueName || ''} ${e.location || ''}</div><div class="small">Slug: ${e.slug || '—'} · Event ID: ${e.id}</div></div>${badge(e.status)}</div></div>`)}</div>` : empty('No events found for this organizer.', '')}`);
        modal.el.querySelector('[data-close]').onclick = () => modal.close();
      } catch (x) { fail(x.message); }
    });
    outlet.querySelectorAll('[data-delete]').forEach(b => b.onclick = async () => {
      const o = all.find(x => x.id === b.dataset.delete);
      if (!await confirmDialog({ title: t('ma.deleteAccount'), message: t('ma.deleteWarning', { name: o.fullName }), danger: true })) return;
      try { await busy(b, () => call('deleteOrganizerAccount', { uid: o.id })); ok(t('ma.deletedSuccess')); rerender(); } catch (x) { fail(x.message); }
    });
  };
  draw();
}
