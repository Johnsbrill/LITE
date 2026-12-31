import { html, mount, empty, ico, badge, busy } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listAllVendors, listAllVendorBookings, reviewVendor, getCommissionPct } from '../../services/vendors.js';
import { money, fmtDate } from '../../utils/format.js';
import { fail, ok } from '../../components/toast.js';

export async function render({ outlet, query, rerender }) {
  const [vendors, bookings, pct] = await Promise.all([listAllVendors(), listAllVendorBookings(), getCommissionPct()]);
  const f = query.status || 'ALL', list = vendors.filter(v => f === 'ALL' || v.status === f);
  const done = bookings.filter(b => b.status === 'COMPLETED');
  const commission = done.reduce((s, b) => s + Number(b.commissionAmount || 0), 0), volume = done.reduce((s, b) => s + Number(b.price || 0), 0);
  const stat = (l, v) => html`<div class="card stat"><span class="l">${l}</span><span class="v">${v}</span></div>`;
  const count = b => bookings.filter(x => x.vendorId === b).length;
  const btns = v => [['VERIFIED', v.status === 'VERIFIED' ? '' : t('vc.verify')], ['REJECTED', ['PENDING'].includes(v.status) ? t('vc.reject') : ''], ['SUSPENDED', v.status === 'VERIFIED' ? t('vc.suspend') : ''], ['VERIFIED', v.status === 'SUSPENDED' ? t('vc.unsuspend') : '']]
    .filter(([, l]) => l).map(([s, l]) => html`<button class="btn ${s === 'VERIFIED' ? '' : 'secondary'} sm" data-id="${v.id}" data-to="${s}">${l}</button>`);
  mount(outlet, html`<div class="page-head"><div><h2>${t('vc.masterTitle')}</h2><p>${t('vc.masterSub', { pct })}</p></div><a class="btn secondary" href="#/master/system">${ico('settings')} ${t('vc.commission')}</a></div>
    <div class="grid kpis">${stat(t('vc.kVendors'), vendors.length)}${stat(t('vc.kPending'), vendors.filter(v => v.status === 'PENDING').length)}${stat(t('vc.kBookings'), bookings.length)}${stat(t('vc.kVolume'), money(volume))}${stat(t('vc.kCommission'), money(commission))}</div>
    <div class="tabs">${['ALL', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'].map(s => html`<a href="#/master/vendors?status=${s}" class="${f === s ? 'active' : ''}">${s === 'ALL' ? t('vc.all') : t('status.' + s)}</a>`)}</div>
    ${list.length ? html`<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>${t('vc.name')}</th><th>${t('vc.category')}</th><th>${t('vc.city')}</th><th>${t('vc.kBookings')}</th><th>${t('common.status')}</th><th></th></tr></thead><tbody>
      ${list.map(v => html`<tr><td><a href="#/vendors/${v.id}" target="_blank"><b>${v.name}</b></a><div class="small muted">${v.ownerName || ''} · ${v.phone} · ${fmtDate(v.createdAt)}</div></td><td>${t('vc.cat.' + v.category)}</td><td>${v.city}${Number.isFinite(v.lat) ? ' 📍' : ''}</td><td>${count(v.id)}</td><td>${badge(v.status)}${v.reviewNote ? html`<div class="small muted">${v.reviewNote}</div>` : ''}</td><td><div class="row">${btns(v)}</div></td></tr>`)}</tbody></table></div></div>` : empty(t('vc.noVendors'), '', 'users')}`);
  outlet.querySelectorAll('[data-to]').forEach(b => b.onclick = async () => {
    let note = ''; if (b.dataset.to === 'REJECTED' || b.dataset.to === 'SUSPENDED') { note = window.prompt(t('vc.reasonPrompt')) ; if (note === null) return; }
    try { await busy(b, () => reviewVendor(b.dataset.id, b.dataset.to, note)); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
  });
}
