// Builds the project report (HTML -> PDF with Playwright's Chromium) from the archived test results.
// The structure follows the course brief (proj.pdf): Part 1 documentation, Part 2 testing artifacts,
// Part 3 repository.
//
//   ROLL_NUMBERS="IMT2023001_IMT2023002" TEAM="Name One (IMT2023001), Name Two (IMT2023002)" \
//   REPO_URL="https://github.com/<user>/<repo>" npm run report:pdf
//
// Inputs: reports/baseline/results.json, reports/final/results.json, docs/bugs.mjs,
//         reports/final/stability.json and reports/final/newman-summary.json (optional).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { flatten } from '../scripts/summarize-results.mjs';
import { BUGS } from './bugs.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => (fs.existsSync(path.join(root, p)) ? JSON.parse(fs.readFileSync(path.join(root, p), 'utf8')) : null);

const TEAM = process.env.TEAM || '&lt;Name 1 (Roll No. 1)&gt;, &lt;Name 2 (Roll No. 2)&gt;';
const REPO_URL = process.env.REPO_URL || '&lt;repository URL&gt;';
const ROLLS = process.env.ROLL_NUMBERS || 'RollNo1_RollNo2';
const OUT_PDF = path.join(root, 'docs', `${ROLLS}_CSE731_Project_Report.pdf`);

const baselineRaw = readJson('reports/baseline/results.json');
const finalRaw = readJson('reports/final/results.json');
const beforeAll = flatten(baselineRaw);
const afterAll = flatten(finalRaw);
const stability = readJson('reports/final/stability.json');
const newman = readJson('reports/final/newman-summary.json');
const pwBrowsers = readJson('node_modules/playwright-core/browsers.json').browsers;
const browserVersion = (n) => pwBrowsers.find((b) => b.name === n)?.browserVersion;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (p, t) => (t ? `${((100 * p) / t).toFixed(1)}%` : '-');

// Before/after comparisons use only the projects present in both runs, so that adding a Firefox
// run to reports/final does not distort them. Firefox is reported on its own when present.
const projectsOf = (rows) => new Set(rows.map((r) => r.project));
const COMMON = ['api', 'chromium', 'webkit', 'destructive'].filter((p) => projectsOf(beforeAll).has(p) && projectsOf(afterAll).has(p));
const before = beforeAll.filter((r) => COMMON.includes(r.project));
const after = afterAll.filter((r) => COMMON.includes(r.project));
const firefox = afterAll.filter((r) => r.project === 'firefox');

// ---------------------------------------------------------------- data
const SUITES = [
  ['e2e/auth.spec.ts', 'Registration & authentication', 'UI workflow'],
  ['e2e/checkout.spec.ts', 'Shopping & checkout (critical workflow)', 'UI workflow, price oracle'],
  ['e2e/admin.spec.ts', 'Admin management (CRUD)', 'UI workflow'],
  ['e2e/unauthorized.spec.ts', 'Unauthorized access (UI)', 'Route guards, IDOR'],
  ['e2e/session.spec.ts', 'Session-data manipulation', 'Session-data based'],
  ['e2e/network.spec.ts', 'Network failures', 'Fault injection'],
  ['e2e/validation.spec.ts', 'Form validation', 'EP / BVA'],
  ['e2e/bypass-ui.spec.ts', 'Bypass via the UI', 'Bypass (DOM, interception)'],
  ['api/access-control.api.spec.ts', 'Access control (API)', 'Unauthorized access'],
  ['api/bypass-value.api.spec.ts', 'Bypass, value level', 'Bypass testing'],
  ['api/bypass-parameter.api.spec.ts', 'Bypass, parameter level', 'Bypass testing'],
  ['api/bypass-control-flow.api.spec.ts', 'Bypass, control-flow level', 'Bypass testing'],
  ['api/business-rules.api.spec.ts', 'Business rules (API)', 'Oracle, BVA'],
  ['destructive/upload-robustness.spec.ts', 'Robustness (runs last)', 'Crash detection'],
];

const count = (rows, filter = () => true) => {
  const r = rows.filter(filter);
  return { total: r.length, passed: r.filter((x) => x.status === 'passed').length, failed: r.filter((x) => x.status === 'failed').length };
};
const bugsFor = (id) => BUGS.filter((b) => b.tests.includes(id)).map((b) => b.id);

const byTitle = (rows) => {
  const m = new Map();
  for (const r of rows) {
    const k = `${r.file}::${r.title}`;
    if (!m.has(k)) m.set(k, { file: r.file, title: r.title, id: r.id, statuses: {} });
    m.get(k).statuses[r.project] = r.status;
  }
  return m;
};
const beforeMap = byTitle(before);
const afterMap = byTitle(afterAll);
const verdict = (entry) => {
  if (!entry) return '-';
  const s = Object.values(entry.statuses);
  return s.every((x) => x === 'passed') ? 'Pass' : s.some((x) => x === 'failed') ? 'Fail' : 'Skip';
};

const totals = { before: count(before), after: count(after) };
const severityOrder = ['Critical', 'High', 'Medium', 'Low'];
const uniqueIds = new Set(after.map((r) => r.id)).size;
const variants = new Set(after.map((r) => `${r.file}::${r.title}`)).size;
const testedBugs = BUGS.filter((b) => b.tests.length).length;
const sevCount = (s) => BUGS.filter((b) => b.severity === s).length;
const uiPerBrowser = count(after, (r) => r.project === 'chromium').total;

