import { vendorRef } from '../../utils/vendorRef.js';
import { linkBookingToLite } from '../../services/vendors.js';
import { html, mount, busy, ico, empty, raw } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { inviteHeroHtml, DESIGN_NAMES } from '../../components/inviteHero.js';
import { getInvitation, createInvitation, updateInvitation, getInvitationSettings, totalPrice } from '../../services/invitations.js';
import { uploadImage } from '../../services/upload.js';
import { DEFAULT_TYPES } from '../../utils/types.js';
import { TEMPLATES, ACCENTS, DESIGN_ACCENT, sanitizeInvitation, mapEmbedUrl } from '../../utils/invite.js';
import { showErrors } from '../../utils/validate.js';
import { store } from '../../store.js';
import { money } from '../../utils/format.js';
import { fail, ok } from '../../components/toast.js';
import { typeLabel } from '../../utils/types.js';

export async function render({ outlet, params, query, navigate }) {
  const editing = !!params.id;
  let inv = null;
  if (editing) {
    inv = await getInvitation(params.id);
    if (!inv || inv.ownerId !== store.user.uid) return mount(outlet, empty(t('inv.notFound'), '', 'search'));
    if (!['DRAFT', 'PAYMENT_REJECTED'].includes(inv.status)) return navigate('/organizer/invitation/' + inv.id, { replace: true });
  }
  const cfg = await getInvitationSettings();
  const vref = editing ? {} : await vendorRef(query);
  const vb = vref.booking;
  delete vref.booking;
  const typeNames = DEFAULT_TYPES.map(x => x[1]);
  const S = { eventType: query.type || 'Wedding', title: '', hosts: '', message: '', date: '', time: '', venueName: '', location: '', mapsUrl: '', dressCode: '', contactPhone: store.user.profile?.phone || '', template: 'royal', accent: DESIGN_ACCENT.royal, cards: Math.max(cfg.minCards, Math.min(100, cfg.maxCards)), coverUrl: '', msgTemplateSw: '', msgTemplateEn: '', ...(inv || {}), mapsUrl: '' };
  if (vb) { S.date = S.date || vb.date || ''; S.time = S.time || vb.time || ''; S.location = S.location || vb.location || ''; }
  const dk = 'lite.draft.inv.' + (inv?.id || 'new');
  if (sessionStorage.getItem('lite.keep')) { try { Object.assign(S, JSON.parse(sessionStorage.getItem(dk) || '{}')); } catch { /* ignore */ } }
  const read = f => { const fd = new FormData(f); S.cards = Number(f.querySelector('#f-cards').value) || 0; for (const k of ['eventType', 'title', 'hosts', 'message', 'date', 'time', 'venueName', 'location', 'dressCode', 'contactPhone']) S[k] = String(fd.get(k) ?? '').trim(); };
  const field = (name, label, attrs = '', hint = '') => html`<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" value="${S[name]}" ${raw(attrs)}>${hint ? html`<span class="hint">${hint}</span>` : ''}</div>`;

  const galleryHtml = () => TEMPLATES.map(k => html`<button type="button" class="dz-card ${k === S.template ? 'on' : ''}" data-tpl="${k}"><div class="dz-thumb">${inviteHeroHtml({ ...S, template: k, accent: DESIGN_ACCENT[k] }, { compact: true, thumb: true })}</div><span>${DESIGN_NAMES[k]}</span></button>`);
  mount(outlet, html`<a href="#/organizer/invitations" class="small">${ico('chevronL')} ${t('inv.myTitle')}</a>
  <div class="page-head" style="margin-top:.5rem"><div><h2>${editing ? t('inv.editTitle') : t('inv.createTitle')}</h2><p>${t('inv.createSub')}</p></div></div>
  ${inv?.status === 'PAYMENT_REJECTED' ? html`<div class="alert danger" role="alert">${ico('alert')}<div>${t('inv.rejectedNote')} ${inv.rejectNote || ''}</div></div>` : ''}
  <div class="inv-edit"><form id="f" class="stack" novalidate>
    <div class="card stack"><h3>${t('inv.secDetails')}</h3>
      <div class="field"><label for="f-eventType">${t('inv.f.type')}</label><select id="f-eventType" name="eventType">${[...new Set([...typeNames, S.eventType])].map(n => html`<option value="${n}" ${n === S.eventType ? 'selected' : ''}>${typeLabel(n)}</option>`)}</select></div>
      ${field('title', t('inv.f.title'), 'maxlength="80"', t('inv.f.titleHint'))}${field('hosts', t('inv.f.hosts'), 'maxlength="80"')}
      <div class="field"><label for="f-message">${t('inv.f.message')}</label><textarea id="f-message" name="message" maxlength="600">${S.message}</textarea></div>
      <div class="grid g2">${field('date', t('f.date'), 'type="date"')}${field('time', t('f.time'), 'type="time"')}</div>
      <div class="grid g2">${field('venueName', t('inv.f.venue'), 'maxlength="80"')}${field('location', t('inv.f.location'), 'maxlength="120"', t('inv.f.locationHint'))}</div>
      <div class="grid g2">${field('dressCode', t('inv.dressCode'), 'maxlength="60"')}${field('contactPhone', t('inv.f.contact'), 'type="tel" maxlength="20"')}</div></div>
    <div class="card stack"><h3>${t('inv.secDesign')}</h3>
      <div class="field"><label>${t('inv.f.template')}</label><div class="dz-gallery" id="tpls">${galleryHtml()}</div></div>
      <div class="field"><label>${t('inv.f.colour')}</label><div class="swatches" id="sw">${ACCENTS.map(c => html`<button type="button" class="swatch ${c.toLowerCase() === S.accent.toLowerCase() ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`)}<input type="color" id="cc" value="${S.accent}" aria-label="${t('inv.f.custom')}" style="width:40px;height:34px;padding:0;border:0;background:none"></div></div>
      <div class="field"><label>${t('inv.f.cover')}</label><div class="cover-drop"><div class="thumb" id="thumb" ${S.coverUrl ? html`style="background-image:url('${S.coverUrl}')"` : ''}></div><label class="btn secondary sm" for="cover" style="margin:0">${ico('upload')} ${t('inv.f.upload')}</label><input id="cover" type="file" accept="image/jpeg,image/png,image/webp" class="hidden"><button type="button" class="btn ghost sm ${S.coverUrl ? '' : 'hidden'}" id="rmcover">${t('common.remove')}</button></div><span class="hint">${t('inv.f.coverHint')}</span></div></div>
    <div class="card stack"><h3>${t('inv.secCards')}</h3><p class="muted small" style="margin:0">${t('inv.cardsHelp', { min: cfg.minCards, max: cfg.maxCards })}</p>
      <div class="field"><label for="f-cards">${t('inv.f.cards')}</label><div class="row" style="flex-wrap:nowrap"><button type="button" class="btn secondary" data-cs="-10">−10</button><input id="f-cards" name="cards" type="number" min="${cfg.minCards}" max="${cfg.maxCards}" value="${S.cards}" style="text-align:center"><button type="button" class="btn secondary" data-cs="10">+10</button></div><div class="row" style="margin-top:.4rem">${[50, 100, 200, 300, 500].filter(n => n >= cfg.minCards && n <= cfg.maxCards).map(n => html`<button type="button" class="btn ghost sm" data-cp="${n}">${n}</button>`)}</div></div>
      <div class="price-box"><div><span class="muted small">${t('inv.pricePerCard')}</span><b>${cfg.unitPrice > 0 ? money(cfg.unitPrice, cfg.currency) : '—'}</b></div><div><span class="muted small">${t('inv.totalPrice')}</span><b id="tot" class="big"></b></div></div></div>
    <div class="row"><button class="btn secondary" type="button" id="save">${t('inv.saveDraft')}</button><button class="btn lg" type="submit">${t('inv.getLink')} ${ico('arrowR')}</button></div>
  </form><div class="sticky"><p class="small muted center" style="margin-top:0">${t('inv.preview')}</p><div id="pv"></div><div class="inv-map" id="mapbox" style="max-width:440px;margin:1rem auto 0"><iframe title="map" loading="lazy"></iframe></div></div></div>`);

  const f = outlet.querySelector('#f'), pv = outlet.querySelector('#pv');
  const frame = outlet.querySelector('#mapbox iframe'), box = outlet.querySelector('#mapbox'); let mapTimer = 0, lastQ = '';
  const syncMap = () => {
    clearTimeout(mapTimer);
    mapTimer = setTimeout(() => { const q = [S.venueName, S.location].filter(Boolean).join(', '); box.classList.toggle('hidden', !q); if (q && q !== lastQ) { lastQ = q; frame.src = mapEmbedUrl(S, store.lang); } }, 700);
  };
  const tot = outlet.querySelector('#tot');
  const total = () => { tot.textContent = cfg.unitPrice > 0 ? money(totalPrice(cfg.unitPrice, S.cards || 0), cfg.currency) : '—'; };
  const draw = () => { try { sessionStorage.setItem(dk, JSON.stringify(S)); } catch { /* ignore */ } pv.innerHTML = inviteHeroHtml(S, { compact: true }).toString(); total(); syncMap(); };
  const fit = () => outlet.querySelectorAll('.dz-thumb').forEach(el => { const i = el.firstElementChild; if (i) i.style.transform = `scale(${el.clientWidth / 760})`; });
  fit(); addEventListener('resize', fit);
  const regal = () => {
    const host = outlet.querySelector('#tpls');
    if (host.children.length !== TEMPLATES.length) { host.innerHTML = galleryHtml().map(String).join(''); return fit(); }
    TEMPLATES.forEach((k, i) => { host.children[i].querySelector('.dz-thumb').innerHTML = inviteHeroHtml({ ...S, template: k, accent: DESIGN_ACCENT[k] }, { compact: true, thumb: true }).toString(); });
    fit();
  };
  draw();
  f.addEventListener('input', () => { read(f); draw(); });
  f.addEventListener('change', () => { read(f); draw(); regal(); });
  outlet.querySelector('#tpls').addEventListener('click', e => { const b = e.target.closest('[data-tpl]'); if (!b) return; S.template = b.dataset.tpl; S.accent = DESIGN_ACCENT[S.template]; outlet.querySelectorAll('[data-tpl]').forEach(x => x.classList.toggle('on', x === b)); outlet.querySelector('#cc').value = S.accent; outlet.querySelectorAll('.swatch').forEach(x => x.classList.toggle('on', x.dataset.c.toLowerCase() === S.accent.toLowerCase())); draw(); });
  f.addEventListener('click', e => { const b = e.target.closest('[data-cs],[data-cp]'); if (!b) return; const inp = f.querySelector('#f-cards'); inp.value = b.dataset.cp ? b.dataset.cp : Math.min(cfg.maxCards, Math.max(cfg.minCards, (Number(inp.value) || 0) + Number(b.dataset.cs))); read(f); draw(); });
  const setColour = c => { S.accent = c; outlet.querySelectorAll('.swatch').forEach(x => x.classList.toggle('on', x.dataset.c.toLowerCase() === c.toLowerCase())); outlet.querySelector('#cc').value = c; draw(); };
  outlet.querySelector('#sw').addEventListener('click', e => { const b = e.target.closest('.swatch'); if (b) setColour(b.dataset.c); });
  outlet.querySelector('#cc').addEventListener('input', e => setColour(e.target.value));
  const setCover = url => { S.coverUrl = url; outlet.querySelector('#thumb').style.backgroundImage = url ? `url('${url}')` : ''; outlet.querySelector('#rmcover').classList.toggle('hidden', !url); draw(); regal(); };
  outlet.querySelector('#rmcover').onclick = () => setCover('');
  outlet.querySelector('#cover').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    try { setCover(await uploadImage(file)); ok(t('inv.coverOk')); } catch (x) { fail(x.message); } finally { e.target.value = ''; }
  });

  const persist = async btn => {
    read(f);
    const { errors } = sanitizeInvitation(S, { creating: !editing });
    if (S.cards < cfg.minCards || S.cards > cfg.maxCards) errors.cards = 'cards';
    const msgs = Object.fromEntries(Object.entries(errors).map(([k, c]) => [k, t('inv.err.' + c, { min: cfg.minCards, max: cfg.maxCards })]));
    if (!showErrors(f, msgs)) return null;
    const body = { ...S };
    return busy(btn, async () => { if (editing) { await updateInvitation(inv.id, body); return inv.id; } const id = await createInvitation({ ...body, ...vref }); if (vref.vendorBookingId) { try { await linkBookingToLite(vref.vendorBookingId, id); } catch { /* optional link */ } } return id; });
  };
  outlet.querySelector('#save').onclick = async e => {
    try { const id = await persist(e.currentTarget); if (id) { sessionStorage.removeItem(dk); ok(t('common.saved')); navigate('/organizer/invitation/' + id); } } catch (x) { fail(x.message); }
  };
  f.addEventListener('submit', async e => {
    e.preventDefault();
    try { const id = await persist(f.querySelector('button[type=submit]')); if (id) { sessionStorage.removeItem(dk); navigate(`/organizer/invitation/${id}/pay`); }} catch (x) { fail(x.message); }
  });
}
