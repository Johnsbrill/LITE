import { html, mount, alertBox, busy, copyLine, badge, empty, ico, stepper } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getEvent, getSettings } from '../../services/data.js';
import { call } from '../../services/api.js';
import { money } from '../../utils/format.js';
import { eventUrl } from '../../utils/share.js';
import { waLink, sendWithWhatsApp } from '../../utils/whatsapp.js';
import { formData, showErrors } from '../../utils/validate.js';
import { fail, ok } from '../../components/toast.js';

// Wizard steps 5-6: activation payment, then waiting for Master Admin approval. Nothing here marks anything active.
export async function render({ outlet, params, rerender, user }) {
  const [ev, s] = await Promise.all([getEvent(params.eventId), getSettings()]);
  if (!ev) return mount(outlet, empty(t('event.notFound'), '', 'search'));
  const idx = ev.status === 'ACTIVE' ? 6 : ev.status === 'PENDING_VERIFICATION' ? 5 : 4;
  const head = html`<a href="#/organizer" class="small">${ico('chevronL')} ${t('nav.organizer.dashboard')}</a>
    <div class="page-head" style="margin-top:.5rem"><div><h2>${ev.name}</h2><p>${t('act.title')}</p></div><div class="row">${ev.status !== 'ACTIVE' ? html`<a class="btn secondary sm" target="_blank" rel="noopener" href="#/e/${ev.slug}?preview=1">${ico('eye')} ${t('es.previewBtn')}</a>` : ''}${badge(ev.status)}</div></div>
    ${stepper([t('wiz.type'), t('wiz.system'), t('wiz.workspace'), t('wiz.setup'), t('wiz.activation'), t('wiz.approval')], idx)}`;
  if (ev.status === 'ACTIVE') return mount(outlet, html`${head}<div class="card accent stack" style="max-width:680px"><div class="status-icon">${ico('check')}</div><h3 class="center">${t('act.active')}</h3>${copyLine(eventUrl(ev.slug))}<a class="btn block" target="_blank" rel="noopener" href="${eventUrl(ev.slug)}">${ico('external')} ${t('org.open')}</a></div>`);
  if (ev.status === 'SUSPENDED') return mount(outlet, html`${head}${alertBox(t('act.suspended'), 'danger')}`);
  if (ev.status === 'PENDING_VERIFICATION') {
    const msg = t('act.waMessage', { event: ev.name, id: ev.id });
    mount(outlet, html`${head}<div class="card stack" style="max-width:680px"><ul class="timeline"><li class="done"><span class="dot">${ico('tick')}</span><div><b>${t('act.tl1')}</b><div class="small muted">${t('act.tl1d')}</div></div></li><li class="cur"><span class="dot">2</span><div><b>${t('act.tl2')}</b><div class="small muted">${t('act.tl2d')}</div></div></li><li><span class="dot">3</span><div><b>${t('act.tl3')}</b><div class="small muted">${t('act.tl3d')}</div></div></li></ul>
      ${s.whatsappNumber ? html`<a class="btn secondary" target="_blank" rel="noopener" href="${waLink(s.whatsappNumber, msg)}">${ico('whatsapp')} ${t('pending.whatsapp')}</a>` : ''}
      <button class="btn ghost" id="chk">${ico('refresh')} ${t('pay.check')}</button></div>`);
    outlet.querySelector('#chk').addEventListener('click', () => rerender());
    return;
  }
  if (!s.activationFee) return mount(outlet, html`${head}${alertBox(t('act.notConfigured'), 'warning')}`);
  mount(outlet, html`${head}${ev.status === 'ACTIVATION_REJECTED' ? alertBox(t('act.rejected'), 'danger') : ''}
  <div class="grid g2" style="align-items:start"><div class="pay-card stack"><div><div class="small muted">${t('act.fee')}</div><div class="amount">${money(s.activationFee)}</div></div>
      <div><div class="small muted">${t('pay.method')}</div><b>${s.paymentMethod || ''}</b></div><div><div class="small muted">${t('pay.number')}</div>${copyLine(s.paymentNumber || '')}</div><div><div class="small muted">${t('pay.holder')}</div><b>${s.accountHolder || ''}</b></div>${s.paymentInstructions ? html`<p class="small" style="white-space:pre-line;margin:0">${s.paymentInstructions}</p>` : ''}</div>
    <form id="f" class="card" novalidate><h3>${t('act.confirm')}</h3><p class="small muted">${t('act.confirmHelp')}</p><div class="field"><label for="smsText">${t('pay.smsLabel')}</label><textarea id="smsText" name="smsText" placeholder="${t('pay.smsPlaceholder')}"></textarea><span class="hint">${t('act.smsHint')}</span></div><button class="btn block lg" type="submit">${t('act.submit')}</button></form></div>`);
  const f = outlet.querySelector('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f); if (!showErrors(f, d.smsText.length < 15 ? { smsText: t('pay.smsShort') } : {})) return;
    try { await busy(f.querySelector('button[type=submit]'), () => sendWithWhatsApp(s.whatsappNumber, () => call('submitActivationPayment', { eventId: ev.id, smsText: d.smsText }), () => t('wa.activationPaid', { event: ev.name, id: ev.id, amount: money(s.activationFee), name: user?.profile?.fullName || '', sms: d.smsText }))); ok(t('pay.submitted')); rerender(); } catch (x) { fail(x.message); }
  });
}
