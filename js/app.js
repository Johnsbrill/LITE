import { store, setTheme, setLang, setPalette } from './store.js';
import { initAuth } from './services/auth.js';
import { initLayoutEvents } from './components/layouts.js';
import { startRouter } from './router.js';
import { copyText } from './components/ui.js';
import { icon } from './components/icons.js';
import { toast } from './components/toast.js';
import { t } from './i18n/i18n.js';
import { initResponsiveTables } from './utils/tables.js';

setTheme(store.theme); setLang(store.lang); setPalette(store.palette);
initLayoutEvents();
document.addEventListener('click', async e => {
  const c = e.target.closest('[data-copy]'); if (c) { await copyText(c.dataset.copy); toast(t('common.copied'), 'success'); return; }
  const pw = e.target.closest('[data-toggle-pw]');
  if (pw) { const input = document.getElementById(pw.dataset.togglePw); const show = input.type === 'password'; input.type = show ? 'text' : 'password'; pw.setAttribute('aria-label', t(show ? 'common.hidePassword' : 'common.showPassword')); pw.innerHTML = icon(show ? 'eyeoff' : 'eye'); }
});
try { await initAuth(); } catch (e) { console.error('Auth init failed', e); }
initResponsiveTables();
await startRouter();
window.__liteReady?.();
