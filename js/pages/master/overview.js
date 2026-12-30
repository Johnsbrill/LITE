import { html, mount, stat, empty, badge, ico } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { countOrganizers, countWhere, listActivations, listOrganizers, listLogs } from '../../services/data.js';
import { money, fmtDateTime, logLabel } from '../../utils/format.js';

// Four real numbers, then the things that need a decision.
export async function render({ outlet }) {
  const [totalOrgCount, activeOrgCount, disabledOrgCount, activeEvents, pays, orgs, logs] = await Promise.all([countOrganizers(), countOrganizers('APPROVED'), countOrganizers('DISABLED'), countWhere('events', 'status', 'ACTIVE'), listActivations(), listOrganizers(), listLogs(6)]);
  const pendingPays = pays.filter(p => p.status === 'PENDING_VERIFICATION');
  const pendingOrgs = orgs.filter(o => o.status === 'PENDING').slice(0, 5);
  const revenue = pays.filter(p => p.status === 'APPROVED').reduce((a, p) => a + (p.amount || 0), 0);
  mount(outlet, html`<div class="page-head"><div><h2>${t('nav.master.overview')}</h2><p>${t('ma.overviewSub')}</p></div></div>
  <div class="grid g4">${stat(t('ma.totalOrganizers'), totalOrgCount)}${stat(t('ma.activeOrganizers'), activeOrgCount)}${stat(t('ma.disabledOrganizers'), disabledOrgCount)}${stat(t('ma.pendingAct'), pendingPays.length)}${stat(t('ma.activeSites'), activeEvents)}${stat(t('ma.revenue'), money(revenue))}</div>
  <div class="grid g2" style="margin-top:1.5rem;align-items:start">
    <div class="card"><div class="row between"><h3 style="margin:0">${t('ma.attOrgs')}</h3><a class="small" href="#/master/approvals">${t('ma.viewAll')}</a></div>
      ${pendingOrgs.length ? html`<div class="stack" style="margin-top:.75rem">${pendingOrgs.map(o => html`<div class="row between"><div style="min-width:0"><b>${o.fullName}</b><div class="small muted" style="overflow-wrap:anywhere">${o.email}</div></div><a class="btn sm secondary" href="#/master/approvals">${t('ma.review')}</a></div>`)}</div>` : empty(t('ma.allClear'), '', 'check')}</div>
    <div class="card"><div class="row between"><h3 style="margin:0">${t('ma.attPays')}</h3><a class="small" href="#/master/activations">${t('ma.viewAll')}</a></div>
      ${pendingPays.length ? html`<div class="stack" style="margin-top:.75rem">${pendingPays.slice(0, 5).map(p => html`<div class="row between"><div style="min-width:0"><b>${p.eventName}</b><div class="small muted">${p.organizerName} · ${money(p.amount)}</div></div><a class="btn sm secondary" href="#/master/activations">${t('ma.review')}</a></div>`)}</div>` : empty(t('ma.allClear'), '', 'check')}</div></div>
  <div class="card" style="margin-top:1rem"><div class="row between"><h3 style="margin:0">${t('nav.master.logs')}</h3><a class="small" href="#/master/logs">${t('ma.viewAll')}</a></div>
    ${logs.length ? html`<div class="stack" style="margin-top:.75rem">${logs.map(l => html`<div class="row between small"><span><b>${logLabel(l.action)}</b> <span class="muted">${l.summary || ''}</span></span><span class="muted">${fmtDateTime(l.createdAt)}</span></div>`)}</div>` : empty(t('log.none'), '', 'activity')}</div>`);
}