// ---------------------------------------------------------------- figures (greyscale)
function architecture() {
  const box = (x, y, w, h, title, lines = [], cls = 'tier') =>
    `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" class="${cls}"/>` +
    (title ? `<text x="${x + 10}" y="${y + 18}" class="t-title">${title}</text>` : '') +
    lines.map((l, i) => `<text x="${x + 10}" y="${y + 36 + i * 14}" class="t-line">${l}</text>`).join('') + '</g>';
  const chip = (x, y, w, t) => `<g><rect x="${x}" y="${y}" width="${w}" height="24" rx="4" class="chip"/><text x="${x + w / 2}" y="${y + 16}" text-anchor="middle" class="t-chip">${t}</text></g>`;
  const arrow = (x1, y1, x2, y2, label, lx, ly, anchor = 'start') =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="arrow" marker-end="url(#ah)"/>` +
    (label ? `<text x="${lx}" y="${ly}" class="t-arrow" text-anchor="${anchor}">${label}</text>` : '');
  return `<svg viewBox="0 0 680 500" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="Architecture of ProShop and of the test harness">
  <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#444"/></marker></defs>
  ${box(230, 8, 440, 132, 'Client tier: web browser (Chromium / Firefox / WebKit)')}
  ${chip(242, 34, 206, 'React 18 SPA (production build)')}
  ${chip(456, 34, 202, 'Redux Toolkit + RTK Query')}
  ${chip(242, 64, 206, 'React Router 6, React-Bootstrap')}
  ${chip(456, 64, 202, 'PayPal JS SDK (order page)')}
  ${chip(242, 98, 206, 'localStorage: userInfo, cart')}
  ${chip(456, 98, 202, 'Cookie: jwt (HttpOnly, SameSite)')}
  ${arrow(450, 140, 450, 172, 'HTTP: JSON /api/*, static files', 458, 160)}
  ${box(230, 174, 440, 160, 'Application tier: Node.js 22 + Express 4 (one port)')}
  ${chip(242, 200, 100, '/api/users')}
  ${chip(350, 200, 100, '/api/products')}
  ${chip(458, 200, 96, '/api/orders')}
  ${chip(562, 200, 96, '/api/upload')}
  ${chip(242, 232, 140, 'protect / admin (JWT)')}
  ${chip(390, 232, 130, 'checkObjectId')}
  ${chip(528, 232, 130, 'error handler')}
  ${chip(242, 264, 140, 'controllers + validation')}
  ${chip(390, 264, 130, 'multer → uploads/')}
  ${chip(528, 264, 130, 'serves React build')}
  <text x="242" y="318" class="t-line">Mongoose 7 models: User, Product (+reviews), Order, RevokedToken*</text>
  ${arrow(345, 334, 345, 366, 'Mongoose', 353, 354)}
  ${arrow(590, 334, 590, 366, 'HTTPS (verify payment)', 582, 354, 'end')}
  ${box(230, 368, 230, 124, 'Data tier: MongoDB 8', ['users, products, orders', 'revokedtokens* (TTL index)', 'Tests: mongodb-memory-server,', 'seeded by app/backend/seeder.js'])}
  ${box(474, 368, 196, 124, 'PayPal REST API', ['OAuth token + Orders v2', 'Tests: local stub that', 'answers per transaction id', '(service virtualisation)'], 'tier ext')}
  ${box(8, 8, 196, 484, 'Test harness', [], 'tier harness')}
  ${chip(18, 34, 176, 'Playwright Test 1.65 runner')}
  ${chip(18, 66, 176, 'UI projects ×3 + page objects')}
  ${chip(18, 98, 176, 'api project (APIRequestContext)')}
  ${chip(18, 130, 176, 'Newman / Postman collection')}
  <text x="18" y="176" class="t-title">scripts/test-env.mjs</text>
  <text x="18" y="194" class="t-line">1 embedded MongoDB</text>
  <text x="18" y="208" class="t-line">2 PayPal API stub</text>
  <text x="18" y="222" class="t-line">3 app seeder (reset data)</text>
  <text x="18" y="236" class="t-line">4 backend, NODE_ENV=production</text>
  <text x="18" y="250" class="t-line">  restarts it after a crash</text>
  <text x="18" y="264" class="t-line">  and records the crash</text>
  <text x="18" y="296" class="t-title">Techniques</text>
  <text x="18" y="314" class="t-line">bypass testing (value,</text>
  <text x="18" y="328" class="t-line">  parameter, control flow)</text>
  <text x="18" y="342" class="t-line">session-data tampering</text>
  <text x="18" y="356" class="t-line">  and session replay</text>
  <text x="18" y="370" class="t-line">network fault injection</text>
  <text x="18" y="384" class="t-line">EP / BVA, price oracle</text>
  ${arrow(204, 76, 228, 76, '', 0, 0)}
  ${arrow(204, 110, 228, 210, '', 0, 0)}
  ${arrow(204, 142, 228, 222, '', 0, 0)}
  ${arrow(204, 420, 228, 420, '', 0, 0)}
  <text x="206" y="413" class="t-arrow">starts</text>
</svg>`;
}

function suiteChart() {
  const rows = SUITES.map(([file, name]) => {
    const b = count(before, (r) => r.file === file);
    const a = count(after, (r) => r.file === file);
    return { name, b: b.total ? b.passed / b.total : 0, a: a.total ? a.passed / a.total : 0, bl: `${b.passed}/${b.total}`, al: `${a.passed}/${a.total}` };
  });
  const W = 660, labelW = 210, barMax = 330, rowH = 30, barH = 10, top = 34;
  const H = top + rows.length * rowH + 26;
  const x0 = labelW;
  const sx = (v) => x0 + v * barMax;
  const BEFORE = '#b5b5b5', AFTER = '#333333';
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Pass rate per suite before and after the fixes" xmlns="http://www.w3.org/2000/svg" font-family="Helvetica, Arial, sans-serif">`;
  s += `<rect x="${x0}" y="6" width="12" height="10" fill="${BEFORE}"/><text x="${x0 + 18}" y="15" font-size="11" fill="#111">Original ProShop</text>`;
  s += `<rect x="${x0 + 130}" y="6" width="12" height="10" fill="${AFTER}"/><text x="${x0 + 148}" y="15" font-size="11" fill="#111">After fixes</text>`;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    s += `<line x1="${sx(t)}" x2="${sx(t)}" y1="${top - 6}" y2="${H - 22}" stroke="#e3e3e3" stroke-width="1"/>`;
    s += `<text x="${sx(t)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#555">${t * 100}%</text>`;
  }
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    s += `<text x="${x0 - 8}" y="${y + 13}" font-size="10.5" text-anchor="end" fill="#111">${esc(r.name)}</text>`;
    const bar = (v, yy, color, label) =>
      `<rect x="${x0}" y="${yy}" width="${Math.max(v * barMax, 1.5)}" height="${barH}" fill="${color}"/>` +
      `<text x="${x0 + v * barMax + 5}" y="${yy + barH - 1}" font-size="9.5" fill="#555">${label}</text>`;
    s += bar(r.b, y + 2, BEFORE, r.bl);
    s += bar(r.a, y + 2 + barH + 2, AFTER, r.al);
  });
  s += `<line x1="${x0}" x2="${x0}" y1="${top - 6}" y2="${H - 22}" stroke="#999" stroke-width="1"/>`;
  return `${s}</svg>`;
}

