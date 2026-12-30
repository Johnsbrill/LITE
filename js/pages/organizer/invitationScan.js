import { html, mount, ico, esc, empty } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getInvitation, checkInGuest } from '../../services/invitations.js';
import { parseQrPayload } from '../../utils/invite.js';
import { startScanner } from '../../utils/qr.js';
import { store } from '../../store.js';
import { fail } from '../../components/toast.js';

const CLS = { VALID: 'ok', DECLINED_BUT_VALID: 'warn', ALREADY_USED: 'warn', INVALID: 'bad', WRONG: 'bad' };
export async function render({ outlet, params, cleanup }) {
  const inv = await getInvitation(params.id);
  if (!inv || inv.ownerId !== store.user.uid || inv.status !== 'ACTIVE') return mount(outlet, empty(t('inv.notFound'), '', 'search'));
  const history = []; let scanner = null;
  mount(outlet, html`<a href="#/organizer/invitation/${inv.id}" class="small">${ico('chevronL')} ${inv.title}</a><div class="page-head" style="margin-top:.5rem"><div><h2>${t('inv.scanTitle')}</h2><p>${t('inv.scanSub')}</p></div></div>
  <div class="grid g2" style="align-items:start"><div><div class="scanner-box"><video id="v" muted playsinline></video><div class="frame"></div></div>
    <div class="row" style="margin-top:.75rem"><button class="btn" id="start">${ico('scan')} ${t('sc.start')}</button><button class="btn secondary hidden" id="stop">${t('sc.stop')}</button></div>
    <form id="manual" class="row" style="margin-top:1rem;flex-wrap:nowrap"><input id="code" placeholder="${t('sc.manual')}" autocomplete="off"><button class="btn secondary">${t('sc.check')}</button></form><div id="res" aria-live="assertive"></div></div>
  <div><h3>${t('sc.history')}</h3><div id="hist" class="stack"></div></div></div>`);
  const res = outlet.querySelector('#res'), hist = outlet.querySelector('#hist');
  const show = r => {
    const cls = CLS[r.result] || 'bad';
    res.innerHTML = `<div class="result ${cls}"><div><div style="font-size:1.2rem">${esc(t('inv.r.' + r.result))}</div>${r.guest ? `<div class="small" style="font-weight:500">${esc(r.guest.name)} · ${esc(String(r.guest.checkedInParty || r.guest.seats || 1))} ${esc(t('inv.seats'))}</div>` : ''}</div></div>`;
    navigator.vibrate?.(cls === 'ok' ? 80 : [120, 60, 120]);
    history.unshift({ r, at: new Date() });
    hist.innerHTML = history.slice(0, 20).map(h => `<div class="card flat small"><span class="badge ${CLS[h.r.result] === 'ok' ? 'success' : CLS[h.r.result] === 'warn' ? 'warning' : 'danger'}">${esc(t('inv.r.' + h.r.result))}</span> ${esc(h.r.guest?.name || '')} <span class="muted">${h.at.toLocaleTimeString()}</span></div>`).join('');
  };
  const check = async text => {
    const p = parseQrPayload(text);
    if (!p) return show({ result: 'INVALID' });
    if (p.invId !== inv.id) return show({ result: 'WRONG' });
    try { show(await checkInGuest(p.invId, p.guestId)); } catch (e) { fail(e.message); }
  };
  const stop = () => { scanner?.stop(); scanner = null; outlet.querySelector('#start')?.classList.remove('hidden'); outlet.querySelector('#stop')?.classList.add('hidden'); };
  outlet.querySelector('#start').onclick = async () => {
    try { scanner = await startScanner(outlet.querySelector('#v'), check, e => fail(e.message)); outlet.querySelector('#start').classList.add('hidden'); outlet.querySelector('#stop').classList.remove('hidden'); }
    catch (e) { fail(/denied|NotAllowed/i.test(e.message || e.name) ? t('sc.denied') : e.message); }
  };
  outlet.querySelector('#stop').onclick = stop; cleanup(stop);
  outlet.querySelector('#manual').addEventListener('submit', e => { e.preventDefault(); const c = outlet.querySelector('#code'); if (c.value.trim()) check(c.value.trim()); c.value = ''; });
}
