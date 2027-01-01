import { html, mount, ico, empty, avatarHtml, badge, alertBox } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { store } from '../../store.js';
import { listMyEvents, listCategories, listMyActivations } from '../../services/data.js';
import { eventCardHtml, openManage, deleteSite } from './eventCard.js';
import { money, fmtDate } from '../../utils/format.js';
import { listMyInvitations, listMyInvitationPayments } from '../../services/invitations.js';
import { getMyVendor } from '../../services/vendors.js';
import { kpi, kpis } from '../../components/dash.js';

// Organizer dashboard: who you are, one clear action, and your event websites. Nothing else.
export async function render({ outlet, rerender }) {
  const p = store.user.profile || {};
  const safe = f => f().catch(() => []);
  const [events, activations, invs, invPays, vendor] = await Promise.all([listMyEvents(store.user.uid), listMyActivations(store.user.uid), safe(() => listMyInvitations(store.user.uid)), safe(() => listMyInvitationPayments(store.user.uid)), getMyVendor().catch(() => null)]);
  const approvedPayments = activations.filter(p => p.status === 'APPROVED');
  const paidTotal = approvedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) + invPays.filter(p => p.status === 'APPROVED').reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const awaiting = activations.filter(p => p.status === 'PENDING_VERIFICATION').length + invPays.filter(p => p.status === 'PENDING_VERIFICATION').length;
  const activeEvents = events.filter(e => e.status === 'ACTIVE'), activeInvs = invs.filter(i => i.status === 'ACTIVE');
  const stats = {};
  await Promise.all(events.filter(e => e.status === 'ACTIVE').map(async e => { try { const cats = await listCategories(e.id); stats[e.id] = { sold: cats.reduce((a, c) => a + (c.sold || 0), 0), capacity: cats.reduce((a, c) => a + c.quantity, 0), revenue: cats.reduce((a, c) => a + (c.sold || 0) * c.price, 0) }; } catch { /* stats are optional */ } }));
  mount(outlet, html`<section class="card profile-card" aria-label="${t('dash.profile')}">${avatarHtml(p.fullName, p.photoUrl, 'xl')}
      <div class="who"><div class="small muted">${t('dash.hello')}</div><h2 style="margin:.1rem 0 .3rem">${p.fullName}</h2><div class="row gap-sm small muted"><span>${store.user.email}</span><span>·</span><span>${p.phone}</span>${badge(p.status || 'APPROVED')}<a href="#/organizer/account" class="small">${t('dash.editProfile')}</a></div></div>
      <a class="btn primary lg" href="#/organizer/create">${ico('plus')} ${t('org.createEvent')}</a></section>
    <div class="hero-card" style="margin-top:1rem"><div><h3>${vendor ? t('dash.vendorEnterTitle', { name: vendor.name }) : t('dash.vendorBecomeTitle')}</h3><p>${vendor ? t('dash.vendorEnterText') : t('dash.vendorBecomeText')}</p></div>${vendor ? html`<a class="btn lg" href="#/vendor">${ico('sparkle')} ${t('dash.enterVendor')}</a>` : html`<a class="btn lg" href="#/vendor/setup">${ico('sparkle')} ${t('dash.becomeVendor')}</a>`}</div>
    ${kpis([kpi(t('dash.kActiveEvents'), activeEvents.length, t('dash.kEventsHint', { n: events.length }), 'ticket', 'good'), kpi(t('dash.kActiveInv'), activeInvs.length, t('dash.kInvHint', { n: invs.length }), 'mail'), kpi(t('dash.kSold'), Object.values(stats).reduce((a, x) => a + x.sold, 0), '', 'users'), kpi(t('dash.activationSpend'), money(paidTotal), t('dash.kPaymentsHint', { n: approvedPayments.length + invPays.filter(p => p.status === 'APPROVED').length }), 'wallet'), kpi(t('dash.kAwaiting'), awaiting, t('dash.kAwaitingHint'), 'clock', awaiting ? 'warn' : '')])}
    ${activations.length ? html`<div class="card" style="margin-top:1rem"><h3 style="margin-top:0">${t('dash.recentActivity')}</h3><div class="stack">${activations.slice(0,5).map(a => html`<div class="row between small"><span><b>${a.eventName || a.eventId}</b> <span class="muted">· ${t('act.reference')} ${a.reference || ''}</span></span><span class="row gap-sm">${badge(a.status)} <span class="muted">${fmtDate(a.createdAt)}</span></span></div>`)}</div></div>` : ''}
    <div class="page-head" style="margin:2rem 0 1rem"><div><h3 style="margin:0">${t('dash.yourEvents')}</h3><p class="small">${events.length ? t('dash.count', { n: events.length }) : ''}</p></div></div>
    ${events.length ? html`<div class="grid auto" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr))">${[...activeEvents, ...events.filter(e => e.status !== "ACTIVE")].map(e => eventCardHtml(e, stats[e.id]))}</div>`
      : html`<div class="card">${empty(t('org.noEvents'), t('org.noEventsText'), 'ticket')}<div class="center"><a class="btn" href="#/organizer/create">${ico('plus')} ${t('org.createEvent')}</a></div></div>`}`);
  outlet.querySelectorAll('[data-del]').forEach(b => b.onclick = () => deleteSite(events.find(x => x.id === b.dataset.del), rerender));
  outlet.querySelectorAll('[data-manage]').forEach(b => b.onclick = () => openManage(events.find(x => x.id === b.dataset.manage), rerender));
}