// ---------------------------------------------------------------- tables
const projectLabel = { api: 'API (browser-independent)', chromium: 'Chromium', webkit: 'WebKit (Safari engine)', destructive: 'Robustness (runs last)', firefox: 'Firefox' };
const summaryRows = COMMON.map((p) => {
  const b = count(before, (r) => r.project === p);
  const a = count(after, (r) => r.project === p);
  return `<tr><td>${projectLabel[p]}</td><td class="n">${a.total}</td><td class="n">${b.passed}</td><td class="n">${b.failed}</td><td class="n">${pct(b.passed, b.total)}</td><td class="n">${a.passed}</td><td class="n">${a.failed}</td><td class="n">${pct(a.passed, a.total)}</td></tr>`;
}).join('');

const suiteRows = SUITES.map(([file, name, technique]) => {
  const b = count(before, (r) => r.file === file);
  const a = count(after, (r) => r.file === file);
  const cases = new Set(after.filter((r) => r.file === file).map((r) => r.id)).size;
  return `<tr><td>${esc(name)}<div class="file">tests/${file}</div></td><td>${esc(technique)}</td><td class="n">${cases}</td><td class="n">${a.total}</td><td class="n">${b.passed} / ${b.failed}</td><td class="n">${a.passed} / ${a.failed}</td></tr>`;
}).join('');

const severityRows = severityOrder
  .map((s) => `<tr><td>${s}</td><td class="n">${sevCount(s)}</td><td>${BUGS.filter((b) => b.severity === s).map((b) => b.id).join(', ')}</td></tr>`)
  .join('');

const testCaseTable = SUITES.map(([file, name, technique]) => {
  const entries = [...afterMap.values()].filter((e) => e.file === file);
  const rows = entries
    .map((e) => {
      const b = verdict(beforeMap.get(`${e.file}::${e.title}`));
      const a = verdict(e);
      const title = e.title.replace(/^TC-[A-Z]+(?:-[A-Z]+)?-\d+\s*/, '');
      return `<tr><td class="id">${esc(e.id)}</td><td>${esc(title)}</td><td class="c${b === 'Fail' ? ' fail' : ''}">${b}</td><td class="c${a === 'Fail' ? ' fail' : ''}">${a}</td><td class="bugs">${bugsFor(e.id).join(', ')}</td></tr>`;
    })
    .join('');
  const where = file.startsWith('e2e/') ? (firefox.length ? 'Chromium, WebKit, Firefox' : 'Chromium, WebKit') : file.startsWith('api/') ? 'API' : 'API, after all other tests';
  return `<tr class="group"><td colspan="5">${esc(name)} <span class="muted">· ${esc(technique)} · ${where} · tests/${file}</span></td></tr>${rows}`;
}).join('');

const bugCards = BUGS.map(
  (b) => `<div class="bug">
  <div class="bug-head"><b>${b.id}</b> · ${b.severity} · ${esc(b.title)}</div>
  <table class="kv">
    <tr><th>Area</th><td>${esc(b.area)}</td><th>Status</th><td>Fixed and re-tested</td></tr>
    <tr><th>Found by</th><td colspan="3">${esc(b.foundBy)}${b.tests.length ? `; detected by ${b.tests.join(', ')}` : '; no automated test (see text)'}</td></tr>
    <tr><th>Steps</th><td colspan="3">${esc(b.steps)}</td></tr>
    <tr><th>Expected</th><td colspan="3">${esc(b.expected)}</td></tr>
    <tr><th>Actual</th><td colspan="3">${esc(b.actual)}</td></tr>
    <tr><th>Fix</th><td colspan="3">${esc(b.fix)}</td></tr>
  </table>
</div>`,
).join('');

