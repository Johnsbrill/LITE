import { projectId } from '../../shared/project.mjs';
import { buildOg, langOf } from '../../shared/og.mjs';

export default async (req) => {
  const u = new URL(req.url), [seg, id, gid] = u.pathname.split('/').filter(Boolean), kind = seg === 'vendors' ? 'v' : seg;
  const { html } = await buildOg({ kind, id, gid, pkg: u.searchParams.get('pkg'), origin: u.origin, href: u.href, lang: langOf(req.headers.get('accept-language')), projectId });
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=120' } });
};

export const config = { path: ['/i/*', '/c/*', '/e/*', '/vendors/*'] };
