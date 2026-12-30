import { t } from '../i18n/i18n.js';
import en from '../i18n/en.js';
import sw from '../i18n/sw.js';
// Built-in event types: [i18n key, canonical English name stored on events, icon]. Custom types are stored in Firestore (eventTypes).
export const DEFAULT_TYPES = [['wedding', 'Wedding', 'heart'], ['sendoff', 'Send-off', 'gift'], ['kipaimara', 'Kipaimara', 'church'], ['birthday', 'Birthday', 'cake'], ['graduation', 'Graduation', 'cap'], ['conference', 'Conference', 'present'], ['festival', 'Festival', 'party']];
const LEGACY = { 'Corporate Event': 'corporate', Concert: 'concert', 'Religious Event': 'religious', 'Other Events': 'other' };
export const typeKey = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
// Display label for a stored type name: translated for built-in types, as typed for custom ones.
export function typeLabel(name) {
  const d = DEFAULT_TYPES.find(x => x[1] === name); if (d) return t('type.' + d[0]);
  return LEGACY[name] ? t('type.' + LEGACY[name]) : name;
}
// Client-side check for a new custom type; returns an i18n key for the error or '' when fine.
export function checkNewType(raw, customNames = []) {
  const name = String(raw || '').replace(/\s+/g, ' ').trim();
  if (name.length < 2) return 'err.typeShort'; if (name.length > 40) return 'err.typeLong';
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '&.\-]*$/u.test(name)) return 'err.typeChars';
  const k = typeKey(name); if (k.length < 2) return 'err.typeChars';
  if (['other', 'others', 'other-events', 'other-event'].includes(k)) return 'err.typeOther';
  const translated = [en, sw].flatMap(d => Object.entries(d).filter(([key]) => key.startsWith('type.') && key !== 'type.other').map(([, v]) => v)); // names in both languages
  if ([...DEFAULT_TYPES.map(x => x[1]), ...Object.keys(LEGACY), ...translated, ...customNames].some(n => typeKey(n) === k)) return 'err.typeExists';
  return '';
}
