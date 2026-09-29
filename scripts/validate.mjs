// Checks every file in data/categories/. Exits 1 if there are errors.
//   node scripts/validate.mjs [--strict]     (--strict also fails on warnings)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCategories } from './validate-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'data', 'categories');
const strict = process.argv.includes('--strict');

const files = [];
const parseErrors = [];
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  try {
    files.push({ file, data: JSON.parse(readFileSync(join(dir, file), 'utf8')) });
  } catch (e) {
    parseErrors.push(`${file}: invalid JSON (${e.message})`);
  }
}

const mediaDir = join(root, 'public', 'media');
const { errors, warnings, summary } = validateCategories(files, {
  mediaExists: (src) => existsSync(join(mediaDir, src)),
});
errors.unshift(...parseErrors);

for (const e of errors) console.error(`ERROR  ${e}`);
for (const w of warnings) console.warn(`warn   ${w}`);
console.log(
  `\n${summary.files} files, ${summary.questions} questions, ${summary.playable} playable categories ` +
    `(${summary.finalEligible} final-eligible). ${errors.length} errors, ${warnings.length} warnings.`,
);
process.exit(errors.length || (strict && warnings.length) ? 1 : 0);
