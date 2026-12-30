import { html, mount, empty, busy } from '../components/ui.js';
import { t } from '../i18n/i18n.js';
import { getEventBySlug } from '../services/data.js';
import { call } from '../services/api.js';
import { money, available } from '../utils/format.js';
import { formData, showErrors, isPhone } from '../utils/validate.js';
import { fail } from '../components/toast.js';
import { siteFrame, wireSiteChrome, saleState } from '../components/eventSite.js';

export async function render({ outlet, params, query, navigate, user, rerender }) {
  const data = await getEventBySlug(params.slug);
  if (!data || data.unavailable) return mount(outlet, empty(t('event.unavailable'), t('event.unavailableText')));
  const { event: ev, categories } = data, slug = ev.slug;
  if (user?.role !== 'customer') return navigate(`/e/${slug}/register?next=${encodeURIComponent(`/e/${slug}/book${query.cat ? `?cat=${query.cat}` : ''}`)}`, { replace: true });
  const cats = categories.filter(c => saleState(ev, c) === 'open');
  if (!cats.length) return mount(outlet, siteFrame(ev, html`<div class="es-card center"><h2>${t('event.soldOut')}</h2><a class="es-btn" href="#/e/${slug}">‹ ${ev.name}</a></div>`, { user }));
  const sel = cats.find(c => c.id === query.cat) || cats[0], p = user.profile || {};
  mount(outlet, siteFrame(ev, html`<div class="es-card"><a href="#/e/${slug}" class="small">‹ ${ev.name}</a><h2>${t('book.title')}</h2>
  <form id="f" novalidate>
    <div class="field"><label for="categoryId">${t('book.category')}</label><select id="categoryId" name="categoryId">${cats.map(c => html`<option value="${c.id}" ${c.id === sel.id ? 'selected' : ''}>${c.name} — ${money(c.price, ev.currency)} (${available(c)} ${t('event.available').toLowerCase()})</option>`)}</select></div>
    <div class="field"><label for="quantity">${t('book.quantity')}</label><input id="quantity" name="quantity" type="number" min="1" value="1" inputmode="numeric"><span class="hint" id="qhint"></span></div>
    <div class="field"><label for="customerName">${t('f.fullName')}</label><input id="customerName" name="customerName" autocomplete="name" value="${p.fullName || ''}"></div>
    <div class="field"><label for="phone">${t('f.phone')}</label><input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="07XX XXX XXX" value="${p.phone || ''}"></div>
    <div class="row between es-total"><span>${t('book.total')}</span><b id="total" style="font-size:1.4rem;font-weight:700"></b></div>
    <button class="es-btn block" style="margin-top:1rem" type="submit">${t('book.continue')}</button></form></div>`, { user }));
  wireSiteChrome(outlet, rerender);
  const f = outlet.querySelector('#f'); const cur = () => cats.find(c => c.id === f.elements.categoryId.value);
  const update = () => { const c = cur(), max = Math.min(c.maxPerCustomer, available(c)); f.elements.quantity.max = max; outlet.querySelector('#qhint').textContent = t('book.max', { n: max }); outlet.querySelector('#total').textContent = money(c.price * (parseInt(f.elements.quantity.value, 10) || 0), ev.currency); };
  f.elements.categoryId.addEventListener('change', update); f.elements.quantity.addEventListener('input', update); update();
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = formData(f); const c = cur(); const q = parseInt(d.quantity, 10); const err = {};
    if (!Number.isInteger(q) || q < 1 || q > Math.min(c.maxPerCustomer, available(c))) err.quantity = t('book.max', { n: Math.min(c.maxPerCustomer, available(c)) });
    if (d.customerName.length < 2) err.customerName = t('err.required'); if (!isPhone(d.phone)) err.phone = t('err.phone');
    if (!showErrors(f, err)) return;
    try {
      const r = await busy(f.querySelector('button'), () => call('createBooking', { slug, categoryId: d.categoryId, quantity: q, customerName: d.customerName, phone: d.phone, email: user.email }));
      navigate(`/e/${slug}/pay/${r.reference}`);
    } catch (x) { fail(x.message); }
  });
}
