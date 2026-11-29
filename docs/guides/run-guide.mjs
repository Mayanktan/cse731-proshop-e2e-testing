// Guide 2: "Running the project and reading the results" - install, run, check, explain, present.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_CSS, C, arrow, box, circleNum, diamond, esc, figureCounter, frame, imageDataUri, pill, renderPdf, svg, text } from './common.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const img = (f) => imageDataUri(path.join(here, 'img', f));
const fig = figureCounter();
const shot = (file, caption) => {
  const uri = img(file);
  return uri ? `<figure class="avoid"><img class="shot" src="${uri}"/><figcaption>${caption}</figcaption></figure>` : '';
};
const newmanTable = fs.existsSync(path.join(here, 'img', 'newman-table.txt')) ? fs.readFileSync(path.join(here, 'img', 'newman-table.txt'), 'utf8').trim() : '';

// ------------------------------------------------------------------ Figure: setup flow
function figSetup() {
  let s = '';
  s += box(8, 20, 132, 46, { title: 'Get the code', lines: ['git clone …'], kind: 'neutral' });
  s += arrow([[140, 43], [176, 43]]);
  s += diamond(236, 43, 120, 60, ['node -v', 'is 20 or newer?']);
  s += arrow([[236, 73], [236, 108]], { kind: 'bad', label: 'no', lx: 244, ly: 94, anchor: 'start', size: 9 });
  s += box(176, 108, 120, 40, { lines: ['install Node.js 20+', 'from nodejs.org'], kind: 'bad', size: 9.3 });
  s += arrow([[296, 43], [332, 43]], { kind: 'good', label: 'yes', lx: 314, ly: 37, size: 9 });
  s += frame(332, 6, 340, 196, 'node scripts/setup.mjs', { kind: 'acc' });
  const steps = [
    ['npm install', 'test tools: Playwright, MongoDB server, Newman'],
    ['npm ci (app)', 'ProShop backend packages'],
    ['npm ci (app/frontend)', 'ProShop React packages'],
    ['npm run build', 'builds the shop\'s web pages'],
    ['playwright install', 'Chromium, Firefox, WebKit browsers'],
  ];
  steps.forEach(([cmd, what], i) => {
    const y = 30 + i * 33;
    s += circleNum(352, y + 11, i + 1);
    s += text(368, y + 9, cmd, { size: 10, color: C.ink, weight: 700 });
    s += text(368, y + 22, what, { size: 9, color: C.sub });
  });
  s += arrow([[502, 202], [502, 226]], { kind: 'good' });
  s += box(412, 226, 180, 34, { title: '"Setup complete."', kind: 'good' });
  s += arrow([[452, 260], [380, 290]]);
  s += arrow([[552, 260], [610, 290]]);
  s += box(276, 290, 196, 44, { title: 'npm run app:start', lines: ['use the shop in a browser'], kind: 'white' });
  s += box(510, 290, 162, 44, { title: 'npm test', lines: ['run all the tests'], kind: 'white' });
  s += text(8, 200, 'First time on a machine:', { size: 9.5, color: C.ink, weight: 700 });
  s += text(8, 216, 'several minutes (browsers and', { size: 9.3 });
  s += text(8, 229, 'packages are downloaded).', { size: 9.3 });
  s += text(8, 249, 'With everything cached: ~45 s', { size: 9.3 });
  s += text(8, 262, '(measured on a fresh clone).', { size: 9.3 });
  return svg(680, 340, 'Setup flow: check Node, run setup.mjs (five steps), then start the shop or run the tests', s);
}

// ------------------------------------------------------------------ Figure: where results appear
function figResultsMap() {
  let s = '';
  s += pill(8, 120, 'npm test', { kind: 'dark', w: 70 });
  s += arrow([[78, 129], [112, 129]]);
  s += box(112, 104, 92, 50, { title: 'Playwright', lines: ['runs 219 tests'], kind: 'acc' });
  const outs = [
    ['Terminal', 'one line per test, ✓ or ✘', 'summary: "220 passed (1.3m)"', 'read it right away'],
    ['reports/html', 'open: npm run test:report', 'per test: error, steps, screenshot, trace', 'investigate a failure'],
    ['reports/results.json', 'node scripts/summarize-results.mjs', 'counts per browser and per suite', 'numbers for the report'],
    ['reports/junit.xml', 'standard XML format', 'read by CI servers (GitHub Actions …)', 'automation'],
  ];
  outs.forEach(([name, how, what, use], i) => {
    const y = 8 + i * 62;
    s += box(250, y, 300, 52, { title: name, lines: [how, what], kind: 'white', size: 9.2, align: 'start' });
    s += text(560, y + 30, use, { size: 9.2, color: C.good, weight: 600 });
    s += arrow([[204, 129], [226, 129], [226, y + 26], [250, y + 26]], { width: 1.1 });
  });
  return svg(680, 256, 'The four places where test results appear and what each is for', s);
}

