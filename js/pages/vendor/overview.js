import { html, mount, ico, alertBox, badge } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { money, fmtDate, fmtLongDate } from '../../utils/format.js';
import { presenceOf } from '../../utils/vendors.js';
import { setPresence } from '../../services/vendors.js';
import { kpi, kpis, progress, presenceChip } from '../../components/dash.js';
import { fail, ok } from '../../components/toast.js';
import { vendorCtx, noVendor } from './common.js';

export async function render({ outlet, rerender }) {
  const c = await vendorCtx();
  if (!c.vendor) return mount(outlet, html`<div class="page-head"><div><h2>${t('vd.title')}</h2><p>${t('vd.sub')}</p></div></div>${noVendor()}`);
  const { vendor: v, stats: s, bookings, commissions, payoutInfo, settings } = c;
  const cur = v.currency || 'TZS', pres = presenceOf(v);
  const pending = bookings.filter(b => b.status === 'REQUESTED'), upcoming = bookings.filter(b => b.status === 'CONFIRMED');
  const received = bookings.reduce((a, b) => a + Number(b.paidAmount || 0), 0);
  const status = v.status === 'VERIFIED' ? '' : v.status === 'PENDING' ? alertBox(t('vc.stPending'), 'warning') : v.status === 'REJECTED' ? alertBox(`${t('vc.stRejected')} ${v.reviewNote || ''}`, 'danger') : alertBox(t('vc.stSuspended'), 'danger');
  const goalText = s.eligible ? t('vd.goalReached') : t('vd.goalRemaining', { n: s.remaining });
  mount(outlet, html`<div class="page-head"><div><h2>${v.name}</h2><div class="row" style="gap:.6rem;margin-top:.2rem">${badge(v.status)}${v.status === 'VERIFIED' ? presenceChip(pres) : ''}</div></div>
      <div class="row">${v.status === 'VERIFIED' ? html`<label class="switch"><input type="checkbox" id="avail" ${v.available !== false ? 'checked' : ''}><span>${t('vd.available')}</span></label><a class="btn secondary" href="#/vendors/${v.id}">${ico('eye')} ${t('vc.viewPublic')}</a>` : ''}</div></div>
    ${status}
    ${v.status === 'VERIFIED' && !payoutInfo ? alertBox(t('vd.needPayout'), 'warning') : ''}
    ${v.status === 'VERIFIED' && !payoutInfo ? html`<p><a class="btn sm" href="#/vendor/settings">${t('vd.setPayout')}</a></p>` : ''}
    <div class="card goal" style="margin-bottom:1rem"><div class="gh"><div><div class="mini">${t('vd.goalTitle')}</div><div class="gn">${s.customers} / ${s.threshold} <span class="small muted">${t('vd.customers')}</span></div></div><span class="badge ${s.eligible ? 'success' : 'warning'}">${s.eligible ? t('vd.payoutOpen') : t('vd.payoutLocked')}</span></div>
      ${progress(s.pct, s.eligible)}<p class="small muted" style="margin:0">${goalText} ${t('vd.goalHelp')}</p></div>
    ${kpis([
      kpi(t('vd.kEarned'), money(s.earned, cur), t('vd.kEarnedHint'), 'money', 'good'),
      kpi(t('vd.kUnpaid'), money(s.unpaid, cur), s.eligible ? t('vd.kUnpaidOpen') : t('vd.kUnpaidLocked'), 'wallet', s.unpaid ? 'warn' : ''),
      kpi(t('vd.kPaid'), money(s.paid, cur), t('vd.kPaidHint'), 'check', 'good'),
      kpi(t('vd.kReceived'), money(received, cur), t('vd.kReceivedHint'), 'card'),
      kpi(t('vd.kBookings'), bookings.length, t('vd.kBookingsHint', { n: pending.length }), 'calendar', pending.length ? 'warn' : ''),
      kpi(t('vd.kCustomers'), s.customers, t('vd.kCustomersHint'), 'users'),
    ])}
    <div class="two"><div class="card stack"><div class="row between"><h3 style="margin:0">${t('vd.recentBookings')}</h3><a class="small" href="#/vendor/bookings">${t('common.viewAll')}</a></div>
      ${bookings.length ? html`<div class="table-wrap"><table class="table"><tbody>${bookings.slice(0, 6).map(b => html`<tr><td><b>${b.clientName}</b><div class="small muted">${b.packageName || '—'} · ${fmtLongDate(b.date + 'T12:00:00')}</div></td><td class="num">${money(b.price, b.currency)}</td><td>${badge(b.status)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted small">${t('vd.noBookings')}</p>`}</div>
      <div class="stack"><div class="card stack"><div class="row between"><h3 style="margin:0">${t('vd.recentCommissions')}</h3><a class="small" href="#/vendor/earnings">${t('common.viewAll')}</a></div>
        ${commissions.length ? commissions.slice(0, 5).map(x => html`<div class="row between small"><span><b>${x.clientName || '—'}</b><br><span class="muted">${t('vc.sys.' + x.product)} · ${fmtDate(x.createdAt)}</span></span><span style="text-align:right"><b>${money(x.amount, x.currency)}</b><br>${badge(x.status)}</span></div>`) : html`<p class="muted small">${t('vd.noCommissions')}</p>`}</div>
        <div class="card stack"><h3 style="margin:0">${t('vd.howTitle')}</h3><ol class="howto"><li>${t('vd.how1')}</li><li>${t('vd.how2')}</li><li>${t('vd.how3', { n: s.threshold })}</li><li>${t('vd.how4')}</li></ol></div></div></div>`);
  outlet.querySelector('#avail')?.addEventListener('change', async e => { try { await setPresence(e.target.checked); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); e.target.checked = !e.target.checked; } });
}
