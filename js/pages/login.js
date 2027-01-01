import { html, mount, busy, ico, pwField, alertBox } from '../components/ui.js';
import { openModal } from '../components/modal.js';
import { t } from '../i18n/i18n.js';
import { login, homeFor, sendReset } from '../services/auth.js';
import { formData, showErrors, isEmail } from '../utils/validate.js';
import { fail, ok } from '../components/toast.js';

export function render({ outlet, navigate, query }) {
  const next = /^\/(?!\/)[\w\-/.?=&%]*$/.test(query?.next || '') ? query.next : '';
  mount(outlet, html`<h1>${t('login.title')}</h1><p class="muted" style="margin-bottom:1.5rem">${t('login.sub')}</p>
  <form id="f" novalidate>
    <div class="field"><label for="email">${t('f.email')}</label><div class="input-wrap has-lead"><span class="lead">${ico('mail')}</span><input id="email" name="email" type="email" autocomplete="email" inputmode="email"></div></div>
    ${pwField({ id: 'password', name: 'password', label: t('f.password') })}
    <div class="right" style="margin:-.4rem 0 1rem"><a href="#" id="forgot" class="small">${t('login.forgot')}</a></div>
    <button class="btn block lg" type="submit">${t('nav.login')}</button></form>
  <p class="center small muted" style="margin-top:1.5rem">${t('login.new')} <a href="#/register"><b>${t('home.create')}</b></a></p>
`);
  const f = outlet.querySelector('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f); const err = {};
    if (!isEmail(d.email)) err.email = t('err.email'); if (!d.password) err.password = t('err.required');
    if (!showErrors(f, err)) return;
    try { const u = await busy(f.querySelector('button[type=submit]'), () => login(d.email, d.password, { roles: ['organizer', 'master'] })); navigate(next && u.role === 'organizer' ? next : homeFor(u)); } catch (x) { fail(x.message); }
  });
  outlet.querySelector('#forgot').addEventListener('click', e => { e.preventDefault(); resetDialog(f.elements.email.value.trim()); });
}
export function resetDialog(prefill = '') {
  const { el, close } = openModal(html`<h3>${t('reset.title')}</h3><p class="muted">${t('reset.text')}</p>
    <form id="rf" novalidate><div class="field"><label for="remail">${t('f.email')}</label><input id="remail" name="email" type="email" value="${prefill}" autocomplete="email"></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn secondary" data-close>${t('common.cancel')}</button><button class="btn" type="submit">${t('reset.send')}</button></div></form>`);
  const rf = el.querySelector('#rf');
  rf.addEventListener('submit', async e => {
    e.preventDefault(); const email = rf.elements.email.value.trim(); if (!showErrors(rf, isEmail(email) ? {} : { email: t('err.email') })) return;
    try { await busy(rf.querySelector('button[type=submit]'), () => sendReset(email)); ok(t('reset.sent')); close(); } catch (x) { fail(x.message); }
  });
}
