import { store } from '../store.js';
import en from './en.js';
import sw from './sw.js';
// Usage: t(KEY, {name: 'x'}) returns the translated string. Falls back to English, then to the key itself.
export function t(key, vars) {
  const dict = store.lang === 'sw' ? sw : en;
  let s = dict[key] ?? en[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return s;
}