// ------------------------------------------------------------------ Figure: troubleshooting tree
function figTrouble() {
  let s = '';
  s += box(250, 4, 180, 32, { title: 'Something failed', kind: 'dark' });
  s += arrow([[340, 36], [340, 54]]);
  s += diamond(340, 86, 230, 64, ['Did setup print', '"Setup complete."?']);
  s += arrow([[225, 86], [112, 86], [112, 112]], { kind: 'bad', label: 'no', lx: 168, ly: 80, size: 9 });
  s += box(8, 112, 208, 58, { lines: ['check node -v (20+) and internet,', 'read the first red error line,', 'run node scripts/setup.mjs again'], kind: 'bad', size: 9.3 });
  s += arrow([[340, 118], [340, 148]], { kind: 'good', label: 'yes', lx: 348, ly: 138, anchor: 'start', size: 9 });
  s += diamond(340, 180, 230, 64, ['Did (almost) every', 'test fail at once?']);
  s += arrow([[455, 180], [520, 180], [520, 210]], { kind: 'bad', label: 'yes', lx: 486, ly: 174, size: 9 });
  s += box(396, 210, 276, 72, { lines: ['environment problem: another program on', 'port 5055? an old app:start still running?', 'stop it, or run with another port:', 'APP_PORT=5060 npm test'], kind: 'bad', size: 9.3 });
  s += arrow([[340, 212], [340, 240]], { kind: 'good', label: 'no', lx: 348, ly: 230, anchor: 'start', size: 9 });
  s += diamond(260, 272, 200, 64, ['Only firefox', 'tests fail?']);
  s += arrow([[160, 272], [100, 272], [100, 302]], { kind: 'bad', label: 'yes', lx: 130, ly: 266, size: 9 });
  s += box(8, 302, 190, 46, { lines: ['npx playwright install firefox', 'then npm test again'], kind: 'bad', size: 9.3 });
  s += arrow([[260, 304], [260, 330]], { kind: 'good', label: 'no', lx: 268, ly: 320, anchor: 'start', size: 9 });
  s += box(214, 330, 458, 58, { lines: ['open the HTML report (npm run test:report) → the failing test → read the error,', 'look at the screenshot, click "View Trace" to replay it step by step;', 're-run only that test: npx playwright test -g "TC-ID" --project=chromium --headed'], kind: 'white', size: 9.3 });
  return svg(680, 394, 'Troubleshooting decision tree', s);
}

// ------------------------------------------------------------------ Figure: demo plan
function figDemo() {
  const blocks = [
    ['0-2 min', 'The shop', 'npm run app:start; buy something as john@email.com', 'acc'],
    ['2-4 min', 'Tests running', 'checkout test --headed: the browser clicks by itself', 'acc'],
    ['4-6 min', 'Results', 'HTML report: 220 passed; open one test and its trace', 'good'],
    ['6-8 min', 'Before vs after', 'baseline 130/219; IDOR and crash screenshots', 'bad'],
    ['8-10 min', 'Postman + Q&A', 'npm run postman: 35/35; answer questions', 'neutral'],
  ];
  let s = `<line x1="8" y1="26" x2="672" y2="26" stroke="${C.line}" stroke-width="2"/>`;
  blocks.forEach(([t, title, what, k], i) => {
    const x = 8 + i * 133;
    s += `<circle cx="${x + 8}" cy="26" r="6" fill="${k === 'bad' ? C.bad : k === 'good' ? C.good : k === 'acc' ? C.acc : C.line}"/>`;
    s += text(x + 2, 14, t, { size: 9.5, color: C.ink, weight: 700 });
    s += box(x, 44, 125, 92, { title, lines: wrap(what, 24), kind: k === 'neutral' ? 'white' : k, size: 9.1 });
  });
  return svg(680, 142, 'A ten-minute demo plan in five blocks', s);
}
function wrap(t, n) {
  const words = t.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > n) {
      lines.push(cur.trim());
      cur = w;
    } else cur += ' ' + w;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

// ------------------------------------------------------------------ Figure: before/after two ways
function figBeforeAfter() {
  let s = '';
  s += frame(8, 6, 320, 170, 'Option A: use the saved runs (quick)', { kind: 'good' });
  s += text(20, 44, 'reports/baseline/results.json', { size: 9.6, color: C.ink, weight: 700 });
  s += text(20, 58, 'the suite on the ORIGINAL app', { size: 9.2 });
  s += text(20, 82, 'reports/final/results.json', { size: 9.6, color: C.ink, weight: 700 });
  s += text(20, 96, 'the suite on the FIXED app', { size: 9.2 });
  s += box(20, 112, 296, 52, { lines: ['node scripts/summarize-results.mjs \\', '  reports/baseline/results.json'], kind: 'white', size: 9.2, align: 'start' });
  s += frame(352, 6, 320, 170, 'Option B: re-run the original code (live)', { kind: 'acc' });
  const st = ['git worktree add ../proshop-original 0a62a48', 'link node_modules, build its frontend', 'run the suite with APP_DIR=…, other ports', 'see the same 89 failures appear'];
  st.forEach((t, i) => {
    s += circleNum(370, 44 + i * 32, i + 1);
    s += text(386, 48 + i * 32, t, { size: 9.4, color: C.ink });
  });
  return svg(680, 182, 'Two ways to show the before/after comparison', s);
}

