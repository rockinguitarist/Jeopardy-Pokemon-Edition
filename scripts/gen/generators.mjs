import { TYPES, matchup, typeMultiplier } from './typechart.mjs';
import {
  assertValid,
  buildCategory,
  cap,
  famousPool,
  fillLevels,
  numericChoices,
  pick,
  randomPokemon,
  shuffle,
  similarPokemon,
  tierPool,
} from './util.mjs';

const names = (ps) => ps.map((p) => p.name);
const finish = (meta, questions) => {
  const category = buildCategory(meta, questions);
  assertValid(category);
  return category;
};

// ---------- Stat Comparisons ----------

const STATS = [
  ['hp', 'HP'],
  ['attack', 'Attack'],
  ['defense', 'Defense'],
  ['spAtk', 'Special Attack'],
  ['spDef', 'Special Defense'],
  ['speed', 'Speed'],
];

/** Bigger gap between first and second place means an easier question. */
const gapLevel = (gap) => (gap >= 50 ? 1 : gap >= 30 ? 2 : gap >= 15 ? 3 : gap >= 6 ? 4 : gap >= 1 ? 5 : 0);

export function statComparisons(dex, rng) {
  const questions = fillLevels('stat-comparisons', (level) => {
    const [key, label] = pick(STATS, rng);
    const pool = level <= 2 ? famousPool(dex, 3) : famousPool(dex, 9);
    const four = shuffle(pool, rng).slice(0, 4);
    const sorted = four.slice().sort((a, b) => b.stats[key] - a.stats[key]);
    if (gapLevel(sorted[0].stats[key] - sorted[1].stats[key]) !== level) return null;
    return {
      key: `${sorted[0].id}-${key}`,
      prompt: `Which of these Pokémon has the highest base ${label}?`,
      choices: names(four),
      answer: sorted[0].name,
      explanation: `${sorted[0].name} has ${sorted[0].stats[key]} base ${label}. ${sorted[1].name} is next with ${sorted[1].stats[key]}.`,
    };
  });
  return finish({ id: 'stat-comparisons', name: 'Stat Comparisons', finalEligible: false, prefix: 'stat' }, questions);
}

// ---------- Base Stat Totals ----------

const BST_STEP = { 1: 80, 2: 50, 3: 30, 4: 15, 5: 5 };

export function baseStatTotals(dex, rng) {
  const questions = fillLevels('base-stat-totals', (level) => {
    const p = pick(level <= 3 ? famousPool(dex, 3) : famousPool(dex, 9), rng);
    return {
      key: String(p.id),
      prompt: `What is ${p.name}'s base stat total?`,
      choices: numericChoices(p.bst, BST_STEP[level], rng),
      answer: String(p.bst),
      explanation: Object.entries(p.stats).map(([k, v]) => `${k} ${v}`).join(', ') + `.`,
    };
  });
  return finish({ id: 'base-stat-totals', name: 'Base Stat Totals', finalEligible: false, prefix: 'bst' }, questions);
}

// ---------- Dual Type Matchups ----------

const LABELS = { 4: '4×', 2: '2×', 1: '1×', 0.5: '½×', 0.25: '¼×', 0: '0×' };
const ORDER = [4, 2, 1, 0.5, 0.25, 0];

/** Which situation each difficulty asks about. */
const MATCHUP_RULES = {
  1: (total, ms) => total === 2 && ms.includes(1),
  2: (total, ms) => total === 0.5 && ms.includes(1),
  3: (total, ms) => total === 1 && ms.includes(2) && ms.includes(0.5),
  4: (total) => total === 4 || total === 0,
  5: (total) => total === 0.25,
};

export function dualTypeMatchups(dex, rng) {
  const duals = dex.pokemon.filter((p) => p.types.length === 2);
  const famous = duals.filter((p) => p.generation <= 3 && !p.baby && dex.isFullyEvolved(p));
  const questions = fillLevels('dual-type-matchups', (level) => {
    const p = pick(level <= 2 ? famous : duals, rng);
    const attack = pick(TYPES, rng);
    const ms = p.types.map((t) => typeMultiplier(attack, t));
    const total = matchup(attack, p.types);
    if (!MATCHUP_RULES[level](total, ms)) return null;
    // Wrong options are the nearest multipliers so the answer can't be guessed by vibe.
    const idx = ORDER.indexOf(total);
    const near = ORDER.filter((m) => m !== total)
      .map((m) => [Math.abs(ORDER.indexOf(m) - idx) + rng() * 0.5, m])
      .sort((a, b) => a[0] - b[0])
      .slice(0, 3)
      .map(([, m]) => m);
    return {
      key: `${p.id}-${attack}`,
      prompt: `How much damage does ${/^[aeiou]/.test(attack) ? 'an' : 'a'} ${cap(attack)}-type move deal to ${p.name}?`,
      choices: [total, ...near].map((m) => LABELS[m]),
      answer: LABELS[total],
      explanation: `${p.name} is ${p.types.map(cap).join('/')}. ${cap(attack)} is ${p.types
        .map((t, i) => `${LABELS[ms[i]]} against ${cap(t)}`)
        .join(' and ')}.`,
    };
  });
  return finish({ id: 'dual-type-matchups', name: 'Dual Type Matchups', finalEligible: false, prefix: 'dtm' }, questions);
}

