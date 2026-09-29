// One-time build step: downloads PokéAPI data, cries and sprites so the game
// itself never needs the internet. Safe to re-run; existing files are skipped.
//
//   node scripts/download.mjs [--force] [--skip-media] [--limit N]
//
// Sources:
//   data    https://pokeapi.co/api/v2/            -> data/raw/pokedex.json
//   cries   github.com/PokeAPI/cries              -> public/media/cries/<id>.ogg
//   sprites github.com/PokeAPI/sprites            -> public/media/sprites/<id>.png
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API, ROMAN, fetchRetry, mapPool } from './lib/net.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const force = args.includes('--force');
const skipMedia = args.includes('--skip-media');
const limitArg = args.indexOf('--limit');
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;

const CRIES = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest';
const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

const STAT_KEYS = {
  hp: 'hp',
  attack: 'attack',
  defense: 'defense',
  'special-attack': 'spAtk',
  'special-defense': 'spDef',
  speed: 'speed',
};

async function fetchPokemon(id) {
  const [mon, species] = await Promise.all([
    fetchRetry(`${API}/pokemon/${id}`, 'json'),
    fetchRetry(`${API}/pokemon-species/${id}`, 'json'),
  ]);
  if (!mon || !species) throw new Error(`Missing data for #${id}`);
  const english = (list, pickKey) => list.filter((e) => e.language.name === 'en').map((e) => e[pickKey]);
  const flavors = species.flavor_text_entries.filter((e) => e.language.name === 'en');
  return {
    id,
    name: english(species.names, 'name')[0] ?? species.name,
    types: mon.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name),
    stats: Object.fromEntries(mon.stats.map((s) => [STAT_KEYS[s.stat.name], s.base_stat])),
    height: mon.height,
    weight: mon.weight,
    generation: ROMAN[species.generation.name.replace('generation-', '')],
    legendary: species.is_legendary,
    mythical: species.is_mythical,
    baby: species.is_baby,
    evolvesFrom: species.evolves_from_species
      ? Number(species.evolves_from_species.url.match(/\/(\d+)\/?$/)[1])
      : null,
    flavor: flavors.length ? flavors[flavors.length - 1].flavor_text : null,
  };
}

async function downloadFiles(ids, urlBase, ext, dir, label) {
  mkdirSync(dir, { recursive: true });
  const missing = [];
  await mapPool(
    ids,
    async (id) => {
      const file = join(dir, `${id}.${ext}`);
      if (existsSync(file) && !force) return;
      const data = await fetchRetry(`${urlBase}/${id}.${ext}`, 'buffer');
      if (data) writeFileSync(file, data);
      else missing.push(id);
    },
    label,
  );
  if (missing.length) console.warn(`${label}: no file upstream for ${missing.length} ids (e.g. ${missing.slice(0, 5)})`);
}

const rawDir = join(root, 'data', 'raw');
const rawFile = join(rawDir, 'pokedex.json');
mkdirSync(rawDir, { recursive: true });

let ids;
if (existsSync(rawFile) && !force) {
  console.log('data/raw/pokedex.json exists, skipping data download (use --force to redo).');
  ids = JSON.parse(readFileSync(rawFile, 'utf8')).pokemon.map((p) => p.id);
} else {
  const list = await fetchRetry(`${API}/pokemon-species?limit=3000`, 'json');
  const count = Math.min(list.count, limit);
  ids = Array.from({ length: count }, (_, i) => i + 1);
  const pokemon = await mapPool(ids, fetchPokemon, 'pokemon');
  writeFileSync(rawFile, JSON.stringify({ fetched: new Date().toISOString(), pokemon }));
  console.log(`Wrote ${pokemon.length} Pokémon to data/raw/pokedex.json`);
}

if (!skipMedia) {
  const media = join(root, 'public', 'media');
  await downloadFiles(ids, CRIES, 'ogg', join(media, 'cries'), 'cries');
  await downloadFiles(ids, SPRITES, 'png', join(media, 'sprites'), 'sprites');
}
console.log('Done.');
