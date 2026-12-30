import { cpSync, rmSync, mkdirSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const p of ['index.html', 'assets', 'css', 'js', 'config']) cpSync(p, `dist/${p}`, { recursive: true });
console.log('Built dist/ (static site). Link previews are served by api/og.js (Vercel) or netlify/functions/invite.mjs (Netlify).');
