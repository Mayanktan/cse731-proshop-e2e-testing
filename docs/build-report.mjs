// Builds the project report (HTML -> PDF with Playwright's Chromium) from the archived test results.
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
const before = flatten(baselineRaw);
const after = flatten(finalRaw);
const stability = readJson('reports/final/stability.json');
const newman = readJson('reports/final/newman-summary.json');
const pwBrowsers = readJson('node_modules/playwright-core/browsers.json').browsers;
const browserVersion = (n) => pwBrowsers.find((b) => b.name === n)?.browserVersion;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (p, t) => (t ? `${((100 * p) / t).toFixed(1)}%` : '-');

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
  ['api/bypass-value.api.spec.ts', 'Bypass - value level', 'Bypass testing'],
  ['api/bypass-parameter.api.spec.ts', 'Bypass - parameter level', 'Bypass testing'],
  ['api/bypass-control-flow.api.spec.ts', 'Bypass - control-flow level', 'Bypass testing'],
  ['api/business-rules.api.spec.ts', 'Business rules (API)', 'Oracle, BVA'],
  ['destructive/upload-robustness.spec.ts', 'Robustness (runs last)', 'Crash detection'],
];

const count = (rows, filter = () => true) => {
  const r = rows.filter(filter);
  return { total: r.length, passed: r.filter((x) => x.status === 'passed').length, failed: r.filter((x) => x.status === 'failed').length };
};

const bugsFor = (id) => BUGS.filter((b) => b.tests.includes(id)).map((b) => b.id);

// One row per test (variant): result before/after across every project that ran it.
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
const afterMap = byTitle(after);
const verdict = (entry) => {
  if (!entry) return '-';
  const s = Object.values(entry.statuses);
  return s.every((x) => x === 'passed') ? 'Pass' : s.some((x) => x === 'failed') ? 'Fail' : 'Skip';
};

const totals = { before: count(before), after: count(after) };
const projects = ['api', 'chromium', 'webkit', 'destructive'];
const severityOrder = ['Critical', 'High', 'Medium', 'Low'];
const uniqueIds = new Set(after.map((r) => r.id)).size;
const variants = new Set(after.map((r) => `${r.file}::${r.title}`)).size;
const testedBugs = BUGS.filter((b) => b.tests.length).length;

// ---------------------------------------------------------------- chart (pass rate per suite, before vs after)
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
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Pass rate per suite before and after the fixes" xmlns="http://www.w3.org/2000/svg" font-family="Helvetica, Arial, sans-serif">`;
  // legend
  svg += `<rect x="${x0}" y="6" width="12" height="10" rx="2" fill="var(--series-1)"/><text x="${x0 + 18}" y="15" font-size="11" fill="var(--text-primary)">Original ProShop</text>`;
  svg += `<rect x="${x0 + 130}" y="6" width="12" height="10" rx="2" fill="var(--series-2)"/><text x="${x0 + 148}" y="15" font-size="11" fill="var(--text-primary)">After fixes</text>`;
  // grid
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    svg += `<line x1="${sx(t)}" x2="${sx(t)}" y1="${top - 6}" y2="${H - 22}" stroke="var(--grid)" stroke-width="1"/>`;
    svg += `<text x="${sx(t)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="var(--text-secondary)">${t * 100}%</text>`;
  }
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    svg += `<text x="${x0 - 8}" y="${y + 13}" font-size="10.5" text-anchor="end" fill="var(--text-primary)">${esc(r.name)}</text>`;
    const bar = (v, yy, color, label) => {
      const w = Math.max(v * barMax, 0);
      const path = w > 4
        ? `<path d="M${x0},${yy} h${w - 4} a4,4 0 0 1 4,4 v${barH - 8} a4,4 0 0 1 -4,4 h-${w - 4} z" fill="${color}"/>`
        : `<rect x="${x0}" y="${yy}" width="${Math.max(w, 1.5)}" height="${barH}" fill="${color}"/>`;
      return `${path}<text x="${x0 + w + 5}" y="${yy + barH - 1}" font-size="9.5" fill="var(--text-secondary)">${label}</text>`;
    };
    svg += bar(r.b, y + 2, 'var(--series-1)', r.bl);
    svg += bar(r.a, y + 2 + barH + 2, 'var(--series-2)', r.al);
  });
  svg += `<line x1="${x0}" x2="${x0}" y1="${top - 6}" y2="${H - 22}" stroke="var(--axis)" stroke-width="1"/>`;
  return `${svg}</svg>`;
}

