import { html, mount, badge, empty, busy } from '../../components/ui.js';
import { openModal, promptDialog } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { listActivations, listAllEvents, getUserDoc } from '../../services/data.js';
import { call } from '../../services/api.js';
import { money, fmtDateTime, fmtDate } from '../../utils/format.js';
import { fail, ok } from '../../components/toast.js';

const TABS = ['PENDING_VERIFICATION', 'APPROVED', 'REJECTED', 'ALL'];
export async function render({ outlet, rerender }) {
  const [pays, events] = await Promise.all([listActivations(), listAllEvents()]); let tab = 'PENDING_VERIFICATION';
  const draw = () => {
    const rows = pays.filter(p => tab === 'ALL' || p.status === tab);
    mount(outlet, html`<h2>${t('nav.master.activations')}</h2><div class="tabs">${TABS.map(s => html`<button type="button" data-tab="${s}" class="${s === tab ? 'active' : ''}">${s === 'ALL' ? t('common.all') : t('status.' + s)}</button>`)}</div>
    ${rows.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('act.reference')}</th><th>${t('f.eventName')}</th><th>${t('ma.organizer')}</th><th>${t('act.amount')}</th><th>${t('f.status')}</th><th>${t('f.date')}</th><th></th></tr></thead><tbody>${rows.map(p => html`<tr><td class="mono">${p.reference}</td><td>${p.eventName}</td><td>${p.organizerName}</td><td>${money(p.amount)}</td><td>${badge(p.status)}</td><td class="small">${fmtDateTime(p.createdAt)}</td><td class="right"><button class="btn sm" data-rev="${p.id}">${t('ma.review')}</button></td></tr>`)}</tbody></table></div>` : empty(t('act.none'), '')}`);
    outlet.querySelectorAll('[data-tab]').forEach(a => a.onclick = () => { tab = a.dataset.tab; draw(); });
    outlet.querySelectorAll('[data-rev]').forEach(b => b.onclick = () => review(pays.find(p => p.id === b.dataset.rev)));
  };
  const review = async p => {
    const [org, ev] = [await getUserDoc(p.organizerId).catch(() => null), events.find(e => e.id === p.eventId)];
    const pending = p.status === 'PENDING_VERIFICATION';
    const { el, close } = openModal(html`<h3>${t('ma.reviewTitle')} ${p.reference}</h3>
      <div class="grid g2"><div class="card flat"><b>${t('ma.organizer')}</b><div>${org?.fullName || p.organizerName}</div><div class="small muted">${org?.email} · ${org?.phone}</div></div><div class="card flat"><b>${t('f.eventName')}</b><div>${ev?.name || p.eventName}</div><div class="small muted">${ev?.category} · ${fmtDate(ev?.startAt)}<br>${ev?.venueName}, ${ev?.location}</div></div></div>
      <p><b>${t('act.fee')}:</b> ${money(p.amount)} ${p.amountMentioned ? html`<span class="badge success">${t('ma.amountFound')}</span>` : html`<span class="badge warning">${t('ma.amountMissing')}</span>`}</p>
      <div class="field"><label>${t('ma.smsText')}</label><pre class="card flat mono small" style="white-space:pre-wrap;margin:0">${p.smsText}</pre><span class="hint">${t('ma.smsWarning')}</span></div>
      ${p.reviewNote ? html`<p class="small muted">${t('ma.note')}: ${p.reviewNote}</p>` : ''}
      <div class="row" style="justify-content:flex-end"><button class="btn secondary" data-close>${t('common.close')}</button>${pending ? html`<button class="btn danger" id="rej">${t('ma.reject')}</button><button class="btn success" id="app">${t('ma.approve')}</button>` : ''}</div>`);
    const decide = async (decision, btn) => {
      const note = decision === 'REJECT' ? await promptDialog({ title: t('ma.reject'), label: t('ma.rejectReason'), required: true }) : '';
      if (note === null) return;
      try { await busy(btn, () => call('reviewActivationPayment', { paymentId: p.id, decision, note })); ok(t('common.saved')); close(); rerender(); } catch (x) { fail(x.message); }
    };
    el.querySelector('#app')?.addEventListener('click', e => decide('APPROVE', e.currentTarget));
    el.querySelector('#rej')?.addEventListener('click', e => decide('REJECT', e.currentTarget));
  };
  draw();
}
