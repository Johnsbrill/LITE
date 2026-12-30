// Tiny global state: current user, language, theme.
export const store = {
  user: null,          // { uid, email, role, eventId, profile } or null
  lang: localStorage.getItem('lite.lang') || 'en',
  palette: localStorage.getItem('lite.palette') || 'blue',
  theme: localStorage.getItem('lite.theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
};
export function setTheme(t) { store.theme = t; localStorage.setItem('lite.theme', t); document.documentElement.dataset.theme = t; }
export function setLang(l) { store.lang = l; localStorage.setItem('lite.lang', l); document.documentElement.lang = l; }

export const PALETTES = [['blue', '#2563EB'], ['emerald', '#10B981'], ['violet', '#8B5CF6'], ['rose', '#F43F5E'], ['amber', '#D97706'], ['teal', '#14B8A6'], ['slate', '#475569']];
export function setPalette(p) { store.palette = p; localStorage.setItem('lite.palette', p); document.documentElement.dataset.palette = p; const m = document.querySelector('meta[name=theme-color]'); }
