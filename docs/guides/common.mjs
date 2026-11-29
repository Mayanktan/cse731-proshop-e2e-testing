// Shared pieces for the two explanatory guides: page styles, hand-drawn SVG helpers and PDF output.
import fs from 'node:fs';
import { chromium } from '@playwright/test';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Colour roles. One accent (blue) for "our harness / the thing being explained", orange for attacks
// and bypasses, green for accepted/after-fix, red for rejected/before-fix, neutral greys otherwise.
export const C = {
  ink: '#1d1d1f', sub: '#4f5661', line: '#7d8590',
  box: '#f6f7f9', boxStroke: '#c2c8d0',
  acc: '#1f6fd1', accFill: '#eaf2fc', accStroke: '#8fb5ea',
  att: '#c2510c', attFill: '#fdf1e7', attStroke: '#efb48a',
  good: '#1e7b45', goodFill: '#e7f5ec', goodStroke: '#93cfa9',
  bad: '#b42318', badFill: '#fdecea', badStroke: '#efa59d',
  warn: '#8a6100', warnFill: '#fdf6dd', warnStroke: '#e5cf86',
};
const KIND = {
  neutral: [C.box, C.boxStroke, C.ink],
  acc: [C.accFill, C.accStroke, C.ink],
  att: [C.attFill, C.attStroke, C.ink],
  good: [C.goodFill, C.goodStroke, C.ink],
  bad: [C.badFill, C.badStroke, C.ink],
  warn: [C.warnFill, C.warnStroke, C.ink],
  white: ['#ffffff', C.boxStroke, C.ink],
  dark: ['#24292f', '#24292f', '#ffffff'],
};
const ARROW = { neutral: C.line, acc: C.acc, att: C.att, good: C.good, bad: C.bad, warn: C.warn };

export function svg(w, h, label, body) {
  const markers = Object.entries(ARROW)
    .map(([k, col]) => `<marker id="a-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker>`)
    .join('');
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg" font-family="Helvetica, Arial, sans-serif"><defs>${markers}</defs>${body}</svg>`;
}

/** Centered multi-line text block. `title` is bold; `lines` are regular. */
export function textBlock(cx, cy, { title, lines = [], size = 10.5, titleSize = 11.5, color = C.ink, sub = C.sub, anchor = 'middle', x } = {}) {
  const rows = [];
  if (title) rows.push({ t: title, s: titleSize, w: 700, c: color });
  for (const l of lines) rows.push({ t: l, s: size, w: 400, c: sub });
  const lh = (r) => r.s + 3.5;
  const total = rows.reduce((a, r) => a + lh(r), 0);
  let y = cy - total / 2;
  return rows
    .map((r) => {
      y += lh(r);
      return `<text x="${anchor === 'middle' ? cx : x}" y="${(y - 3.5).toFixed(1)}" font-size="${r.s}" font-weight="${r.w}" fill="${r.c}" text-anchor="${anchor}">${esc(r.t)}</text>`;
    })
    .join('');
}

export function box(x, y, w, h, { title, lines = [], kind = 'neutral', r = 8, dash = false, size, titleSize, align = 'middle' } = {}) {
  const [fill, stroke, ink] = KIND[kind];
  const sub = kind === 'dark' ? '#d0d7de' : C.sub;
  const rect = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
  const text = align === 'middle'
    ? textBlock(x + w / 2, y + h / 2, { title, lines, color: ink, sub, size, titleSize })
    : textBlock(0, y + h / 2, { title, lines, color: ink, sub, size, titleSize, anchor: 'start', x: x + 10 });
  return rect + text;
}

/** Group frame with a label in its top-left corner. */
export function frame(x, y, w, h, label, { kind = 'neutral', dash = false } = {}) {
  const [fill, stroke] = KIND[kind];
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${fill}" fill-opacity="0.55" stroke="${stroke}" stroke-width="1.2"${dash ? ' stroke-dasharray="6 4"' : ''}/>` +
    `<text x="${x + 10}" y="${y + 16}" font-size="11" font-weight="700" fill="${C.ink}">${esc(label)}</text>`;
}

