import { html, mount, ico, busy, raw } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getContribution, saveContribution } from '../../services/contributions.js';
import { uploadImage } from '../../services/upload.js';
import { ctHeroHtml } from '../../components/contribHero.js';
import { CATEGORIES, PROVIDERS, ACCENTS, sanitizeContribution } from '../../utils/contrib.js';
import { showErrors } from '../../utils/validate.js';
import { store } from '../../store.js';
import { fail, ok } from '../../components/toast.js';

export async function render({ outlet, params, navigate }) {
  const editing = !!params.id; let c = null;
  if (editing) { c = await getContribution(params.id); if (!c || c.ownerId !== store.user.uid) return navigate('/organizer/contributions', { replace: true }); }
  const S = { title: '', description: '', category: 'group', goal: '', currency: 'TZS', deadline: '', coverUrl: '', accent: ACCENTS[0], payProvider: 'M-Pesa', payNumber: '', payName: store.user.profile?.fullName || '', payNote: '', showMembers: true, allowSelfJoin: false, msgSw: '', msgEn: '', ...(c || {}) };
  if (S.goal === 0) S.goal = '';
  const dk = 'lite.draft.con.' + (c?.id || 'new');
  if (sessionStorage.getItem('lite.keep')) { try { Object.assign(S, JSON.parse(sessionStorage.getItem(dk) || '{}')); } catch { /* ignore */ } }
  const fld = (name, label, attrs = '', hint = '') => html`<div class="field"><label for="c-${name}">${label}</label><input id="c-${name}" name="${name}" value="${S[name]}" ${raw(attrs)}>${hint ? html`<span class="hint">${hint}</span>` : ''}</div>`;
  mount(outlet, html`<a href="#/organizer/contributions" class="small">${ico('chevronL')} ${t('con.myTitle')}</a>
  <div class="page-head" style="margin-top:.5rem"><div><h2>${editing ? t('con.editTitle') : t('con.createTitle')}</h2><p>${t('con.createSub')}</p></div></div>
  <div class="inv-edit"><form id="f" class="stack" novalidate>
    <div class="card stack"><h3>${t('con.secDetails')}</h3>${fld('title', t('con.f.title'), 'maxlength="80"', t('con.f.titleHint'))}
      <div class="field"><label for="c-category">${t('con.f.category')}</label><select id="c-category" name="category">${CATEGORIES.map(k => html`<option value="${k}" ${k === S.category ? 'selected' : ''}>${t('con.cat.' + k)}</option>`)}</select></div>
      <div class="field"><label for="c-description">${t('con.f.description')}</label><textarea id="c-description" name="description" maxlength="600">${S.description}</textarea></div>
      <div class="grid g2">${fld('goal', t('con.f.goal'), 'inputmode="numeric"', t('con.f.goalHint'))}<div class="field"><label for="c-currency">${t('con.f.currency')}</label><select id="c-currency" name="currency">${['TZS', 'KES', 'UGX', 'USD'].map(k => html`<option ${k === S.currency ? 'selected' : ''}>${k}</option>`)}</select></div></div>
      ${fld('deadline', t('con.f.deadline'), 'type="date"')}</div>
    <div class="card stack"><h3>${t('con.secPay')}</h3><p class="muted small" style="margin:0">${t('con.payHelp')}</p>
      <div class="field"><label for="c-payProvider">${t('con.provider')}</label><select id="c-payProvider" name="payProvider">${PROVIDERS.map(k => html`<option ${k === S.payProvider ? 'selected' : ''}>${k}</option>`)}</select></div>
      <div class="grid g2">${fld('payNumber', t('con.payNumber'), 'maxlength="40"')}${fld('payName', t('con.accountName'), 'maxlength="80"')}</div>
      <div class="field"><label for="c-payNote">${t('con.f.payNote')}</label><textarea id="c-payNote" name="payNote" maxlength="400" placeholder="${t('con.f.payNotePh')}">${S.payNote}</textarea></div></div>
    <div class="card stack"><h3>${t('con.secLook')}</h3>
      <div class="field"><label>${t('inv.f.cover')}</label><div class="cover-drop"><div class="thumb" id="thumb" ${S.coverUrl ? html`style="background-image:url('${S.coverUrl}')"` : ''}></div><label class="btn secondary sm" for="cover" style="margin:0">${ico('upload')} ${t('inv.f.upload')}</label><input id="cover" type="file" accept="image/jpeg,image/png,image/webp" class="hidden"><button type="button" class="btn ghost sm ${S.coverUrl ? '' : 'hidden'}" id="rmcover">${t('common.remove')}</button></div></div>
      <div class="field"><label>${t('inv.f.colour')}</label><div class="swatches" id="sw">${ACCENTS.map(a => html`<button type="button" class="swatch ${a.toLowerCase() === String(S.accent).toLowerCase() ? 'on' : ''}" data-c="${a}" style="background:${a}" aria-label="${a}"></button>`)}</div></div>
      <label class="check"><input type="checkbox" id="c-showMembers" name="showMembers" ${S.showMembers ? 'checked' : ''}> <span>${t('con.f.showMembers')}<small class="muted"> — ${t('con.f.showMembersHint')}</small></span></label>
      <label class="check"><input type="checkbox" id="c-allowSelfJoin" name="allowSelfJoin" ${S.allowSelfJoin ? 'checked' : ''}> <span>${t('con.f.selfJoin')}<small class="muted"> — ${t('con.f.selfJoinHint')}</small></span></label></div>
    <div class="row"><button class="btn lg" type="submit">${ico('check')} ${editing ? t('common.save') : t('con.create')}</button><a class="btn secondary lg" href="#/organizer/contributions">${t('common.cancel')}</a></div>
  </form><div class="sticky"><p class="small muted center" style="margin-top:0">${t('inv.preview')}</p><div id="pv" class="ct-preview"></div></div></div>`);
  const f = outlet.querySelector('#f'), pv = outlet.querySelector('#pv');
  const read = () => { for (const k of ['title', 'description', 'category', 'goal', 'currency', 'deadline', 'payProvider', 'payNumber', 'payName', 'payNote']) S[k] = f.elements[k].value.trim(); S.showMembers = f.elements.showMembers.checked; S.allowSelfJoin = f.elements.allowSelfJoin.checked; };
  const draw = () => { try { sessionStorage.setItem(dk, JSON.stringify(S)); } catch { /* ignore */ } pv.innerHTML = ctHeroHtml({ ...S, ownerName: store.user.profile?.fullName || '' }).toString(); };
  f.addEventListener('input', () => { read(); draw(); }); f.addEventListener('change', () => { read(); draw(); }); draw();
  outlet.querySelector('#sw').addEventListener('click', e => { const b = e.target.closest('.swatch'); if (!b) return; S.accent = b.dataset.c; outlet.querySelectorAll('.swatch').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  const setCover = url => { S.coverUrl = url; outlet.querySelector('#thumb').style.backgroundImage = url ? `url('${url}')` : ''; outlet.querySelector('#rmcover').classList.toggle('hidden', !url); draw(); };
  outlet.querySelector('#rmcover').onclick = () => setCover('');
  outlet.querySelector('#cover').addEventListener('change', async e => { const file = e.target.files[0]; if (!file) return; try { setCover(await uploadImage(file)); ok(t('inv.coverOk')); } catch (x) { fail(x.message); } finally { e.target.value = ''; } });
  f.addEventListener('submit', async e => {
    e.preventDefault(); read();
    const { errors } = sanitizeContribution(S);
    if (!showErrors(f, Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, t('con.err.' + k + '.' + v) !== 'con.err.' + k + '.' + v ? t('con.err.' + k + '.' + v) : t('common.required')])))) return;
    try { const id = await busy(f.querySelector('button[type=submit]'), () => saveContribution(c?.id, S)); sessionStorage.removeItem(dk); ok(t('common.saved')); navigate('/organizer/contribution/' + id); } catch (x) { fail(x.message); }
  });
}