// ---------------------------------------------------------------- architecture diagram
function architecture() {
  const box = (x, y, w, h, title, lines = [], cls = 'tier') =>
    `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" class="${cls}"/>` +
    (title ? `<text x="${x + 10}" y="${y + 18}" class="t-title">${title}</text>` : '') +
    lines.map((l, i) => `<text x="${x + 10}" y="${y + 36 + i * 14}" class="t-line">${l}</text>`).join('') + '</g>';
  const chip = (x, y, w, text) => `<g><rect x="${x}" y="${y}" width="${w}" height="24" rx="5" class="chip"/><text x="${x + w / 2}" y="${y + 16}" text-anchor="middle" class="t-chip">${text}</text></g>`;
  const arrow = (x1, y1, x2, y2, label, lx, ly, anchor = 'start') =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="arrow" marker-end="url(#ah)"/>` +
    (label ? `<text x="${lx}" y="${ly}" class="t-arrow" text-anchor="${anchor}">${label}</text>` : '');
  return `<svg viewBox="0 0 680 500" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="Architecture of ProShop and of the test harness">
  <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#555"/></marker></defs>
  ${box(230, 8, 440, 132, 'Client tier: web browser (Chromium / Firefox / WebKit)')}
  ${chip(242, 34, 206, 'React 18 SPA (production build)')}
  ${chip(456, 34, 202, 'Redux Toolkit + RTK Query')}
  ${chip(242, 64, 206, 'React Router 6 · React-Bootstrap')}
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
  ${box(230, 368, 230, 124, 'Data tier: MongoDB 8', ['users · products · orders', 'revokedtokens* (TTL index)', 'Tests: mongodb-memory-server,', 'seeded by app/backend/seeder.js'])}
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
</svg>
<p class="caption">Figure 1. ProShop's three tiers and the test harness around them. Arrows from the harness: browsers are driven through
Playwright; API tests and Newman call Express directly; the environment script starts MongoDB, the PayPal stub and the app.
* RevokedToken was added by the fix for BUG-08.</p>`;
}

// ---------------------------------------------------------------- sections
const summaryRows = projects
  .map((p) => {
    const b = count(before, (r) => r.project === p);
    const a = count(after, (r) => r.project === p);
    const label = { api: 'API (browser-independent)', chromium: 'Chromium', webkit: 'WebKit (Safari engine)', destructive: 'Robustness (teardown)' }[p];
    return `<tr><td>${label}</td><td class="n">${b.total}</td><td class="n">${b.passed}</td><td class="n">${b.failed}</td><td class="n">${pct(b.passed, b.total)}</td><td class="n">${a.passed}</td><td class="n">${a.failed}</td><td class="n">${pct(a.passed, a.total)}</td></tr>`;
  })
  .join('');

const suiteRows = SUITES.map(([file, name, technique]) => {
  const b = count(before, (r) => r.file === file);
  const a = count(after, (r) => r.file === file);
  const cases = new Set(after.filter((r) => r.file === file).map((r) => r.id)).size;
  return `<tr><td>${esc(name)}<div class="file">tests/${file}</div></td><td>${esc(technique)}</td><td class="n">${cases}</td><td class="n">${b.total}</td><td class="n">${b.passed} / ${b.failed}</td><td class="n">${a.passed} / ${a.failed}</td></tr>`;
}).join('');

const severityRows = severityOrder
  .map((s) => {
    const list = BUGS.filter((b) => b.severity === s);
    return `<tr><td><span class="sev sev-${s.toLowerCase()}">${s}</span></td><td class="n">${list.length}</td><td>${list.map((b) => b.id).join(', ')}</td></tr>`;
  })
  .join('');

const testCaseTable = SUITES.map(([file, name, technique]) => {
  const entries = [...afterMap.values()].filter((e) => e.file === file);
  const rows = entries
    .map((e) => {
      const b = verdict(beforeMap.get(`${e.file}::${e.title}`));
      const a = verdict(e);
      const title = e.title.replace(/^TC-[A-Z]+(?:-[A-Z]+)?-\d+\s*/, '');
      const bugs = bugsFor(e.id).join(', ');
      return `<tr><td class="id">${esc(e.id)}</td><td>${esc(title)}</td><td class="c ${b === 'Fail' ? 'fail' : 'pass'}">${b}</td><td class="c ${a === 'Fail' ? 'fail' : 'pass'}">${a}</td><td class="bugs">${bugs}</td></tr>`;
    })
    .join('');
  const where = file.startsWith('e2e/') ? 'Chromium + WebKit' : file.startsWith('api/') ? 'API' : 'API, after all other tests';
  return `<tr class="group"><td colspan="5">${esc(name)} <span class="muted">· ${esc(technique)} · ${where} · tests/${file}</span></td></tr>${rows}`;
}).join('');

const bugCards = BUGS.map(
  (b) => `<div class="bug">
  <div class="bug-head"><span class="bug-id">${b.id}</span><span class="sev sev-${b.severity.toLowerCase()}">${b.severity}</span><span class="bug-title">${esc(b.title)}</span></div>
  <table class="kv">
    <tr><th>Area</th><td>${esc(b.area)}</td><th>Status</th><td>Fixed and re-tested</td></tr>
    <tr><th>Found by</th><td colspan="3">${esc(b.foundBy)}${b.tests.length ? ` · detected by ${b.tests.join(', ')}` : ' · no automated test (see text)'}</td></tr>
    <tr><th>Steps</th><td colspan="3">${esc(b.steps)}</td></tr>
    <tr><th>Expected</th><td colspan="3">${esc(b.expected)}</td></tr>
    <tr><th>Actual</th><td colspan="3">${esc(b.actual)}</td></tr>
    <tr><th>Fix</th><td colspan="3">${esc(b.fix)}</td></tr>
  </table>
</div>`,
).join('');

const durationMin = (raw) => (raw?.stats?.duration ? (raw.stats.duration / 60000).toFixed(1) : '-');
const stabilityText = stability
  ? `The fixed version was also run ${stability.repeats} times in a row (<code>--repeat-each=${stability.repeats}</code>, ${stability.total} executions): <b>${stability.passed} passed, ${stability.failed} failed</b>.`
  : '';
const newmanText = newman
  ? `The Postman collection (${newman.requests} requests, ${newman.assertions} assertions) was run with Newman against the fixed version: <b>${newman.assertions - newman.failedAssertions} of ${newman.assertions} assertions passed</b>${newman.baselineFailedAssertions !== undefined ? `; against the original version ${newman.baselineFailedAssertions} assertions failed` : ''}.`
  : '';

const css = `
@page { size: A4; margin: 18mm 16mm 18mm 16mm; }
:root { --series-1: #257de0; --series-2: #f47230; --text-primary: #191919; --text-secondary: #666; --grid: #e6e6e6; --axis: #999; }
* { box-sizing: border-box; }
body { font-family: Helvetica, Arial, sans-serif; color: #1d1d1f; font-size: 10pt; line-height: 1.45; margin: 0; }
h1 { font-size: 20pt; margin: 0 0 4mm; }
h2 { font-size: 14pt; margin: 8mm 0 3mm; padding-bottom: 1.5mm; border-bottom: 1px solid #ddd; break-after: avoid; }
h3 { font-size: 11pt; margin: 5mm 0 2mm; break-after: avoid; }
p { margin: 0 0 2.5mm; }
ul { margin: 0 0 3mm; padding-left: 5mm; }
li { margin-bottom: 1mm; }
code { font-family: Menlo, Consolas, monospace; font-size: 8.5pt; background: #f3f3f5; padding: 0 2px; border-radius: 3px; }
pre { font-family: Menlo, Consolas, monospace; font-size: 8.5pt; background: #f6f6f8; padding: 3mm; border-radius: 4px; white-space: pre-wrap; margin: 0 0 3mm; }
table { border-collapse: collapse; width: 100%; margin: 0 0 4mm; font-size: 8.8pt; }
th, td { border: 1px solid #ddd; padding: 1.2mm 1.6mm; text-align: left; vertical-align: top; }
th { background: #f3f4f6; font-weight: 600; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
td.c { text-align: center; font-weight: 600; }
td.pass { color: #1f6f3a; } td.fail { color: #b42318; }
td.id { font-family: Menlo, Consolas, monospace; font-size: 7.8pt; white-space: nowrap; }
td.bugs { font-size: 7.8pt; white-space: nowrap; }
tr.group td { background: #eef3fb; font-weight: 600; }
.muted { color: #666; font-weight: 400; }
.file { font-family: Menlo, Consolas, monospace; font-size: 7.5pt; color: #666; }
.cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; }
.cover .inst { font-size: 11pt; letter-spacing: .02em; color: #444; }
.cover .course { font-size: 12pt; margin: 2mm 0 14mm; }
.cover .sub { font-size: 12pt; color: #444; margin-bottom: 14mm; }
.cover table { width: auto; font-size: 10pt; }
.cover th { width: 40mm; }
.kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin: 3mm 0 5mm; }
.kpi { border: 1px solid #ddd; border-radius: 6px; padding: 3mm; }
.kpi .v { font-size: 17pt; font-weight: 700; font-variant-numeric: tabular-nums; }
.kpi .l { font-size: 8.5pt; color: #555; }
.page-break { break-before: page; }
.caption { font-size: 8.5pt; color: #555; margin-top: 1mm; }
.sev { display: inline-block; font-size: 7.5pt; font-weight: 700; padding: 0.3mm 1.6mm; border-radius: 3px; border: 1px solid; }
.sev-critical { color: #7a0f0f; border-color: #d9a3a3; background: #fbeaea; }
.sev-high { color: #8a3b00; border-color: #e9b98f; background: #fdf0e4; }
.sev-medium { color: #6b5200; border-color: #e3cf8e; background: #fbf5df; }
.sev-low { color: #2f4b66; border-color: #b6c7d9; background: #eef3f8; }
.bug { break-inside: avoid; margin: 0 0 4mm; }
.bug-head { display: flex; gap: 2mm; align-items: baseline; margin-bottom: 1mm; }
.bug-id { font-family: Menlo, Consolas, monospace; font-weight: 700; font-size: 9pt; }
.bug-title { font-weight: 600; font-size: 9.5pt; }
table.kv th { width: 18mm; white-space: nowrap; }
table.kv { margin-bottom: 0; }
svg .tier { fill: #f7f8fa; stroke: #b8bec8; stroke-width: 1; }
svg .tier.harness { fill: #f4f7fd; stroke: #9fb5dd; }
svg .tier.ext { fill: #fbfaf6; stroke: #c9c1a6; stroke-dasharray: 4 3; }
svg .chip { fill: #fff; stroke: #c9ced6; stroke-width: 1; }
svg .t-title { font-size: 11px; font-weight: 700; fill: #1d1d1f; }
svg .t-line { font-size: 10px; fill: #333; }
svg .t-chip { font-size: 9.5px; fill: #1d1d1f; }
svg .t-arrow { font-size: 9px; fill: #555; }
svg .arrow { stroke: #555; stroke-width: 1.3; }
`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CSE731 Project Report - ProShop E2E Testing</title><style>${css}</style></head><body>

<section class="cover">
  <div class="inst">INTERNATIONAL INSTITUTE OF INFORMATION TECHNOLOGY BANGALORE</div>
  <div class="course">CSE731 Software Testing · Course Project · Term I (2026-27)</div>
  <h1>End-to-End Functional Testing of the ProShop MERN E-commerce Application</h1>
  <div class="sub">Playwright test automation with bypass testing, session-data based testing and network fault injection</div>
  <table>
    <tr><th>Team</th><td>${TEAM}</td></tr>
    <tr><th>Repository</th><td>${REPO_URL}</td></tr>
    <tr><th>System under test</th><td>ProShop v2 (github.com/bradtraversy/proshop-v2, commit e23e3a8, MIT licence)</td></tr>
    <tr><th>Test tools</th><td>Playwright Test ${'1.65.1'} (Chromium, WebKit, Firefox) · Postman / Newman</td></tr>
  </table>
</section>

<h2 class="page-break">1. Summary</h2>
<p>We tested ProShop v2, an open-source MERN e-commerce application, end to end. It has registration and login, a product catalogue with reviews, a cart, a four-step checkout with PayPal payment, and an admin back office for products, users and orders.</p>
<p>We wrote <b>${uniqueIds} automated test cases</b> (${variants} with parameterised variants) using Playwright. Per run that is <b>${totals.after.total} executions</b>: the UI tests run in Chromium and WebKit, the HTTP-level tests in an API project, and one destructive test last. The tests cover:</p>
<ul>
  <li>the critical workflows: registration, authentication, checkout, payment, fulfilment and admin CRUD;</li>
  <li>bypass testing at value, parameter and control-flow level;</li>
  <li>session-data based testing: tampered, forged, expired and replayed sessions;</li>
  <li>network failures, unauthorized access and form validation.</li>
</ul>
<div class="kpis">
  <div class="kpi"><div class="v">${pct(totals.before.passed, totals.before.total)}</div><div class="l">pass rate on the original code<br>(${totals.before.passed} of ${totals.before.total})</div></div>
  <div class="kpi"><div class="v">${BUGS.length}</div><div class="l">defects reported<br>(${BUGS.filter((b) => b.severity === 'Critical').length} critical, ${BUGS.filter((b) => b.severity === 'High').length} high)</div></div>
  <div class="kpi"><div class="v">${BUGS.length}</div><div class="l">defects fixed in the app<br>(${testedBugs} covered by tests)</div></div>
  <div class="kpi"><div class="v">${pct(totals.after.passed, totals.after.total)}</div><div class="l">pass rate after the fixes<br>(${totals.after.passed} of ${totals.after.total})</div></div>
</div>
<p>The ${totals.before.failed} failures on the original code trace back to ${testedBugs} distinct defects. The most serious ones:</p>
<ul>
  <li>a request without a file crashes the whole server;</li>
  <li>any customer can read another customer's order;</li>
  <li>the server accepts negative, fractional and over-stock quantities, and never reduces stock;</li>
  <li>a review can set a product's rating to 100;</li>
  <li>orders with round totals such as $33.00 can never be paid;</li>
  <li>session tokens keep working after logout;</li>
  <li>the frontend crashes when the network fails during checkout.</li>
</ul>
<p>One of these (BUG-29) was first spotted in code review, and its test was added and confirmed failing on the original code. Two more defects (BUG-30, BUG-31) came from installation and code review and have no automated test. We fixed all ${BUGS.length} in the application (commits are listed in the repository history) and re-ran the identical suite, which now passes completely.</p>

<h2>2. Application under test</h2>
<p><b>Choice of application.</b> ProShop v2 is a MERN application (MongoDB, Express, React, Node.js) from an open-source repository, which the brief allows. It meets every requirement of the brief:</p>
<ul>
  <li>user registration and JWT-cookie authentication;</li>
  <li>workflows that add and edit database records: orders, reviews, admin product and user edits;</li>
  <li>a critical, multi-step business workflow: cart → shipping → payment method → order → payment → delivery;</li>
  <li>two roles, customer and admin.</li>
</ul>
<p>It also keeps session data on the client (<code>userInfo</code> and the cart in localStorage), which makes it a good subject for session-data based tests. The source was imported unmodified into our repository (<code>app/</code>) so that defects could be fixed and re-tested there.</p>
<table><thead><tr><th>Role</th><th>Main functions exercised by the tests</th></tr></thead><tbody>
<tr><td>Guest</td><td>Browse and search the catalogue, product pages, cart, register, log in</td></tr>
<tr><td>Customer</td><td>Profile (name, email, password), checkout (shipping, payment method, place order), order history, reviews, PayPal payment</td></tr>
<tr><td>Admin</td><td>Create, edit and delete products, upload product images, edit and delete users, list orders, mark orders delivered</td></tr>
</tbody></table>

<h2>3. Architecture</h2>
${architecture()}
<p><b>Test environment.</b> <code>scripts/test-env.mjs</code> builds a fully offline, repeatable environment with one command. It starts:</p>
<ul>
  <li>an embedded MongoDB ${'8.2.6'} (mongodb-memory-server) on a fixed port;</li>
  <li>a stub of the PayPal REST API, so payment verification can be tested deterministically: the transaction id tells the stub which status and amount to report;</li>
  <li>the application's own seeder;</li>
  <li>the ProShop backend in production mode, serving the React build.</li>
</ul>
<p>If the backend process dies, the script logs the crash, makes it queryable by tests, and restarts the backend, so one crashing request cannot take down the rest of the run.</p>

<h2>4. Testing problems considered</h2>
<ul>
  <li><b>Correctness of the critical workflow.</b> Totals must follow the shop's pricing rules: item prices, 15% tax, and free shipping only above $100. The tests compute the expected values with an independent test oracle and check them in the UI and in the stored order.</li>
  <li><b>Persistence.</b> Every create, edit or delete done through the UI is read back through an independent API session, which checks that the database was really updated.</li>
  <li><b>Client-side checks that can be bypassed.</b> Input limits such as select options, <code>type="email"</code>, disabled buttons and the order of checkout steps live only in the browser. Bypass tests check that the server enforces each rule as well.</li>
  <li><b>Authentication, sessions and authorization.</b> These cover guests on protected pages, customers on admin pages and APIs, other customers' records (IDOR), and forged, tampered, expired or revoked sessions.</li>
  <li><b>Network failures.</b> Covered cases: 5xx answers, dropped and refused connections, offline mode, slow responses and an expired session in the middle of checkout. The UI must explain the problem, keep the user's data and never crash.</li>
  <li><b>Robustness against malformed input.</b> Wrong types, operator objects, malformed ids, regex metacharacters and missing parameters must give 4xx answers. A 500, a leaked internal message or a process crash counts as a failure.</li>
  <li><b>Test isolation and determinism.</b> Parallel tests share one database. Every test therefore creates its own users and products, and the database is re-seeded before each run. Payments are virtualised, and tests wait on events rather than fixed delays.</li>
  <li><b>Cross-browser behaviour.</b> The same UI specs run in more than one engine. One concern is the Secure cookie on http://localhost, which browsers treat differently.</li>
</ul>

<h2>5. Test design techniques</h2>
<h3>5.1 Bypass testing (client-side technique)</h3>
<p>Following Offutt et al. (<i>Bypass Testing of Web Applications</i>, ISSRE 2004), we sent the server inputs that the client-side code would never send. We worked at three levels:</p>
<table><thead><tr><th>Level</th><th>What is bypassed</th><th>How the tests do it</th><th>Examples</th></tr></thead><tbody>
<tr><td>Value</td><td>Limits on single values (select options, <code>type</code>, <code>min</code>, required)</td><td>Direct HTTP calls; rewriting requests in flight with <code>page.route()</code>; editing the DOM (adding an <code>&lt;option&gt;</code>, removing <code>type="email"</code>)</td><td>quantity -3 / 1.5 / "two" / above stock; rating 0, 6, 100; malformed emails; negative prices; "(" in search; <code>{"$gt": ""}</code> in login</td></tr>
<tr><td>Parameter</td><td>The set of parameters the UI sends</td><td>Adding, removing or replacing parameters in the request body</td><td>tampered price, totals, item name; isAdmin on register or profile; another user's id in "user"; missing orderItems or shippingAddress; an omitted isAdmin in an admin update</td></tr>
<tr><td>Control flow</td><td>The order of steps and session life cycle</td><td>Replaying, repeating or re-ordering requests; typing URLs; re-enabling disabled buttons; concurrent requests</td><td>cookie reused after logout; delivered before payment; paid twice; skipped checkout steps; double click; empty-cart order</td></tr>
</tbody></table>
<h3>5.2 Session-data based testing</h3>
<p>ProShop's session state lives on the client: <code>userInfo</code> (including <code>isAdmin</code>) and the cart, with its prices and quantities, are in localStorage, and the JWT is in a cookie. The session suite tampers with each part:</p>
<ul>
  <li>a forged <code>userInfo</code> with no server session;</li>
  <li><code>isAdmin</code> flipped to true;</li>
  <li>a JWT whose payload is edited, one signed with a guessable secret, an unsigned <code>alg: none</code> token, an expired token and a removed cookie;</li>
  <li>cart prices and quantities edited in storage;</li>
  <li>a cart left behind on a shared browser.</li>
</ul>
<p>In the spirit of user-session based testing (Elbaum et al., IEEE TSE 2005), TC-SES-11 records a real user's checkout session at the HTTP level. It then replays that session anonymously and as another user, and checks that the server binds every action to the session, not to the request content.</p>
<h3>5.3 Network fault injection</h3>
<p>The tests inject faults with Playwright's <code>page.route()</code>: they return 500/503 answers, abort requests with <code>connectionrefused</code>, <code>connectionfailed</code> or <code>connectionreset</code>, and delay responses. <code>context.setOffline()</code> simulates losing connectivity. The tests check what the user sees (error messages, loaders, the retained form data), that the app does not crash, and what the server stored.</p>
<h3>5.4 Functional black-box techniques</h3>
<ul>
  <li><b>Equivalence partitioning and boundary values:</b> free-shipping threshold $99.99 / $100.00 / $100.01; quantity equal to stock and stock + 1; rating 1 and 5; required and blank fields.</li>
  <li><b>A pricing oracle</b> (<code>tests/support/data.ts</code>) for expected totals.</li>
  <li><b>Page Object Model</b> (<code>tests/pages/shop.ts</code>) with role- and label-based locators.</li>
</ul>

<h2>6. Choice of tools</h2>
<table><thead><tr><th>Tool</th><th>Used for</th><th>Why</th></tr></thead><tbody>
<tr><td>Playwright Test ${'1.65.1'}</td><td>All UI and API tests, reports, traces</td><td>One runner for browser and HTTP tests. Chromium, Firefox and WebKit from the same specs. Built-in request interception (<code>page.route</code>) and offline emulation, which the bypass and network tests need. Auto-waiting assertions instead of sleeps. Parallel workers, fixtures, and HTML/JSON/JUnit reports with traces of failures.</td></tr>
<tr><td>Postman + Newman ${'6.2.3'}</td><td>An importable API collection (bypass and access-control checks) run headless</td><td>Lets the API checks be explored by hand in Postman and run automatically in CI.</td></tr>
<tr><td>mongodb-memory-server</td><td>A real MongoDB binary started on demand</td><td>No database installation or Docker needed; the same database engine as production.</td></tr>
<tr><td>PayPal stub (own code)</td><td>Payment verification</td><td>Deterministic and offline. It exercises the server's verification logic, including amount checks and transaction reuse.</td></tr>
</tbody></table>
<p><b>Compared with the alternatives.</b> Selenium WebDriver needs a separate proxy for request interception and is slower to keep stable. Cypress runs inside the browser, supports WebKit only experimentally, and cannot easily mix several user sessions in one test. Our tests often need customer A, customer B and an admin together. All tests are conventional, deterministic Playwright scripts; no AI agents or agentic or self-healing frameworks are used to run them.</p>

<h2>7. Browser compatibility</h2>
<table><thead><tr><th>Browser engine</th><th>Version (Playwright build)</th><th class="n">UI tests</th><th class="n">Original: pass / fail</th><th class="n">Fixed: pass / fail</th></tr></thead><tbody>
${['chromium', 'webkit'].map((p) => { const b = count(before, (r) => r.project === p); const a = count(after, (r) => r.project === p); return `<tr><td>${p === 'chromium' ? 'Chromium (Chrome, Edge)' : 'WebKit (Safari)'}</td><td>${browserVersion(p)}</td><td class="n">${a.total}</td><td class="n">${b.passed} / ${b.failed}</td><td class="n">${a.passed} / ${a.failed}</td></tr>`; }).join('')}
<tr><td>Firefox (Gecko)</td><td>${browserVersion('firefox')}</td><td class="n">${count(after, (r) => r.project === 'chromium').total}</td><td colspan="2">Project configured (<code>--project=firefox</code>); the browser could not start inside the sandboxed machine that produced these runs.</td></tr>
</tbody></table>
<p>Chromium and WebKit failed exactly the same test cases on the original code, and both pass everything after the fixes, so we found no engine-specific defect.</p>
<p>One engine difference was checked deliberately. In production mode the session cookie is <code>Secure</code>, yet the shop runs on <code>http://localhost</code>. Both engines treat localhost as a secure context and accept the cookie. HTTP clients do not do this, so the Postman collection and the API helpers pass the token explicitly.</p>
<p>The environment was Node.js 22 on macOS (arm64). The application stack is Express 4.18.2, Mongoose 7.0.1 and MongoDB 8.2.6 on the server, and React 18.2 with Redux Toolkit 1.9.3, React Router 6.8 and React-Bootstrap 2.7.2 on the client.</p>

<h2 class="page-break">8. Test execution summary</h2>
<p>The <b>same suite</b> was run against the original application (commit 0a62a48, before any fix) and against the fixed application. Each run took about ${durationMin(baselineRaw)} min and ${durationMin(finalRaw)} min respectively, with 4 parallel workers.</p>
<table><thead><tr><th rowspan="2">Project</th><th class="n" rowspan="2">Executions</th><th colspan="3" class="n">Original ProShop</th><th colspan="3" class="n">After fixes</th></tr><tr><th class="n">Pass</th><th class="n">Fail</th><th class="n">Rate</th><th class="n">Pass</th><th class="n">Fail</th><th class="n">Rate</th></tr></thead><tbody>
${summaryRows}
<tr><th>Total</th><th class="n">${totals.before.total}</th><th class="n">${totals.before.passed}</th><th class="n">${totals.before.failed}</th><th class="n">${pct(totals.before.passed, totals.before.total)}</th><th class="n">${totals.after.passed}</th><th class="n">${totals.after.failed}</th><th class="n">${pct(totals.after.passed, totals.after.total)}</th></tr>
</tbody></table>
<h3>Pass rate per suite</h3>
${suiteChart()}
<p class="caption">Figure 2. Share of executions passed per suite, original code vs. fixed code. The labels show passed / total executions; the table below has the same data.</p>
<table><thead><tr><th>Suite</th><th>Technique</th><th class="n">Cases</th><th class="n">Executions</th><th class="n">Original pass / fail</th><th class="n">Fixed pass / fail</th></tr></thead><tbody>${suiteRows}</tbody></table>
<h3>Defects by severity</h3>
<table><thead><tr><th>Severity</th><th class="n">Count</th><th>Defects</th></tr></thead><tbody>${severityRows}</tbody></table>
<h3>Reliability of the suite itself</h3>
<p>${stabilityText} ${newmanText}</p>
<p>While developing the suite we also found and fixed defects in our own test scripts, which are not counted as application bugs:</p>
<ul>
  <li><b>Wrong locators.</b> React-Bootstrap renders <code>&lt;Button as={Link}&gt;</code> with <code>role="button"</code>, and the order page has three "Order …" headings.</li>
  <li><b>A wrong expectation.</b> A search for "phone" correctly matches "Head<b>phone</b>s".</li>
  <li><b>Two races.</b> A "stays on this page" assertion checked the page before the save request finished.</li>
  <li><b>Invalid test data.</b> A malformed-email case was made valid by its uniqueness prefix.</li>
  <li><b>A shared-data dependency.</b> Once stock was decremented correctly, tests buying a seeded product used up its stock. A stability run exposed this. Ordering tests now create their own products.</li>
</ul>

<h2 class="page-break">9. Test cases</h2>
<p>Each test case was executed on the original code ("Before") and on the fixed code ("After"). UI test cases count as passed only if they passed in both Chromium and WebKit. The last column links failures to the defect reports in section 10.</p>
<table class="tc"><thead><tr><th>ID</th><th>Test case</th><th class="c">Before</th><th class="c">After</th><th>Defect</th></tr></thead><tbody>${testCaseTable}</tbody></table>

<h2 class="page-break">10. Defect reports</h2>
<p>Every report was reproduced on the original code (commit 0a62a48). Each is fixed in <code>app/</code> and verified by the test cases listed. Code fixes are marked with <code>FIX (BUG-nn)</code> comments; BUG-30 is a lockfile change. BUG-30 and BUG-31 were found during installation and code review and have no automated test. BUG-29 was found by code review; its test was added and confirmed failing on the original code.</p>
${bugCards}

<h2 class="page-break">11. Repository, installation and running</h2>
<p><b>Repository:</b> ${REPO_URL}. It contains the application source (<code>app/</code>), the tests (<code>tests/</code>), the Postman collection (<code>postman/</code>), the environment scripts (<code>scripts/</code>), the archived results (<code>reports/baseline</code>, <code>reports/final</code>) and this report's generator (<code>docs/</code>).</p>
<pre>git clone ${REPO_URL.replace(/&lt;|&gt;/g, '')} proshop-e2e &amp;&amp; cd proshop-e2e
node scripts/setup.mjs          # installs all dependencies, builds the frontend, downloads browsers

npm run app:start               # the shop on http://localhost:5055 (admin@email.com / 123456)
npm test                        # whole suite: api + chromium + firefox + webkit
npx playwright test --project=chromium --grep @bypass
npm run test:report             # HTML report with traces of failures
npm run postman                 # Postman collection via Newman (app must be running)</pre>
<p>Requirements: Node.js 20 or newer and about 2 GB of disk space. MongoDB, Docker and PayPal credentials are not needed.</p>

<h2>References</h2>
<ul>
  <li>J. Offutt, Y. Wu, X. Du, H. Huang. <i>Bypass Testing of Web Applications.</i> Proc. ISSRE 2004, pp. 187-197.</li>
  <li>S. Elbaum, G. Rothermel, S. Karre, M. Fisher. <i>Leveraging User-Session Data to Support Web Application Testing.</i> IEEE TSE 31(3), 2005.</li>
  <li>ProShop v2 source: github.com/bradtraversy/proshop-v2 (MIT). Playwright documentation: playwright.dev.</li>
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
  footerTemplate: `<div style="font-size:7.5pt;color:#777;width:100%;padding:0 16mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif"><span>CSE731 Project Report · ProShop end-to-end testing</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  margin: { top: '16mm', bottom: '18mm', left: '16mm', right: '16mm' },
});
await browser.close();
console.log(`Report written to ${path.relative(root, OUT_PDF)} (HTML: docs/report.html)`);
