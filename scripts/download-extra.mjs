// Downloads the extra PokéAPI data for ability, move, evolution and item categories.
// Text only, saved under data/raw/. Existing files are skipped unless --force.
//
//   node scripts/download-extra.mjs [--force] [--only abilities,moves,evolutions,items]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API, ROMAN, english, fetchRetry, idFromUrl, mapPool } from './lib/net.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const force = args.includes('--force');
const onlyArg = args.indexOf('--only');
const only = onlyArg >= 0 ? args[onlyArg + 1].split(',') : null;
const rawDir = join(root, 'data', 'raw');
mkdirSync(rawDir, { recursive: true });

const MAX_BASE_ID = 1025; // Alternate forms (Megas, regional forms) have ids above this.
const generation = (g) => (g ? ROMAN[g.name.replace('generation-', '')] : null);
const chance = (text, c) => text?.replace(/\$effect_chance/g, String(c ?? '')).replace(/\s+/g, ' ').trim() ?? null;

async function listAll(resource) {
  const list = await fetchRetry(`${API}/${resource}?limit=5000`, 'json');
  return list.results.map((r) => idFromUrl(r.url)).filter((id) => id < 10000);
}

async function run(name, build) {
  const file = join(rawDir, `${name}.json`);
  if ((only && !only.includes(name)) || (existsSync(file) && !force)) {
    console.log(`${name}: skipped`);
    return;
  }
  const data = await build();
  writeFileSync(file, JSON.stringify(data));
  console.log(`${name}: wrote ${data.length} entries`);
}

await run('abilities', async () => {
  const ids = await listAll('ability');
  return (await mapPool(ids, async (id) => {
    const a = await fetchRetry(`${API}/ability/${id}`, 'json');
    if (!a) return null;
    return {
      id,
      name: english(a.names, 'name') ?? a.name,
      generation: generation(a.generation),
      effect: chance(english(a.effect_entries, 'short_effect'), null),
      // Base-form Pokémon only; hidden marks a Hidden Ability slot.
      pokemon: a.pokemon
        .map((p) => ({ id: idFromUrl(p.pokemon.url), hidden: p.is_hidden }))
        .filter((p) => p.id <= MAX_BASE_ID),
    };
  }, 'abilities')).filter(Boolean);
});

await run('moves', async () => {
  const ids = await listAll('move');
  return (await mapPool(ids, async (id) => {
    const m = await fetchRetry(`${API}/move/${id}`, 'json');
    if (!m) return null;
    const meta = m.meta ?? {};
    return {
      id,
      name: english(m.names, 'name') ?? m.name,
      generation: generation(m.generation),
      type: m.type.name,
      damageClass: m.damage_class.name,
      power: m.power,
      accuracy: m.accuracy,
      pp: m.pp,
      priority: m.priority,
      effect: chance(english(m.effect_entries, 'short_effect'), m.effect_chance),
      ailment: meta.ailment?.name ?? null,
      category: meta.category?.name ?? null,
      drain: meta.drain ?? 0,
      healing: meta.healing ?? 0,
      flinchChance: meta.flinch_chance ?? 0,
      minHits: meta.min_hits ?? null,
      maxHits: meta.max_hits ?? null,
      learnedBy: m.learned_by_pokemon.map((p) => idFromUrl(p.url)).filter((i) => i <= MAX_BASE_ID),
      learnedByTotal: m.learned_by_pokemon.length,
    };
  }, 'moves')).filter(Boolean);
});

await run('evolutions', async () => {
  const ids = await listAll('evolution-chain');
  const chains = await mapPool(ids, (id) => fetchRetry(`${API}/evolution-chain/${id}`, 'json'), 'evolutions');
  const links = [];
  const walk = (node, from) => {
    const to = idFromUrl(node.species.url);
    if (from !== null) {
      links.push({
        from,
        to,
        details: node.evolution_details.map((d) => ({
          trigger: d.trigger?.name ?? null,
          minLevel: d.min_level,
          item: d.item?.name ?? null,
          heldItem: d.held_item?.name ?? null,
          timeOfDay: d.time_of_day || null,
          minHappiness: d.min_happiness,
          minAffection: d.min_affection,
          knownMove: d.known_move?.name ?? null,
          knownMoveType: d.known_move_type?.name ?? null,
          location: d.location?.name ?? null,
          gender: d.gender,
          overworldRain: d.needs_overworld_rain,
          partySpecies: d.party_species ? idFromUrl(d.party_species.url) : null,
          partyType: d.party_type?.name ?? null,
          tradeSpecies: d.trade_species ? idFromUrl(d.trade_species.url) : null,
          upsideDown: d.turn_upside_down,
          relativeStats: d.relative_physical_stats,
        })),
      });
    }
    node.evolves_to.forEach((n) => walk(n, to));
  };
  chains.filter(Boolean).forEach((c) => walk(c.chain, null));
  return links.filter((l) => l.from <= MAX_BASE_ID && l.to <= MAX_BASE_ID);
});

/** Item categories worth asking about; the rest (mail, plot items, and so on) are skipped. */
const ITEM_CATEGORIES = [
  'standard-balls', 'special-balls', 'apricorn-balls', 'evolution', 'held-items', 'choice',
  'bad-held-items', 'type-enhancement', 'plates', 'species-specific', 'in-a-pinch', 'picky-healing',
  'healing', 'status-cures', 'revival', 'vitamins', 'stat-boosts', 'training', 'effort-drop',
  'pp-recovery', 'flutes', 'baking-only', 'type-protection', 'jewels', 'mega-stones', 'z-crystals',
];

await run('items', async () => {
  const cats = await mapPool(ITEM_CATEGORIES, (c) => fetchRetry(`${API}/item-category/${c}`, 'json'), 'item categories');
  const missing = ITEM_CATEGORIES.filter((_, i) => !cats[i]);
  if (missing.length) console.warn(`items: unknown categories skipped: ${missing.join(', ')}`);
  const entries = cats.filter(Boolean).flatMap((c) => c.items.map((i) => ({ id: idFromUrl(i.url), category: c.name })));
  return (await mapPool(entries, async ({ id, category }) => {
    const it = await fetchRetry(`${API}/item/${id}`, 'json');
    if (!it) return null;
    return {
      id,
      name: english(it.names, 'name') ?? it.name,
      category,
      cost: it.cost,
      flingPower: it.fling_power,
      effect: english(it.effect_entries, 'short_effect'),
    };
  }, 'items')).filter(Boolean);
});

console.log('Done.');
