import { html, mount, busy, pwField, empty } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getEventBySlug } from '../../services/data.js';
import { login, registerCustomer } from '../../services/auth.js';
import { siteFrame, wireSiteChrome } from '../../components/eventSite.js';
import { resetDialog } from '../login.js';
import { formData, showErrors, isEmail, isPhone } from '../../utils/validate.js';
import { fail } from '../../components/toast.js';

export async function render({ outlet, params, query, props, navigate, user, rerender }) {
  const data = await getEventBySlug(params.slug);
  if (!data || data.unavailable) return mount(outlet, empty(t('event.unavailable'), t('event.unavailableText')));
  const ev = data.event, slug = ev.slug, reg = props.mode === 'register';
  const next = String(query?.next || '').startsWith(`/e/${slug}`) ? query.next : `/e/${slug}/account`;
  if (user?.role === 'customer') return navigate(next, { replace: true });
  const other = `#/e/${slug}/${reg ? 'login' : 'register'}${query?.next ? `?next=${encodeURIComponent(query.next)}` : ''}`;
  mount(outlet, siteFrame(ev, html`<div class="es-card"><h2>${reg ? t('site.regTitle') : t('site.loginTitle')}</h2><p class="muted" style="margin:0">${reg ? t('site.regText') : t('site.loginText')}</p>
    <form id="f" novalidate>${reg ? html`<div class="field"><label for="fullName">${t('f.fullName')}</label><input id="fullName" name="fullName" autocomplete="name"></div><div class="field"><label for="phone">${t('f.phone')}</label><input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="07XX XXX XXX"></div>` : ''}
      <div class="field"><label for="email">${t('f.email')}</label><input id="email" name="email" type="email" autocomplete="email" inputmode="email"></div>
      ${pwField({ id: 'password', name: 'password', label: t('f.password'), autocomplete: reg ? 'new-password' : 'current-password', hint: reg ? t('ce.adminPwHint') : '' })}
      ${reg ? '' : html`<div class="right" style="margin:-.4rem 0 1rem"><a href="#" id="forgot" class="small">${t('login.forgot')}</a></div>`}
      <button class="es-btn block" type="submit">${reg ? t('site.regBtn') : t('nav.login')}</button></form>
    <p class="small muted center" style="margin:0">${reg ? t('site.haveAcc') : t('site.noAcc')} <a href="${other}"><b>${reg ? t('nav.login') : t('es.register')}</b></a></p></div>`, { user }));
  wireSiteChrome(outlet, rerender);
  const f = outlet.querySelector('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f), err = {};
    if (reg && String(d.fullName || '').trim().length < 2) err.fullName = t('err.required');
    if (reg && !isPhone(d.phone)) err.phone = t('err.phone');
    if (!isEmail(d.email)) err.email = t('err.email');
    if (!d.password || (reg && d.password.length < 8)) err.password = reg ? t('ce.pwShort') : t('err.required');
    if (!showErrors(f, err)) return;
    try {
      await busy(f.querySelector('button[type=submit]'), () => reg ? registerCustomer(d) : login(d.email, d.password, { roles: ['customer'] }));
      navigate(next);
    } catch (x) { fail(x.message); }
  });
  outlet.querySelector('#forgot')?.addEventListener('click', e => { e.preventDefault(); resetDialog(f.elements.email.value.trim()); });
}
