import { appConfig } from '../firebase/init.js';
// Hash form works everywhere (Live Server, any host). Clean form is served by the Vercel (api/og.js) or Netlify function.
export function eventUrl(slug) {
  const { origin, pathname, hostname } = location;
  const local = ['localhost', '127.0.0.1'].includes(hostname) || origin.startsWith('file');
  if (appConfig.cleanShareUrls && !local) return `${origin}/e/${slug}`;
  return `${origin}${pathname}#/e/${slug}`;
}

export function cleanUrl(path) {
  const { origin, pathname, hostname } = location;
  const local = ['localhost', '127.0.0.1'].includes(hostname) || origin.startsWith('file');
  return appConfig.cleanShareUrls && !local ? `${origin}${path}` : `${origin}${pathname}#${path}`;
}
export const vendorUrl = id => cleanUrl(`/vendors/${id}`);
export const vendorPackageUrl = (id, i) => `${vendorUrl(id)}?pkg=${i}`;