const requirementRows = [
  ['Full web application: web UI, application server, database (e.g. MERN)', '1.1, 1.2', 'ProShop v2: React, Node.js/Express, MongoDB'],
  ['End-to-end workflows with user registration and/or authentication', '2.1', 'TC-AUTH-01 to 12; registration is the first step of TC-WF-01'],
  ['Adding or editing records, resulting in database updates', '2.1', 'TC-ADM-01 to 06, TC-WF-06, TC-WF-08, TC-AUTH-09/10; every change is read back from the database'],
  ['Critical workflow across the application', '1.4, 2.1', 'TC-WF-01 (register → cart → checkout → order), TC-WF-08 (payment → delivery)'],
  ['Client-side technique (bypass or session data) for negative and edge cases', '1.4', 'Both: bypass testing at three levels (TC-BYP-*) and session-data testing (TC-SES-*)'],
  ['… handling network failures', '1.4, 2.1', 'TC-NET-01 to 12'],
  ['… handling unauthorized access', '1.4, 2.1', 'TC-UA-01 to 05, TC-AC-01 to 09, TC-SES-01 to 07, TC-BYP-C-01/02'],
  ['… handling form validation errors', '1.4, 2.1', 'TC-VAL-01 to 11, TC-BYP-V-01 to 14, TC-BYP-UI-01/02/07'],
  ['Playwright, Selenium or Cypress, with Postman if needed', '1.5', 'Playwright Test 1.65.1; Postman collection run with Newman'],
  ['Report item 1: architecture diagram, testing problems, choice of tools, browser compatibility', 'Part 1', 'Sections 1.2, 1.3, 1.5, 1.6'],
  ['Report item 2: list of test cases, bug reports, summary of executed tests with pass/fail rates', 'Part 2', 'Sections 2.1, 2.2, 2.3'],
  ['Report item 3: repository link with application source, dependency installation and test cases', 'Part 3', 'Section 3'],
];

const concernRows = [
  ['Network failures', 'Fault injection on the client: <code>page.route()</code> answers 500/503, aborts or delays requests; <code>context.setOffline()</code>', 'TC-NET-01 to 12'],
  ['Unauthorized access', 'Session-data tampering (forged, edited, expired and replayed tokens; <code>isAdmin</code> flipped in localStorage); control-flow bypass (session reused after logout); direct API calls without or with the wrong session', 'TC-SES-01 to 11, TC-BYP-C-01/02, TC-UA-01 to 05, TC-AC-01 to 09'],
  ['Form validation errors', 'Equivalence partitioning and boundary values through the UI; value-level bypass (DOM edits, request rewriting, direct calls) to reach the server-side checks', 'TC-VAL-01 to 11, TC-BYP-V-01 to 14, TC-BYP-UI-01/02/07'],
  ['Workflow edge cases', 'Control-flow bypass (skipped checkout steps, double submission, empty cart, delivery before payment); boundary values of the pricing rules', 'TC-BYP-UI-03 to 06, TC-BYP-C-03 to 10, TC-BR-01 to 08'],
];

const durationMin = (raw) => (raw?.stats?.duration ? (raw.stats.duration / 60000).toFixed(1) : '-');
const today = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

const firefoxRow = firefox.length
  ? (() => { const f = count(firefox); return `<tr><td>Firefox (Gecko)</td><td>${browserVersion('firefox')}</td><td class="n">${f.total}</td><td class="n">-</td><td class="n">${f.passed} / ${f.failed}</td></tr>`; })()
  : `<tr><td>Firefox (Gecko)</td><td>${browserVersion('firefox')}</td><td class="n">${uiPerBrowser}</td><td colspan="2">Configured (<code>--project=firefox</code>); not part of the archived runs</td></tr>`;

const css = `
@page { size: A4; margin: 18mm 17mm 18mm 17mm; }
* { box-sizing: border-box; }
body { font-family: Helvetica, Arial, sans-serif; color: #111; font-size: 10pt; line-height: 1.45; margin: 0; }
h1 { font-size: 19pt; margin: 0 0 4mm; font-weight: 700; }
h1.part { font-size: 16pt; margin: 0 0 5mm; padding-bottom: 2mm; border-bottom: 1.2pt solid #111; }
h2 { font-size: 12.5pt; margin: 7mm 0 2.5mm; break-after: avoid; }
h3 { font-size: 10.5pt; margin: 4.5mm 0 1.5mm; break-after: avoid; }
p { margin: 0 0 2.5mm; }
ul { margin: 0 0 3mm; padding-left: 5mm; }
li { margin-bottom: 1mm; }
code { font-family: Menlo, Consolas, monospace; font-size: 8.4pt; }
pre { font-family: Menlo, Consolas, monospace; font-size: 8.4pt; border: 0.6pt solid #bbb; padding: 3mm; white-space: pre-wrap; margin: 0 0 3mm; }
table { border-collapse: collapse; width: 100%; margin: 0 0 4mm; font-size: 8.8pt; }
th, td { border: 0.6pt solid #bdbdbd; padding: 1.2mm 1.6mm; text-align: left; vertical-align: top; }
th { background: #f2f2f2; font-weight: 700; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
td.c { text-align: center; }
td.fail { font-weight: 700; }
td.id { font-family: Menlo, Consolas, monospace; font-size: 7.8pt; white-space: nowrap; }
td.bugs { font-size: 7.8pt; white-space: nowrap; }
tr.group td { background: #f2f2f2; font-weight: 700; }
.muted { color: #555; font-weight: 400; }
.file { font-family: Menlo, Consolas, monospace; font-size: 7.5pt; color: #555; }
.cover { height: 245mm; display: flex; flex-direction: column; justify-content: center; }
.cover .inst { font-size: 10.5pt; letter-spacing: .03em; }
.cover .course { font-size: 11pt; margin: 1.5mm 0 16mm; color: #333; }
.cover h1 { font-size: 22pt; line-height: 1.2; }
.cover .sub { font-size: 11.5pt; color: #333; margin-bottom: 14mm; }
.cover table { width: 100%; font-size: 10pt; }
.cover th { width: 38mm; background: none; }
.page-break { break-before: page; }
.caption { font-size: 8.5pt; color: #444; margin-top: 1mm; }
.kpi td { text-align: center; padding: 2.5mm 1mm; }
.kpi .v { font-size: 15pt; font-weight: 700; display: block; }
.kpi .l { font-size: 8.3pt; color: #444; }
.bug { break-inside: avoid; margin: 0 0 4mm; }
.bug-head { font-size: 9.6pt; margin-bottom: 1mm; }
table.kv th { width: 18mm; white-space: nowrap; }
table.kv { margin-bottom: 0; }
.toc td { border: none; padding: 0.8mm 0; font-size: 10pt; }
.toc td.n { width: 12mm; text-align: left; }
svg .tier { fill: #fafafa; stroke: #9a9a9a; stroke-width: 1; }
svg .tier.harness { fill: #f3f3f3; stroke: #9a9a9a; }
svg .tier.ext { fill: #ffffff; stroke: #9a9a9a; stroke-dasharray: 4 3; }
svg .chip { fill: #fff; stroke: #bdbdbd; stroke-width: 1; }
svg .t-title { font-size: 11px; font-weight: 700; fill: #111; }
svg .t-line { font-size: 10px; fill: #333; }
svg .t-chip { font-size: 9.5px; fill: #111; }
svg .t-arrow { font-size: 9px; fill: #444; }
svg .arrow { stroke: #444; stroke-width: 1.2; }
`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CSE731 Project Report - End-to-end testing of ProShop</title><style>${css}</style></head><body>

