// Guide 1: "The project explained" - what the brief asked for, what we did and how, with diagrams.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_CSS, C, arrow, box, circleNum, diamond, esc, figureCounter, frame, imageDataUri, pill, renderPdf, svg, text } from './common.mjs';
import { flatten } from '../../scripts/summarize-results.mjs';
import { BUGS } from '../bugs.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const img = (f) => imageDataUri(path.join(here, 'img', f));
const fig = figureCounter();

const before = flatten(JSON.parse(fs.readFileSync(path.join(root, 'reports/baseline/results.json'), 'utf8')));
const after = flatten(JSON.parse(fs.readFileSync(path.join(root, 'reports/final/results.json'), 'utf8')));
const count = (rows, f = () => true) => {
  const r = rows.filter(f);
  return { total: r.length, passed: r.filter((x) => x.status === 'passed').length };
};

// ------------------------------------------------------------------ Figure: how we worked
function figProcess() {
  const cx = 250, bx = 110, bw = 280, bh = 44, step = 62;
  const node = (i, title, line, kind) => box(bx, 8 + i * step, bw, bh, { title, lines: line ? [line] : [], kind });
  const y = (i) => 8 + i * step;
  const down = (i) => arrow([[cx, y(i) + bh], [cx, y(i + 1)]]);
  let s = '';
  s += node(0, 'Read the brief (proj.pdf)', 'MERN app, E2E tests, report, repository', 'neutral');
  s += node(1, 'Pick an application', 'ProShop v2: open-source MERN shop', 'neutral');
  s += node(2, 'Build an offline test environment', 'embedded MongoDB, PayPal stub, seeder', 'neutral');
  s += node(3, 'Explore by hand', '~50 API probes, ~30 suspected defects', 'acc');
  s += node(4, 'Write automated tests', '131 test cases: Playwright UI + API, Postman', 'acc');
  s += node(5, 'Run on the ORIGINAL app', 'baseline: 130 of 219 passed', 'acc');
  for (let i = 0; i < 5; i++) s += down(i);
  // decision 1
  const d1 = y(6) + 35 - 8;
  s += arrow([[cx, y(5) + bh], [cx, d1 - 35]]);
  s += diamond(cx, d1, 230, 70, ['Why did a test fail?']);
  s += box(440, d1 - 22, 200, 44, { title: 'Fix our test script', lines: ['locator, race or test data'], kind: 'white' });
  s += arrow([[cx + 115, d1], [440, d1]], { label: 'our test was wrong', lx: 392, ly: d1 - 7, size: 9 });
  s += arrow([[540, d1 - 22], [540, y(5) + bh / 2], [bx + bw, y(5) + bh / 2]], { label: 'run again', lx: 548, ly: y(5) + bh / 2 + 30, anchor: 'start', size: 9 });
  const after1 = d1 + 35;
  const y8 = after1 + 18;
  s += arrow([[cx, after1], [cx, y8]], { label: 'the app was wrong', lx: cx + 8, ly: after1 + 13, anchor: 'start', size: 9 });
  s += box(bx, y8, bw, bh, { title: 'Write a bug report', lines: ['31 defects: steps, expected, actual'], kind: 'bad' });
  const y9 = y8 + step;
  s += arrow([[cx, y8 + bh], [cx, y9]]);
  s += box(bx, y9, bw, bh, { title: 'Fix the application (app/)', lines: ['each fix marked FIX (BUG-nn) in the code'], kind: 'good' });
  const y10 = y9 + step;
  s += arrow([[cx, y9 + bh], [cx, y10]]);
  s += box(bx, y10, bw, bh, { title: 'Run the SAME tests on the FIXED app', lines: ['final: 219 of 219 passed'], kind: 'acc' });
  const d2 = y10 + bh + 18 + 35;
  s += arrow([[cx, y10 + bh], [cx, d2 - 35]]);
  s += diamond(cx, d2, 230, 70, ['Did everything pass?']);
  s += arrow([[cx - 115, d2], [44, d2], [44, y9 + bh / 2], [bx, y9 + bh / 2]], { label: 'no:\nfind the\ncause', lx: 50, ly: d2 - 60, anchor: 'start', size: 9 });
  const y12 = d2 + 35 + 18;
  s += arrow([[cx, d2 + 35], [cx, y12]], { label: 'yes', lx: cx + 8, ly: d2 + 48, anchor: 'start', size: 9 });
  s += box(bx, y12, bw, bh, { title: 'Repeat 3 times to prove stability', lines: ['656 of 656 passed, no flaky tests'], kind: 'good' });
  const y13 = y12 + step;
  s += arrow([[cx, y12 + bh], [cx, y13]]);
  s += box(bx, y13, bw, bh, { title: 'Write the report, README and guides', lines: ['PDF report named with roll numbers'], kind: 'neutral' });
  // phase labels on the right
  const phase = (y0, y1, label, kind) =>
    `<line x1="660" y1="${y0}" x2="660" y2="${y1}" stroke="${kind}" stroke-width="3" stroke-linecap="round"/>` + text(652, (y0 + y1) / 2 + 4, label, { anchor: 'end', size: 10, color: kind, weight: 700 });
  s += phase(8, y(3) - 9, 'prepare', C.line);
  s += phase(y(3), y(5) + bh, 'test', C.acc);
  s += phase(y8, y10 - 9, 'report & fix', C.good);
  s += phase(y10, y13 + bh, 'verify & document', C.acc);
  return svg(680, y13 + bh + 8, 'Flowchart of how the project was carried out, with the two feedback loops', s);
}

// ------------------------------------------------------------------ Figure: architecture
function figArchitecture() {
  let s = '';
  s += frame(8, 22, 196, 250, 'Browser (client)', { kind: 'acc' });
  s += box(20, 48, 172, 40, { title: 'React app', lines: ['pages, forms, Redux store'], kind: 'white' });
  s += box(20, 98, 172, 70, { title: 'localStorage', lines: ['userInfo: name, isAdmin', 'cart: items, price, qty,', 'shipping address'], kind: 'warn' });
  s += box(20, 178, 172, 52, { title: 'Cookie "jwt"', lines: ['HttpOnly: JS cannot read it', 'sent with every request'], kind: 'warn' });
  s += text(106, 256, 'session data lives here', { anchor: 'middle', size: 9.5, color: C.warn, weight: 700 });

  s += frame(268, 22, 224, 250, 'Server: Node.js + Express', {});
  s += box(280, 48, 200, 40, { title: 'Routes', lines: ['/api/users  /products  /orders  /upload'], kind: 'white', size: 9.5 });
  s += box(280, 98, 200, 40, { title: 'Middleware', lines: ['login check, admin check, id check'], kind: 'white', size: 9.5 });
  s += box(280, 148, 200, 40, { title: 'Controllers', lines: ['validation and business rules'], kind: 'white', size: 9.5 });
  s += box(280, 198, 200, 40, { title: 'Static files', lines: ['serves the built React app'], kind: 'white', size: 9.5 });

  s += box(556, 22, 116, 150, { title: 'MongoDB', lines: ['users', 'products', '(+ reviews)', 'orders', 'revokedtokens*'], kind: 'neutral' });
  s += box(556, 196, 116, 76, { title: 'PayPal API', lines: ['verifies a', 'payment'], kind: 'neutral', dash: true });

  s += arrow([[204, 120], [268, 120]], { both: true, label: 'HTTP + JSON', lx: 236, ly: 112, size: 9 });
  s += text(236, 136, '+ cookie', { anchor: 'middle', size: 9 });
  s += arrow([[492, 97], [556, 97]], { both: true, label: 'Mongoose', lx: 524, ly: 89, size: 9 });
  s += arrow([[492, 234], [556, 234]], { label: 'HTTPS', lx: 524, ly: 226, size: 9 });
  return svg(680, 280, 'Architecture: browser with its session data, Express server, MongoDB and PayPal', s);
}

