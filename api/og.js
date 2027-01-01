import { projectId } from '../shared/project.mjs';
import { buildOg, langOf } from '../shared/og.mjs';

export default async function handler(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const q = new URL(req.url, `${proto}://${host}`).searchParams;
  const { html } = await buildOg({ kind: q.get('kind'), id: q.get('id'), gid: q.get('gid') || '', pkg: q.get('pkg'), origin: `${proto}://${host}`, href: `${proto}://${host}${req.url}`, lang: langOf(req.headers['accept-language']), projectId });
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.setHeader('cache-control', 'public, s-maxage=120, stale-while-revalidate=600');
  res.status(200).send(html);
}
