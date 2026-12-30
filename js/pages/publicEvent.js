import { html, mount, empty } from '../components/ui.js';
import { siteExpired } from '../utils/site.js';
import { t } from '../i18n/i18n.js';
import { getEventBySlug } from '../services/data.js';
import { eventSiteHtml, wireEventSite, wireSiteChrome } from '../components/eventSite.js';

export async function render({ outlet, params, query, cleanup, user, rerender }) {
  const data = await getEventBySlug(params.slug, { preview: query?.preview === '1' });
  if (!data) return mount(outlet, empty(t('event.notFound'), t('event.notFoundText')));
  if (data.unavailable) return mount(outlet, empty(t('event.unavailable'), t('event.unavailableText')));
  const { event: ev, categories: cats } = data;
  document.title = `${ev.name} — LITE`;
  mount(outlet, eventSiteHtml(ev, cats, { preview: ev.status !== 'ACTIVE' || siteExpired(ev), user }));
  wireEventSite(outlet.querySelector('.es'), ev, cleanup); wireSiteChrome(outlet.querySelector('.es'), rerender);
}