// ------------------------------------------------------------------ Figure: request pipeline
function figPipeline() {
  const x = 170, w = 280, h = 50, gap = 22;
  const stages = [
    ['1  Login check (protect)', 'signature valid, not logged out, user exists', '401', 'BUG-08, BUG-09', 'authMiddleware.js'],
    ['2  Admin check (admin routes only)', 'is this user an admin?', '403', 'BUG-23', 'authMiddleware.js'],
    ['3  Id check', 'is the :id in the URL well formed?', '404', 'BUG-22', 'orderRoutes.js'],
    ['4  Validate the input', 'types, ranges, required fields', '400', 'BUG-04, 06, 14, 15,\n17, 18, 21, 26', 'controllers + validation.js'],
    ['5  Ownership and business rules', 'own order? enough stock? paid?', '400/404', 'BUG-03, 05, 07, 20, 24', 'orderController.js'],
  ];
  let s = pill(x + w / 2 - 70, 4, 'HTTP request + cookie', { w: 140, kind: 'white' });
  let y = 34;
  s += arrow([[x + w / 2, 22], [x + w / 2, y]]);
  stages.forEach(([title, line, code, bugs, file], i) => {
    s += box(x, y, w, h, { title, lines: [line], kind: 'white' });
    s += text(x - 10, y + h / 2 + 4, file, { anchor: 'end', size: 9, color: C.sub, italic: true });
    s += arrow([[x + w, y + h / 2], [500, y + h / 2]], { kind: 'bad', label: 'fails', lx: 475, ly: y + h / 2 - 5, size: 9 });
    s += pill(502, y + h / 2 - 9, code, { kind: 'bad', w: code.length > 3 ? 62 : 40 });
    s += text(502, y + h / 2 + 22, bugs, { size: 8.8, color: C.bad });
    if (i < stages.length - 1) s += arrow([[x + w / 2, y + h], [x + w / 2, y + h + gap]], { label: 'ok', lx: x + w / 2 + 6, ly: y + h + 15, anchor: 'start', size: 9 });
    y += h + gap;
  });
  y -= gap;
  s += arrow([[x + w / 2, y], [x + w / 2, y + 22]], { kind: 'good', label: 'ok', lx: x + w / 2 + 6, ly: y + 15, anchor: 'start', size: 9 });
  s += box(x, y + 22, w, 40, { title: 'Read or write MongoDB, answer 200/201', kind: 'good' });
  s += box(470, y + 22, 202, 40, { title: 'Error handler', lines: ['4xx + plain message, never a crash'], kind: 'warn', size: 9.5 });
  s += `<line x1="656" y1="${34 + 12}" x2="656" y2="${y + 22}" stroke="${C.warnStroke}" stroke-width="1.2" stroke-dasharray="4 4"/>` + text(648, 40, 'every rejection', { anchor: 'end', size: 8.6, color: C.warn });
  return svg(680, y + 70, 'Request pipeline in the fixed server with the rejection exit at each stage', s);
}

// ------------------------------------------------------------------ Figure: critical workflow
function figWorkflow() {
  const w = 118, h = 50, gap = 22, y1 = 26, y2 = 168;
  const steps = [
    ['Register / log in', 'TC-AUTH-01, 02, 08'],
    ['Search, open product', 'TC-WF-09, 04, 05'],
    ['Cart', 'TC-WF-02, 03, SES-08/09'],
    ['Shipping address', 'TC-VAL-04, 05'],
    ['Payment method', 'TC-BYP-UI-04'],
    ['Place order', 'TC-WF-01, NET-04/05, BYP-UI-05/06'],
    ['Order page', 'TC-WF-07, UA-04, NET-06'],
    ['Pay with PayPal', 'TC-WF-08, BR-05, BYP-C-04..08'],
    ['Admin marks|it delivered', 'TC-WF-08, BYP-C-03'],
    ['Customer sees|"Delivered"', 'TC-WF-08'],
  ];
  let s = text(1, 12, 'customer', { size: 9.5, color: C.acc, weight: 700 }) + text(1, y2 - 14, '', {});
  steps.forEach(([title, tests], i) => {
    const row = i < 5 ? 0 : 1;
    const col = row === 0 ? i : 9 - i;
    const x = 1 + col * (w + gap);
    const y = row === 0 ? y1 : y2;
    const kind = i === 8 ? 'warn' : 'acc';
    const [t1, t2] = title.split('|');
    s += box(x, y, w, h, { title: t1, lines: t2 ? [t2] : [], kind, titleSize: 10.5, size: 10 });
    s += circleNum(x + 10, y + 10, i + 1, i === 8 ? 'warn' : 'acc');
    s += text(x + w / 2, y + h + 14, tests, { anchor: 'middle', size: 8.6, color: C.sub });
    if (row === 0 && col < 4) s += arrow([[x + w, y + h / 2], [x + w + gap, y + h / 2]], { kind: 'acc' });
    if (row === 1 && col > 0) s += arrow([[x, y + h / 2], [x - gap, y + h / 2]], { kind: 'acc' });
  });
  const xLast = 1 + 4 * (w + gap) + w / 2;
  s += arrow([[xLast, y1 + h + 22], [xLast, y2]], { kind: 'acc' });
  s += text(1 + 1 * (w + gap) + w / 2, y2 + h + 34, 'admin', { size: 9.5, color: C.warn, weight: 700, anchor: 'middle' });
  return svg(680, y2 + h + 40, 'The ten steps of the critical shopping workflow and the tests that cover each step', s);
}

// ------------------------------------------------------------------ Figure: a test run
function figRun() {
  let s = '';
  s += pill(4, 132, 'npm test', { kind: 'dark', w: 66 });
  s += arrow([[70, 141], [92, 141]]);
  s += box(92, 118, 92, 46, { title: 'Playwright', lines: ['reads config'], kind: 'acc' });
  // web server
  s += frame(206, 6, 270, 96, 'webServer: scripts/test-env.mjs', { kind: 'neutral' });
  s += pill(216, 30, 'embedded MongoDB', { w: 122 });
  s += pill(344, 30, 'PayPal stub :5099', { w: 122 });
  s += pill(216, 54, 'app seeder', { w: 122 });
  s += pill(344, 54, 'ProShop :5055', { w: 122 });
  s += text(216, 92, 'restarts the backend if it crashes and counts crashes', { size: 8.8 });
  s += arrow([[138, 118], [138, 54], [206, 54]], { label: 'start, or reuse\nif already up', lx: 146, ly: 78, anchor: 'start', size: 8.8 });
  // setup
  s += box(206, 120, 100, 46, { title: 'setup', lines: ['re-seed the DB'], kind: 'white' });
  s += arrow([[184, 141], [206, 141]]);
  // projects
  const lanes = [['api', '70 runs', 'acc'], ['chromium', '74 runs', 'acc'], ['webkit', '74 runs', 'acc'], ['firefox', '74 (your machine)', 'neutral']];
  lanes.forEach(([n, c, k], i) => {
    const y = 112 + i * 40;
    s += box(338, y, 118, 32, { title: n, lines: [c], kind: k, titleSize: 10.5, size: 9, dash: n === 'firefox' });
    s += arrow([[306, 143], [322, 143], [322, y + 16], [338, y + 16]], { width: 1.1 });
  });
  s += text(397, 288, '4 parallel workers', { anchor: 'middle', size: 9, color: C.sub });
  // teardown
  s += box(488, 120, 104, 46, { title: 'destructive', lines: ['crash test, runs last'], kind: 'warn', size: 9 });
  s += arrow([[456, 128], [488, 140]]);
  // reports
  s += frame(488, 186, 184, 106, 'Results', { kind: 'good' });
  s += text(498, 222, 'terminal: one line per test', { size: 9.2 });
  s += text(498, 240, 'reports/html (npm run test:report)', { size: 9.2 });
  s += text(498, 258, 'reports/results.json', { size: 9.2 });
  s += text(498, 276, 'reports/junit.xml (for CI)', { size: 9.2 });
  s += arrow([[540, 166], [540, 186]], { kind: 'good' });
  s += arrow([[456, 244], [488, 244]], { kind: 'good' });
  return svg(680, 296, 'What happens during one test run, from npm test to the result files', s);
}

