// Copies only the static website files into dist/ for Netlify (keeps functions/, scripts/ and tests/ out of the public site).
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
for (const p of ['index.html', 'assets', 'css', 'js', 'config']) cpSync(p, `dist/${p}`, { recursive: true });
if (existsSync('config/firebase-config.js')) {
  const m = readFileSync('config/firebase-config.js', 'utf8').match(/projectId\s*:\s*['"]([^'"]+)['"]/);
  if (m && !/YOUR_/.test(m[1])) writeFileSync('netlify/functions/project.json', JSON.stringify({ projectId: m[1] }) + '\n');
}
console.log('Built dist/ for Netlify');
