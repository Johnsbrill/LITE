// Static project verification: files referenced exist, JS parses, imports resolve, i18n keys exist.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative, extname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [], warnings = []; let checked = 0;
const walk = (d, out = []) => { for (const n of readdirSync(d)) { if (['node_modules', 'dist', '.git'].includes(n)) continue; const p = join(d, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; };
const files = walk(ROOT); const rel = p => relative(ROOT, p).replaceAll('\\', '/');
const must = p => { if (!existsSync(p)) errors.push(`Missing file: ${rel(p)}`); };

// 0. Broken merges, BOMs and invalid JSON (these make Vercel/Netlify builds fail)
for (const f of files.filter(f => /\.(js|mjs|json|html|css|md|toml|rules|yml|yaml)$/.test(f))) {
  const src = readFileSync(f, 'utf8');
  if (/^(<{7} |>{7} )/m.test(src)) errors.push(`Unresolved git conflict markers in ${rel(f)}. Open it, keep the right side, delete the <<<<<<< ======= >>>>>>> lines.`);
  if (src.charCodeAt(0) === 0xFEFF) errors.push(`UTF-8 BOM at the start of ${rel(f)} (save as UTF-8 without BOM).`);
  if (f.endsWith('.json')) { try { JSON.parse(src); } catch (e) { errors.push(`Invalid JSON in ${rel(f)}: ${e.message}`); } }
}

// 1. Required project files
for (const f of ['index.html', 'README.md', 'package.json', '.gitignore', 'firestore.rules', 'storage.rules', 'firestore.indexes.json', 'firebase.json', 'netlify.toml', 'config/firebase-config.js', 'config/firebase-config.example.js', 'assets/vendor/jsQR.js', 'assets/vendor/jspdf.umd.min.js', 'assets/vendor/qrcode-generator.js', 'assets/img/logo.svg', 'css/tokens.css', 'css/base.css', 'css/layout.css', 'js/app.js']) must(join(ROOT, f));

// 2. HTML local references
for (const f of files.filter(f => f.endsWith('.html'))) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/(?:href|src)="([^"#]+)"/g)) { const u = m[1]; if (/^(https?:|data:|mailto:)/.test(u)) continue; must(resolve(dirname(f), u)); checked++; }
}
// 3. JS: syntax + import resolution
const jsFiles = files.filter(f => ['.js', '.mjs'].includes(extname(f)) && !rel(f).startsWith('assets/vendor/'));
for (const f of jsFiles) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) errors.push(`Syntax error in ${rel(f)}:\n${r.stderr}`);
  const src = readFileSync(f, 'utf8'); const isCjs = rel(f).startsWith('functions/');
  const specs = [...src.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/g), ...src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g), ...src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm), ...(isCjs ? src.matchAll(/require\(\s*['"](\.[^'"]+)['"]\s*\)/g) : [])].map(m => m[1]);
  for (const s of specs) { if (!s.startsWith('.')) continue; checked++; const p = resolve(dirname(f), s); if (!existsSync(p) && !existsSync(p + '.js')) errors.push(`Unresolved import '${s}' in ${rel(f)}`); }
}
// 4. Router: dynamic template imports (one file per route tuple)
const router = readFileSync(join(ROOT, 'js/router.js'), 'utf8');
for (const m of router.matchAll(/\[\[(.*?)\]\]\s*\.map\(.*?import\(`\.\/pages\/(\w+)\/\$\{f\}\.js`\)/gs))
  for (const t of m[1].matchAll(/\[\s*'[^']*',\s*'(\w+)'/g)) { checked++; must(join(ROOT, 'js/pages', m[2], `${t[1]}.js`)); }
for (const m of router.matchAll(/import\('\.\/pages\/([\w/]+\.js)'\)/g)) must(join(ROOT, 'js/pages', m[1]));

// 5. i18n keys
const loadDict = async n => (await import(pathToFileURL(join(ROOT, 'js/i18n', n + '.js')).href)).default;
const en = await loadDict('en'), sw = await loadDict('sw'); const keys = new Set(Object.keys(en));
const used = new Set(), prefixes = new Set();
for (const f of jsFiles.filter(f => rel(f).startsWith('js/'))) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*'([^']+)'\s*[,)]/g)) used.add(m[1]);
  for (const m of src.matchAll(/\bt\(\s*'([^']+)'\s*\+/g)) prefixes.add(m[1]);
}
for (const k of used) if (!keys.has(k)) errors.push(`i18n key missing in en.js: ${k}`);
for (const p of prefixes) if (![...keys].some(k => k.startsWith(p))) errors.push(`i18n prefix has no keys: ${p}*`);
const families = { 'status.': ['APPROVED', 'ACTIVE', 'ISSUED', 'CHECKED_IN', 'PENDING', 'PENDING_ACTIVATION', 'PENDING_VERIFICATION', 'PENDING_PAYMENT', 'REJECTED', 'SUSPENDED', 'EXPIRED', 'ACTIVATION_REJECTED', 'CANCELLED'], 'type.': ['wedding', 'sendoff', 'kipaimara', 'birthday', 'graduation', 'conference', 'festival', 'corporate', 'concert', 'religious', 'other'], 'event.state.': ['paused', 'soldout', 'soon', 'closed'], 'event.cd.': ['days', 'hours', 'mins', 'secs'], 'sc.': ['VALID', 'ALREADY_USED', 'INVALID', 'WRONG_EVENT'], 'pending.title.': ['PENDING', 'REJECTED', 'SUSPENDED'], 'pending.text.': ['PENDING', 'REJECTED', 'SUSPENDED'], 'svc.': ['ticket', 'contribution', 'invitation', 'memory', 'contribInvite', 'contribInviteMemory'], 'layout.': ['organizer', 'master', 'eventAdmin'] };
for (const [p, list] of Object.entries(families)) for (const x of list) if (!keys.has(p + x)) errors.push(`i18n key missing in en.js: ${p}${x}`);
for (const x of ['dashboard','create','payments','account']) if (!keys.has('nav.organizer.' + x)) errors.push(`i18n nav.organizer.${x}`);
for (const x of ['overview','organizers','events','payments','revenue','settings','logs']) if (!keys.has('nav.master.' + x)) errors.push(`i18n nav.master.${x}`);
for (const x of ['overview','bookings','payments','tickets','scanner','attendees','reports','settings']) if (!keys.has('nav.eventAdmin.' + x)) errors.push(`i18n nav.eventAdmin.${x}`);
for (const n of [1, 2, 3]) for (const x of ['t', 'd']) if (!keys.has(`wiz.ws${n}${x}`)) errors.push(`i18n wiz.ws${n}${x}`);

for (const k of ['err.typeShort', 'err.typeLong', 'err.typeChars', 'err.typeOther', 'err.typeExists']) if (!keys.has(k)) errors.push(`i18n key missing in en.js: ${k}`);
// 5c. Keys that nothing uses (warn only)
const dynamicPrefixes = [...prefixes, 'srv.', 'type.', 'wiz.ws', 'act.tl', 'event.state.', 'event.cd.', 'sc.', 'status.', 'svc.', 'pending.title.', 'pending.text.', 'layout.', 'nav.', 'log.a.'];
const unused = [...keys].filter(k => !used.has(k) && !dynamicPrefixes.some(p => k.startsWith(p)) && !/^err\.type/.test(k));
if (process.env.DUMP_UNUSED) (await import('node:fs')).writeFileSync(process.env.DUMP_UNUSED, JSON.stringify(unused));
if (unused.length) warnings.push(`${unused.length} unused i18n keys: ${unused.slice(0, 12).join(', ')}…`);
// 5d. Hard-coded English in page templates (heuristic): text nodes that look like English words and are not interpolations
const SKIP = /^(English|Kiswahili|Lighton|WhatsApp|PDF|CSV|LITE|VIP|M-Pesa|TZS|EN|SW|SMS|QR|Google|Maps)/;
for (const f of files.filter(f => /^js\/(pages|components)\//.test(rel(f)) && f.endsWith('.js'))) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/>([A-Z][a-z]{2,}(?: [A-Za-z]+){0,6}[.:!?]?)</g)) if (!SKIP.test(m[1])) warnings.push(`Possible hard-coded English in ${rel(f)}: "${m[1]}"`);
}
for (const k of Object.keys(sw)) if (!keys.has(k)) warnings.push(`sw.js has unknown key: ${k}`);
const missingSw = [...keys].filter(k => !(k in sw)); if (missingSw.length) warnings.push(`${missingSw.length} keys missing in sw.js (falls back to English): ${missingSw.slice(0, 8).join(', ')}…`);


// 6. Firestore queries vs indexes (static): a query mixing where() and orderBy() on different fields, or a range filter plus another filter, needs a composite index
const idx = JSON.parse(readFileSync(join(ROOT, 'firestore.indexes.json'), 'utf8')).indexes;
const needsIndex = (line, f) => { const wh = [...line.matchAll(/where\(\s*'(\w+)'\s*,\s*'([^']+)'/g)]; const ob = [...line.matchAll(/orderBy\(\s*'(\w+)'/g)]; const range = wh.some(w => ['<', '<=', '>', '>=', '!='].includes(w[2]));
  return (wh.length && ob.length && ob.some(o => !wh.some(w => w[1] === o[1]))) || (range && wh.length > 1); };
for (const f of files.filter(f => /^(js\/services)\//.test(rel(f)) && f.endsWith('.js')))
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => { if (/where\(/.test(line) && needsIndex(line)) { const fields = [...line.matchAll(/(?:where|orderBy)\(\s*'(\w+)'/g)].map(m => m[1]); const ok = idx.some(ix => fields.every(x => ix.fields.some(y => y.fieldPath === x))); if (!ok) errors.push(`Query needs a composite index that firestore.indexes.json does not declare: ${rel(f)}:${i + 1} (${fields.join(', ')})`); } });

console.log(`Checked ${files.length} files, ${checked} references, ${used.size} i18n keys in use.`);
warnings.forEach(w => console.warn('WARN ', w));
if (errors.length) { errors.forEach(e => console.error('ERROR', e)); console.error(`\n${errors.length} problem(s) found.`); process.exit(1); }
console.log('OK: project structure, syntax, imports and translations verified.');