// ------------------------------------------------------------------ Figure: bypass testing
function figBypass() {
  let s = '';
  s += box(8, 128, 104, 48, { title: 'Test script', lines: ['or Postman'], kind: 'dark' });
  s += frame(160, 34, 250, 240, 'Browser', { kind: 'acc' });
  s += box(176, 60, 218, 36, { title: 'Form / page', kind: 'white' });
  s += box(176, 112, 218, 92, { title: 'Client-side checks', lines: ['qty list stops at the stock', 'rating list offers 1-5 only', 'type="email", disabled buttons', 'checkout steps in order'], kind: 'white', size: 9.5 });
  s += box(176, 220, 218, 36, { title: 'fetch() sends the request', kind: 'white' });
  s += arrow([[285, 96], [285, 112]]);
  s += arrow([[285, 204], [285, 220]]);
  s += box(436, 210, 92, 46, { title: 'page.route', lines: ['rewrites body'], kind: 'att', size: 9.5 });
  s += box(552, 66, 120, 150, { title: 'Server', lines: ['must check', 'every rule', 'again'], kind: 'neutral' });
  // normal path
  s += arrow([[112, 140], [176, 140]], { label: 'normal use', lx: 144, ly: 134, size: 9 });
  s += arrow([[394, 238], [436, 233]], { kind: 'att' });
  s += arrow([[528, 233], [552, 200]], { kind: 'att' });
  s += text(482, 290, '② change it after the checks', { size: 9.2, color: C.att, weight: 600, anchor: 'middle' });
  // route 1: direct
  s += arrow([[60, 128], [60, 14], [612, 14], [612, 66]], { kind: 'att', label: '① call the API directly: any value, any parameter, any order', lx: 336, ly: 10, size: 9.2 });
  // route 3: edit the page
  s += arrow([[112, 168], [176, 168]], { kind: 'att' });
  s += text(10, 196, '③ edit the page', { size: 9.2, color: C.att, weight: 600 });
  s += text(10, 209, 'or stored data', { size: 9.2, color: C.att, weight: 600 });
  // outcomes
  s += pill(552, 228, 'before fix: 201 accepted', { kind: 'bad', w: 120, size: 8.6 });
  s += pill(552, 252, 'after fix: 400 rejected', { kind: 'good', w: 120, size: 8.6 });
  return svg(680, 298, 'Three ways a bypass test gets around the browser checks to reach the server', s);
}

// ------------------------------------------------------------------ Figure: session data attacks
function figSession() {
  const rows = [
    ['localStorage.userInfo', 'set isAdmin = true', 'role is read from the database', 'SES-02', false],
    ['localStorage.userInfo', 'forged, with no cookie', 'no valid cookie → 401, UI logs out', 'SES-01', false],
    ['localStorage.cart', 'price changed to $0.01', 'price taken from the catalogue', 'SES-08', false],
    ['localStorage.cart', 'qty raised above stock', 'stock checked and reserved', 'SES-09', true],
    ['cookie jwt', 'payload edited (userId)', 'signature no longer matches → 401', 'SES-03', false],
    ['cookie jwt', 'signed with "abc123" / alg none', 'only the server secret is accepted', 'SES-04/05', false],
    ['cookie jwt', 'expiry in the past', 'expiry checked → 401, UI logs out', 'SES-06', false],
    ['cookie jwt', 'copied, reused after logout', 'revoked-token list → 401', 'BYP-C-01', true],
  ];
  const top = 28, rh = 40;
  let s = text(8, 16, 'Session data in the browser', { weight: 700, color: C.ink, size: 10.5 }) +
    text(322, 16, 'What the test does', { weight: 700, color: C.att, size: 10.5, anchor: 'middle' }) +
    text(560, 16, 'What the server does', { weight: 700, color: C.good, size: 10.5, anchor: 'middle' });
  rows.forEach(([data, attack, defence, test, wasBroken], i) => {
    const y = top + i * rh;
    s += box(8, y, 168, 30, { title: data, kind: 'warn', titleSize: 10 });
    s += arrow([[176, y + 15], [456, y + 15]], { kind: 'att', label: attack, lx: 316, ly: y + 10, size: 9.4 });
    s += text(316, y + 27, test, { anchor: 'middle', size: 8.6, color: C.sub });
    s += box(458, y, 214, 30, { lines: [defence], kind: wasBroken ? 'bad' : 'good', size: 9.4 });
  });
  const y = top + rows.length * rh + 6;
  s += `<rect x="458" y="${y}" width="12" height="10" rx="2" fill="${C.badFill}" stroke="${C.badStroke}"/>` + text(476, y + 9, 'red = missing in the original app', { size: 9 });
  return svg(680, y + 18, 'Each piece of client-side session data, how the tests tampered with it, and the server check that stops it', s);
}

// ------------------------------------------------------------------ Figure: session replay
function figReplay() {
  const lanes = [['Customer A', 70, 'acc'], ['Recorder', 200, 'neutral'], ['Server', 340, 'neutral'], ['Anonymous replay', 480, 'att'], ['Customer B replay', 610, 'att']];
  let s = '';
  for (const [name, x, k] of lanes) {
    s += box(x - 60, 6, 120, 28, { title: name, kind: k, titleSize: 10 });
    s += `<line x1="${x}" y1="34" x2="${x}" y2="300" stroke="${C.boxStroke}" stroke-dasharray="4 4"/>`;
  }
  const msg = (x1, x2, y, label, kind = 'neutral') => arrow([[x1, y], [x2, y]], { kind, label, lx: (x1 + x2) / 2, ly: y - 5, size: 9 });
  s += msg(70, 200, 60, 'checks out in the UI', 'acc');
  s += msg(200, 340, 84, 'each request passes on');
  s += box(146, 96, 108, 36, { lines: ['logs method,', 'URL and body'], kind: 'white', size: 9 });
  s += msg(480, 340, 160, 'every request, no cookie', 'att');
  s += msg(340, 480, 186, '401 (protected), 200 (catalogue)', 'good');
  s += msg(610, 340, 226, 'POST /api/orders, B\'s cookie', 'att');
  s += msg(340, 610, 252, '201: order belongs to B', 'good');
  s += box(282, 266, 116, 30, { lines: ["A's orders unchanged"], kind: 'good', size: 9 });
  return svg(680, 304, 'Sequence of the user-session replay test TC-SES-11', s);
}

