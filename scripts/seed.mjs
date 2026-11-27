// Runs ProShop's own seeder (app/backend/seeder.js): wipes orders/products/users and inserts the
// sample data (3 users, 6 products). Importable, and runnable directly: node scripts/seed.mjs
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { APP_DIR, appEnv } from './env.mjs';

export function runSeeder() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['backend/seeder.js'], { cwd: APP_DIR, env: appEnv(), stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`seeder exited with code ${code}`))));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runSeeder();
}
