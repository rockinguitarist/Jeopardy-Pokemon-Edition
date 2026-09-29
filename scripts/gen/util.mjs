export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, rng) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const pick = (items, rng) => items[Math.floor(rng() * items.length)];
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const roman = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V', 6: 'VI', 7: 'VII', 8: 'VIII', 9: 'IX' };

/**
 * Wraps the raw Pokédex JSON with lookups.
 * hasCry(id) says whether a cry file exists, so cry questions only use playable ones.
 */
export function makeDex(raw, { hasCry = () => true, hasSprite = () => true, extras = {} } = {}) {
  const pokemon = raw.pokemon.map((p) => ({
    ...p,
    bst: Object.values(p.stats).reduce((a, b) => a + b, 0),
  }));
  const byId = new Map(pokemon.map((p) => [p.id, p]));
  const evolvedFrom = new Set(pokemon.filter((p) => p.evolvesFrom).map((p) => p.evolvesFrom));
  return {
    ...extras,
    pokemon,
    byId,
    hasCry,
    hasSprite,
    isFullyEvolved: (p) => !evolvedFrom.has(p.id),
  };
}

/**
 * Pokémon a fan is likely to know, by difficulty. Older generations are more
 * familiar. Level 5 is the deep cuts: babies and later-generation evolutions
 * of older lines.
 */
const TIER_GENS = { 1: [1], 2: [2, 3], 3: [4, 5], 4: [6, 7] };

export function tierPool(dex, level) {
  if (level === 5) {
    return dex.pokemon.filter(
      (p) =>
        p.generation >= 8 ||
        p.baby ||
        (p.evolvesFrom && dex.byId.get(p.evolvesFrom)?.generation < p.generation),
    );
  }
  const gens = TIER_GENS[level];
  return dex.pokemon.filter((p) => gens.includes(p.generation) && !p.baby && dex.isFullyEvolved(p));
}

/** Fully evolved, non-baby Pokémon up to a generation. */
export function famousPool(dex, maxGen) {
  return dex.pokemon.filter((p) => p.generation <= maxGen && !p.baby && dex.isFullyEvolved(p));
}

/**
 * Wrong options that look like the target: shared type, same generation,
 * similar strength, same evolution stage.
 */
export function similarPokemon(target, dex, rng, n = 3, exclude = new Set(), accept = () => true) {
  const targetFinal = dex.isFullyEvolved(target);
  const scored = [];
  for (const p of dex.pokemon) {
    if (p.id === target.id || exclude.has(p.id)) continue;
    if (p.baby && !target.baby) continue;
    if (!accept(p)) continue;
    let s = rng() * 1.5;
    if (p.types[0] === target.types[0]) s += 3;
    if (p.types.some((t) => target.types.includes(t))) s += 2;
    if (p.generation === target.generation) s += 2;
    if (Math.abs(p.bst - target.bst) < 60) s += 1;
    if (dex.isFullyEvolved(p) === targetFinal) s += 1;
    scored.push([s, p]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, n).map(([, p]) => p);
}

/** Wrong options picked at random from a pool. */
export function randomPokemon(target, pool, rng, n = 3) {
  return shuffle(
    pool.filter((p) => p.id !== target.id),
    rng,
  ).slice(0, n);
}

/** Answer plus three nearby numbers, spaced in multiples of `step`. */
export function numericChoices(answer, step, rng) {
  const offsets = shuffle([-3, -2, -1, 1, 2, 3], rng);
  const wrong = [];
  for (const k of offsets) {
    const v = answer + k * step;
    if (v > 0) wrong.push(v);
    if (wrong.length === 3) break;
  }
  return shuffle([answer, ...wrong], rng).map(String);
}

/**
 * Collects 5 distinct questions per difficulty. `make(level)` returns a
 * question with a unique `key`, or null to reject the attempt.
 */
export function fillLevels(label, make, perLevel = 5, maxTries = 30000) {
  const out = [];
  // Keys are unique across the whole category, so a question never repeats at another difficulty.
  const keys = new Set();
  for (const level of [1, 2, 3, 4, 5]) {
    let got = 0;
    let tries = 0;
    while (got < perLevel) {
      if (++tries > maxTries) {
        throw new Error(`${label}: only found ${got}/${perLevel} questions for difficulty ${level}`);
      }
      const q = make(level);
      if (!q || keys.has(q.key)) continue;
      keys.add(q.key);
      const { key: _key, ...rest } = q;
      out.push({ difficulty: level, ...rest });
      got++;
    }
  }
  return out;
}

/** Assigns sequential ids and a stable field order. */
export function buildCategory({ id, name, finalEligible, prefix }, questions) {
  return {
    id,
    name,
    finalEligible,
    questions: questions.map((q, i) => ({
      id: `${prefix}-${String(i + 1).padStart(3, '0')}`,
      difficulty: q.difficulty,
      prompt: q.prompt,
      choices: q.choices,
      answer: q.answer,
      ...(q.explanation ? { explanation: q.explanation } : {}),
      media: q.media ?? null,
    })),
  };
}

/** Throws if a generated category breaks the data format rules. */
export function assertValid(category) {
  for (const level of [1, 2, 3, 4, 5]) {
    const n = category.questions.filter((q) => q.difficulty === level).length;
    if (n !== 5) throw new Error(`${category.id}: ${n} questions at difficulty ${level}`);
  }
  for (const q of category.questions) {
    if (q.choices.length !== 4 || new Set(q.choices).size !== 4) {
      throw new Error(`${q.id}: needs 4 distinct choices, got ${JSON.stringify(q.choices)}`);
    }
    if (!q.choices.includes(q.answer)) throw new Error(`${q.id}: answer not in choices`);
  }
  const ids = category.questions.map((q) => q.id);
  if (new Set(ids).size !== ids.length) throw new Error(`${category.id}: duplicate ids`);
}

/** Any evolution stage, by the same generation tiers as tierPool. */
export function anyStagePool(dex, level) {
  if (level === 5) return tierPool(dex, 5);
  const gens = TIER_GENS[level];
  return dex.pokemon.filter((p) => gens.includes(p.generation) && !p.baby);
}

export const isAlpha = (name) => /^[A-Za-z]+$/.test(name);

/** "fire-stone" -> "Fire Stone" */
export const readable = (slug) => slug.split('-').map(cap).join(' ');

/** Look-alike moves: same type and damage class, similar power. */
export function similarMoves(target, moves, rng, n = 3, accept = () => true) {
  const scored = [];
  for (const m of moves) {
    if (m.id === target.id || !accept(m)) continue;
    let s = rng() * 1.5;
    if (m.type === target.type) s += 3;
    if (m.damageClass === target.damageClass) s += 2;
    if (m.power && target.power && Math.abs(m.power - target.power) <= 25) s += 2;
    if (m.generation === target.generation) s += 1;
    scored.push([s, m]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, n).map(([, m]) => m);
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True if any of the given names appears as a whole word in the text. */
export const mentionsAny = (text, names) =>
  names.some((n) => new RegExp(`(^|[^A-Za-z])${escapeRegExp(n)}([^A-Za-z]|$)`, 'i').test(text));