// ------------------------------------------------------------------ Figure: network fault injection
function figNetwork() {
  let s = '';
  s += box(8, 70, 130, 56, { title: 'App page', lines: ['e.g. Place Order'], kind: 'acc' });
  s += box(196, 34, 200, 128, { title: 'page.route() interceptor', lines: ['answer 500 / 503', 'abort: refused, reset, failed', 'delay 2.5 s, or never answer', 'plus setOffline(true)'], kind: 'att' });
  s += box(458, 70, 100, 56, { title: 'Server', kind: 'neutral' });
  s += arrow([[138, 98], [196, 98]], { label: 'request', lx: 167, ly: 92, size: 9 });
  s += arrow([[396, 98], [458, 98]], { dash: true, label: 'only if let through', lx: 427, ly: 92, size: 8.6 });
  s += box(196, 182, 200, 86, { title: 'The test then checks', lines: ['an understandable error appears', 'the cart / form data is kept', 'the page does not crash', 'retrying works, nothing duplicated'], kind: 'good', size: 9.4 });
  s += arrow([[296, 162], [296, 182]], { kind: 'good' });
  s += box(572, 70, 100, 56, { title: 'MongoDB', lines: ['checked after'], kind: 'neutral', size: 9 });
  s += arrow([[558, 98], [572, 98]]);
  return svg(680, 274, 'How network faults are injected between the page and the server', s);
}

// ------------------------------------------------------------------ Figure: boundary values
function figBoundaries() {
  let s = '';
  const line = (y, label) => `<line x1="40" y1="${y}" x2="660" y2="${y}" stroke="${C.line}" stroke-width="1.2"/>` + text(40, y - 26, label, { weight: 700, color: C.ink, size: 10.5 });
  const seg = (x1, x2, y, kind) => `<rect x="${x1}" y="${y - 5}" width="${x2 - x1}" height="10" rx="3" fill="${kind === 'good' ? C.goodFill : kind === 'bad' ? C.badFill : C.box}" stroke="${kind === 'good' ? C.goodStroke : kind === 'bad' ? C.badStroke : C.boxStroke}"/>`;
  const tick = (x, y, top, bottom, kind = 'neutral') =>
    `<circle cx="${x}" cy="${y}" r="4.5" fill="${kind === 'bad' ? C.bad : kind === 'good' ? C.good : C.acc}"/>` +
    text(x, y - 10, top, { anchor: 'middle', size: 9.5, color: C.ink, weight: 600 }) + text(x, y + 20, bottom, { anchor: 'middle', size: 9, color: C.sub });
  // shipping
  let y = 50;
  s += line(y, 'Free shipping threshold (TC-BR-02): items total in $');
  s += seg(40, 380, y, 'neutral') + seg(380, 660, y, 'good');
  s += tick(250, y, '99.99', '$10 shipping', 'neutral') + tick(380, y, '100.00', '$10 shipping', 'neutral') + tick(510, y, '100.01', 'free', 'good');
  s += text(560, y + 36, 'rule: free when total > $100', { size: 9, anchor: 'middle', color: C.good });
  // quantity
  y = 140;
  s += line(y, 'Order quantity (TC-BYP-V-01, V-02, V-14), product with stock N');
  s += seg(40, 230, y, 'bad') + seg(230, 470, y, 'good') + seg(470, 660, y, 'bad');
  s += tick(90, y, '-3', 'reject', 'bad') + tick(180, y, '0', 'reject', 'bad') + tick(250, y, '1', 'accept', 'good') + tick(450, y, 'N', 'accept', 'good') + tick(530, y, 'N + 1', 'reject', 'bad');
  s += text(610, y + 36, 'also rejected: 1.5, "two"', { size: 9, anchor: 'middle', color: C.bad });
  // rating
  y = 230;
  s += line(y, 'Review rating (TC-BYP-V-03, V-14)');
  s += seg(40, 230, y, 'bad') + seg(230, 470, y, 'good') + seg(470, 660, y, 'bad');
  s += tick(130, y, '0', 'reject', 'bad') + tick(250, y, '1', 'accept', 'good') + tick(450, y, '5', 'accept', 'good') + tick(530, y, '6', 'reject', 'bad') + tick(620, y, '100', 'reject', 'bad');
  return svg(680, 272, 'Equivalence classes and boundary values used for shipping, quantity and rating', s);
}

// ------------------------------------------------------------------ Figure: three bugs up close
function figBugs() {
  let s = '';
  const lane = (y, label, kind) => pill(8, y, label, { kind, w: 62, size: 9 });
  const flow = (y, items, kind) => {
    let x = 82;
    items.forEach(([t, w], i) => {
      const k = i === items.length - 1 ? kind : 'white';
      s += box(x, y, w, 34, { lines: [t], kind: k, size: 9.2 });
      if (i < items.length - 1) s += arrow([[x + w, y + 17], [x + w + 14, y + 17]], { kind: i === items.length - 2 ? kind : 'neutral' });
      x += w + 14;
    });
  };
  // BUG-07
  s += text(8, 14, 'BUG-07: an order totalling $33.00 can never be paid', { weight: 700, color: C.ink, size: 10.5 });
  s += lane(26, 'before', 'bad');
  flow(22, [['totalPrice 33 (a number)', 128], ['(33).toString() = "33"', 132], ['PayPal says "33.00"', 120], ['"33" ≠ "33.00" → rejected', 152]], 'bad');
  s += lane(68, 'after', 'good');
  flow(64, [['totalPrice 33 (a number)', 128], ['(33).toFixed(2) = "33.00"', 132], ['PayPal says "33.00"', 120], ['equal → order paid', 152]], 'good');
  // BUG-08
  s += text(8, 124, 'BUG-08: a session cookie copied before logout still worked', { weight: 700, color: C.ink, size: 10.5 });
  s += lane(136, 'before', 'bad');
  flow(132, [['user logs out', 98], ['browser deletes its cookie', 140], ['copy sent later', 110], ['signature valid → 200 OK', 184]], 'bad');
  s += lane(178, 'after', 'good');
  flow(174, [['user logs out', 98], ['token id saved as revoked', 140], ['copy sent later', 110], ['on revoked list → 401', 184]], 'good');
  // BUG-01
  s += text(8, 234, 'BUG-01: one request without a file stopped the whole shop', { weight: 700, color: C.ink, size: 10.5 });
  s += lane(246, 'before', 'bad');
  flow(242, [['POST /api/upload, no file', 140], ['req.file is undefined', 120], ['read req.file.path', 104], ['uncaught error: process exits', 178]], 'bad');
  s += lane(288, 'after', 'good');
  flow(284, [['POST /api/upload, no file', 140], ['admin login required', 120], ['if (!req.file)', 104], ['400 Bad Request, still running', 178]], 'good');
  return svg(680, 324, 'Three defects shown as the path a request took before and after the fix', s);
}

