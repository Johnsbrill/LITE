export function toast(msg, type = 'info', ms = 4000) {
  const root = document.getElementById('toast-root'); if (!root) return;
  const el = document.createElement('div'); el.className = `toast ${type}`; el.textContent = msg; el.setAttribute('role', 'status');
  root.appendChild(el); setTimeout(() => el.remove(), ms);
}
export const ok = m => toast(m, 'success');
export const fail = m => toast(m, 'error', 6000);