// ------------------------------------------------------------------ content
const meaningRows = [
  ['<code>220 passed (1.3m)</code> after <code>npx playwright test --project=api --project=chromium --project=webkit</code>',
    'Every check holds on the fixed app: 219 tests plus the setup step.',
    '"All 131 test cases pass on the fixed app, in Chromium and WebKit, together with the API tests and the crash test."',
    'The same result was saved in <code>reports/final</code>, repeated 3× (656/656), and reproduced on a fresh clone.'],
  ['<code>Total 219 passed 130 failed 89</code> for <code>reports/baseline</code>',
    'The original ProShop fails 89 of 219 runs.',
    '"Our tests found real defects: 89 failures caused by 29 distinct bugs. Every failing test is linked to a bug report."',
    'Report section 9 maps each test to its bug; section 10 has the reports.'],
  ['Chromium 54/20 and WebKit 54/20 on the original app',
    'Both engines fail exactly the same tests.',
    '"The defects are in the application logic, not in browser differences. Our UI tests behave the same in both engines."',
    'Same test titles fail in both projects (baseline JSON).'],
  ['API project 22/70 on the original app',
    'Most HTTP-level tests failed.',
    '"The original server trusted whatever the browser sent. Bypass tests got through almost everywhere."',
    'Bypass value level: 25 of 26 failed. Parameter: 7 of 15. Control flow: 6 of 10.'],
  ['TC-DES-01 failed on the original app',
    'One upload request without a file crashed the Node process.',
    '"Any anonymous visitor could take the whole shop offline with one request. Our harness proves it by counting backend crashes."',
    '<code>reports/baseline/server-crashes.log</code> holds the crash record.'],
  ['<code>656 passed</code> after <code>--repeat-each=3</code>',
    'No test passed or failed by luck.',
    '"The suite is stable: three full repetitions, no flaky test."',
    '<code>reports/final/stability.json</code>.'],
  ['Newman: 35 assertions, 0 failed (13 failed on the original app)',
    'A second tool agrees with Playwright.',
    '"A separately written Postman collection confirms the same defects and the same fixes."',
    '<code>reports/final/newman-summary.json</code>.'],
  ['HTML report shows <code>Flaky 0</code>, <code>Skipped 0</code>',
    'Nothing was retried or skipped.',
    '"Retries are switched off on purpose, so a pass is a real pass."',
    '<code>retries: 0</code> in <code>playwright.config.ts</code>.'],
  ['A test fails on your machine (unexpected)',
    'Usually an environment problem, not the app.',
    'Do not guess: open the HTML report, read the error, look at the screenshot and the trace.',
    'Section 11 of this guide (troubleshooting) lists the usual causes.'],
];

const qa = [
  ['Why did you choose ProShop?', 'The brief allows an open-source app. ProShop is a real MERN application with registration, login, records that change (orders, reviews, products), two roles and a multi-step checkout, which covers every requirement. It also keeps session data in the browser, which suits session-data testing.'],
  ['Why Playwright and not Selenium or Cypress?', 'One tool runs UI and API tests, in Chromium, Firefox and WebKit. It can intercept and rewrite requests (needed for bypass and network tests), switch the browser offline, wait automatically instead of using sleeps, and record traces. Cypress supports WebKit only experimentally and handles several user sessions in one test poorly. Selenium needs extra tools for request interception.'],
  ['What is bypass testing? Give an example.', 'Sending the server input that the page would never allow. Example: the review form only offers ratings 1-5. Our test rewrites the request in flight to rating 100. The original server stored it and the product\'s rating became 100; the fixed server answers 400.'],
  ['What is session-data based testing here?', 'The browser stores the session: the login cookie, userInfo (with isAdmin) and the cart (with prices). We tamper with each piece: set isAdmin to true, set the price to 0.01, edit or forge the token, expire it, reuse it after logout. We also replay a recorded user session as a guest and as another user. The server must not trust any of it.'],
  ['Why must the server validate if the browser already does?', 'Anyone can skip the browser (Postman, curl, developer tools). Browser checks are only for convenience; the server is the only place a rule is really enforced. Our bypass tests prove this point.'],
  ['How do you know the database was really updated?', 'After each UI action, the test reads the data back through the API with a separate session, for example the order list, the product or a login with the new password, and compares the stored values.'],
  ['How did you test network failures?', 'With page.route() we answer requests with 500/503, drop them (connection refused, reset, failed) or delay them; with setOffline() we cut the network. We then check what the user sees, that data is kept, that nothing crashes and that retrying works.'],
  ['Isn\'t a fake PayPal cheating?', 'It is service virtualisation. The real PayPal needs accounts and the internet and cannot give repeatable answers. Our stub answers exactly like PayPal\'s API, so we can test the server\'s verification logic: wrong amount, reused transaction, not completed. Limitation: the PayPal button itself was not automated.'],
  ['Why does every test create its own users and products?', 'Tests run in parallel on one database. Separate data means tests never interfere. A stability run showed why this matters: after we fixed stock handling, tests that shared a seeded product ran out of stock.'],
  ['Why does the crash test run last?', 'On the original app it really crashes the server. Running it in the teardown project, after everything else, means it cannot break other tests. The harness restarts the server and counts the crash.'],
  ['What is the difference between 401 and 403?', '401 means "not logged in". 403 means "logged in, but not allowed". The original app answered 401 to customers on admin pages, which made the frontend log them out (BUG-23).'],
  ['Which bug is the most serious, and why?', 'BUG-01: one anonymous request without a file crashed the whole server, so anyone could take the shop offline. Close behind: BUG-03, where any customer could read other customers\' names, emails and addresses.'],
  ['How did you make sure a failure was an app bug and not a test bug?', 'Every failure was triaged: error message, screenshot, trace and the server\'s response. We found and fixed several mistakes in our own tests (locators, two races, test data, a shared-stock dependency) and list them in the report. We also re-ran the same suite on the fixed app, and it passes.'],
  ['Does 100% passing mean the app has no bugs?', 'No. Tests show that the checks we wrote hold; they cannot prove that no bugs remain. Not covered: the real PayPal button, performance, accessibility, and Firefox results in our archive.'],
  ['What is equivalence partitioning / boundary value analysis in your project?', 'Free shipping applies above $100, so we test $99.99, $100.00 and $100.01. Quantities must be 1 to the stock, so we test 0, 1, the stock and stock + 1. Ratings must be 1-5, so we test 0, 1, 5 and 6.'],
  ['How long does the suite take?', 'About 1.2-1.3 minutes for 219 test runs with 4 parallel workers, including starting the environment.'],
  ['Did you use AI agents or agentic frameworks for testing?', 'Answer this one yourselves, honestly and in line with your course\'s rules. Factually, the tests are fixed, deterministic Playwright scripts: no AI runs during a test run.'],
];

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ProShop testing project - run and results guide</title><style>${BASE_CSS}</style></head><body>