// ------------------------------------------------------------------ Figure: results chart
function figResults() {
  const suites = [
    ['e2e/auth.spec.ts', 'Registration & login'], ['e2e/checkout.spec.ts', 'Checkout workflow'], ['e2e/admin.spec.ts', 'Admin CRUD'],
    ['e2e/unauthorized.spec.ts', 'Unauthorized (UI)'], ['e2e/session.spec.ts', 'Session data'], ['e2e/network.spec.ts', 'Network failures'],
    ['e2e/validation.spec.ts', 'Form validation'], ['e2e/bypass-ui.spec.ts', 'Bypass via UI'], ['api/access-control.api.spec.ts', 'Access control (API)'],
    ['api/bypass-value.api.spec.ts', 'Bypass: value'], ['api/bypass-parameter.api.spec.ts', 'Bypass: parameter'], ['api/bypass-control-flow.api.spec.ts', 'Bypass: control flow'],
    ['api/business-rules.api.spec.ts', 'Business rules'], ['destructive/upload-robustness.spec.ts', 'Crash test'],
  ];
  const x0 = 150, bw = 380, rh = 26, top = 30;
  let s = `<rect x="${x0}" y="6" width="12" height="10" rx="2" fill="#257de0"/>` + text(x0 + 18, 15, 'original ProShop', { size: 10, color: C.ink }) +
    `<rect x="${x0 + 130}" y="6" width="12" height="10" rx="2" fill="#f47230"/>` + text(x0 + 148, 15, 'after our fixes', { size: 10, color: C.ink });
  for (const t of [0, 0.5, 1]) {
    s += `<line x1="${x0 + t * bw}" y1="${top - 4}" x2="${x0 + t * bw}" y2="${top + suites.length * rh}" stroke="#e6e6e6"/>` + text(x0 + t * bw, top + suites.length * rh + 14, `${t * 100}%`, { anchor: 'middle', size: 9 });
  }
  suites.forEach(([file, name], i) => {
    const y = top + i * rh;
    const b = count(before, (r) => r.file === file);
    const a = count(after, (r) => r.file === file);
    s += text(x0 - 8, y + 13, name, { anchor: 'end', size: 9.8, color: C.ink });
    const bar = (v, yy, col, label) => `<rect x="${x0}" y="${yy}" width="${Math.max(1.5, v * bw)}" height="8" rx="2" fill="${col}"/>` + text(x0 + v * bw + 5, yy + 8, label, { size: 8.6 });
    s += bar(b.passed / b.total, y + 2, '#257de0', `${b.passed}/${b.total}`);
    s += bar(a.passed / a.total, y + 12, '#f47230', `${a.passed}/${a.total}`);
  });
  return svg(680, top + suites.length * rh + 22, 'Share of test executions passed per suite before and after the fixes', s);
}

// ------------------------------------------------------------------ Figure: timeline
function figTimeline() {
  const phases = [
    ['1  Import the app', 'neutral', ['Import ProShop v2, unmodified', '(upstream commit e23e3a8)']],
    ['2  Tests + baseline', 'acc', ['Add the Playwright suite and', 'the offline environment', 'Record the baseline run', 'Add the image-upload test', 'Isolate ordering tests']],
    ['3  Fix the app', 'good', ['Backend: input validation,', 'stock and payment rules', 'Backend: auth and access', 'Frontend: crashes, controls', 'Missing pieces: lockfile, LICENSE']],
    ['4  Verify + document', 'acc', ['Record before/after runs', 'README, Postman, report', 'Remove local paths', 'Fix defect counts']],
  ];
  let s = `<line x1="20" y1="40" x2="660" y2="40" stroke="${C.line}" stroke-width="2"/>`;
  phases.forEach(([title, kind, lines], i) => {
    const x = 8 + i * 168;
    s += `<circle cx="${x + 12}" cy="40" r="7" fill="${kind === 'good' ? C.good : kind === 'acc' ? C.acc : C.line}"/>`;
    s += text(x + 4, 26, title, { weight: 700, color: C.ink, size: 10.5 });
    s += box(x, 58, 160, 112, { lines, kind, size: 9.2 });
  });
  s += arrow([[640, 40], [672, 40]]);
  return svg(680, 176, 'The four phases of the work as recorded in the git history (14 commits)', s);
}

// ------------------------------------------------------------------ content
const sev = (s) => BUGS.filter((b) => b.severity === s).length;
const shot = (file, caption) => {
  const uri = img(file);
  return uri ? `<figure class="avoid"><img class="shot" src="${uri}"/><figcaption>${caption}</figcaption></figure>` : '';
};

const requirementRows = [
  ['A full web app: web UI, application server, database (e.g. MERN)', 'ProShop v2: React UI, Node.js/Express server, MongoDB', '<code>app/</code>'],
  ['E2E workflows with registration and/or authentication', '12 auth tests; registration is step 1 of the checkout test', '<code>tests/e2e/auth.spec.ts</code>'],
  ['Adding/editing records that update the database', 'orders, reviews, admin product/user create-edit-delete; every change read back from the DB', '<code>admin.spec.ts</code>, <code>checkout.spec.ts</code>'],
  ['A critical workflow across the app', 'register → cart → checkout → order → pay → admin delivers', 'TC-WF-01, TC-WF-08'],
  ['One client-side technique (bypass or session data) for negative and edge cases', 'both: bypass testing at three levels and session-data tampering/replay', '<code>bypass-*.spec.ts</code>, <code>session.spec.ts</code>'],
  ['… covering network failures', '12 fault-injection tests', '<code>network.spec.ts</code>'],
  ['… covering unauthorized access', '14 tests (UI and API) + IDOR, upload, roles', '<code>unauthorized.spec.ts</code>, <code>access-control.api.spec.ts</code>'],
  ['… covering form validation errors', '11 UI validation tests + 26 value-level bypass runs', '<code>validation.spec.ts</code>, <code>bypass-value.api.spec.ts</code>'],
  ['Playwright, Selenium or Cypress (+ Postman if needed)', 'Playwright 1.65 + a Postman collection run with Newman', '<code>playwright.config.ts</code>, <code>postman/</code>'],
  ['No AI agents or agentic frameworks for testing', 'all tests are fixed, deterministic Playwright scripts', '-'],
  ['Report: architecture, problems, tool choice, browser compatibility', 'report sections 3-7', '<code>docs/build-report.mjs</code>'],
  ['Report: test cases, bug reports, pass/fail summary', 'report sections 8-10', 'same'],
  ['Repository link: source, installation, test cases', 'one repository with README and a one-command setup', '<code>README.md</code>, <code>scripts/setup.mjs</code>'],
  ['One PDF named with the roll numbers', '<code>npm run report:pdf</code> with ROLL_NUMBERS', '<code>docs/</code>'],
];

const topBugs = ['BUG-01', 'BUG-03', 'BUG-04', 'BUG-05', 'BUG-06', 'BUG-07', 'BUG-08', 'BUG-10', 'BUG-13', 'BUG-29'].map((id) => BUGS.find((b) => b.id === id));

const testAnatomy = `<span class="dim">// tests/api/access-control.api.spec.ts</span>
test('TC-AC-04 a customer cannot read another customer\\'s order (IDOR)',
  async ({ <b>customer</b>, <b>newApi</b>, <b>stockedProduct</b> }) => {
    <span class="dim">// ① fixtures above: a fresh customer and a product with stock</span>
    <span class="dim">// ② arrange: the customer places an order</span>
    const order = await customer.placeOrderOk([{ product: stockedProduct, qty: 1 }]);
    const other = await newApi();          <span class="dim">// a second, separate session</span>
    await other.register();

    <span class="dim">// ③ act: the other customer asks for that order</span>
    const res = await other.ctx.get(\`/api/orders/\${order._id}\`);

    <span class="dim">// ④ assert: refused, and nothing leaked</span>
    expect([403, 404]).toContain(res.status());
    expect(await res.text()).not.toContain(customer.credentials!.email);
  });`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ProShop testing project - explained</title><style>${BASE_CSS}</style></head><body>

