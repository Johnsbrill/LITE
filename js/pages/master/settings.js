import { html, mount, busy } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getSettings } from '../../services/data.js';
import { call } from '../../services/api.js';
import { formData, showErrors } from '../../utils/validate.js';
import { fail, ok } from '../../components/toast.js';

export async function render({ outlet, props }) {
  const s = await getSettings(); const pay = props.section === 'payment';
  mount(outlet, html`<h2>${t('nav.master.settings')}</h2><div class="tabs"><a href="#/master/payment-settings" class="${pay ? 'active' : ''}">${t('ma.tabPayment')}</a><a href="#/master/system" class="${pay ? '' : 'active'}">${t('ma.tabSystem')}</a></div><form id="f" class="card" style="max-width:640px" novalidate>
  ${pay ? html`<p class="muted">${t('ma.payHelp')}</p>
    <div class="field"><label>${t('act.fee')} (TZS)</label><input name="activationFee" type="number" min="1000" step="500" value="${s.activationFee || ''}"></div>
    <div class="field"><label>${t('pay.method')}</label><input name="paymentMethod" value="${s.paymentMethod || ''}"></div><div class="field"><label>${t('pay.number')}</label><input name="paymentNumber" value="${s.paymentNumber || ''}"></div>
    <div class="field"><label>${t('pay.holder')}</label><input name="accountHolder" value="${s.accountHolder || ''}"></div><div class="field"><label>${t('pay.instructions')}</label><textarea name="paymentInstructions">${s.paymentInstructions || ''}</textarea></div>`
    : html`<div class="field"><label>${t('ma.whatsapp')}</label><input name="whatsappNumber" placeholder="2557XXXXXXXX" value="${s.whatsappNumber || ''}"><span class="hint">${t('ma.whatsappHint')}</span></div>
    <div class="field"><label>${t('ma.hold')}</label><input name="bookingHoldMinutes" type="number" min="5" max="240" value="${s.bookingHoldMinutes || 30}"><span class="hint">${t('ma.holdHint')}</span></div>
    <h4 style="margin:.6rem 0 0">${t('vc.commissionTitle')}</h4><p class="small muted">${t('vc.commissionHint')}</p>
      <div class="grid g2"><div class="field"><label>${t('vc.sys.invitation')} (%)</label><input name="commInvitation" type="number" min="0" max="50" step="0.5" value="${s.vendorCommissions?.invitation ?? 0}"></div><div class="field"><label>${t('vc.sys.ticket')} (%)</label><input name="commTicket" type="number" min="0" max="50" step="0.5" value="${s.vendorCommissions?.ticket ?? 0}"></div></div>
      <div class="field"><label>${t('vc.threshold')}</label><input name="vendorPayoutThreshold" type="number" min="0" max="1000" step="1" value="${s.vendorPayoutThreshold ?? 10}"><span class="hint">${t('vc.thresholdHint')}</span></div>`}
  <button class="btn" type="submit">${t('common.save')}</button></form>`);
  const f = outlet.querySelector('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f); const body = pay ? { activationFee: Number(d.activationFee), paymentMethod: d.paymentMethod, paymentNumber: d.paymentNumber, accountHolder: d.accountHolder, paymentInstructions: d.paymentInstructions } : { whatsappNumber: d.whatsappNumber, bookingHoldMinutes: Number(d.bookingHoldMinutes), vendorCommissions: { invitation: Number(d.commInvitation || 0), ticket: Number(d.commTicket || 0) }, vendorPayoutThreshold: Number(d.vendorPayoutThreshold || 0) };
    try { await busy(f.querySelector('button'), () => call('updatePlatformSettings', body)); ok(t('common.saved')); } catch (x) { fail(x.message); }
  });
}
