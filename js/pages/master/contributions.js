import { html, mount, empty, ico, badge, busy } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listAllContributions, setContributionStatus } from '../../services/contributions.js';
import { money, fmtDate } from '../../utils/format.js';
import { fail, ok } from '../../components/toast.js';

export async function render({ outlet, rerender }) {
  const list = await listAllContributions();
  const total = list.reduce((s, c) => s + Number(c.raised || 0), 0);
  mount(outlet, html`<div class="page-head"><div><h2>${t('con.masterTitle')}</h2><p>${t('con.masterSub')}</p></div></div>
  <div class="grid kpis"><div class="card stat"><span class="l">${t('con.masterCount')}</span><span class="v">${list.length}</span></div><div class="card stat"><span class="l">${t('con.masterMembers')}</span><span class="v">${list.reduce((s, c) => s + Number(c.membersCount || 0), 0)}</span></div><div class="card stat"><span class="l">${t('con.masterRaised')}</span><span class="v">${total.toLocaleString()}</span></div></div>
  ${list.length ? html`<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>${t('con.f.title')}</th><th>${t('con.owner')}</th><th>${t('con.members')}</th><th>${t('con.raised')}</th><th>${t('common.status')}</th><th></th></tr></thead><tbody>
    ${list.map(c => html`<tr><td><a href="#/c/${c.id}" target="_blank"><b>${c.title}</b></a><div class="small muted">${fmtDate(c.createdAt)}</div></td><td>${c.ownerName || '—'}</td><td>${c.membersCount || 0}</td><td>${money(c.raised || 0, c.currency)}</td><td>${badge(c.status)}</td>
    <td><button class="btn secondary sm" data-s="${c.id}" data-to="${c.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED'}">${c.status === 'SUSPENDED' ? t('con.unsuspend') : t('con.suspend')}</button></td></tr>`)}</tbody></table></div></div>` : empty(t('con.noneTitle'), '', 'handshake')}`);
  outlet.querySelectorAll('[data-s]').forEach(b => b.onclick = async () => { try { await busy(b, () => setContributionStatus(b.dataset.s, b.dataset.to)); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); } });
}