<section class="cover" style="justify-content:flex-start; gap:9mm">
  <div class="band">
    <div class="kicker">CSE731 Software Testing · Course project · Guide 2 of 2</div>
    <h1>Running the project and reading the results</h1>
    <div class="sub">How to install everything, start the shop, run the tests, read every result, show the before/after comparison, and what to say about it, with the reasons behind each answer.</div>
  </div>
  <div>
    <h3>The short version</h3>
<pre class="term"><span class="cmd">node scripts/setup.mjs</span>                <span class="dim"># once: install everything</span>
<span class="cmd">npm run app:start</span>                     <span class="dim"># the shop on http://localhost:5055</span>
<span class="cmd">npm test</span>                              <span class="dim"># all tests (Chromium, WebKit, Firefox, API)</span>
<span class="cmd">npm run test:report</span>                   <span class="dim"># open the HTML report</span>
<span class="cmd">node scripts/summarize-results.mjs</span>    <span class="dim"># pass/fail counts of the last run</span></pre>
    <h3>Contents</h3>
    <div class="toc">
      <div><span class="n">1</span>Before you start</div><div><span class="n">2</span>Install</div>
      <div><span class="n">3</span>Start the shop and look around</div><div><span class="n">4</span>Run the tests</div>
      <div><span class="n">5</span>Read the results</div><div><span class="n">6</span>What the results mean, and what to say</div>
      <div><span class="n">7</span>Show the before/after comparison</div><div><span class="n">8</span>Postman / Newman</div>
      <div><span class="n">9</span>Build the PDF for submission</div><div><span class="n">10</span>A ten-minute demo</div>
      <div><span class="n">11</span>Troubleshooting</div><div><span class="n">12</span>Viva questions and answers</div>
      <div><span class="n">13</span>Command cheat sheet</div>
    </div>
  </div>
</section>

<h2 class="page-break"><span class="num">1</span>Before you start</h2>
<table><thead><tr><th style="width:28%">You need</th><th>Why</th></tr></thead><tbody>
<tr><td>Node.js 20 or newer (check with <code>node -v</code>)</td><td>runs the shop, the test tools and the scripts</td></tr>
<tr><td>Internet, <b>during setup only</b></td><td>downloads npm packages, three browsers and a MongoDB server binary; after that everything works offline</td></tr>
<tr><td>About 2 GB of free disk space</td><td>browsers and packages</td></tr>
<tr><td>macOS, Windows or Linux</td><td>Playwright supports all three; the commands below are for a macOS/Linux terminal (on Windows use PowerShell or Git Bash)</td></tr>
</tbody></table>
<p>You do <b>not</b> need MongoDB, Docker or a PayPal account. The project starts its own database and a stand-in for PayPal.</p>
<h3>What is in the repository</h3>
<pre>app/              the ProShop application (backend/, frontend/), with our fixes
tests/e2e/        browser tests (run in Chromium, WebKit, Firefox)
tests/api/        HTTP-level tests (run once)
tests/destructive the crash test (runs last)
tests/pages/      page objects       tests/support/  fixtures, API client, test data
scripts/          setup, test environment, PayPal stub, result tools
postman/          Postman collection + environment
reports/baseline  saved results on the ORIGINAL app    reports/final  on the FIXED app
docs/             project report generator, bug list, these guides</pre>

