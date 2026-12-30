import { appConfig } from '../firebase/init.js';
// Hash form works everywhere (Live Server, any host). Clean form needs the /e/* rewrite (included for Netlify).
export function eventUrl(slug) {
  const { origin, pathname, hostname } = location;
  const local = ['localhost', '127.0.0.1'].includes(hostname) || origin.startsWith('file');
  if (appConfig.cleanShareUrls && !local) return `${origin}/e/${slug}`;
  return `${origin}${pathname}#/e/${slug}`;
}