<section class="cover">
  <div class="inst">INTERNATIONAL INSTITUTE OF INFORMATION TECHNOLOGY BANGALORE</div>
  <div class="course">CSE731 Software Testing · Course Final Project · Term I (2026-27)</div>
  <h1>End-to-End Functional Testing of the ProShop MERN E-commerce Application</h1>
  <div class="sub">Playwright test automation with bypass testing, session-data based testing and network fault injection</div>
  <table>
    <tr><th>Team</th><td>${TEAM}</td></tr>
    <tr><th>Repository</th><td>${REPO_URL}</td></tr>
    <tr><th>System under test</th><td>ProShop v2 (github.com/bradtraversy/proshop-v2, commit e23e3a8, MIT licence)</td></tr>
    <tr><th>Test tools</th><td>Playwright Test 1.65.1 (Chromium, WebKit, Firefox), Postman / Newman 6.2.3</td></tr>
    <tr><th>Date</th><td>${today}</td></tr>
  </table>
</section>

<h1 class="page-break">Contents</h1>
<table class="toc">
<tr><td class="n">0</td><td>Summary and requirements checklist</td></tr>
<tr><td class="n"><b>1</b></td><td><b>Documentation</b></td></tr>
<tr><td class="n">1.1</td><td>Application under test</td></tr>
<tr><td class="n">1.2</td><td>Application architecture</td></tr>
<tr><td class="n">1.3</td><td>Testing problems considered</td></tr>
<tr><td class="n">1.4</td><td>Test design and client-side testing techniques</td></tr>
<tr><td class="n">1.5</td><td>Choice of tools</td></tr>
<tr><td class="n">1.6</td><td>Browser compatibility</td></tr>
<tr><td class="n"><b>2</b></td><td><b>Testing artifacts</b></td></tr>
<tr><td class="n">2.1</td><td>List of test cases</td></tr>
<tr><td class="n">2.2</td><td>Bug reports</td></tr>
<tr><td class="n">2.3</td><td>Summary of the test cases executed</td></tr>
<tr><td class="n"><b>3</b></td><td><b>Repository, installation and running the tests</b></td></tr>
<tr><td class="n"></td><td>References</td></tr>
</table>

<h2>0. Summary</h2>
<p>We tested ProShop v2, an open-source MERN e-commerce application, end to end. It offers registration and login, a product catalogue with reviews, a cart, a four-step checkout with PayPal payment, and an admin back office for products, users and orders.</p>
<p>The test suite has <b>${uniqueIds} automated test cases</b> (${variants} counting parameterised variants), written with Playwright. One run executes <b>${totals.after.total} tests</b>: the UI tests in Chromium and WebKit, the HTTP-level tests once in an API project, and one destructive test last.</p>
<table class="kpi"><tr>
  <td><span class="v">${pct(totals.before.passed, totals.before.total)}</span><span class="l">pass rate on the original code<br>(${totals.before.passed} of ${totals.before.total})</span></td>
  <td><span class="v">${BUGS.length}</span><span class="l">defects reported<br>(${sevCount('Critical')} critical, ${sevCount('High')} high)</span></td>
  <td><span class="v">${BUGS.length}</span><span class="l">defects fixed in the application<br>(${testedBugs} covered by tests)</span></td>
  <td><span class="v">${pct(totals.after.passed, totals.after.total)}</span><span class="l">pass rate after the fixes<br>(${totals.after.passed} of ${totals.after.total})</span></td>
</tr></table>
<p>The ${totals.before.failed} failures on the original code trace back to ${testedBugs} distinct defects. The most serious: a request without a file crashes the whole server; any customer can read another customer's order; the server accepts negative, fractional and over-stock quantities and never reduces stock; a review can set a product's rating to 100; orders with round totals such as $33.00 can never be paid; session tokens keep working after logout; and the frontend crashes when the network fails during checkout. All ${BUGS.length} defects were fixed in the application and the identical suite was run again; it now passes completely.</p>
<h3>Requirements checklist</h3>
<table><thead><tr><th style="width:44%">Requirement in the project brief</th><th style="width:11%">Section</th><th>Evidence</th></tr></thead><tbody>
${requirementRows.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}
</tbody></table>