<h2><span class="num">2</span>Install</h2>
${fig(figSetup(), 'Setup in one command. The script stops at the first error and prints it; fix that and run it again (it is safe to repeat).')}
<p>Run it from the project folder:</p>
<pre class="term"><span class="cmd">$ node scripts/setup.mjs</span>
=== Test harness dependencies (Playwright, mongodb-memory-server, Newman)
added 209 packages, and audited 210 packages in 13s
=== ProShop backend dependencies
added 233 packages, and audited 234 packages in 3s
=== ProShop frontend dependencies
added 1526 packages, and audited 1528 packages in 14s
=== Build the ProShop frontend
<span class="ok">Compiled successfully.</span>
=== Playwright browsers
<span class="ok">Setup complete. Start the app with \`npm run app:start\` or run the tests with \`npm test\`.</span></pre>
<div class="callout tip"><b>Warnings you can ignore</b>"Browserslist: caniuse-lite is outdated" and npm's "N vulnerabilities" notice are normal. The vulnerabilities are in development tools (mainly Newman), not in the shop. Only a line starting with <code>npm ERR!</code> or a red error that stops the script is a real problem.</div>

<h2 class="page-break"><span class="num">3</span>Start the shop and look around</h2>
<pre class="term"><span class="cmd">$ npm run app:start</span>
[test-env] MongoDB ready at mongodb://127.0.0.1:27027/proshop
[test-env] PayPal stub ready on port 5099
Data Imported!
[test-env] ProShop starting on http://localhost:5055 (port 5055)
[proshop] Server running in production mode on port 5055
<span class="ok">[proshop] MongoDB Connected: 127.0.0.1</span></pre>
<p>When you see <b>MongoDB Connected</b>, open <b>http://localhost:5055</b>. Stop it with <b>Ctrl + C</b>. Each start begins from the same sample data, so nothing you do is kept.</p>
<div class="grid2">
  ${shot('fixed-home.png', 'The ProShop home page, as served by <code>npm run app:start</code>.')}
  <div>
    <table><thead><tr><th>Account</th><th>Email</th><th>Password</th></tr></thead><tbody>
    <tr><td>Admin</td><td>admin@email.com</td><td>123456</td></tr>
    <tr><td>Customer</td><td>john@email.com</td><td>123456</td></tr>
    <tr><td>Customer</td><td>jane@email.com</td><td>123456</td></tr>
    </tbody></table>
    <p class="small"><b>A two-minute tour:</b></p>
    <ol class="small">
      <li>Sign in as john@email.com.</li>
      <li>Open a product, choose a quantity, then Add To Cart.</li>
      <li>Proceed To Checkout, enter any address, Continue, Continue.</li>
      <li>Place Order. The order page shows "Not Paid" and "Not Delivered".</li>
      <li>Log out, sign in as admin. The Admin menu has Products, Orders and Users.</li>
    </ol>
  </div>
</div>
<div class="callout note"><b>Paying with PayPal in the browser does not work here</b>That is on purpose: the real PayPal button needs a PayPal account and internet access. Payments are tested at the API level against the PayPal stub (tests TC-WF-08, TC-BR-05 and TC-BYP-C-04 to C-08).</div>

<h2><span class="num">4</span>Run the tests</h2>
<table class="compact"><thead><tr><th style="width:44%">Command</th><th>What it runs</th><th style="width:16%">Time</th></tr></thead><tbody>
<tr><td><code>npm test</code></td><td>everything: API, Chromium, WebKit, Firefox and the crash test</td><td>~1.5-2 min</td></tr>
<tr><td><code>npx playwright test --project=api --project=chromium --project=webkit</code></td><td>exactly what the saved results contain (219 tests)</td><td>~1.3 min</td></tr>
<tr><td><code>npm run test:chromium</code></td><td>API tests + Chromium only</td><td>~1 min</td></tr>
<tr><td><code>npx playwright test --grep @bypass</code></td><td>one technique (also <code>@auth @workflow @admin @security @session @network @validation</code>)</td><td>seconds</td></tr>
<tr><td><code>npx playwright test -g "TC-WF-01" --project=chromium --headed</code></td><td>one test, with a visible browser window: good for demos</td><td>~10 s</td></tr>
<tr><td><code>npx playwright test --ui</code></td><td>Playwright's interactive window: pick tests, watch them, time-travel through steps</td><td>-</td></tr>
</tbody></table>
<p class="small muted">A filtered run always includes the setup step and the crash test too, so <code>-g "TC-WF-01" --project=chromium</code> reports <b>3 passed</b> (measured: 7 s), and <code>npm run test:chromium</code> reports <b>146 passed</b> (measured: 47 s).</p>
<p><b>What happens:</b> Playwright starts the shop by itself if it is not already running, re-seeds the database, then runs the tests with 4 workers in parallel. You do not need <code>npm run app:start</code> first. If it <i>is</i> running, Playwright reuses it.</p>
<pre class="term"><span class="cmd">$ npx playwright test --project=api --project=chromium --project=webkit</span>
<span class="dim">Running 220 tests using 4 workers</span>
  <span class="ok">✓</span>    1 [setup] › tests/global.setup.ts:4:1 › reset database with ProShop seed data (415ms)
  <span class="ok">✓</span>    2 [api] › tests/api/access-control.api.spec.ts:41:3 › Access control (API) › TC-AC-03 admin-only endpoints answer 403 …
  <span class="ok">✓</span>    3 [api] › tests/api/access-control.api.spec.ts:8:3 › Access control (API) › TC-AC-01 every protected endpoint answers 401 …
  <span class="dim">…</span>
  <span class="ok">✓</span>  220 [destructive] › tests/destructive/upload-robustness.spec.ts:6:1 › TC-DES-01 upload request without a file is rejected …

  <span class="ok">220 passed (1.3m)</span></pre>
<p class="small muted">220 = 219 tests + the setup step that re-seeds the database. With <code>npm test</code> the Firefox project adds 74 more, so expect about 294. Firefox could not start inside the sandbox where we produced our runs, so those 74 are the only results we have not seen ourselves.</p>

<h2 class="page-break"><span class="num">5</span>Read the results</h2>
${fig(figResultsMap(), 'Every run produces the same four outputs. The terminal tells you <i>whether</i> tests passed; the HTML report tells you <i>why</i> a test failed; the JSON file feeds the summary and the project report; the JUnit file is for CI servers.')}
<h3>The HTML report</h3>
<p>Open it with <code>npm run test:report</code>. The top bar shows totals; click a test to see its steps; failed tests also show the error, a screenshot and a <b>trace</b>. A trace is a step-by-step recording you can scrub through, with every network request.</p>
<div class="grid2">
  ${shot('report-fixed-overview.png', '<b>Fixed app</b>: 220 of 220 passed, 0 flaky, 0 skipped, total time 1.3 min.')}
  <div class="small"><p><b>What to look at on the overview</b></p><ul>
    <li><b>Top bar</b>: All / Passed / Failed / Flaky / Skipped counts. Click one to filter.</li>
    <li><b>Grey tags</b> after each title: the project (<code>api</code>, <code>chromium</code>, <code>webkit</code>) and the technique (<code>security</code>, <code>bypass</code> …).</li>
    <li><b>Right column</b>: how long each test took.</li>
    <li><b>Search box</b>: type a test id such as <code>TC-UA-04</code>.</li>
  </ul></div>
</div>
${shot('report-orig-ua04.png', '<b>A failure, as the report shows it</b> (original app, TC-UA-04). The error says the victim\'s email was expected 0 times on the attacker\'s screen but was found once; the code excerpt points at the exact assertion; "View Trace" (top right) replays the whole test step by step.')}
<h3>The numbers, per browser and per suite</h3>
<pre class="term"><span class="cmd">$ node scripts/summarize-results.mjs reports/baseline/results.json</span>     <span class="dim"># the ORIGINAL app</span>
Total 219  passed 130  <span class="bad">failed 89</span>  pass rate 59.4%
By project:
  api            pass 22  <span class="bad">fail 48</span>      chromium   pass 54  <span class="bad">fail 20</span>
  webkit         pass 54  <span class="bad">fail 20</span>      destructive pass 0  <span class="bad">fail 1</span>

<span class="cmd">$ node scripts/summarize-results.mjs reports/final/results.json</span>        <span class="dim"># the FIXED app</span>
<span class="ok">Total 219  passed 219  failed 0  pass rate 100.0%</span></pre>
<p class="small muted">Without an argument the script reads <code>reports/results.json</code>, the run you just did. It also lists the failing tests by name.</p>

<h2 class="page-break"><span class="num">6</span>What the results mean, and what to say</h2>
<p>For each result you may be asked about: what you will see, what it means, a sentence you can say, and the evidence that backs it up. Only say what the evidence column supports.</p>
<table class="compact"><thead><tr><th style="width:22%">What you see</th><th style="width:20%">What it means</th><th style="width:33%">What to say</th><th>Why it is true (evidence)</th></tr></thead><tbody>
${meaningRows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td><i>${r[2]}</i></td><td class="small">${r[3]}</td></tr>`).join('')}
</tbody></table>
<div class="callout say"><b>The one-minute summary to open with</b>"We tested ProShop, an open-source MERN shop, with 131 automated Playwright tests covering registration, the full checkout, admin record changes, unauthorized access, form validation and network failures. We used bypass testing and session-data testing for the negative cases. On the original code, 89 of 219 test runs failed. They traced back to 29 defects, including a request that crashes the server and customers being able to read each other's orders. We fixed all 31 defects we found, and the identical suite now passes 219 of 219, stably over three repeats."</div>

