import { html, mount, ico, esc } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { call } from '../../services/api.js';
import { startScanner } from '../../utils/qr.js';
import { fmtDateTime } from '../../utils/format.js';
import { fail } from '../../components/toast.js';
import { loadEvent, inactiveNotice } from './common.js';

const CLS = { VALID: 'ok', ALREADY_USED: 'warn', INVALID: 'bad', WRONG_EVENT: 'bad' };
export async function render({ outlet, cleanup }) {
  const ev = await loadEvent(); const history = []; let scanner = null;
  mount(outlet, html`<h2>${t('nav.eventAdmin.scanner')}</h2>${inactiveNotice(ev)}<p class="muted">${ev.name}</p>
  <div class="grid g2" style="align-items:start"><div><div class="scanner-box"><video id="v" muted playsinline></video><div class="frame"></div></div>
    <div class="row" style="margin-top:.75rem"><button class="btn" id="start">${ico('scan')} ${t('sc.start')}</button><button class="btn secondary hidden" id="stop">${t('sc.stop')}</button></div>
    <form id="manual" class="row" style="margin-top:1rem;flex-wrap:nowrap"><input id="code" placeholder="${t('sc.manual')}" autocomplete="off"><button class="btn secondary">${t('sc.check')}</button></form>
    <div id="res" aria-live="assertive"></div></div>
  <div><h3>${t('sc.history')}</h3><div id="hist" class="stack"></div></div></div>`);
  const res = outlet.querySelector('#res'), hist = outlet.querySelector('#hist');
  const show = r => {
    const cls = CLS[r.result] || 'bad'; const msg = t('sc.' + r.result);
    res.innerHTML = `<div class="result ${cls}"><div style="font-size:1.2rem">${esc(msg)}</div>${r.ticket ? `<div class="small" style="font-weight:500">${esc(r.ticket.customerName)} · ${esc(r.ticket.categoryName)} · ${esc(r.ticket.ticketCode)}${r.checkedInAt ? '<br>' + esc(fmtDateTime(r.checkedInAt)) : ''}</div>` : ''}</div>`;
    navigator.vibrate?.(cls === 'ok' ? 80 : [120, 60, 120]);
    history.unshift({ r, at: new Date() }); hist.innerHTML = history.slice(0, 15).map(h => `<div class="card flat small"><span class="badge ${CLS[h.r.result] === 'ok' ? 'success' : CLS[h.r.result] === 'warn' ? 'warning' : 'danger'}">${esc(t('sc.' + h.r.result))}</span> ${esc(h.r.ticket?.ticketCode || '')} <span class="muted">${h.at.toLocaleTimeString()}</span></div>`).join('');
  };
  const check = async qr => { try { show(await call('checkInTicket', { qr })); } catch (e) { fail(e.message); } };
  const stop = () => { scanner?.stop(); scanner = null; outlet.querySelector('#start')?.classList.remove('hidden'); outlet.querySelector('#stop')?.classList.add('hidden'); };
  outlet.querySelector('#start').onclick = async () => {
    try { scanner = await startScanner(outlet.querySelector('#v'), check, e => fail(e.message)); outlet.querySelector('#start').classList.add('hidden'); outlet.querySelector('#stop').classList.remove('hidden'); }
    catch (e) { fail(/denied|NotAllowed/i.test(e.message || e.name) ? t('sc.denied') : e.message); }
  };
  outlet.querySelector('#stop').onclick = stop; cleanup(stop);
  outlet.querySelector('#manual').addEventListener('submit', e => { e.preventDefault(); const c = outlet.querySelector('#code'); if (c.value.trim()) check(c.value.trim()); c.value = ''; });
}
