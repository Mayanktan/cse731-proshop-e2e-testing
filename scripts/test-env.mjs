// Starts everything ProShop needs for testing, with no external services:
//   1. an embedded MongoDB (mongodb-memory-server) on a fixed port
//   2. the PayPal API stub
//   3. the ProShop database seeder (the app's own backend/seeder.js)
//   4. the ProShop backend in production mode, which also serves the built React frontend
// Used as Playwright's `webServer` command; can also be run by hand: npm run app:start
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { startPayPalStub } from './paypal-stub.mjs';
import { runSeeder } from './seed.mjs';
import { APP_DIR, APP_PORT, BASE_URL, MONGO_PORT, MONGO_URI, PAYPAL_STUB_PORT, REPORTS_DIR, appEnv } from './env.mjs';

const log = (msg) => console.log(`[test-env] ${msg}`);

if (!fs.existsSync(path.join(APP_DIR, 'frontend', 'build', 'index.html'))) {
  console.error('[test-env] app/frontend/build is missing. Run `npm run setup` first.');
  process.exit(1);
}

const harnessState = { crashes: { count: 0, events: [] } };
fs.mkdirSync(REPORTS_DIR, { recursive: true });
const crashLog = path.join(REPORTS_DIR, 'server-crashes.log');

const mongo = await MongoMemoryServer.create({ instance: { port: MONGO_PORT, ip: '127.0.0.1' } });
log(`MongoDB ready at ${MONGO_URI}`);

const stub = await startPayPalStub(PAYPAL_STUB_PORT, harnessState);
log(`PayPal stub ready on port ${PAYPAL_STUB_PORT}`);

await runSeeder();

let backend;
let stopping = false;

function startBackend() {
  backend = spawn(process.execPath, ['backend/server.js'], { cwd: APP_DIR, env: appEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
  let stderrTail = '';
  let started = false;
  backend.stdout.on('data', (d) => {
    if (String(d).includes('Server running')) started = true;
    process.stdout.write(`[proshop] ${d}`);
  });
  backend.stderr.on('data', (d) => {
    stderrTail = (stderrTail + d).slice(-4000);
    process.stderr.write(`[proshop] ${d}`);
  });
  backend.on('exit', (code, signal) => {
    if (stopping) return;
    if (!started) {
      // It never came up (e.g. port already in use): restarting would only loop. Give up clearly.
      const hint = /EADDRINUSE/.test(stderrTail) ? ` Port ${APP_PORT} is already in use: stop the other program or set APP_PORT.` : '';
      log(`backend failed to start (code ${code}).${hint}`);
      shutdown(1);
      return;
    }
    // The backend died on its own. Record it (tests can query /__harness/crashes) and restart it
    // so that one crashing request does not take the rest of the suite down with it.
    const event = { at: new Date().toISOString(), code, signal, stderr: stderrTail.trim().split('\n').slice(-8).join('\n') };
    harnessState.crashes.count += 1;
    harnessState.crashes.events.push(event);
    fs.appendFileSync(crashLog, `${JSON.stringify(event)}\n`);
    log(`backend exited unexpectedly (code ${code}); restarting`);
    setTimeout(startBackend, 300);
  });
}
startBackend();
log(`ProShop starting on ${BASE_URL} (port ${APP_PORT})`);

async function shutdown(exitCode = 0) {
  stopping = true;
  backend?.kill('SIGTERM');
  stub.close();
  await mongo.stop();
  process.exit(exitCode);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