<section class="cover" style="justify-content:flex-start; gap:9mm">
  <div class="band">
    <div class="kicker">CSE731 Software Testing · Course project · Guide 1 of 2</div>
    <h1>The project explained</h1>
    <div class="sub">What the brief asked for, what we built, how we tested ProShop, what we found and how we fixed it, told with diagrams.</div>
  </div>
  <div>
    <p class="lead">In one sentence: we took an open-source online shop, wrote 131 automated tests that attack it the way real users and attackers would, found 31 defects, fixed them, and proved the fixes with the same tests.</p>
    <div class="grid3" style="grid-template-columns: repeat(4, 1fr); margin-top:5mm">
      <div class="kpi"><div class="v">131</div><div class="l">automated test cases<br>219 runs per execution</div></div>
      <div class="kpi"><div class="v">31</div><div class="l">defects found and fixed<br>${sev('Critical')} critical, ${sev('High')} high</div></div>
      <div class="kpi"><div class="v">100%</div><div class="l">pass rate after fixes<br>(59.4% on the original app)</div></div>
      <div class="kpi"><div class="v">656 / 656</div><div class="l">passed when repeated 3×<br>no flaky tests</div></div>
    </div>
    <h3>Contents</h3>
    <div class="toc">
      <div><span class="n">1</span>What we had to do</div><div><span class="n">2</span>How we worked</div>
      <div><span class="n">3</span>The application and its architecture</div><div><span class="n">4</span>Inside the server: one request</div>
      <div><span class="n">5</span>The critical workflow</div><div><span class="n">6</span>The test environment and a test run</div>
      <div><span class="n">7</span>Anatomy of one test</div><div><span class="n">8</span>Technique 1: bypass testing</div>
      <div><span class="n">9</span>Technique 2: session-data testing</div><div><span class="n">10</span>Technique 3: network failures</div>
      <div><span class="n">11</span>Unauthorized access and form validation</div><div><span class="n">12</span>What we found</div>
      <div><span class="n">13</span>How we fixed it</div><div><span class="n">14</span>Results</div>
      <div><span class="n">15</span>Glossary</div>
    </div>
    <p class="meta" style="margin-top:6mm">Companion guide: <b>Guide 2: Running the project and reading the results</b>, which covers how to install, run, check and present everything.</p>
  </div>
</section>

<h2 class="page-break"><span class="num">1</span>What we had to do</h2>
<p class="lead">The brief (<code>proj.pdf</code>) asks a team of two to test a full web application end to end and to hand in three things: documentation, testing artifacts and a repository. Every requirement is listed below with what we delivered for it.</p>
<table class="compact"><thead><tr><th style="width:36%">The brief asks for</th><th>What we delivered</th><th style="width:26%">Where to find it</th></tr></thead><tbody>
${requirementRows.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}
</tbody></table>
<div class="callout note"><b>One extra step we took</b>The tests found 31 defects in ProShop. Instead of only reporting them, we also fixed them in the app (as you asked) and ran the identical test suite again. This gives a clean before/after comparison: 130 of 219 passing on the original code, 219 of 219 on the fixed code.</div>

<h2 class="page-break"><span class="num">2</span>How we worked</h2>
<p>The project followed one loop: test, find out why a test failed, fix the right thing, test again. The figure below shows the whole path. The two loops matter most.</p>
<ul>
  <li><b>The upper loop</b> separates our mistakes from the app's mistakes. A failing test is a bug in the app only if the test itself is right, so every failure was checked first. The screenshot, the trace and the server's answer showed which side was wrong.</li>
  <li><b>The lower loop</b> keeps going until the same suite passes on the fixed app.</li>
</ul>
${fig(figProcess(),  'How the project was carried out. Blue steps are testing, red is reporting a defect, green is fixing and proving stability. The loop on the right sends test-script mistakes (for example a wrong locator) back for another run; the loop on the left repeats fixing until everything passes.', { cls: 'narrow' })}

<h2 class="page-break"><span class="num">3</span>The application and its architecture</h2>
<p><b>ProShop v2</b> is an open-source online shop built with the MERN stack: <b>M</b>ongoDB, <b>E</b>xpress, <b>R</b>eact and <b>N</b>ode.js. We took it from GitHub (<code>bradtraversy/proshop-v2</code>, MIT licence) instead of writing our own, as the brief allows. It has everything the brief needs: accounts, records that change, two roles and a real multi-step business workflow.</p>
<table><thead><tr><th style="width:18%">Who</th><th>What they can do</th></tr></thead><tbody>
<tr><td>Guest</td><td>browse and search products, view a product, fill a cart, register, log in</td></tr>
<tr><td>Customer</td><td>check out (shipping, payment method, place order), pay with PayPal, see order history, write reviews, edit profile</td></tr>
<tr><td>Admin</td><td>create, edit and delete products (with images), edit and delete users, see all orders, mark orders delivered</td></tr>
</tbody></table>
${fig(figArchitecture(), 'Architecture. The browser keeps the user\'s session data: who they are and whether they are admin (<code>userInfo</code>), the cart with prices and quantities, and the login cookie. The server must never trust that data, because anyone can edit it. * <code>revokedtokens</code> was added by our fix for logout (BUG-08).')}
<div class="callout warn"><b>Why the yellow boxes matter</b>Everything stored in the browser can be changed by the user: <code>isAdmin</code>, prices and quantities. Our session-data tests (section 9) change exactly these values and check that the server ignores them.</div>

<h2 class="page-break"><span class="num">4</span>Inside the server: what happens to one request</h2>
<p>In the fixed app, every API request passes through five checks before it can touch the database. Each check has its own exit, and each exit returns a clear 4xx answer. The figure below shows where each of our fixes sits. Most defects came from checks that were missing in the original app.</p>
${fig(figPipeline(), 'The request pipeline after the fixes. Each stage can reject a request (red exit) with the status code shown; the bug numbers show which defects were fixed at that stage. The error handler turns every rejection into a plain message instead of a crash or an internal database error.')}

<h2 class="page-break"><span class="num">5</span>The critical workflow</h2>
<p>The brief asks for a "critical workflow across the web application". In a shop, that is buying something. The figure below follows it from registration to delivery and lists the tests that check each step. <b>TC-WF-01</b> walks steps 1-7 in a real browser and then reads the order back from the database. <b>TC-WF-08</b> continues with payment and the admin's delivery (steps 8-10).</p>
${fig(figWorkflow(), 'The shopping workflow in ten steps (read the top row left to right, then the bottom row right to left). Under each step are the test cases that exercise it, including the negative ones: network drops at "Place order" (NET-04), another customer opening the order page (UA-04), and payments with the wrong amount (BYP-C).')}
<div class="grid2">
  <div class="card"><h4>How the tests know prices are right</h4><p class="small">A small <b>test oracle</b> in <code>tests/support/data.ts</code> recomputes every total from the shop's stated rules: items × price, 15% tax, free shipping above $100. The UI and the stored order must both match it. Example: 2 × $89.99 gives items $179.98, shipping $0, tax $27.00 and total $206.98.</p></div>
  <div class="card"><h4>How the tests know the database changed</h4><p class="small">After a step in the browser, the test asks the API with an <b>independent session</b>, for example "list my orders" or "log in with the new password", and checks the stored values. A page that only <i>looks</i> right is not enough.</p></div>
