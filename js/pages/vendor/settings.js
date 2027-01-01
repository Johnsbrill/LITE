import { html, mount, ico, esc, safeUrl, alertBox, badge, busy, copyLine } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getMyVendor, saveMyVendor, deleteMyVendor, getMyPayoutInfo, saveMyPayoutInfo } from '../../services/vendors.js';
import { mapBox } from '../../components/dash.js';
import { store } from '../../store.js';
import { VENDOR_CATEGORIES, PACKAGE_SYSTEMS, MAX_PACKAGES, MAX_PORTFOLIO } from '../../utils/vendors.js';
import { uploadImage } from '../../services/upload.js';
import { confirmDialog } from '../../components/modal.js';
import { fail, ok } from '../../components/toast.js';
import { waShare } from '../../utils/whatsapp.js';
import { vendorUrl } from '../../utils/share.js';

const bg = u => (safeUrl(u) ? `background-image:url('${esc(u)}')` : '');

export async function render({ outlet, navigate, rerender, query }) {
  const [cur, payout] = await Promise.all([getMyVendor(), getMyPayoutInfo()]);
  const S = { photoUrl: '', coverUrl: '', lat: null, lng: null, packages: [], portfolio: [], ...(cur || {}) };
  S.payMode = S.payMode || 'both';
  S.packages = (S.packages || []).map(p => ({ ...p })); S.portfolio = [...(S.portfolio || [])];
  const inp = (name, label, extra = '') => html`<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" value="${S[name] ?? ''}" ${extra}></div>`;
  const steps = html`<div class="vd-steps"><div class="card"><b>1. ${t('vc.step1')}</b><span class="small muted">${t('vc.step1d')}</span></div><div class="card"><b>2. ${t('vc.step2')}</b><span class="small muted">${t('vc.step2d')}</span></div><div class="card"><b>3. ${t('vc.step3')}</b><span class="small muted">${t('vc.step3d')}</span></div><div class="card"><b>4. ${t('vc.step4')}</b><span class="small muted">${t('vc.step4d')}</span></div></div>`;
  const statusBox = !cur ? '' : cur.status === 'VERIFIED' ? alertBox(t('vc.stVerified'), 'success') : cur.status === 'PENDING' ? alertBox(t('vc.stPending'), 'warning') : cur.status === 'REJECTED' ? alertBox(`${t('vc.stRejected')} ${cur.reviewNote || ''}`, 'danger') : alertBox(t('vc.stSuspended'), 'danger');
  const locked = cur?.status === 'SUSPENDED';
  mount(outlet, html`<div class="page-head"><div><h2>${cur ? t('vd.settings') : t('vc.becomeVendor')}</h2><p>${cur ? t('vd.settingsSub') : t('vc.profileSub')}</p></div>
      <div class="row">${cur ? badge(cur.status) : ''}${cur?.status === 'VERIFIED' ? html`<a class="btn secondary" href="#/vendors/${cur.id}">${ico('eye')} ${t('vc.viewPublic')}</a>` : ''}<a class="btn secondary" href="#/vendor/bookings">${ico('file')} ${t('vc.requests')}</a></div></div>
    ${cur ? statusBox : steps}
    ${cur?.status === 'VERIFIED' ? html`<div class="card stack"><h3>${t('vc.share')}</h3><p class="small muted">${t('vc.shareHelp')}</p>${copyLine(vendorUrl(cur.id))}<a class="btn secondary" target="_blank" rel="noopener" href="${waShare(t('vc.shareText', { name: cur.name, cat: t('vc.cat.' + cur.category), url: vendorUrl(cur.id) }))}">${ico('whatsapp')} ${t('vc.shareWa')}</a></div>` : ''}
    <form id="f" class="stack" novalidate><fieldset ${locked ? 'disabled' : ''} style="border:0;padding:0;margin:0" class="stack">
      <div class="card stack"><h3>${t('vc.secBasics')}</h3>
        <div class="grid g2">${inp('name', t('vc.name'), 'maxlength="60"')}<div class="field"><label for="category">${t('vc.category')}</label><select id="category" name="category"><option value="">—</option>${VENDOR_CATEGORIES.map(c => html`<option value="${c}" ${S.category === c ? 'selected' : ''}>${t('vc.cat.' + c)}</option>`)}</select></div></div>
        <div class="field"><label for="bio">${t('vc.bio')}</label><textarea id="bio" name="bio" maxlength="800" placeholder="${t('vc.bioPh')}">${S.bio || ''}</textarea></div>
        <div class="grid g2">${inp('city', t('vc.city'), 'maxlength="60"')}${inp('rateFrom', t('vc.rateFrom'), 'type="number" min="0" step="1000"')}</div>
        <div class="grid g2">${inp('phone', t('vc.phone'), 'type="tel"')}${inp('whatsapp', t('vc.whatsapp'), 'type="tel" placeholder="2557XXXXXXXX"')}</div></div>
      <div class="card stack"><h3>${t('vc.secLocation')}</h3><p class="small muted">${t('vc.locationHelp')}</p>
        <div class="row"><button type="button" class="btn secondary" id="gps">${ico('pin')} ${t('vc.captureGps')}</button><span id="gpsOut" class="small"></span></div><div id="mapSlot"></div></div>
      <div class="card stack"><h3>${t('vc.secBrand')}</h3>
        <div class="grid g2"><div class="field"><label>${t('vc.photo')}</label><div class="row"><span class="vd-thumb" id="phv" style="${bg(S.photoUrl)}"></span><input type="file" id="photo" accept="image/*"></div></div><div class="field"><label>${t('vc.cover')}</label><div class="row"><span class="vd-thumb" id="cov" style="${bg(S.coverUrl)}"></span><input type="file" id="cover" accept="image/*"></div></div></div>
        <div class="grid g2">${inp('instagram', 'Instagram', 'placeholder="@username" maxlength="80"')}${inp('tiktok', 'TikTok', 'placeholder="@username" maxlength="80"')}</div>${inp('website', t('vc.website'), 'type="url" placeholder="https://"')}</div>
      <div class="card stack" id="payCard"><h3>${t('vd.payFromClients')}</h3><p class="small muted">${t('vd.payFromClientsHelp')}</p>
        <div class="field"><label for="payMode">${t('vd.payMode')}</label><select id="payMode" name="payMode">${['cash', 'mobile', 'both'].map(m => html`<option value="${m}" ${S.payMode === m ? 'selected' : ''}>${t('vd.mode.' + m)}</option>`)}</select></div>
        ${inp('payNumber', t('vd.payNumber'), 'type="tel" placeholder="07XXXXXXXX"')}</div>
      <div class="card stack" id="pkgCard"><div class="row between"><h3 style="margin:0">${t('vc.packages')}</h3><button type="button" class="btn secondary sm" id="addPkg">${ico('plus')} ${t('vc.addPackage')}</button></div><p class="small muted">${t('vc.packagesHelp')}</p><div id="pkgs"></div></div>
      <div class="card stack"><div class="row between"><h3 style="margin:0">${t('vc.portfolio')}</h3><label class="btn secondary sm" for="pfUp">${ico('upload')} ${t('vc.addImages')}</label><input type="file" id="pfUp" accept="image/*" multiple hidden></div><p class="small muted">${t('vc.portfolioHelp', { n: MAX_PORTFOLIO })}</p><div class="vd-thumbs" id="pf"></div></div>
      <div class="row"><button class="btn lg" type="submit">${cur ? t('common.save') : t('vc.submitVerify')}</button>${cur ? html`<button class="btn danger" type="button" id="del">${ico('trash')} ${t('vc.delete')}</button>` : ''}</div>
    </fieldset></form>
    ${cur ? html`<form id="pout" class="card stack" style="margin-top:1rem" novalidate><h3>${t('vd.payoutCard')}</h3><p class="small muted">${t('vd.payoutCardHelp')}</p>
      <div class="grid g2"><div class="field"><label for="payoutNumber">${t('vd.payoutNumber')}</label><input id="payoutNumber" name="payoutNumber" type="tel" value="${payout?.payoutNumber || ''}" placeholder="07XXXXXXXX"></div>
      <div class="field"><label for="payoutNetwork">${t('vd.payoutNetwork')}</label><select id="payoutNetwork" name="payoutNetwork">${['M-Pesa', 'Tigo Pesa', 'Airtel Money', 'HaloPesa', 'T-Pesa'].map(n => html`<option ${payout?.payoutNetwork === n ? 'selected' : ''}>${n}</option>`)}</select></div></div>
      <div class="field"><label for="payoutName">${t('vd.payoutName')}</label><input id="payoutName" name="payoutName" value="${payout?.payoutName || ''}" maxlength="80"></div>
      <div><button class="btn" type="submit">${t('common.save')}</button></div></form>` : ''}`);
  const f = outlet.querySelector('#f'), q = s => outlet.querySelector(s);
  const gpsOut = () => { q('#gpsOut').textContent = Number.isFinite(S.lat) ? `${S.lat.toFixed(2)}, ${S.lng.toFixed(2)}` : t('vc.noLocation'); mount(q('#mapSlot'), html`${mapBox(S.lat, S.lng, store.lang)}`); };
  const drawPkgs = () => {
    mount(q('#pkgs'), html`${S.packages.map((p, i) => html`<div class="vd-edit-pkg" data-i="${i}"><div class="grid g2"><div class="field"><label>${t('vc.pkgName')}</label><input data-k="name" value="${p.name || ''}" maxlength="60"></div><div class="field"><label>${t('vc.pkgPrice')} (TZS)</label><input data-k="price" type="number" min="0" step="1000" value="${p.price ?? ''}"></div></div>
      <div class="grid g2"><div class="field"><label>${t('vc.pkgDuration')}</label><input data-k="duration" value="${p.duration || ''}" maxlength="40" placeholder="${t('vc.pkgDurationPh')}"></div><div class="field"><label>${t('vc.pkgSystem')}</label><select data-k="system">${PACKAGE_SYSTEMS.map(s => html`<option value="${s}" ${(p.system || 'none') === s ? 'selected' : ''}>${t('vc.sys.' + s)}</option>`)}</select></div></div>
      <div class="field"><label>${t('vc.pkgDesc')}</label><textarea data-k="description" maxlength="300">${p.description || ''}</textarea></div><button type="button" class="btn ghost sm" data-rm="${i}">${ico('trash')} ${t('vc.remove')}</button></div>`)}`);
  };
  const drawPf = () => mount(q('#pf'), html`${S.portfolio.map((u, i) => html`<span class="vd-thumb" style="${bg(u)}"><button type="button" data-rmpf="${i}" aria-label="${t('vc.remove')}">×</button></span>`)}`);
  const syncPkgs = () => { q('#pkgs').querySelectorAll('.vd-edit-pkg').forEach(box => { const p = S.packages[Number(box.dataset.i)]; box.querySelectorAll('[data-k]').forEach(el => { p[el.dataset.k] = el.value; }); }); };
  drawPkgs(); drawPf(); gpsOut();
  q('#addPkg').onclick = () => { syncPkgs(); if (S.packages.length >= MAX_PACKAGES) return fail(t('vc.maxPackages')); S.packages.push({ name: '', price: '', duration: '', system: 'none', description: '' }); drawPkgs(); };
  q('#pkgs').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; syncPkgs(); S.packages.splice(Number(b.dataset.rm), 1); drawPkgs(); });
  q('#pf').addEventListener('click', e => { const b = e.target.closest('[data-rmpf]'); if (!b) return; S.portfolio.splice(Number(b.dataset.rmpf), 1); drawPf(); });
  const locate = quiet => {
    if (!navigator.geolocation) return quiet || fail(t('vc.noGps'));
    navigator.geolocation.getCurrentPosition(p => { S.lat = Math.round(p.coords.latitude * 100) / 100; S.lng = Math.round(p.coords.longitude * 100) / 100; gpsOut(); if (!quiet) ok(t('vc.gpsOk')); }, () => quiet || fail(t('vc.gpsDenied')), { enableHighAccuracy: true, timeout: 12000 });
  };
  q('#gps').onclick = () => locate(false);
  if (!Number.isFinite(S.lat)) locate(true);
  if (query?.tab === 'packages') q('#pkgCard')?.scrollIntoView();
  const single = (sel, key, thumb) => q(sel).addEventListener('change', async e => { const file = e.target.files[0]; if (!file) return; try { S[key] = await uploadImage(file); q(thumb).style.cssText = bg(S[key]); } catch (x) { fail(x.message); } finally { e.target.value = ''; } });
  single('#photo', 'photoUrl', '#phv'); single('#cover', 'coverUrl', '#cov');
  q('#pfUp').addEventListener('change', async e => {
    const files = [...e.target.files].slice(0, Math.max(0, MAX_PORTFOLIO - S.portfolio.length)); e.target.value = '';
    for (const file of files) { try { S.portfolio.push(await uploadImage(file)); drawPf(); } catch (x) { fail(x.message); break; } }
  });
  f.addEventListener('submit', async e => {
    e.preventDefault(); syncPkgs();
    const g = n => f.elements[n]?.value ?? '';
    const input = { name: g('name'), category: g('category'), bio: g('bio'), city: g('city'), rateFrom: g('rateFrom'), phone: g('phone'), whatsapp: g('whatsapp'), payMode: g('payMode'), payNumber: g('payNumber'), available: S.available, instagram: g('instagram'), tiktok: g('tiktok'), website: g('website'), photoUrl: S.photoUrl, coverUrl: S.coverUrl, lat: S.lat, lng: S.lng, packages: S.packages, portfolio: S.portfolio };
    try { const r = await busy(f.querySelector('button[type=submit]'), () => saveMyVendor(input)); ok(r.created ? t('vc.registered') : t('common.saved')); if (r.created) navigate('/vendor'); else rerender(); } catch (x) { fail(x.message); }
  });
  q('#del')?.addEventListener('click', async () => { if (!await confirmDialog({ title: t('vc.delete'), message: t('vc.deleteConfirm') })) return; try { await deleteMyVendor(); ok(t('common.saved')); navigate('/organizer'); } catch (x) { fail(x.message); } });
  q('#pout')?.addEventListener('submit', async e => {
    e.preventDefault(); const g = n => e.target.elements[n].value;
    try { await busy(e.target.querySelector('[type=submit]'), () => saveMyPayoutInfo({ payoutNumber: g('payoutNumber'), payoutName: g('payoutName'), payoutNetwork: g('payoutNetwork') })); ok(t('common.saved')); } catch (x) { fail(x.message); }
  });
}
