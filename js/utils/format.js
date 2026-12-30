import { store } from '../store.js';
import { t } from '../i18n/i18n.js';
const TZ = 'Africa/Dar_es_Salaam';
const loc = () => (store.lang === 'sw' ? 'sw-TZ' : 'en-GB');
export const money = (n, currency = 'TZS') => { const code = /^[A-Z]{3}$/.test(String(currency || '')) ? currency : 'TZS'; return `${code} ${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`; };
export function toDate(v) { if (!v) return null; if (v instanceof Date) return v; if (typeof v.toDate === 'function') return v.toDate(); if (typeof v === 'object' && v.seconds != null) return new Date(v.seconds * 1000); if (typeof v === 'object' && v._seconds != null) return new Date(v._seconds * 1000); const d = new Date(v); return isNaN(d) ? null : d; }
export const fmtDate = v => { const d = toDate(v); return d ? new Intl.DateTimeFormat(loc(), { dateStyle: 'medium', timeZone: TZ }).format(d) : '—'; };
export const fmtDateTime = v => { const d = toDate(v); return d ? new Intl.DateTimeFormat(loc(), { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }).format(d) : '—'; };
export const fmtLongDate = v => { const d = toDate(v); return d ? new Intl.DateTimeFormat(loc(), { dateStyle: 'full', timeZone: TZ }).format(d) : '—'; };
export function countdownParts(target, now = Date.now()) { const ms = Math.max(0, toDate(target).getTime() - now); const s = Math.floor(ms / 1000); return { done: ms === 0, days: Math.floor(s / 86400), hours: Math.floor(s % 86400 / 3600), mins: Math.floor(s % 3600 / 60), secs: s % 60 }; }
export const available = c => Math.max(0, (c.quantity || 0) - (c.sold || 0) - (c.reserved || 0));
export const pad2 = n => String(n).padStart(2, '0');
export function toCsv(rows) { return rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'); }
export function downloadText(name, text, type = 'text/csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
export const toLocalInput = v => { const d = toDate(v); if (!d) return ''; const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 16); };
export const logLabel = a => { const k = 'log.a.' + a; const v = t(k); return v === k ? a : v; };
