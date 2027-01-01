import { html, mount, empty, ico, badge, busy } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listAllVendors, listAllVendorBookings, reviewVendor, listAllCommissions, listAllPayouts, listAllPayoutInfo, markVendorPaid, getSettings } from '../../services/vendors.js';
import { vendorStats, thresholdOf, presenceOf } from '../../utils/vendors.js';
import { money, fmtDateTime } from '../../utils/format.js';
import { openModal } from '../../components/modal.js';
import { kpi, kpis, progress, presenceChip } from '../../components/dash.js';
import { fail, ok } from '../../components/toast.js';

const TABS = ['ALL', 'OWED', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'];

export async function render({ outlet, query, rerender }) {
  const [vendors, bookings, commissions, payouts, info, settings] = await Promise.all([listAllVendors(), listAllVendorBookings(), listAllCommissions(), listAllPayouts(), listAllPayoutInfo(), getSettings()]);
  const threshold = thresholdOf(settings), f = TABS.includes(query.status) ? query.status : 'ALL';
  const by = new Map(vendors.map(v => [v.id, vendorStats(commissions.filter(c => c.vendorId === v.id), threshold)]));
  const owed = v => { const s = by.get(v.id); return s.eligible && s.unpaid > 0; };
  const list = vendors.filter(v => f === 'ALL' ? true : f === 'OWED' ? owed(v) : v.status === f);
  const tot = [...by.values()].reduce((a, s) => ({ earned: a.earned + s.earned, paid: a.paid + s.paid, unpaid: a.unpaid + s.unpaid }), { earned: 0, paid: 0, unpaid: 0 });
  const payable = vendors.filter(owed).reduce((a, v) => a + by.get(v.id).unpaid, 0);
  const count = id => bookings.filter(x => x.vendorId === id).length;
  const review = v => [['VERIFIED', v.status === 'VERIFIED' ? '' : t('vc.verify')], ['REJECTED', v.status === 'PENDING' ? t('vc.reject') : ''], ['SUSPENDED', v.status === 'VERIFIED' ? t('vc.suspend') : ''], ['VERIFIED', v.status === 'SUSPENDED' ? t('vc.unsuspend') : '']].filter(([, l]) => l).map(([s, l]) => html`<button class="btn ${s === 'VERIFIED' ? '' : 'secondary'} sm" data-id="${v.id}" data-to="${s}">${l}</button>`);
  const row = v => { const s = by.get(v.id), p = info[v.id];
    return html`<tr><td><a href="#/vendors/${v.id}" target="_blank"><b>${v.name}</b></a><div class="small muted">${v.ownerName || ''} · ${v.phone}</div><div>${badge(v.status)} ${v.status === 'VERIFIED' ? presenceChip(presenceOf(v)) : ''}</div></td>
      <td style="min-width:9rem"><b>${s.customers}/${s.threshold}</b>${progress(s.pct, s.eligible)}</td>
      <td class="num">${money(s.earned)}</td><td class="num"><b>${money(s.unpaid)}</b><div class="small muted">${s.eligible ? t('ma.payable') : t('ma.locked')}</div></td><td class="num">${money(s.paid)}</td>
      <td>${p ? html`<b class="mono">${p.payoutNumber}</b><div class="small muted">${p.payoutNetwork} · ${p.payoutName}</div>` : html`<span class="badge warning">${t('ma.noPayoutNumber')}</span>`}</td>
      <td><div class="row">${owed(v) && p ? html`<button class="btn sm" data-pay="${v.id}">${ico('check')} ${t('ma.markPaid')}</button>` : s.unpaid === 0 && s.earned > 0 ? badge('PAID') : ''}${review(v)}</div></td></tr>`; };
  mount(outlet, html`<div class="page-head"><div><h2>${t('vc.masterTitle')}</h2><p>${t('ma.vendorsSub', { n: threshold })}</p></div><a class="btn secondary" href="#/master/system">${ico('settings')} ${t('vc.commissionTitle')}</a></div>
    ${kpis([kpi(t('vc.kVendors'), vendors.length, `${vendors.filter(v => v.status === 'PENDING').length} ${t('vc.kPending')}`, 'users'), kpi(t('vc.kBookings'), bookings.length, '', 'calendar'), kpi(t('ma.commEarned'), money(tot.earned), '', 'money'), kpi(t('ma.payableNow'), money(payable), t('ma.payableHint'), 'wallet', payable ? 'warn' : ''), kpi(t('ma.commPaid'), money(tot.paid), '', 'check', 'good')])}
    <div class="tabs">${TABS.map(s => html`<a href="#/master/vendors?status=${s}" class="${f === s ? 'active' : ''}">${s === 'ALL' ? t('vc.all') : s === 'OWED' ? t('ma.tabOwed') : t('status.' + s)}</a>`)}</div>
    ${list.length ? html`<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>${t('vc.name')}</th><th>${t('vd.goalTitle')}</th><th class="num">${t('vd.kEarned')}</th><th class="num">${t('vd.kUnpaid')}</th><th class="num">${t('vd.kPaid')}</th><th>${t('vd.payoutCard')}</th><th></th></tr></thead><tbody>${list.map(row)}</tbody></table></div></div>` : empty(t('vc.noneYet'), '', 'users')}
    <div class="card stack" style="margin-top:1rem"><h3 style="margin:0">${t('vd.payoutHistory')}</h3>${payouts.length ? html`<div class="table-wrap"><table class="table"><tbody>${payouts.map(p => html`<tr><td>${fmtDateTime(p.createdAt)}</td><td><b>${vendors.find(v => v.id === p.vendorId)?.name || p.vendorId}</b></td><td class="small muted">${p.payoutNetwork} ${p.payoutNumber}<br>${p.method || ''} ${p.reference ? '· ' + p.reference : ''}</td><td class="num"><b>${money(p.amount, p.currency)}</b><div class="small muted">${p.count}</div></td></tr>`)}</tbody></table></div>` : html`<p class="muted small">${t('vd.noPayouts')}</p>`}</div>`);
  outlet.querySelectorAll('[data-to]').forEach(b => b.onclick = async () => {
    let note = ''; if (b.dataset.to === 'REJECTED' || b.dataset.to === 'SUSPENDED') { note = window.prompt(t('vc.reasonPrompt')); if (note === null) return; }
    try { await busy(b, () => reviewVendor(b.dataset.id, b.dataset.to, note)); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
  });
  outlet.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => {
    const v = vendors.find(x => x.id === b.dataset.pay), s = by.get(v.id), p = info[v.id];
    const m = openModal(html`<form id="pf" class="stack" novalidate><h3>${t('ma.markPaid')}: ${v.name}</h3>
      <div class="card" style="background:var(--surface-2)"><b>${money(s.unpaid)}</b> · ${s.unpaidCount} ${t('vd.purchases')}<div class="small">${t('ma.sendTo')}: <b class="mono">${p.payoutNumber}</b> (${p.payoutNetwork}, ${p.payoutName})</div></div>
      <div class="field"><label>${t('vd.method')}</label><input name="method" value="${p.payoutNetwork}" maxlength="40"></div>
      <div class="field"><label>${t('ma.reference')}</label><input name="reference" maxlength="80"></div>
      <div class="field"><label>${t('vc.note')}</label><input name="note" maxlength="200"></div>
      <p class="small muted">${t('ma.markPaidHelp')}</p>
      <div class="row"><button class="btn" type="submit">${t('ma.confirmPaid')}</button><button class="btn secondary" type="button" data-x>${t('common.cancel')}</button></div></form>`);
    m.el.querySelector('[data-x]').onclick = m.close;
    m.el.querySelector('#pf').addEventListener('submit', async e => {
      e.preventDefault(); const el = e.target.elements;
      try { await busy(e.target.querySelector('[type=submit]'), () => markVendorPaid(v.id, { method: el.method.value, reference: el.reference.value, note: el.note.value })); m.close(); ok(t('ma.paidDone')); rerender(); } catch (x) { fail(x.message); }
    });
  });
}
