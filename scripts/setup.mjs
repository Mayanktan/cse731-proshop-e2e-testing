// One-time setup: installs every dependency, builds the ProShop frontend and downloads the
// Playwright browsers. Uses only Node built-ins, so it can run before `npm install`:
//   node scripts/setup.mjs        (or: npm run setup)
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (title, cmd, cwd = root, env = {}) => {
  console.log(`\n=== ${title}\n$ ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
};

run('Test harness dependencies (Playwright, mongodb-memory-server, Newman)', 'npm install', root);
run('ProShop backend dependencies', 'npm ci', path.join(root, 'app'));
run('ProShop frontend dependencies', 'npm ci', path.join(root, 'app', 'frontend'));
run('Build the ProShop frontend', 'npm run build', path.join(root, 'app', 'frontend'), { CI: 'false', GENERATE_SOURCEMAP: 'false' });
run('Playwright browsers', 'npx playwright install chromium firefox webkit', root);

console.log('\nSetup complete. Start the app with `npm run app:start` or run the tests with `npm test`.');