export function diamond(cx, cy, w, h, lines, { kind = 'warn' } = {}) {
  const [fill, stroke, ink] = KIND[kind];
  return `<polygon points="${cx},${cy - h / 2} ${cx + w / 2},${cy} ${cx},${cy + h / 2} ${cx - w / 2},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>` +
    textBlock(cx, cy, { lines, size: 10.5, sub: ink });
}

/** Polyline arrow through the given points with an optional label. */
export function arrow(pts, { kind = 'neutral', label, lx, ly, anchor = 'middle', dash = false, width = 1.4, both = false, size = 9.5 } = {}) {
  const col = ARROW[kind];
  const p = pts.map(([x, y]) => `${x},${y}`).join(' ');
  let out = `<polyline points="${p}" fill="none" stroke="${col}" stroke-width="${width}"${dash ? ' stroke-dasharray="5 4"' : ''} marker-end="url(#a-${kind})"${both ? ` marker-start="url(#a-${kind})"` : ''}/>`;
  if (label) {
    const [ax, ay] = lx !== undefined ? [lx, ly] : [(pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2 - 5];
    out += label
      .split('\n')
      .map((t, i) => `<text x="${ax}" y="${ay + i * (size + 3)}" font-size="${size}" fill="${col === C.line ? C.sub : col}" text-anchor="${anchor}" font-weight="${kind === 'neutral' ? 400 : 600}">${esc(t)}</text>`)
      .join('');
  }
  return out;
}

export function text(x, y, t, { size = 10, color = C.sub, anchor = 'start', weight = 400, italic = false } = {}) {
  return String(t)
    .split('\n')
    .map((line, i) => `<text x="${x}" y="${y + i * (size + 3.5)}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''}>${esc(line)}</text>`)
    .join('');
}

/** Small rounded label, e.g. a test id or HTTP status. */
export function pill(x, y, t, { kind = 'neutral', size = 9.5, w } = {}) {
  const [fill, stroke, ink] = KIND[kind];
  const width = w ?? Math.max(28, t.length * size * 0.58 + 12);
  return `<rect x="${x}" y="${y}" width="${width}" height="${size + 8}" rx="${(size + 8) / 2}" fill="${fill}" stroke="${stroke}"/>` +
    `<text x="${x + width / 2}" y="${y + size + 3}" font-size="${size}" text-anchor="middle" fill="${ink}" font-weight="600">${esc(t)}</text>`;
}

export function circleNum(cx, cy, n, kind = 'acc') {
  const col = ARROW[kind] || C.acc;
  return `<circle cx="${cx}" cy="${cy}" r="9" fill="${col}"/><text x="${cx}" y="${cy + 3.5}" font-size="10" font-weight="700" fill="#fff" text-anchor="middle">${n}</text>`;
}

/** Numbered figures per document. */
export function figureCounter() {
  let n = 0;
  return (svgMarkup, caption, { cls = '' } = {}) => {
    n += 1;
    return `<figure class="${cls}">${svgMarkup}<figcaption><b>Figure ${n}.</b> ${caption}</figcaption></figure>`;
  };
}

export const BASE_CSS = `
@page { size: A4; margin: 16mm 15mm 18mm 15mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: Helvetica, Arial, sans-serif; color: ${C.ink}; font-size: 10.3pt; line-height: 1.5; margin: 0; }
h1 { font-size: 22pt; line-height: 1.15; margin: 0 0 3mm; }
h2 { font-size: 15pt; margin: 7mm 0 3mm; padding-left: 3mm; border-left: 4px solid ${C.acc}; break-after: avoid; }
h2 .num { color: ${C.acc}; margin-right: 1.5mm; }
h3 { font-size: 11.5pt; margin: 5mm 0 2mm; break-after: avoid; }
p { margin: 0 0 2.6mm; }
ul, ol { margin: 0 0 3mm; padding-left: 5.5mm; }
li { margin-bottom: 1.1mm; }
b { font-weight: 700; }
code { font-family: Menlo, Consolas, monospace; font-size: 8.6pt; background: #f1f3f6; padding: 0 3px; border-radius: 3px; }
pre { font-family: Menlo, Consolas, monospace; font-size: 8.3pt; line-height: 1.45; background: #f6f8fa; border: 1px solid #e1e4e8; padding: 3mm 3.5mm; border-radius: 6px; white-space: pre-wrap; margin: 0 0 3.5mm; break-inside: avoid; }
pre.term { background: #1f2328; color: #e6edf3; border-color: #1f2328; }
pre.term .ok { color: #7ee2a8; } pre.term .bad { color: #ff9b91; } pre.term .dim { color: #9da7b3; } pre.term .cmd { color: #ffd479; }
table { border-collapse: collapse; width: 100%; margin: 0 0 4mm; font-size: 9pt; }
th, td { border: 1px solid #dde1e6; padding: 1.6mm 2mm; text-align: left; vertical-align: top; }
th { background: #f1f4f8; font-weight: 700; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
td.n { text-align: right; font-variant-numeric: tabular-nums; }
figure { margin: 3mm 0 5mm; break-inside: avoid; }
figure svg { width: 100%; height: auto; display: block; }
figure.narrow svg { width: 80%; margin: 0 auto; }
table.compact { font-size: 8.4pt; } table.compact td, table.compact th { padding: 1.1mm 1.6mm; }
figcaption { font-size: 8.8pt; color: ${C.sub}; margin-top: 1.5mm; }
.page-break { break-before: page; }
.avoid { break-inside: avoid; }
.lead { font-size: 11pt; color: #33383f; }
.callout { border-radius: 6px; padding: 2.6mm 3.5mm; margin: 0 0 4mm; break-inside: avoid; border: 1px solid; }
.callout.note { background: ${C.accFill}; border-color: ${C.accStroke}; }
.callout.tip { background: ${C.goodFill}; border-color: ${C.goodStroke}; }
.callout.warn { background: ${C.warnFill}; border-color: ${C.warnStroke}; }
.callout.say { background: #f4f0fb; border-color: #c9b8ea; }
.callout > b:first-child { display: block; margin-bottom: 0.8mm; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }
.grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3mm; }
.card { border: 1px solid #dde1e6; border-radius: 8px; padding: 3mm; break-inside: avoid; }
.card h4 { margin: 0 0 1.5mm; font-size: 10.5pt; }
.kpi { border: 1px solid #dde1e6; border-radius: 8px; padding: 3mm; }
.kpi .v { font-size: 18pt; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }
.kpi .l { font-size: 8.5pt; color: ${C.sub}; }
.tag { display: inline-block; font-size: 7.8pt; font-weight: 700; padding: 0.2mm 1.8mm; border-radius: 3px; border: 1px solid; white-space: nowrap; }
.tag.pass { color: ${C.good}; background: ${C.goodFill}; border-color: ${C.goodStroke}; }
.tag.fail { color: ${C.bad}; background: ${C.badFill}; border-color: ${C.badStroke}; }
.tag.info { color: ${C.acc}; background: ${C.accFill}; border-color: ${C.accStroke}; }
.muted { color: ${C.sub}; }
.small { font-size: 8.8pt; }
.cover { height: 255mm; display: flex; flex-direction: column; justify-content: space-between; }
.cover .band { background: linear-gradient(135deg, #1f6fd1 0%, #3d8be8 55%, #69a8f0 100%); color: #fff; border-radius: 12px; padding: 14mm 12mm; }
.cover .band .kicker { font-size: 10pt; letter-spacing: .08em; text-transform: uppercase; opacity: .9; }
.cover .band h1 { color: #fff; font-size: 26pt; margin: 4mm 0 3mm; }
.cover .band .sub { font-size: 12pt; opacity: .95; }
.cover .meta { font-size: 9.5pt; color: ${C.sub}; }
.toc { columns: 2; column-gap: 8mm; font-size: 10pt; }
.toc div { break-inside: avoid; margin-bottom: 1.5mm; }
.toc .n { color: ${C.acc}; font-weight: 700; display: inline-block; width: 7mm; }
img.shot { width: 100%; border: 1px solid #dde1e6; border-radius: 6px; display: block; }
`;

export async function renderPdf(html, outPath, footerTitle) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({
    path: outPath,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: `<div style="font-size:7.5pt;color:#7d8590;width:100%;padding:0 15mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif"><span>${footerTitle}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    margin: { top: '15mm', bottom: '17mm', left: '15mm', right: '15mm' },
  });
  await browser.close();
}

export function imageDataUri(file) {
  if (!fs.existsSync(file)) return null;
  return `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
}