<h2 class="page-break"><span class="num">7</span>Show the before/after comparison</h2>
${fig(figBeforeAfter(), 'Option A uses the results saved in the repository; Option B reproduces them live from the original code, which is its own commit (0a62a48).')}
<p><b>Option B, step by step</b> (run from the project folder; it uses ports 5056/27028/5098, so it can run next to the fixed shop):</p>
<pre class="term"><span class="cmd">git worktree add ../proshop-original 0a62a48</span>
<span class="cmd">ln -s "$PWD/app/node_modules" ../proshop-original/app/node_modules</span>
<span class="cmd">ln -s "$PWD/app/frontend/node_modules" ../proshop-original/app/frontend/node_modules</span>
<span class="cmd">(cd ../proshop-original/app/frontend && npx react-scripts build)</span>
<span class="cmd">APP_DIR=../proshop-original/app APP_PORT=5056 MONGO_PORT=27028 PAYPAL_STUB_PORT=5098 \\</span>
<span class="cmd">  npx playwright test --project=api --project=chromium --project=webkit</span>
<span class="dim">…</span>
  <span class="bad">89 failed</span>
  <span class="ok">131 passed</span> <span class="dim">(130 tests + the setup step)</span></pre>
<p>To show a <b>single</b> defect live, add a filter: <code>-g "TC-UA-04"</code> (IDOR), <code>-g "TC-NET-04"</code> (checkout crash) or <code>-g "TC-BR-05"</code> ($33.00 cannot be paid). Then run the same filter without the <code>APP_DIR…</code> part to show it passing on the fixed app. Remove the extra folder afterwards with <code>git worktree remove ../proshop-original</code>.</p>
<div class="grid2">
  ${shot('orig-ua04-idor-crop.png', '<b>TC-UA-04 on the original app</b>: another customer\'s name, email and address are visible.')}
  ${shot('fixed-ua04-crop.png', '<b>TC-UA-04 on the fixed app</b>: "Order not found" (the server answers 404).')}
