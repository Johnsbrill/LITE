import { html, mount, badge, empty, busy } from '../../components/ui.js';
import { openModal, promptDialog } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { listInvitationPayments, listAllInvitations, reviewInvitationPayment, setInvitationStatus, savePricing, getInvitationSettings, listFeedback, deleteFeedback } from '../../services/invitations.js';
import { money, fmtDateTime } from '../../utils/format.js';
import { fmtPlainDate } from '../../utils/invite.js';
import { store } from '../../store.js';
import { formData } from '../../utils/validate.js';
import { fail, ok } from '../../components/toast.js';

const TABS = ['PENDING_VERIFICATION', 'APPROVED', 'REJECTED', 'ALL'];
export async function render({ outlet, rerender }) {
  const [pays, invs, s, fbs] = await Promise.all([listInvitationPayments(), listAllInvitations(), getInvitationSettings(), listFeedback().catch(() => [])]);
  let tab = 'PENDING_VERIFICATION', view = 'payments';
  const draw = () => {
    const rows = pays.filter(p => tab === 'ALL' || p.status === tab);
    mount(outlet, html`<div class="page-head"><div><h2>${t('nav.master.invitations')}</h2><p>${t('inv.ma.sub')}</p></div></div>
    <div class="tabs">${['payments', 'all', 'pricing', 'feedback'].map(v => html`<button type="button" data-view="${v}" class="${v === view ? 'active' : ''}">${t('inv.ma.v.' + v)}</button>`)}</div>
    ${view === 'pricing' ? html`<form id="pf" class="card stack" style="max-width:560px" novalidate><p class="muted">${t('inv.ma.priceHelp')}</p>
      <div class="grid g2"><div class="field"><label>${t('inv.ma.unit')}</label><input name="unitPrice" type="number" min="0" step="any" value="${s.unitPrice || ''}"></div><div class="field"><label>${t('inv.ma.currency')}</label><input name="currency" maxlength="3" value="${s.currency}"></div></div>
      <div class="grid g2"><div class="field"><label>${t('inv.ma.minCards')}</label><input name="minCards" type="number" min="1" value="${s.minCards}"></div><div class="field"><label>${t('inv.ma.maxCards')}</label><input name="maxCards" type="number" min="1" value="${s.maxCards}"></div></div>
      <div class="price-box"><div><span class="muted small">${t('inv.ma.example')}</span><b id="ex"></b></div></div><button class="btn" type="submit">${t('common.save')}</button></form>`
    : view === 'feedback' ? (fbs.length ? html`<div class="stack">${fbs.map(f => html`<div class="card stack"><div class="row between"><div><b>${f.name || '—'}</b> <span class="muted small">${f.phone || ''}</span></div><button class="btn ghost sm" style="color:var(--danger)" data-dfb="${f.id}">${t('common.delete')}</button></div><p style="margin:0;white-space:pre-line">${f.message}</p><span class="small muted">${fmtDateTime(f.createdAt)}</span></div>`)}</div>` : empty(t('inv.ma.noFeedback'), '', 'inbox'))
    : view === 'all' ? (invs.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('inv.f.title')}</th><th>${t('ma.organizer')}</th><th>${t('f.date')}</th><th>${t('f.status')}</th><th></th></tr></thead><tbody>${invs.map(i => html`<tr><td data-label="${t('inv.f.title')}">${i.title}</td><td data-label="${t('ma.organizer')}">${i.ownerName}</td><td data-label="${t('f.date')}">${fmtPlainDate(i.date, store.lang, 'medium')}</td><td data-label="${t('f.status')}">${badge(i.status)}</td><td>${i.status === 'ACTIVE' ? html`<button class="btn secondary sm" data-sus="${i.id}">${t('ma.suspend')}</button>` : i.status === 'SUSPENDED' ? html`<button class="btn secondary sm" data-act="${i.id}">${t('ma.activate')}</button>` : ''}</td></tr>`)}</tbody></table></div>` : empty(t('inv.noneTitle'), '', 'mailopen'))
    : html`<div class="tabs">${TABS.map(x => html`<button type="button" data-tab="${x}" class="${x === tab ? 'active' : ''}">${x === 'ALL' ? t('common.all') : t('status.' + x)}</button>`)}</div>
      ${rows.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('act.reference')}</th><th>${t('inv.f.title')}</th><th>${t('ma.organizer')}</th><th>${t('inv.f.cards')}</th><th>${t('act.amount')}</th><th>${t('f.status')}</th><th>${t('f.date')}</th><th></th></tr></thead><tbody>${rows.map(p => html`<tr><td data-label="${t('act.reference')}" class="mono">${p.reference}</td><td data-label="${t('inv.f.title')}">${p.invTitle}${p.purpose === 'topup' ? html` <span class="badge info plain">${t('inv.ma.topup')}</span>` : ''}</td><td data-label="${t('ma.organizer')}">${p.ownerName}</td><td data-label="${t('inv.f.cards')}">${p.cards || '—'}</td><td data-label="${t('act.amount')}">${money(p.amount, p.currency)}</td><td data-label="${t('f.status')}">${badge(p.status)}</td><td data-label="${t('f.date')}">${fmtDateTime(p.createdAt)}</td><td><button class="btn sm ${p.status === 'PENDING_VERIFICATION' ? '' : 'secondary'}" data-rev="${p.id}">${t(p.status === 'PENDING_VERIFICATION' ? 'ma.review' : 'common.view')}</button></td></tr>`)}</tbody></table></div>` : empty(t('act.none'), '', 'receipt')}`}`);
    outlet.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; draw(); });
    outlet.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; draw(); });
    outlet.querySelectorAll('[data-rev]').forEach(b => b.onclick = () => review(pays.find(p => p.id === b.dataset.rev)));
    outlet.querySelectorAll('[data-sus]').forEach(b => b.onclick = () => flip(b.dataset.sus, 'SUSPENDED', b));
    outlet.querySelectorAll('[data-act]').forEach(b => b.onclick = () => flip(b.dataset.act, 'ACTIVE', b));
    const pf = outlet.querySelector('#pf');
    if (pf) { const ex = () => { const u = Number(pf.unitPrice.value) || 0; pf.querySelector('#ex').textContent = `100 × ${money(u, (pf.currency.value || 'TZS').toUpperCase())} = ${money(u * 100, (pf.currency.value || 'TZS').toUpperCase())}`; }; pf.addEventListener('input', ex); ex(); }
    outlet.querySelectorAll('[data-dfb]').forEach(b => b.onclick = async () => { try { await deleteFeedback(b.dataset.dfb); rerender(); } catch (x) { fail(x.message); } });
    pf?.addEventListener('submit', async e => {
      e.preventDefault(); const d = formData(pf);
      try { await busy(pf.querySelector('button'), () => savePricing({ unitPrice: d.unitPrice, currency: d.currency, minCards: d.minCards, maxCards: d.maxCards })); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
    });
  };
  const flip = async (id, status, btn) => { try { await busy(btn, () => setInvitationStatus(id, status)); rerender(); } catch (x) { fail(x.message); } };
  const review = p => {
    const pending = p.status === 'PENDING_VERIFICATION';
    const { el, close } = openModal(html`<h3>${t('ma.reviewTitle')} ${p.reference}</h3>
      <p><b>${p.invTitle}</b><br><span class="muted">${p.ownerName}</span></p>
      <p><b>${t('inv.f.cards')}:</b> ${p.cards || '—'} × ${money(p.unitPrice || 0, p.currency)}<br><b>${t('act.amount')}:</b> ${money(p.amount, p.currency)}</p>
      <div class="field"><label>${t('ma.smsText')}</label><pre class="card flat mono small" style="white-space:pre-wrap;margin:0">${p.smsText}</pre><span class="hint">${t('ma.smsWarning')}</span></div>
      ${p.reviewNote ? html`<p class="small muted">${t('ma.note')}: ${p.reviewNote}</p>` : ''}
      <div class="row" style="justify-content:flex-end"><button class="btn secondary" data-close>${t('common.close')}</button>${pending ? html`<button class="btn danger" id="rej">${t('ma.reject')}</button><button class="btn" id="app">${t('ma.approve')}</button>` : ''}</div>`);
    const decide = async (decision, btn) => {
      const note = decision === 'REJECT' ? await promptDialog({ title: t('ma.reject'), label: t('ma.rejectReason'), required: true }) : '';
      if (note === null) return;
      try { await busy(btn, () => reviewInvitationPayment({ paymentId: p.id, decision, note })); ok(t('common.saved')); close(); rerender(); } catch (x) { fail(x.message); }
    };
    el.querySelector('#app')?.addEventListener('click', e => decide('APPROVE', e.currentTarget));
    el.querySelector('#rej')?.addEventListener('click', e => decide('REJECT', e.currentTarget));
  };
  draw();
}
