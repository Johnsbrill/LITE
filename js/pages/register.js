import { html, mount, busy, ico, pwField } from '../components/ui.js';
import { t } from '../i18n/i18n.js';
import { registerOrganizer } from '../services/auth.js';
import { formData, showErrors, isEmail, isPhone } from '../utils/validate.js';
import { fail } from '../components/toast.js';

export function render({ outlet, navigate }) {
  mount(outlet, html`<h1>${t('reg.title')}</h1><p class="muted" style="margin-bottom:1.5rem">${t('reg.sub')}</p>
  <form id="f" novalidate>
    <div class="field"><label for="fullName">${t('f.fullName')}</label><input id="fullName" name="fullName" autocomplete="name"></div>
    <div class="field"><label for="email">${t('f.email')}</label><input id="email" name="email" type="email" autocomplete="email" inputmode="email"></div>
    <div class="field"><label for="phone">${t('f.phone')}</label><input id="phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="07XX XXX XXX"></div>
    ${pwField({ id: 'password', name: 'password', label: t('f.password'), autocomplete: 'new-password', hint: t('f.passwordHint') })}
    ${pwField({ id: 'confirm', name: 'confirm', label: t('f.confirmPassword'), autocomplete: 'new-password' })}
    <button class="btn block lg" type="submit">${t('reg.submit')}</button></form>
  <p class="center small muted" style="margin-top:1.5rem">${t('reg.have')} <a href="#/login"><b>${t('nav.login')}</b></a></p>`);
  const f = outlet.querySelector('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f); const err = {};
    if (d.fullName.length < 2) err.fullName = t('err.required');
    if (!isEmail(d.email)) err.email = t('err.email');
    if (!isPhone(d.phone)) err.phone = t('err.phone');
    if (d.password.length < 8) err.password = t('f.passwordHint');
    if (d.confirm !== d.password) err.confirm = t('err.passwordMatch');
    if (!showErrors(f, err)) return;
    try { await busy(f.querySelector('button[type=submit]'), () => registerOrganizer(d)); navigate('/pending'); } catch (x) { fail(x.message); }
  });
}