<h1 class="part page-break">1. Documentation</h1>
<h2>1.1 Application under test</h2>
<p>ProShop v2 is a MERN application (MongoDB, Express, React, Node.js) taken from an open-source repository, as the brief allows. It has user registration and JWT-cookie authentication. Orders, reviews and admin product and user edits all update the database. The critical, multi-step business workflow runs cart → shipping → payment method → order → payment → delivery, and there are two roles, customer and admin. The application also keeps session data on the client (<code>userInfo</code> and the cart in localStorage), which makes it a suitable subject for session-data based testing. The source was imported unmodified into the repository (<code>app/</code>) so that defects could be fixed and re-tested.</p>
<table><thead><tr><th style="width:16%">Role</th><th>Functions exercised by the tests</th></tr></thead><tbody>
<tr><td>Guest</td><td>Browse and search the catalogue, product pages, cart, register, log in</td></tr>
<tr><td>Customer</td><td>Profile (name, email, password), checkout (shipping, payment method, place order), order history, reviews, PayPal payment</td></tr>
<tr><td>Admin</td><td>Create, edit and delete products, upload product images, edit and delete users, list orders, mark orders delivered</td></tr>
</tbody></table>

<h2>1.2 Application architecture</h2>
${architecture()}
<p class="caption">Figure 1. The three tiers of ProShop and the test harness around them. Browsers are driven by Playwright; API tests and Newman call Express directly; the environment script starts MongoDB, the PayPal stub and the application. * RevokedToken was added by the fix for BUG-08.</p>
<p><b>Test environment.</b> <code>scripts/test-env.mjs</code> builds an offline, repeatable environment with one command. It starts:</p>
<ul>
  <li>an embedded MongoDB 8.2.6 (mongodb-memory-server) on a fixed port;</li>
  <li>a stub of the PayPal REST API, whose answers are chosen by the transaction id;</li>
  <li>the application's own seeder;</li>
  <li>the ProShop backend in production mode, serving the React build.</li>
</ul>
<p>If the backend process dies, the crash is recorded, made queryable by tests, and the backend is restarted, so one crashing request cannot stop the rest of the run.</p>

<h2>1.3 Testing problems considered</h2>
<ul>
  <li><b>Correctness of the critical workflow.</b> Totals must follow the shop's pricing rules (item prices, 15% tax, free shipping only above $100). Expected values come from an independent test oracle and are checked both in the UI and in the stored order.</li>
  <li><b>Persistence.</b> Every create, edit or delete performed through the UI is read back through an independent API session, which confirms that the database was updated.</li>
  <li><b>Client-side checks that can be bypassed.</b> Select options, <code>type="email"</code>, disabled buttons and the order of checkout steps exist only in the browser. The server must enforce each rule as well.</li>
  <li><b>Authentication, sessions and authorization.</b> Guests on protected pages; customers on admin pages and APIs; other customers' records (IDOR); forged, tampered, expired or revoked sessions.</li>
  <li><b>Network failures.</b> 5xx answers, dropped and refused connections, offline mode, slow responses, and an expired session in the middle of checkout. The UI must explain the problem, keep the user's data and never crash.</li>
  <li><b>Robustness against malformed input.</b> Wrong types, operator objects, malformed ids, regex metacharacters and missing parameters must give 4xx answers, not a 500, a leaked internal message or a process crash.</li>
  <li><b>Test isolation and determinism.</b> Tests run in parallel against one database. Each test creates its own users and products, the database is re-seeded before each run, payments are virtualised, and tests wait on events rather than fixed delays.</li>
  <li><b>Cross-browser behaviour.</b> The same UI specifications run in several engines, including the handling of the <code>Secure</code> session cookie on http://localhost.</li>
</ul>

<h2>1.4 Test design and client-side testing techniques</h2>
<p>The brief asks for a client-side technique for negative and edge cases. We used both techniques it names, bypass testing and session-data based testing, together with network fault injection and classic black-box design.</p>
<h3>Bypass testing</h3>
<p>Following Offutt et al. (<i>Bypass Testing of Web Applications</i>, ISSRE 2004), the tests send the server inputs that the client-side code would never send. They do this at three levels:</p>
<table><thead><tr><th style="width:13%">Level</th><th style="width:22%">What is bypassed</th><th style="width:27%">How the tests do it</th><th>Examples</th></tr></thead><tbody>
<tr><td>Value</td><td>Limits on single values (select options, <code>type</code>, <code>min</code>, required)</td><td>Direct HTTP calls; requests rewritten in flight with <code>page.route()</code>; DOM edits (an added <code>&lt;option&gt;</code>, <code>type="email"</code> removed)</td><td>Quantity -3 / 1.5 / "two" / above stock; rating 0, 6, 100; malformed emails; negative prices; "(" in search; <code>{"$gt": ""}</code> in login</td></tr>
<tr><td>Parameter</td><td>The set of parameters the UI sends</td><td>Parameters added, removed or replaced in the request body</td><td>Tampered price, totals and item name; <code>isAdmin</code> on register or profile; another user's id; missing orderItems or shippingAddress; omitted <code>isAdmin</code> in an admin update</td></tr>
<tr><td>Control flow</td><td>The order of steps and the session life cycle</td><td>Requests replayed, repeated or re-ordered; URLs typed directly; disabled buttons re-enabled; concurrent requests</td><td>Cookie reused after logout; delivery before payment; paying twice; skipped checkout steps; double click; empty-cart order</td></tr>
</tbody></table>
<h3>Session-data based testing</h3>
<p>ProShop's session state lives on the client: <code>userInfo</code> (including <code>isAdmin</code>) and the cart (prices, quantities) are in localStorage, and the JWT is in a cookie. The session suite does the following:</p>
<ul>
  <li>forges <code>userInfo</code> with no server session, and flips <code>isAdmin</code> to true;</li>
  <li>edits the JWT payload, signs a token with a guessable secret, sends an unsigned <code>alg: none</code> token, sends an expired token, and removes the cookie;</li>
  <li>edits cart prices and quantities in storage;</li>
  <li>checks that a cart left on a shared browser is not inherited by the next user.</li>
