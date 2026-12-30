import { html, mount } from '../components/ui.js';
import { t } from '../i18n/i18n.js';
export function render({ outlet }) { mount(outlet, html`<div class="empty"><h2>${t('notfound.title')}</h2><p>${t('notfound.text')}</p><a class="btn" href="#/">${t('nav.home')}</a></div>`); }