</div>

<h2 class="page-break"><span class="num">6</span>The test environment and a test run</h2>
<p>Tests are only useful if anyone can run them the same way, every time. <code>scripts/test-env.mjs</code> starts everything the shop needs, with no installation and no internet:</p>
<ul>
  <li><b>Embedded MongoDB</b> (mongodb-memory-server): a real database server, started and thrown away automatically.</li>
  <li><b>PayPal stub</b>: a tiny fake PayPal API. The transaction id tells it what to answer, for example <code>COMPLETED_33.00_x</code>. This makes payment verification testable offline, including the wrong-amount and reused-transaction cases.</li>
  <li><b>The app's own seeder</b>: the same 3 users and 6 products every time.</li>
  <li><b>Crash watcher</b>: if the backend dies, the crash is recorded and the backend is restarted. A test can then prove that a crash happened (BUG-01) without breaking all the other tests.</li>
</ul>
${fig(figRun(), 'One test run. Playwright starts the environment (or reuses one that is already running), re-seeds the database, runs the four projects in parallel, runs the crash test last, and writes the results. The Firefox project is configured but could not start inside the sandbox we worked in; it runs normally on your machine.')}
<div class="grid2">
  <div class="card"><h4>Why API tests run once but UI tests run per browser</h4><p class="small">An HTTP request is the same whichever browser you use, so the 70 API test runs execute once. UI tests depend on the browser engine, so the same 74 run in Chromium and in WebKit (Safari's engine), and in Firefox on your machine.</p></div>
  <div class="card"><h4>Why every test creates its own data</h4><p class="small">Tests run in parallel on one database. Each test registers fresh users and creates its own products, so two tests never fight over the same record. A stability run showed why this matters: once stock was correctly reduced, tests sharing a seeded product ran out of stock.</p></div>
</div>

<h2><span class="num">7</span>Anatomy of one test</h2>
<p>Every test follows the same pattern: <b>arrange</b> data with fixtures, <b>act</b> through the UI or the API, then <b>assert</b> on what the user sees <i>and</i> on what the server stored. This is the IDOR test (one customer reading another customer's order):</p>
<pre class="term">${testAnatomy}</pre>
<p><b>Fixtures</b> (<code>tests/support/fixtures.ts</code>) hand each test a ready-made customer, an admin session or a product. <b>Page objects</b> (<code>tests/pages/shop.ts</code>) hide the details of each screen: a test says <code>shop.checkout.fillShipping()</code> instead of repeating locators. Locators use roles and labels, such as "the button named Place Order", so the tests survive styling changes.</p>

<h2 class="page-break"><span class="num">8</span>Technique 1: bypass testing</h2>
<p>A web page limits what a user can enter: a dropdown offers only certain values, an email box rejects text without "@", a button is disabled. <b>Bypass testing</b> (Offutt et al., 2004) asks what happens when someone goes around those limits. Anyone can do that with browser tools or Postman, so the server must enforce every rule itself. The figure below shows the three routes our tests take.</p>
${fig(figBypass(), 'Three ways around the browser\'s checks: ① send the request directly to the API, ② let the page build the request and rewrite it on the way out with page.route(), ③ change the page or its stored data so the check no longer applies. On the original app most of these requests were accepted (red); after the fixes they are rejected (green).')}
<table><thead><tr><th style="width:15%">Level</th><th style="width:28%">What is bypassed</th><th>Examples from our tests</th><th style="width:15%">Result before fix</th></tr></thead><tbody>
<tr><td><b>Value</b></td><td>the allowed values of one field</td><td>quantity -3, 0, 1.5, "two", stock+1 · rating 0, 6, 100 · email "plainaddress" · price -15 · search "(" · login with <code>{"$gt": ""}</code></td><td><span class="tag fail">25 of 26 failed</span></td></tr>
<tr><td><b>Parameter</b></td><td>which fields are sent</td><td>own price/total/name in the order · <code>isAdmin: true</code> on sign-up · another user's id · missing orderItems or address · admin update without <code>isAdmin</code></td><td><span class="tag fail">7 of 15 failed</span></td></tr>
<tr><td><b>Control flow</b></td><td>the order of steps and session life</td><td>cookie reused after logout · deliver before pay · pay twice · skip checkout steps · double-click Place Order · empty-cart order</td><td><span class="tag fail">6 of 10 failed</span></td></tr>
</tbody></table>
<p class="small muted">The parameter and control-flow rows also show controls that worked from the start, such as server-side price recalculation and ignoring <code>isAdmin</code> at sign-up. A good suite proves what is safe as well as what is broken.</p>

<h2 class="page-break"><span class="num">9</span>Technique 2: session-data testing</h2>
<p>ProShop keeps the session partly in the browser: who you are, whether you are an admin, and your cart. Session-data tests change, forge, expire, remove or replay that data, then check that the server stays in control. Each row of the figure below is one test.</p>
${fig(figSession(), 'Session-data tampering. Left: the piece of data the test changes. Middle: the change (and the test id). Right: what the server does about it. The two red rows were not handled by the original app: quantities above stock were accepted (BUG-04/05) and a cookie copied before logout kept working (BUG-08).')}
<h3>Replaying a real user session</h3>
<p>The second idea, from user-session based testing (Elbaum et al., 2005), is to record a real user's session and replay it in other contexts. TC-SES-11 records every request of a checkout made in the browser. It then sends all of them again, first with no login and then as a different customer.</p>
${fig(figReplay(), 'TC-SES-11. The recorder wraps the page\'s fetch() so it can save each request\'s method, URL and body. Replayed without a session, every protected request must be refused (401). Replayed as customer B, the new order must belong to B, and customer A\'s orders must not change.')}

<h2 class="page-break"><span class="num">10</span>Technique 3: network failures</h2>
<p>Real users lose Wi-Fi, servers time out, proxies return errors. Playwright can stand between the page and the server and decide what happens to each request, which is how these tests create failures on demand.</p>
${fig(figNetwork(), 'Network fault injection. page.route() intercepts the request and returns an error, drops the connection or delays it; setOffline() cuts the network completely. The test then checks the user experience and the database.')}
<div class="grid2">
  ${shot('orig-net04-crash-crop.png', '<b>Before the fix</b> (TC-NET-04, original app): the connection drops while placing an order, and the whole page is replaced by "Unexpected Application Error". The cart screen is gone. This is BUG-10.')}
  ${shot('fixed-net04-crop.png', '<b>After the fix</b>: the same failure shows an error message, the order summary and cart stay on screen, and "Place Order" can be clicked again. The message is still the browser\'s raw text; friendlier wording would be a further improvement.')}
</div>

<h2 class="page-break"><span class="num">11</span>Unauthorized access and form validation</h2>
<p><b>Unauthorized access</b> tests try every protected page as a guest (sent to login) and every admin page as a customer (refused). They call every protected API without a session (401) and every admin API as a customer (403). They also open another customer's order, the classic <b>IDOR</b> (insecure direct object reference). The screenshots below show TC-UA-04 on both versions.</p>
<div class="grid2">
  ${shot('orig-ua04-idor-crop.png', '<b>Before</b>: logged in as one tester, the page shows a <i>different</i> customer\'s name, email and address (BUG-03).')}
  ${shot('fixed-ua04-crop.png', '<b>After</b>: the same URL answers "Order not found". The server returns 404, so it does not even reveal that the order exists.')}
</div>
<p><b>Form validation</b> tests use two classic black-box techniques. <b>Equivalence partitioning</b> splits inputs into groups that should behave alike (valid email, missing "@", empty). <b>Boundary value analysis</b> tests the edges where mistakes hide. The figure below shows the boundaries we used.</p>
${fig(figBoundaries(), 'Boundary values. Shipping is free only when the items total is strictly above $100, so 100.00 still pays $10. Quantities must be whole numbers from 1 to the stock. Ratings must be 1 to 5. Green values must be accepted, red ones refused.')}

<h2 class="page-break"><span class="num">12</span>What we found</h2>
<p>The original app failed 89 of 219 test runs. Those failures trace back to 29 distinct defects. Two more came from installation and code review, which makes <b>31 defects</b>: ${sev('Critical')} critical, ${sev('High')} high, ${sev('Medium')} medium and ${sev('Low')} low. The ten that matter most:</p>
<table><thead><tr><th style="width:11%">ID</th><th style="width:11%">Severity</th><th>Defect</th><th style="width:22%">Found by</th></tr></thead><tbody>
${topBugs.map((b) => `<tr><td><b>${b.id}</b></td><td>${b.severity}</td><td>${esc(b.title)}</td><td class="small">${b.tests.slice(0, 2).join(', ')}${b.tests.length > 2 ? ' …' : ''}</td></tr>`).join('')}
</tbody></table>
<p class="small muted">The full reports, with steps to reproduce, expected and actual results, and the fix for each defect, are in the project report (section 10) and in <code>docs/bugs.mjs</code>.</p>
${fig(figBugs(), 'Three defects up close, each drawn as the path a request takes before (red) and after (green) the fix.')}

<h2 class="page-break"><span class="num">13</span>How we fixed it</h2>
<p>We fixed the <b>server first</b>, because a check that exists only in the browser is not a check (section 8). Then we fixed the <b>frontend</b> so the user sees sensible behaviour. Each fix carries a <code>FIX (BUG-nn)</code> comment in the code. The commits are grouped so that every fix can be read next to the bugs it closes. A typical fix is small. This is the whole change for BUG-07:</p>
<pre><span style="color:${C.bad}">- const paidCorrectAmount = order.totalPrice.toString() === value;</span>
<span style="color:${C.good}">+ const paidCorrectAmount =
+   Number(payment.value).toFixed(2) === Number(order.totalPrice).toFixed(2);</span></pre>
<p>Others needed new pieces. Logout now records the token's id in a <code>RevokedToken</code> collection, and MongoDB deletes each entry automatically when the token would have expired anyway. Placing an order now reserves stock with an <i>atomic, conditional</i> update ("subtract 2 only if at least 2 are left"), so two customers cannot both buy the last unit.</p>
${fig(figTimeline(), 'The work as it appears in the git history: the untouched app first, then the tests and the baseline run, then the fixes, then the final runs and documentation. Because the original app is its own commit, anyone can re-run the suite against it.')}
<div class="callout note"><b>Missing pieces we also repaired</b>The upstream repository's <code>package-lock.json</code> did not match its <code>package.json</code>, so <code>npm ci</code> failed (BUG-30). <code>.env.example</code> did not list every setting, and there was no LICENSE file even though the project is MIT licensed.</div>

<h2 class="page-break"><span class="num">14</span>Results</h2>
<div class="grid3" style="grid-template-columns: repeat(4,1fr); margin-bottom:4mm">
  <div class="kpi"><div class="v">130 / 219</div><div class="l">passed on the original app (59.4%)</div></div>
  <div class="kpi"><div class="v">219 / 219</div><div class="l">passed on the fixed app (100%)</div></div>
  <div class="kpi"><div class="v">656 / 656</div><div class="l">passed in 3 back-to-back repeats</div></div>
  <div class="kpi"><div class="v">35 / 35</div><div class="l">Postman assertions passed (13 fail on the original)</div></div>
</div>
${fig(figResults(), 'Share of test runs passed per suite, original app (blue) vs. fixed app (orange). The bypass suites failed most on the original app: its server trusted whatever the browser sent.')}
<ul>
  <li><b>Browsers.</b> Chromium and WebKit failed exactly the same tests on the original app and both pass everything now. The defects were in the application logic, not in browser differences.</li>
  <li><b>Speed.</b> One full run (219 tests, 4 parallel workers) takes about 1.2-1.3 minutes.</li>
  <li><b>Independent confirmation.</b> The Postman collection, a second tool written separately, finds the same kinds of defects on the original app and passes on the fixed one.</li>
  <li><b>Fresh-clone check.</b> We cloned the repository into an empty folder and followed the README exactly. Setup succeeded and all 220 tests passed (the 219 plus the setup step).</li>
</ul>
<div class="callout warn"><b>What 100% does not mean</b>Passing tests show that the checks we wrote hold, not that the app has no bugs left. Not covered:<ul><li>the real PayPal button (it needs a PayPal account and the internet; payment verification was tested through the stub instead);</li><li>performance and accessibility;</li><li>Firefox results, which you can add by running the configured project.</li></ul></div>

<h2><span class="num">15</span>Glossary</h2>
<table><tbody>
<tr><th style="width:24%">E2E (end-to-end) test</th><td>A test that drives the real app the way a user would, through browser and server to database, and checks the result at every layer.</td></tr>
<tr><th>Playwright</th><td>Microsoft's browser automation and test runner. It controls Chromium, Firefox and WebKit and can also send HTTP requests directly.</td></tr>
<tr><th>Bypass testing</th><td>Sending the server input that the page would never allow, to check that the server enforces the rules itself.</td></tr>
<tr><th>Session data</th><td>What identifies the user between requests: here the <code>jwt</code> cookie plus <code>userInfo</code> and the cart in localStorage.</td></tr>
<tr><th>JWT</th><td>JSON Web Token: a signed string holding the user id and an expiry date. If anyone changes it, the signature no longer matches.</td></tr>
<tr><th>IDOR</th><td>Insecure direct object reference: reaching someone else's record just by changing an id in the URL.</td></tr>
<tr><th>401 / 403 / 404 / 400</th><td>"Log in first" / "logged in but not allowed" / "not found" / "your input is invalid". A 500 means the server itself failed.</td></tr>
<tr><th>Test oracle</th><td>An independent way to know the right answer: here, a function that recomputes order totals from the pricing rules.</td></tr>
<tr><th>Stub / service virtualisation</th><td>A stand-in for an outside service (PayPal) that answers in a controlled way, so tests are fast, offline and repeatable.</td></tr>
<tr><th>Flaky test</th><td>A test that sometimes passes and sometimes fails without any code change. Our three back-to-back repeats found none.</td></tr>
<tr><th>Baseline</th><td>The results of the suite on the original, unmodified app: the "before" picture.</td></tr>
</tbody></table>
</body></html>`;

export async function buildProjectExplained(outDir) {
  const out = path.join(outDir, 'Guide-1-Project-Explained.pdf');
  fs.writeFileSync(path.join(outDir, 'guide-1.html'), html);
  await renderPdf(html, out, 'Guide 1 · The project explained');
  return out;
}