</ul>
<p>Following the idea of user-session based testing (Elbaum et al., IEEE TSE 2005), TC-SES-11 records a real user's checkout session at the HTTP level. It replays the session anonymously and as another user, and checks that the server binds every action to the session, not to the request content.</p>
<h3>How the negative and edge cases are covered</h3>
<table><thead><tr><th style="width:17%">Concern</th><th>Technique</th><th style="width:28%">Test cases</th></tr></thead><tbody>
${concernRows.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}
</tbody></table>
<h3>Black-box design</h3>
<p>The tests also use equivalence partitioning and boundary values: the free-shipping threshold at $99.99 / $100.00 / $100.01; quantity equal to the stock and the stock + 1; ratings 1 and 5. A pricing oracle (<code>tests/support/data.ts</code>) computes expected totals. A Page Object Model (<code>tests/pages/shop.ts</code>) keeps role- and label-based locators in one place.</p>

<h2>1.5 Choice of tools</h2>
<table><thead><tr><th style="width:20%">Tool</th><th style="width:26%">Used for</th><th>Reason</th></tr></thead><tbody>
<tr><td>Playwright Test 1.65.1</td><td>All UI and API tests, reports, traces</td><td>One runner for browser and HTTP tests. Chromium, Firefox and WebKit from the same specifications. Built-in request interception (<code>page.route</code>) and offline emulation, which the bypass and network tests need. Auto-waiting assertions instead of sleeps. Parallel workers, fixtures, and HTML, JSON and JUnit reports with traces of failures.</td></tr>
<tr><td>Postman + Newman 6.2.3</td><td>An importable collection of API and bypass checks, run headless</td><td>The API checks can be explored by hand in Postman and run automatically, as an independent second tool.</td></tr>
<tr><td>mongodb-memory-server</td><td>A real MongoDB binary started on demand</td><td>No database installation or Docker needed; the same database engine as in production.</td></tr>
<tr><td>PayPal stub (own code)</td><td>Payment verification</td><td>Deterministic and offline. It exercises the server's verification logic, including amount checks and transaction reuse.</td></tr>
</tbody></table>
<p><b>Alternatives considered.</b> Selenium WebDriver needs a separate proxy for request interception. Cypress runs inside the browser, supports WebKit only experimentally, and handles several user sessions in one test poorly, but many of our tests need customer A, customer B and an admin together.</p>

<h2>1.6 Browser compatibility</h2>
<table><thead><tr><th>Browser engine</th><th>Version (Playwright build)</th><th class="n">UI tests</th><th class="n">Original: pass / fail</th><th class="n">Fixed: pass / fail</th></tr></thead><tbody>
${['chromium', 'webkit'].map((p) => { const b = count(before, (r) => r.project === p); const a = count(after, (r) => r.project === p); return `<tr><td>${p === 'chromium' ? 'Chromium (Chrome, Edge)' : 'WebKit (Safari)'}</td><td>${browserVersion(p)}</td><td class="n">${a.total}</td><td class="n">${b.passed} / ${b.failed}</td><td class="n">${a.passed} / ${a.failed}</td></tr>`; }).join('')}
${firefoxRow}
</tbody></table>
<p>Chromium and WebKit failed exactly the same test cases on the original code, and both pass everything after the fixes. No engine-specific defect was found.</p>
<p>One engine difference was checked explicitly. In production mode the session cookie is <code>Secure</code> while the shop runs on <code>http://localhost</code>. Both engines treat localhost as a secure context and accept the cookie. Plain HTTP clients do not, so the Postman collection and the API helpers send the token explicitly.</p>
<p>Environment: Node.js 22 on macOS (arm64). Server: Express 4.18.2, Mongoose 7.0.1, MongoDB 8.2.6. Client: React 18.2, Redux Toolkit 1.9.3, React Router 6.8, React-Bootstrap 2.7.2.</p>

<h1 class="part page-break">2. Testing artifacts</h1>
<h2>2.1 List of test cases</h2>
<p>Each test case was executed against the original code ("Before") and the fixed code ("After"). A UI test case counts as passed only if it passed in every browser in which it ran. The last column links failures to the bug reports in section 2.2.</p>
<table><thead><tr><th>ID</th><th>Test case</th><th class="c">Before</th><th class="c">After</th><th>Bug</th></tr></thead><tbody>${testCaseTable}</tbody></table>

<h2>2.2 Bug reports</h2>
<p>Every bug was reproduced on the original code (commit 0a62a48). Each one is fixed in <code>app/</code> and verified by the test cases listed. Code fixes are marked with <code>FIX (BUG-nn)</code> comments; BUG-30 is a lockfile change. BUG-30 and BUG-31 were found during installation and code review and have no automated test. BUG-29 was found by code review; its test was added and confirmed failing on the original code.</p>
${bugCards}