</div>

<h2 class="page-break"><span class="num">8</span>Postman / Newman</h2>
<p>The Postman collection repeats the most important API checks with a second, independent tool. Start the shop, then run it:</p>
<pre class="term"><span class="cmd">$ npm run app:start</span>        <span class="dim"># terminal 1</span>
<span class="cmd">$ npm run postman</span>          <span class="dim"># terminal 2</span>
❏ 1 Setup (admin creates a test product)
  <span class="ok">✓</span>  200 OK
  <span class="ok">✓</span>  is admin
  <span class="ok">✓</span>  session cookie issued
❏ 2 Registration and authentication
  <span class="ok">✓</span>  201 Created
  <span class="ok">✓</span>  isAdmin parameter ignored
<span class="dim">…</span>
${esc(newmanTable)}</pre>
<p><b>Expected:</b> 23 requests and 35 assertions, 0 failed. Against the original app, 13 assertions fail: the same defects Playwright found. To see that, start the original code with <code>APP_DIR=../proshop-original/app APP_PORT=5056 MONGO_PORT=27028 PAYPAL_STUB_PORT=5098 npm run app:start</code> (after the Option B setup in section 7), then run <code>npm run postman -- --env-var baseUrl=http://localhost:5056</code>. To use the Postman app instead, import <code>postman/ProShop-API-bypass.postman_collection.json</code> and <code>postman/local.postman_environment.json</code>, then "Run collection".</p>
<div class="callout say"><b>What to say</b>"Postman confirms the API-level findings with a tool independent of Playwright: 35 of 35 checks pass on the fixed server, and 13 fail on the original one."</div>

<h2><span class="num">9</span>Build the PDF for submission</h2>
<p>The brief wants one PDF named with your roll numbers. The report is generated from the saved results, so its numbers always match them:</p>
<pre class="term"><span class="cmd">ROLL_NUMBERS="IMT2023001_IMT2023002" \\</span>
<span class="cmd">TEAM="Name One (IMT2023001), Name Two (IMT2023002)" \\</span>
<span class="cmd">REPO_URL="https://github.com/your-user/your-repo" \\</span>
<span class="cmd">npm run report:pdf</span>
Report written to docs/IMT2023001_IMT2023002_CSE731_Project_Report.pdf</pre>
<ul>
  <li>Open the PDF and check the cover: team names, roll numbers and the repository link.</li>
  <li>If you run the Firefox project and want it in the report, archive that run first (<code>node scripts/archive-results.mjs final</code>), then rebuild.</li>
  <li>Upload the single PDF. The repository link inside it must be public, or shared with the instructor.</li>
</ul>

<h2 class="page-break"><span class="num">10</span>A ten-minute demo</h2>
${fig(figDemo(), 'A ten-minute demo plan. Run the full suite once before the demo so the HTML report is ready; during the demo, run one test with --headed so the audience sees the browser move.')}
<table><thead><tr><th style="width:15%">Time</th><th style="width:40%">Do</th><th>Say</th></tr></thead><tbody>
<tr><td>0-2 min</td><td><code>npm run app:start</code>; sign in as john@email.com; add a product; check out; place the order</td><td>"This is ProShop, an open-source MERN shop: React in the browser, Express on the server, MongoDB underneath. This checkout is the critical workflow our tests protect."</td></tr>
<tr><td>2-4 min</td><td><code>npx playwright test -g "TC-WF-01" --project=chromium --headed</code></td><td>"Playwright is now doing what I just did by hand. It registers, searches, buys two items, then checks the totals against our oracle and reads the order back from the database."</td></tr>
<tr><td>4-6 min</td><td><code>npm run test:report</code>; show 220/220; open one test; open its trace</td><td>"The full suite of 219 tests passes on the fixed app in Chromium and WebKit. Each test records its steps; the trace lets us replay any test."</td></tr>
<tr><td>6-8 min</td><td><code>node scripts/summarize-results.mjs reports/baseline/results.json</code>; show the IDOR and crash screenshots (Guide 1, sections 10-11)</td><td>"On the original code, 89 runs failed. For example, one customer could read another's address, and a dropped connection crashed the checkout page. Each failure became a bug report and a fix."</td></tr>
<tr><td>8-10 min</td><td><code>npm run postman</code>; take questions</td><td>"A second tool, Postman, confirms the API findings: 35 of 35 checks pass now, 13 failed before."</td></tr>
</tbody></table>

