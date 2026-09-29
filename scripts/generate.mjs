// Builds the data-driven category files from data/raw/*.json.
//   node scripts/generate.mjs [--seed N] [--only id,id]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GENERATORS } from './gen/generators.mjs';
import { EXTRA_GENERATORS } from './gen/generators-extra.mjs';
import { hasRealData, loadRealDex, root } from './gen/load.mjs';
import { seededRng } from './gen/util.mjs';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

if (!hasRealData()) {
  console.error('data/raw/pokedex.json not found. Run "npm run data:download" first.');
  process.exit(1);
}

const seed = Number(flag('seed') ?? 1);
const only = flag('only')?.split(',');
const dex = loadRealDex();

const jobs = [
  ...Object.entries(GENERATORS).map(([id, run]) => ({ id, run, needs: [] })),
  ...Object.entries(EXTRA_GENERATORS).map(([id, g]) => ({ id, ...g })),
];

let failed = 0;
for (const { id, run, needs } of jobs) {
  if (only && !only.includes(id)) continue;
  const missing = needs.filter((n) => !dex[n]);
  if (missing.length) {
    console.warn(`skip  ${id}: needs data/raw/${missing.join(', ')}.json (run "npm run data:download-extra")`);
    continue;
  }
  try {
    // A separate stream per category keeps one category's output stable when another changes.
    const category = run(dex, seededRng(seed * 1000 + [...id].reduce((a, c) => a + c.charCodeAt(0), 0)));
    writeFileSync(join(root, 'data', 'categories', `${id}.json`), JSON.stringify(category, null, 2) + '\n');
    console.log(`ok    ${id} (${category.questions.length} questions)`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${id}: ${err.message}`);
  }
}
process.exit(failed ? 1 : 0);
