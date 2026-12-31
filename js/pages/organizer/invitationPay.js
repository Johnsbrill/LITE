import { html, mount, alertBox, busy, copyLine, badge, empty, ico, stepper } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getInvitation, getInvitationSettings, submitInvitationPayment, totalPrice } from '../../services/invitations.js';
import { money } from '../../utils/format.js';
import { waLink, sendWithWhatsApp } from '../../utils/whatsapp.js';
import { formData, showErrors } from '../../utils/validate.js';
import { store } from '../../store.js';
import { fail, ok } from '../../components/toast.js';
import { confetti } from '../../utils/fx.js';

export async function render({ outlet, params, query, rerender, navigate }) {
  const topupMode = query?.topup === '1';
  const [inv, s] = await Promise.all([getInvitation(params.id), getInvitationSettings()]);
  if (!inv || inv.ownerId !== store.user.uid) return mount(outlet, empty(t('inv.notFound'), '', 'search'));
  if (inv.status === 'ACTIVE' && !topupMode) return navigate('/organizer/invitation/' + inv.id, { replace: true });
  if (topupMode && inv.status !== 'ACTIVE') return navigate(`/organizer/invitation/${inv.id}/pay`, { replace: true });
  const idx = topupMode ? 1 : inv.status === 'PENDING_VERIFICATION' ? 2 : 1;
  const head = html`<a href="#/organizer/invitation/${inv.id}" class="small">${ico('chevronL')} ${inv.title}</a>
    <div class="page-head" style="margin-top:.5rem"><div><h2>${t(topupMode ? 'inv.topupTitle' : 'inv.payTitle')}</h2><p>${t(topupMode ? 'inv.topupSub' : 'inv.paySub')}</p></div>${badge(inv.status)}</div>
    ${topupMode ? '' : stepper([t('inv.step.design'), t('inv.step.pay'), t('inv.step.approve'), t('inv.step.guests')], idx)}`;
  if (inv.status === 'SUSPENDED') return mount(outlet, html`${head}${alertBox(t('inv.suspended'), 'danger')}`);
  if (inv.status === 'PENDING_VERIFICATION') {
    const msg = t('inv.waMessage', { title: inv.title, id: inv.id });
    mount(outlet, html`${head}<div class="card stack" style="max-width:680px"><ul class="timeline"><li class="done"><span class="dot">${ico('tick')}</span><div><b>${t('act.tl1')}</b><div class="small muted">${t('act.tl1d')}</div></div></li><li class="cur"><span class="dot">2</span><div><b>${t('act.tl2')}</b><div class="small muted">${t('act.tl2d')}</div></div></li><li><span class="dot">3</span><div><b>${t('inv.tl3')}</b><div class="small muted">${t('inv.tl3d')}</div></div></li></ul>
      ${s.whatsappNumber ? html`<a class="btn secondary" target="_blank" rel="noopener" href="${waLink(s.whatsappNumber, msg)}">${ico('whatsapp')} ${t('pending.whatsapp')}</a>` : ''}
      <button class="btn ghost" id="chk">${ico('refresh')} ${t('pay.check')}</button></div>`);
    outlet.querySelector('#chk').onclick = () => rerender();
    return;
  }
  if (!(s.unitPrice > 0)) return mount(outlet, html`${head}${alertBox(t('inv.priceMissing'), 'warning')}`);
  let qty = 50; const cards = () => (topupMode ? qty : inv.cards);
  mount(outlet, html`${head}${inv.status === 'PAYMENT_REJECTED' ? alertBox(t('inv.rejectedNote') + ' ' + (inv.rejectNote || ''), 'danger') : ''}
  <div class="grid g2" style="align-items:start"><div class="pay-card stack">${topupMode ? html`<div class="field" style="margin:0"><label for="tq">${t('inv.f.cards')}</label><input id="tq" type="number" min="1" max="${s.maxCards}" value="${qty}"></div>` : html`<div><div class="small muted">${t('inv.f.cards')}</div><b>${inv.cards}</b></div>`}
    <div class="small muted">${t('inv.pricePerCard')}: ${money(s.unitPrice, s.currency)}</div><div><div class="small muted">${t('inv.linkPrice')}</div><div class="amount" id="amt">${money(totalPrice(s.unitPrice, cards()), s.currency)}</div></div>
    <div><div class="small muted">${t('pay.method')}</div><b>${s.paymentMethod}</b></div><div><div class="small muted">${t('pay.number')}</div>${copyLine(s.paymentNumber)}</div><div><div class="small muted">${t('pay.holder')}</div><b>${s.accountHolder}</b></div>${s.paymentInstructions ? html`<p class="small" style="white-space:pre-line;margin:0">${s.paymentInstructions}</p>` : ''}</div>
    <form id="f" class="card" novalidate><h3>${t('act.confirm')}</h3><p class="small muted">${t('act.confirmHelp')}</p><div class="field"><label for="smsText">${t('pay.smsLabel')}</label><textarea id="smsText" name="smsText" placeholder="${t('pay.smsPlaceholder')}"></textarea><span class="hint">${t('act.smsHint')}</span></div><button class="btn block lg" type="submit">${t('act.submit')}</button></form></div>`);
  const f = outlet.querySelector('#f');
  outlet.querySelector('#tq')?.addEventListener('input', e => { qty = Math.max(1, Math.min(s.maxCards, Number(e.target.value) || 1)); outlet.querySelector('#amt').textContent = money(totalPrice(s.unitPrice, qty), s.currency); });
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f);
    if (!showErrors(f, d.smsText.length < 15 ? { smsText: t('pay.smsShort') } : {})) return;
    try { await busy(f.querySelector('button[type=submit]'), () => sendWithWhatsApp(s.whatsappNumber, () => submitInvitationPayment({ invId: inv.id, smsText: d.smsText, topupCards: topupMode ? qty : 0 }), () => t('wa.invitationPaid', { title: inv.title, id: inv.id, cards: topupMode ? qty : inv.cards, amount: money(totalPrice(s.unitPrice, topupMode ? qty : inv.cards), s.currency), name: store.user?.profile?.fullName || '', sms: d.smsText }))); ok(t('pay.submitted')); confetti(); if (topupMode) navigate('/organizer/invitation/' + inv.id); else rerender(); } catch (x) { fail(x.message); }
  });
}
