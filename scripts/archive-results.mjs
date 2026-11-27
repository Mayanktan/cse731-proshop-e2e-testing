// Copies the last run's results into reports/<name>/ (e.g. baseline, final) and replaces this
// machine's absolute paths with "." so archived reports do not reveal local folder names.
//   node scripts/archive-results.mjs final [path/to/run.log]
// Also usable on an existing archive: node scripts/archive-results.mjs --sanitize reports/final
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sanitize(text) {
  const variants = [root, root.replace(/\\/g, '\\\\'), encodeURI(root)];
  for (const v of variants) text = text.split(v).join('.');
  // A second checkout of the original app in a temporary folder (see README) -> its documented name.
  text = text.replace(/\/(?:private\/)?(?:tmp|var\/folders)\/[^\s"'`]*?\/baseline-src/g, '../proshop-original');
  // Any other absolute path under the home directory (e.g. the Playwright browser cache).
  return text.split(os.homedir()).join('~');
}

function sanitizeDir(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isFile()) fs.writeFileSync(p, sanitize(fs.readFileSync(p, 'utf8')));
  }
}

const [, , name, runLog] = process.argv;
if (name === '--sanitize') {
  sanitizeDir(path.resolve(runLog));
} else if (name) {
  const dest = path.join(root, 'reports', name);
  fs.mkdirSync(dest, { recursive: true });
  for (const f of ['results.json', 'junit.xml', 'server-crashes.log']) {
    const src = path.join(root, 'reports', f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dest, f));
  }
  if (runLog) fs.copyFileSync(runLog, path.join(dest, 'run.log'));
  sanitizeDir(dest);
  console.log(`archived to reports/${name}`);
} else {
  console.error('usage: node scripts/archive-results.mjs <name> [run.log] | --sanitize <dir>');
  process.exit(1);
}
