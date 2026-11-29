// Builds the two explanatory guides into docs/guides/:
//   Guide-1-Project-Explained.pdf   what we had to do, what we did and how (diagrams)
//   Guide-2-Run-and-Results.pdf     how to run everything, read the results and present them
// Usage: npm run guides            (or: node docs/guides/build.mjs [1|2])
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProjectExplained } from './project-explained.mjs';

const outDir = path.dirname(fileURLToPath(import.meta.url));
const which = process.argv[2];

if (!which || which === '1') console.log('written', path.relative(process.cwd(), await buildProjectExplained(outDir)));
if (!which || which === '2') {
  const { buildRunGuide } = await import('./run-guide.mjs');
  console.log('written', path.relative(process.cwd(), await buildRunGuide(outDir)));
}