<h2 class="page-break"><span class="num">11</span>Troubleshooting</h2>
${fig(figTrouble(), 'Where to look when something goes wrong. Start at the top and follow the first question that matches.')}
<table class="compact"><thead><tr><th style="width:34%">Symptom</th><th style="width:30%">Likely cause</th><th>Fix</th></tr></thead><tbody>
<tr><td><code>npm ci</code> fails with "lock file not in sync"</td><td>an edited package.json</td><td>run <code>git checkout app/package-lock.json app/package.json</code>, then setup again</td></tr>
<tr><td><code>EADDRINUSE: address already in use</code>, or "[test-env] backend failed to start … Port 5055 is already in use"</td><td>another program (often an <code>app:start</code> in another terminal or folder) holds port 5055, 5099 or 27027</td><td>stop it (Ctrl + C in its terminal), or use other ports: <code>APP_PORT=5060 MONGO_PORT=27030 PAYPAL_STUB_PORT=5096 npm test</code></td></tr>
<tr><td>"app/frontend/build is missing. Run \`npm run setup\` first."</td><td>the shop's web pages were not built</td><td><code>node scripts/setup.mjs</code>, or only <code>(cd app/frontend && npm run build)</code></td></tr>
<tr><td>"Executable doesn't exist" for a browser</td><td>browsers not downloaded</td><td><code>npx playwright install chromium firefox webkit</code></td></tr>
<tr><td>The very first setup or start is slow</td><td>a MongoDB server binary and the browsers are being downloaded</td><td>wait; both are cached afterwards (internet needed once)</td></tr>
<tr><td><code>DeprecationWarning: The \`punycode\` module is deprecated</code></td><td>a message from an old library inside ProShop</td><td>harmless, ignore it</td></tr>
<tr><td>Results differ from <code>reports/final</code></td><td>you changed app code, or an old shop from another folder was reused</td><td>stop other shops; <code>git status</code> to see changes</td></tr>
<tr><td>Newman: every request fails</td><td>the shop is not running</td><td>start <code>npm run app:start</code> first</td></tr>
</tbody></table>

<h2 class="page-break"><span class="num">12</span>Viva questions and answers</h2>
<p>Short, accurate answers to questions examiners often ask about a project like this. Say them in your own words, and point to the evidence where you can.</p>
${qa.map(([q, a]) => `<div class="card" style="margin-bottom:2.6mm"><h4>${esc(q)}</h4><p class="small" style="margin:0">${esc(a)}</p></div>`).join('')}

<h2 class="page-break"><span class="num">13</span>Command cheat sheet</h2>
<table><thead><tr><th style="width:52%">Command</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>node scripts/setup.mjs</code></td><td>install everything (once)</td></tr>
<tr><td><code>npm run app:start</code></td><td>start the shop on http://localhost:5055 (Ctrl + C to stop)</td></tr>
<tr><td><code>npm test</code></td><td>run all tests in all browsers</td></tr>
<tr><td><code>npx playwright test --project=api --project=chromium --project=webkit</code></td><td>the 219 tests in the saved results</td></tr>
<tr><td><code>npm run test:chromium</code></td><td>API + Chromium only</td></tr>
<tr><td><code>npx playwright test --grep @session</code></td><td>one technique by tag</td></tr>
<tr><td><code>npx playwright test -g "TC-UA-04" --project=chromium --headed</code></td><td>one test, visible browser</td></tr>
<tr><td><code>npx playwright test --ui</code></td><td>interactive test window</td></tr>
<tr><td><code>npx playwright test --repeat-each=3</code></td><td>stability check</td></tr>
<tr><td><code>npm run test:report</code></td><td>open the HTML report of the last run</td></tr>
<tr><td><code>node scripts/summarize-results.mjs [file]</code></td><td>pass/fail counts per browser and per suite</td></tr>
<tr><td><code>node scripts/archive-results.mjs final</code></td><td>save the last run into reports/final (local paths removed)</td></tr>
<tr><td><code>npm run postman</code></td><td>run the Postman collection with Newman (shop must be running)</td></tr>
<tr><td><code>ROLL_NUMBERS=… TEAM=… REPO_URL=… npm run report:pdf</code></td><td>build the submission PDF</td></tr>
<tr><td><code>npm run guides</code></td><td>rebuild these two guides</td></tr>
</tbody></table>
</body></html>`;

export async function buildRunGuide(outDir) {
  const out = path.join(outDir, 'Guide-2-Run-and-Results.pdf');
  fs.writeFileSync(path.join(outDir, 'guide-2.html'), html);
  await renderPdf(html, out, 'Guide 2 · Running the project and reading the results');
  return out;
}
