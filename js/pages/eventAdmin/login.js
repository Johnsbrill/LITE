import { html, mount, busy, ico, pwField } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { login, logout, registerEventAdmin, refreshUser } from '../../services/auth.js';
import { resetDialog } from '../login.js';
import { formData, showErrors, isEmail } from '../../utils/validate.js';
import { fail, ok } from '../../components/toast.js';
import { ensureEventAdminProfile } from '../../services/backend.js';
import { store } from '../../store.js';

export function render({ outlet, navigate, query }) {
  const q = (k) => (query && typeof query.get === 'function') ? query.get(k) : (query ? query[k] : null);
  const invite = String(q('invite') || '').trim();
  const invitedEmail = String(q('email') || '').trim();
  mount(outlet, html`<span class="badge info plain" style="margin-bottom:.8rem">${t('layout.eventAdmin')}</span><h1>${t('ea.loginTitle')}</h1><p class="muted" style="margin-bottom:1.5rem">${invite ? t('ea.loginSubInvite') || 'Sign in or create your event admin account using the invited email.' : t('ea.loginSub')}</p>
  ${invite ? html`<div class="card soft small" style="margin-bottom:1rem"><b>${t('adm.setupLink') || 'Invite setup'}</b><div class="muted" style="margin-top:.25rem">${t('ea.inviteHelp') || 'Use the invited email address. New event admins can create a password here.'}</div></div>` : ''}
  <form id="f" novalidate>
    ${invite ? html`<div class="field"><label for="fullName">${t('f.fullName')}</label><div class="input-wrap has-lead"><span class="lead">${ico('user')}</span><input id="fullName" name="fullName" autocomplete="name" placeholder="${t('f.fullName')}"></div><span class="hint">${t('ea.nameHint') || 'Needed only the first time you accept an invite.'}</span></div>` : ''}
    <div class="field"><label for="email">${t('f.email')}</label><div class="input-wrap has-lead"><span class="lead">${ico('mail')}</span><input id="email" name="email" type="email" autocomplete="email" inputmode="email" value="${invitedEmail}"></div></div>
    ${pwField({ id: 'password', name: 'password', label: t('f.password'), hint: invite ? (t('ea.passHint') || 'Use your existing password, or choose one to create your account.') : '' })}
  <div class="right" style="margin:-.4rem 0 1rem"><a href="#" id="forgot" class="small">${t('ea.firstTime')}</a></div>
  <div class="stack">
    <button class="btn block lg" type="submit" id="loginBtn">${t('nav.login')}</button>
    ${invite ? html`<button class="btn secondary block" type="button" id="createBtn">${t('ea.createAccount') || 'Create event admin account'}</button>` : ''}
  </div></form>
`);
  const f = outlet.querySelector('#f');
  const afterAuth = async () => {
    const u = store.user || await refreshUser();
    if (invite) {
      try { await ensureEventAdminProfile({ fullName: formData(f).fullName, inviteCode: invite }); await refreshUser(); } catch (e) {
        // if already an event admin for this event, ignore "invite not active" only when profile already ok
        const cur = store.user;
        if (!(cur?.role === 'eventAdmin' && cur?.eventId)) throw e;
      }
    }
    const finalUser = store.user || await refreshUser();
    if (finalUser?.role !== 'eventAdmin') { await logout(); throw new Error(t('ea.notAdmin')); }
    try { const { getEvent } = await import('../../services/data.js'); if (!(await getEvent(finalUser.eventId))) throw new Error(); } catch { await logout(); throw new Error(t('ea.siteGone')); }
    navigate('/event-admin');
  };
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f); const err = {}; if (!isEmail(d.email)) err.email = t('err.email'); if (!d.password) err.password = t('err.required'); if (!showErrors(f, err)) return;
    try { await busy(outlet.querySelector('#loginBtn'), async () => { await login(d.email, d.password, invite ? {} : { roles: ['eventAdmin'] }); await afterAuth(); }); } catch (x) { fail(x.message); }
  });
  outlet.querySelector('#createBtn')?.addEventListener('click', async () => {
    const d = formData(f); const err = {}; if (String(d.fullName||'').trim().length < 2) err.fullName = t('err.required'); if (!isEmail(d.email)) err.email = t('err.email'); if (String(d.password||'').length < 8) err.password = t('err.passwordShort') || 'Password must be at least 8 characters.'; if (!showErrors(f, err)) return;
    try { await busy(outlet.querySelector('#createBtn'), async () => { await registerEventAdmin({ fullName: d.fullName, email: d.email, password: d.password, inviteCode: invite }); await afterAuth(); }); ok(t('common.saved')); } catch (x) { fail(x.message); }
  });
  outlet.querySelector('#forgot').addEventListener('click', e => { e.preventDefault(); resetDialog(f.elements.email.value.trim()); });
}