// ---------- Pokédex Numbers ----------

const dexNo = (id) => `#${String(id).padStart(3, '0')}`;
/** How close in dex number the wrong options sit, by difficulty. 0 means anywhere in the pool. */
const NEIGHBOUR_RANGE = { 1: 0, 2: 0, 3: 6, 4: 4, 5: 2 };

export function pokedexNumbers(dex, rng) {
  const questions = fillLevels('pokedex-numbers', (level) => {
    const pool = tierPool(dex, level);
    const p = pick(pool, rng);
    const range = NEIGHBOUR_RANGE[level];
    const others = range
      ? shuffle(
          dex.pokemon.filter((q) => q.id !== p.id && Math.abs(q.id - p.id) <= range),
          rng,
        ).slice(0, 3)
      : randomPokemon(p, pool, rng);
    if (others.length < 3) return null;
    return {
      key: String(p.id),
      prompt: `Which Pokémon is National Pokédex ${dexNo(p.id)}?`,
      choices: names([p, ...others]),
      answer: p.name,
      explanation: `${p.name} is ${dexNo(p.id)}, from Generation ${p.generation}.`,
    };
  });
  return finish({ id: 'pokedex-numbers', name: 'Pokédex Numbers', finalEligible: true, prefix: 'dexno' }, questions);
}

// ---------- Higher or Lower ----------

const METRICS = [
  ...STATS.map(([key, label]) => ({
    get: (p) => p.stats[key],
    fmt: (v) => String(v),
    hi: `has a base ${label} higher than`,
    lo: `has a base ${label} lower than`,
  })),
  { get: (p) => p.weight, fmt: (v) => `${v / 10} kg`, hi: 'is heavier than', lo: 'is lighter than' },
  { get: (p) => p.height, fmt: (v) => `${v / 10} m`, hi: 'is taller than', lo: 'is shorter than' },
];

/** Relative difference to difficulty: a wide gap is easy. */
const REL_MIN = { 1: 0.5, 2: 0.3, 3: 0.15, 4: 0.07, 5: 0 };
const REL_MAX = { 1: 1, 2: 0.5, 3: 0.3, 4: 0.15, 5: 0.07 };
const rel = (a, b) => Math.abs(a - b) / Math.max(a, b);

export function higherOrLower(dex, rng) {
  const questions = fillLevels('higher-or-lower', (level) => {
    const metric = pick(METRICS, rng);
    const pool = level <= 2 ? famousPool(dex, 3) : dex.pokemon.filter((p) => !p.baby);
    const ref = pick(pool, rng);
    const r = metric.get(ref);
    const higher = rng() < 0.5;
    const side = (p) => (higher ? metric.get(p) > r : metric.get(p) < r);
    const correct = pool.filter((p) => {
      const d = rel(metric.get(p), r);
      return p.id !== ref.id && side(p) && d > REL_MIN[level] && d <= REL_MAX[level];
    });
    if (correct.length === 0) return null;
    const right = pick(correct, rng);
    const wrong = shuffle(
      pool.filter(
        (p) =>
          p.id !== ref.id &&
          p.id !== right.id &&
          metric.get(p) !== r &&
          !side(p) &&
          rel(metric.get(p), r) >= REL_MIN[level],
      ),
      rng,
    ).slice(0, 3);
    if (wrong.length < 3) return null;
    return {
      key: `${ref.id}-${metric.hi}-${higher}`,
      prompt: `Which of these Pokémon ${higher ? metric.hi : metric.lo} ${ref.name} (${metric.fmt(r)})?`,
      choices: names([right, ...wrong]),
      answer: right.name,
      explanation: `${right.name}: ${metric.fmt(metric.get(right))}. ${wrong.map((w) => `${w.name}: ${metric.fmt(metric.get(w))}`).join(', ')}.`,
    };
  });
  return finish({ id: 'higher-or-lower', name: 'Higher or Lower', finalEligible: false, prefix: 'hol' }, questions);
}

// ---------- Which Generation? ----------

