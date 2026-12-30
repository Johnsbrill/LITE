export const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());
export const phoneDigits = p => String(p || '').replace(/\D/g, '');
export const isPhone = p => { const d = phoneDigits(p); return d.length >= 9 && d.length <= 15; };
export const isHttps = u => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
export function formData(form) { const o = {}; new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; }); return o; }
// errors = { fieldName: 'message' }; returns true when there are no errors.
export function showErrors(form, errors) {
  form.querySelectorAll('.field').forEach(f => { f.classList.remove('invalid'); f.querySelector('.err')?.remove(); });
  let first = null;
  for (const [name, msg] of Object.entries(errors)) {
    const input = form.querySelector(`[name="${name}"]`); const field = input?.closest('.field'); if (!field) continue;
    field.classList.add('invalid'); const s = document.createElement('span'); s.className = 'err'; s.textContent = msg; field.appendChild(s); first ||= input;
  }
  first?.focus(); return Object.keys(errors).length === 0;
}
