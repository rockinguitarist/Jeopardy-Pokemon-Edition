import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeDex } from './util.mjs';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rawDir = join(root, 'data', 'raw');
const EXTRA_FILES = ['abilities', 'moves', 'evolutions', 'items'];

export const hasRealData = () => existsSync(join(rawDir, 'pokedex.json'));

/** Loads the downloaded PokéAPI data. Extra files that are missing are simply absent from the result. */
export function loadRealDex() {
  const extras = {};
  for (const name of EXTRA_FILES) {
    const file = join(rawDir, `${name}.json`);
    if (existsSync(file)) extras[name] = JSON.parse(readFileSync(file, 'utf8'));
  }
  const cryDir = join(root, 'public', 'media', 'cries');
  const spriteDir = join(root, 'public', 'media', 'sprites');
  return makeDex(JSON.parse(readFileSync(join(rawDir, 'pokedex.json'), 'utf8')), {
    hasCry: (id) => existsSync(join(cryDir, `${id}.ogg`)),
    hasSprite: (id) => existsSync(join(spriteDir, `${id}.png`)),
    extras,
  });
}