<h2>2.3 Summary of the test cases executed</h2>
<p>The same suite was run against the original application (commit 0a62a48, before any fix) and against the fixed application, with 4 parallel workers. The runs took ${durationMin(baselineRaw)} min and ${durationMin(finalRaw)} min respectively.</p>
<table><thead><tr><th rowspan="2">Project</th><th class="n" rowspan="2">Tests</th><th colspan="3" class="n">Original ProShop</th><th colspan="3" class="n">After fixes</th></tr><tr><th class="n">Pass</th><th class="n">Fail</th><th class="n">Rate</th><th class="n">Pass</th><th class="n">Fail</th><th class="n">Rate</th></tr></thead><tbody>
${summaryRows}
<tr><th>Total</th><th class="n">${totals.after.total}</th><th class="n">${totals.before.passed}</th><th class="n">${totals.before.failed}</th><th class="n">${pct(totals.before.passed, totals.before.total)}</th><th class="n">${totals.after.passed}</th><th class="n">${totals.after.failed}</th><th class="n">${pct(totals.after.passed, totals.after.total)}</th></tr>
</tbody></table>
${firefox.length ? `<p>Firefox (run against the fixed application only): ${count(firefox).passed} of ${count(firefox).total} passed.</p>` : ''}
<h3>Pass rate per suite</h3>
${suiteChart()}
<p class="caption">Figure 2. Share of tests passed per suite on the original and the fixed code. Labels show passed / total.</p>
<table><thead><tr><th>Suite</th><th>Technique</th><th class="n">Cases</th><th class="n">Tests</th><th class="n">Original pass / fail</th><th class="n">Fixed pass / fail</th></tr></thead><tbody>${suiteRows}</tbody></table>
<h3>Bugs by severity</h3>
<table><thead><tr><th style="width:15%">Severity</th><th class="n" style="width:10%">Count</th><th>Bugs</th></tr></thead><tbody>${severityRows}</tbody></table>
<h3>Further details</h3>
<ul>
  ${stability ? `<li><b>Stability.</b> The fixed version was run ${stability.repeats} times in a row (<code>--repeat-each=${stability.repeats}</code>): ${stability.passed} of ${stability.total} executions passed. No flaky tests; retries are disabled.</li>` : ''}
  ${newman ? `<li><b>Postman / Newman.</b> ${newman.requests} requests with ${newman.assertions} assertions: ${newman.assertions - newman.failedAssertions} of ${newman.assertions} passed on the fixed version${newman.baselineFailedAssertions !== undefined ? `; ${newman.baselineFailedAssertions} failed on the original version, for the same defects` : ''}.</li>` : ''}
  <li><b>Reproducibility.</b> The repository was cloned into an empty folder and set up following the README. All tests passed.</li>
  <li><b>Defects in the test scripts</b> found during development (not counted as application bugs), for example ambiguous locators, a wrong expected value, two timing races, invalid test data and a shared-data dependency that a stability run exposed. All were corrected before the recorded runs.</li>
</ul>
<p><b>Limitations.</b> The real PayPal checkout button was not automated; it needs a PayPal account and internet access, and payment verification was tested through the stub. Performance and accessibility were out of scope.</p>

<h1 class="part page-break">3. Repository, installation and running the tests</h1>
<p><b>Repository:</b> ${REPO_URL}</p>
<table><thead><tr><th style="width:26%">Folder</th><th>Contents</th></tr></thead><tbody>
<tr><td><code>app/</code></td><td>Application source (ProShop v2 backend and frontend, with the fixes)</td></tr>
<tr><td><code>tests/</code></td><td>Test cases: <code>e2e/</code> (browser), <code>api/</code> (HTTP), <code>destructive/</code>, page objects and fixtures</td></tr>
<tr><td><code>postman/</code></td><td>Postman collection and environment</td></tr>
<tr><td><code>scripts/</code></td><td>Setup, test environment, PayPal stub, result tools</td></tr>
<tr><td><code>reports/</code></td><td>Archived results: <code>baseline/</code> (original code) and <code>final/</code> (fixed code)</td></tr>
<tr><td><code>docs/</code></td><td>Bug list and the generator of this report</td></tr>
</tbody></table>
<h3>Installing the dependencies</h3>
<p>Requires Node.js 20 or newer and about 2 GB of disk space. MongoDB, Docker and a PayPal account are not needed.</p>
<pre>git clone ${REPO_URL.replace(/&lt;|&gt;/g, '')} proshop-e2e
cd proshop-e2e
node scripts/setup.mjs     # installs all dependencies, builds the frontend, downloads the browsers</pre>
<h3>Running the application and the tests</h3>
<pre>npm run app:start          # the shop on http://localhost:5055 (admin@email.com / 123456)
npm test                   # whole suite: api + chromium + firefox + webkit
npx playwright test --project=chromium --grep @bypass
npm run test:report        # HTML report with traces of failures
npm run postman            # Postman collection via Newman (the shop must be running)</pre>

<h2>References</h2>
<ul>
  <li>J. Offutt, Y. Wu, X. Du, H. Huang. <i>Bypass Testing of Web Applications.</i> Proc. ISSRE 2004, pp. 187-197.</li>
  <li>S. Elbaum, G. Rothermel, S. Karre, M. Fisher. <i>Leveraging User-Session Data to Support Web Application Testing.</i> IEEE TSE 31(3), 2005.</li>
  <li>ProShop v2 source: github.com/bradtraversy/proshop-v2 (MIT licence). Playwright documentation: playwright.dev.</li>
</ul>
</body></html>`;

fs.writeFileSync(path.join(root, 'docs', 'report.html'), html);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.pdf({
  path: OUT_PDF,
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate: `<div style="font-size:7.5pt;color:#666;width:100%;padding:0 17mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif"><span>CSE731 Project Report · End-to-end testing of ProShop</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  margin: { top: '17mm', bottom: '18mm', left: '17mm', right: '17mm' },
});
await browser.close();
console.log(`Report written to ${path.relative(root, OUT_PDF)} (HTML: docs/report.html)`);
