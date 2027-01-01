import { html, mount, empty, badge, alertBox } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { money, fmtDate, fmtDateTime } from '../../utils/format.js';
import { kpi, kpis, progress } from '../../components/dash.js';
import { vendorCtx, noVendor } from './common.js';

export async function render({ outlet }) {
  const c = await vendorCtx();
  if (!c.vendor) return mount(outlet, html`<div class="page-head"><div><h2>${t('vd.earnings')}</h2></div></div>${noVendor()}`);
  const { stats: s, commissions, payouts, payoutInfo, vendor: v } = c, cur = v.currency || 'TZS';
  const byClient = new Map();
  for (const x of commissions) { const r = byClient.get(x.clientUid) || { name: x.clientName, n: 0, total: 0, unpaid: 0 }; r.n += 1; r.total += Number(x.amount || 0); if (x.status !== 'PAID') r.unpaid += Number(x.amount || 0); byClient.set(x.clientUid, r); }
  const customers = [...byClient.values()].sort((a, b) => b.total - a.total);
  mount(outlet, html`<div class="page-head"><div><h2>${t('vd.earnings')}</h2><p>${t('vd.earningsSub')}</p></div></div>
    <div class="card goal" style="margin-bottom:1rem"><div class="gh"><div><div class="mini">${t('vd.goalTitle')}</div><div class="gn">${s.customers} / ${s.threshold}</div></div><span class="badge ${s.eligible ? 'success' : 'warning'}">${s.eligible ? t('vd.payoutOpen') : t('vd.payoutLocked')}</span></div>${progress(s.pct, s.eligible)}<p class="small muted" style="margin:0">${s.eligible ? t('vd.goalReached') : t('vd.goalRemaining', { n: s.remaining })}</p></div>
    ${kpis([kpi(t('vd.kEarned'), money(s.earned, cur), '', 'money', 'good'), kpi(t('vd.kUnpaid'), money(s.unpaid, cur), s.eligible ? t('vd.kUnpaidOpen') : t('vd.kUnpaidLocked'), 'wallet', s.unpaid ? 'warn' : ''), kpi(t('vd.kPaid'), money(s.paid, cur), '', 'check', 'good'), kpi(t('vd.kCustomers'), s.customers, '', 'users')])}
    ${payoutInfo ? alertBox(t('vd.payoutTo', { num: payoutInfo.payoutNumber, net: payoutInfo.payoutNetwork, name: payoutInfo.payoutName }), 'info') : alertBox(t('vd.needPayout'), 'warning')}
    <div class="card stack"><h3 style="margin:0">${t('vd.commissionsList')}</h3>
      ${commissions.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>${t('vd.customer')}</th><th>${t('vd.product')}</th><th class="num">${t('vd.base')}</th><th class="num">%</th><th class="num">${t('vd.commission')}</th><th>${t('common.status')}</th></tr></thead><tbody>
        ${commissions.map(x => html`<tr><td><b>${x.clientName || '—'}</b><div class="small muted">${fmtDate(x.createdAt)}</div></td><td>${t('vc.sys.' + x.product)}<div class="small muted">${x.refTitle || ''}</div></td><td class="num">${money(x.baseAmount, x.currency)}</td><td class="num">${x.pct}%</td><td class="num"><b>${money(x.amount, x.currency)}</b></td><td>${x.status === 'PAID' ? html`${badge('PAID')}<div class="small muted">${fmtDate(x.paidAt)}</div>` : badge('EARNED')}</td></tr>`)}</tbody></table></div>` : empty(t('vd.noCommissions'), t('vd.noCommissionsText'), 'money')}</div>
    ${customers.length ? html`<div class="card stack" style="margin-top:1rem"><h3 style="margin:0">${t('vd.perCustomer')}</h3><div class="table-wrap"><table class="table"><tbody>${customers.map(r => html`<tr><td><b>${r.name || '—'}</b></td><td class="small muted">${r.n} ${t('vd.purchases')}</td><td class="num"><b>${money(r.total, cur)}</b></td><td class="num small muted">${t('vd.kUnpaid')}: ${money(r.unpaid, cur)}</td></tr>`)}</tbody></table></div></div>` : ''}
    <div class="card stack" style="margin-top:1rem"><h3 style="margin:0">${t('vd.payoutHistory')}</h3>
      ${payouts.length ? html`<div class="table-wrap"><table class="table"><tbody>${payouts.map(p => html`<tr><td>${fmtDateTime(p.createdAt)}<div class="small muted">${p.method || ''} ${p.reference ? '· ' + p.reference : ''}</div></td><td class="small muted">${p.payoutNetwork} ${p.payoutNumber}</td><td class="num"><b>${money(p.amount, p.currency)}</b><div class="small muted">${p.count} ${t('vd.purchases')}</div></td></tr>`)}</tbody></table></div>` : html`<p class="muted small">${t('vd.noPayouts')}</p>`}</div>`);
}