export function whichGeneration(dex, rng) {
  const questions = fillLevels('which-generation', (level) => {
    const pool =
      level === 1
        ? famousPool(dex, 3)
        : level === 2
          ? famousPool(dex, 6)
          : level === 3
            ? famousPool(dex, 9)
            : level === 4
              ? dex.pokemon.filter((p) => !p.baby)
              : tierPool(dex, 5).filter((p) => p.baby || p.generation < 8);
    const p = pick(pool, rng);
    const gens = [...new Set(dex.pokemon.map((q) => q.generation))].filter((g) => g !== p.generation);
    // Easy levels use spread-out options; hard levels use the neighbouring generations.
    const others =
      level <= 2
        ? shuffle(gens, rng).slice(0, 3)
        : gens
            .map((g) => [Math.abs(g - p.generation) + rng() * 0.5, g])
            .sort((a, b) => a[0] - b[0])
            .slice(0, 3)
            .map(([, g]) => g);
    return {
      key: String(p.id),
      prompt: `In which generation was ${p.name} introduced?`,
      choices: [p.generation, ...others].map((g) => `Generation ${g}`),
      answer: `Generation ${p.generation}`,
      explanation: `${p.name} debuted in Generation ${p.generation}.`,
    };
  });
  return finish({ id: 'which-generation', name: 'Which Generation?', finalEligible: false, prefix: 'gen' }, questions);
}

// ---------- Pokédex Entries ----------

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Cleans Pokédex text and hides the Pokémon's own name. */
export function maskEntry(p) {
  if (!p.flavor) return null;
  const text = p.flavor
    .replace(/[\n\f­]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(new RegExp(escapeRe(p.name), 'gi'), 'this Pokémon')
    .trim();
  return text.length >= 50 ? text : null;
}

export function pokedexEntries(dex, rng) {
  const questions = fillLevels('pokedex-entries', (level) => {
    const pool = tierPool(dex, level);
    const p = pick(pool, rng);
    const text = maskEntry(p);
    if (!text) return null;
    const others = level === 1 ? randomPokemon(p, pool, rng) : similarPokemon(p, dex, rng);
    const four = [p, ...others];
    // Reject entries that name one of the options, which would give the answer away.
    const leaks = four.some((q) => new RegExp(`\\b${escapeRe(q.name)}\\b`, 'i').test(text));
    if (leaks) return null;
    return {
      key: String(p.id),
      prompt: `Which Pokémon's Pokédex entry reads: "${text}"`,
      choices: names(four),
      answer: p.name,
    };
  });
  return finish({ id: 'pokedex-entries', name: 'Pokédex Entries', finalEligible: true, prefix: 'entry' }, questions);
}

// ---------- Cries ----------

export function cries(dex, rng) {
  const questions = fillLevels('cries', (level) => {
    const pool = tierPool(dex, level).filter((p) => dex.hasCry(p.id));
    if (pool.length === 0) return null;
    const p = pick(pool, rng);
    const others = level === 1 ? randomPokemon(p, pool, rng) : similarPokemon(p, dex, rng);
    return {
      key: String(p.id),
      prompt: 'Whose cry is this?',
      choices: names([p, ...others]),
      answer: p.name,
      media: { type: 'audio', src: `cries/${p.id}.ogg` },
    };
  });
  return finish({ id: 'cries', name: 'Cries', finalEligible: false, prefix: 'cry' }, questions);
}

// ---------- Who's That Pokémon? ----------

export function whosThatPokemon(dex, rng) {
  const questions = fillLevels('whos-that-pokemon', (level) => {
    const pool = tierPool(dex, level).filter((p) => dex.hasSprite(p.id));
    if (pool.length === 0) return null;
    const p = pick(pool, rng);
    const others = level === 1 ? randomPokemon(p, pool, rng) : similarPokemon(p, dex, rng);
    return {
      key: String(p.id),
      prompt: "Who's that Pokémon?",
      choices: names([p, ...others]),
      answer: p.name,
      media: { type: 'image', src: `sprites/${p.id}.png`, silhouette: true },
    };
  });
  return finish(
    { id: 'whos-that-pokemon', name: "Who's That Pokémon?", finalEligible: false, prefix: 'silh' },
    questions,
  );
}

export const GENERATORS = {
  'stat-comparisons': statComparisons,
  'base-stat-totals': baseStatTotals,
  'dual-type-matchups': dualTypeMatchups,
  'pokedex-numbers': pokedexNumbers,
  'higher-or-lower': higherOrLower,
  'which-generation': whichGeneration,
  'pokedex-entries': pokedexEntries,
  cries,
  'whos-that-pokemon': whosThatPokemon,
};

// The wordplay and lineage generators live in their own file to keep this one readable.
import { MORE_GENERATORS } from './generators-more.mjs';
Object.assign(GENERATORS, MORE_GENERATORS);
