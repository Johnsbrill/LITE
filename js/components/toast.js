import { t } from '../i18n/i18n.js';
export function toast(msg, type = 'info', ms = 4000) {
  const root = document.getElementById('toast-root'); if (!root) return;
  const el = document.createElement('div'); el.className = `toast ${type}`; el.textContent = msg; el.setAttribute('role', 'status');
  root.appendChild(el); setTimeout(() => el.remove(), ms);
}
export const ok = m => toast(m, 'success');
const friendly = m => (/insufficient permissions|permission-denied/i.test(String(m)) ? t('err.permission') : m);
export const fail = m => toast(friendly(m), 'error', 9000);
