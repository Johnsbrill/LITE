import { html, mount, busy, avatarHtml, ico, badge, alertBox } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { store, setTheme, setLang } from '../../store.js';
import { db } from '../../firebase/init.js';
import { doc, updateDoc, serverTimestamp } from '../../firebase/sdk.js';
import { uploadImage } from '../../services/upload.js';
import { refreshUser, sendReset } from '../../services/auth.js';
import { formData, showErrors, isPhone } from '../../utils/validate.js';
import { fail, ok } from '../../components/toast.js';

// Profile (name, phone, photo) + preferences (theme, language) + password reset, on one page.
export function render({ outlet, rerender }) {
  const p = store.user.profile || {};
  mount(outlet, html`<div class="page-head"><div><h2>${t('nav.organizer.account')}</h2><p>${t('acct.sub')}</p></div></div>
  <div class="grid g2" style="align-items:start">
    <form id="f" class="card" novalidate><h3>${t('acct.profile')}</h3>
      <div class="row" style="margin-bottom:1rem">${avatarHtml(p.fullName, p.photoUrl, 'xl')}<div><label class="btn secondary sm" for="photo">${ico('upload')} ${t('acct.changePhoto')}</label><input id="photo" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only"><div class="small muted" style="margin-top:.4rem">${t('acct.photoHint')}</div></div></div>
      <div class="field"><label for="fullName">${t('f.fullName')}</label><input id="fullName" name="fullName" value="${p.fullName || ''}" autocomplete="name"></div>
      <div class="field"><label>${t('f.email')}</label><input value="${store.user.email}" disabled></div>
      <div class="field"><label for="phone">${t('f.phone')}</label><input id="phone" name="phone" type="tel" value="${p.phone || ''}" autocomplete="tel"></div>
      <div class="row between"><span class="small muted">${t('f.status')}: ${badge(p.status || 'APPROVED')}</span><button class="btn" type="submit">${t('common.save')}</button></div></form>
    <div class="stack"><div class="card"><h3>${t('acct.prefs')}</h3>
      <div class="row between" style="margin-bottom:1rem"><span>${t('common.theme')}</span><div class="tabs" style="margin:0"><a href="#" data-th="light" class="${store.theme === 'light' ? 'active' : ''}">${t('set.lightName')}</a><a href="#" data-th="dark" class="${store.theme === 'dark' ? 'active' : ''}">${t('set.darkName')}</a></div></div>
      <div class="row between"><span>${t('common.language')}</span><div class="tabs" style="margin:0"><a href="#" data-l="en" class="${store.lang === 'en' ? 'active' : ''}">English</a><a href="#" data-l="sw" class="${store.lang === 'sw' ? 'active' : ''}">Kiswahili</a></div></div></div>
    <div class="card"><h3>${t('acct.security')}</h3><p class="small muted">${t('acct.resetText')}</p><button class="btn secondary" id="reset">${ico('key')} ${t('reset.send')}</button></div></div></div>`);
  const f = outlet.querySelector('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f); const err = {}; if (d.fullName.length < 2) err.fullName = t('err.required'); if (!isPhone(d.phone)) err.phone = t('err.phone'); if (!showErrors(f, err)) return;
    try { await busy(f.querySelector('button[type=submit]'), () => updateDoc(doc(db, 'users', store.user.uid), { fullName: d.fullName, phone: d.phone, updatedAt: serverTimestamp() })); await refreshUser(); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
  });
  outlet.querySelector('#photo').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return fail(t('acct.photoType')); if (file.size > 2 * 1024 * 1024) return fail(t('acct.photoSize'));
    try { const url = await uploadImage(file);
      await updateDoc(doc(db, 'users', store.user.uid), { photoUrl: url, updatedAt: serverTimestamp() }); await refreshUser(); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); }
  });
  outlet.querySelectorAll('[data-th]').forEach(a => a.onclick = e => { e.preventDefault(); setTheme(a.dataset.th); rerender(); });
  outlet.querySelectorAll('[data-l]').forEach(a => a.onclick = e => { e.preventDefault(); setLang(a.dataset.l); document.dispatchEvent(new Event('lite:rerender')); });
  outlet.querySelector('#reset').onclick = async e => { try { await busy(e.currentTarget, () => sendReset(store.user.email)); ok(t('reset.sent')); } catch (x) { fail(x.message); } };
}
