// Reads a Playwright JSON report and prints pass/fail counts per project and per suite, plus the
// failing tests. Usage: node scripts/summarize-results.mjs [reports/results.json]
import fs from 'node:fs';

export function flatten(rep) {
  const rows = [];
  const walk = (suite, fileName) => {
    const f = suite.file || fileName;
    for (const spec of suite.specs || []) {
      for (const t of spec.tests) {
        const r = t.results[t.results.length - 1];
        const status = !r ? 'skipped' : r.status === 'passed' ? 'passed' : r.status === 'skipped' ? 'skipped' : 'failed';
        const id = (spec.title.match(/^(TC-[A-Z]+(?:-[A-Z]+)?-\d+)/) || [])[1] || spec.title;
        const error = r?.errors?.[0]?.message?.replace(/\u001b\[[0-9;]*m/g, '').split('\n').find((l) => l.trim()) || '';
        rows.push({ project: t.projectName, file: f, title: spec.title, id, status, duration: r?.duration ?? 0, error });
      }
    }
    for (const s of suite.suites || []) walk(s, f);
  };
  for (const s of rep.suites) walk(s, s.file);
  return rows.filter((r) => r.project !== 'setup');
}

if (process.argv[1] && process.argv[1].endsWith('summarize-results.mjs')) {
  const file = process.argv[2] || 'reports/results.json';
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  const rows = flatten(report);
  const tally = (key) => {
    const m = new Map();
    for (const r of rows) {
      const k = r[key];
      const v = m.get(k) || { passed: 0, failed: 0, skipped: 0 };
      v[r.status] += 1;
      m.set(k, v);
    }
    return m;
  };
  const total = rows.length;
  const passed = rows.filter((r) => r.status === 'passed').length;
  console.log(`Total ${total}  passed ${passed}  failed ${rows.filter((r) => r.status === 'failed').length}  pass rate ${((100 * passed) / total).toFixed(1)}%\n`);
  for (const key of ['project', 'file']) {
    console.log(`By ${key}:`);
    for (const [k, v] of tally(key)) console.log(`  ${String(k).padEnd(42)} pass ${v.passed}  fail ${v.failed}  skip ${v.skipped}`);
    console.log();
  }
  console.log('Failing:');
  for (const r of rows.filter((x) => x.status === 'failed')) console.log(`  [${r.project}] ${r.title.slice(0, 95)}`);
}
