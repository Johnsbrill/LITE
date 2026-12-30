import { existsSync, mkdirSync, mkdtempSync, readdirSync, statSync, copyFileSync, readFileSync, rmSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const KEEP = new Set(['config/firebase-config.js', '.git', 'node_modules', 'dist', '.vercel', '.env', 'package-lock.json', 'updates']);
const root = process.cwd();
const dry = process.argv.includes('--dry');
const arg = process.argv.slice(2).find(a => !a.startsWith('--'));

function newestZip() {
  const dirs = [join(root, 'updates'), root];
  const zips = dirs.filter(existsSync).flatMap(d => readdirSync(d).filter(f => f.toLowerCase().endsWith('.zip')).map(f => join(d, f)));
  return zips.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

function extract(zip, to) {
  const attempts = process.platform === 'win32'
    ? [['powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${to}' -Force`]], ['tar', ['-xf', zip, '-C', to]]]
    : [['unzip', ['-q', '-o', zip, '-d', to]], ['tar', ['-xf', zip, '-C', to]]];
  for (const [cmd, args] of attempts) { const r = spawnSync(cmd, args, { stdio: 'ignore' }); if (r.status === 0) return; }
  throw new Error('Could not unzip. Install "unzip" (Linux/macOS) or use Windows 10+.');
}

function files(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name);
    return e.isDirectory() ? files(p, base) : [relative(base, p).split('\\').join('/')];
  });
}

const zip = arg ? resolve(arg) : newestZip();
if (!zip || !existsSync(zip)) { console.error('No zip found. Put the new LITE zip in the "updates" folder (or pass its path): npm run update -- path/to/file.zip'); process.exit(1); }

const tmp = mkdtempSync(join(tmpdir(), 'lite-update-'));
try {
  extract(zip, tmp);
  let src = tmp;
  const top = readdirSync(tmp).filter(n => !n.startsWith('__MACOSX'));
  if (top.length === 1 && statSync(join(tmp, top[0])).isDirectory() && !existsSync(join(tmp, 'package.json'))) src = join(tmp, top[0]);
  if (!existsSync(join(src, 'package.json')) || !existsSync(join(src, 'js'))) throw new Error('This zip does not look like a LITE project.');

  let changed = 0, added = 0, same = 0;
  const kept = [];
  for (const rel of files(src)) {
    if ([...KEEP].some(k => rel === k || rel.startsWith(k + '/'))) { if (rel === 'config/firebase-config.js') kept.push(rel); continue; }
    const from = join(src, rel), to = join(root, rel);
    const exists = existsSync(to);
    if (exists && readFileSync(from).equals(readFileSync(to))) { same++; continue; }
    exists ? changed++ : added++;
    if (!dry) { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); }
  }
  console.log(`${dry ? '[dry run] ' : ''}Update from ${zip}`);
  console.log(`  updated: ${changed}   new: ${added}   unchanged: ${same}`);
  if (kept.length) console.log('  kept your own: config/firebase-config.js');
  console.log(dry ? 'Nothing was written.' : 'Done. Review with "git status" / "git diff", then commit and push.');
} finally { rmSync(tmp, { recursive: true, force: true }); }
