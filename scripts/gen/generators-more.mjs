import { TYPES } from './typechart.mjs';
import {
  anyStagePool,
  assertValid,
  buildCategory,
  cap,
  famousPool,
  fillLevels,
  isAlpha,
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

// ---------- What's That Type? ----------

const typing = (types) => types.map(cap).join('/');

export function whatsThatType(dex, rng) {
  const questions = fillLevels('whats-that-type', (level) => {
    const pool = level === 1 ? famousPool(dex, 3) : tierPool(dex, level);
    const p = pick(pool, rng);
    const answer = typing(p.types);
    const wrong = new Set();
    // Typings of look-alikes first, then the answer with one type swapped.
    const lookalikes = level === 1 ? randomPokemon(p, pool, rng, 8) : similarPokemon(p, dex, rng, 8);
    for (const q of lookalikes) if (typing(q.types) !== answer) wrong.add(typing(q.types));
    for (let i = 0; wrong.size < 3 && i < 50; i++) {
      const swapped = p.types.slice();
      swapped[Math.floor(rng() * swapped.length)] = pick(TYPES, rng);
      if (new Set(swapped).size === swapped.length && typing(swapped) !== answer) wrong.add(typing(swapped));
    }
    if (wrong.size < 3) return null;
    return {
      key: String(p.id),
      prompt: `What is ${p.name}'s type?`,
      choices: [answer, ...shuffle([...wrong], rng).slice(0, 3)],
      answer,
    };
  });
  return finish({ id: 'whats-that-type', name: "What's That Type?", finalEligible: false, prefix: 'typing' }, questions);
}

// ---------- Evolution Lines ----------

export function evolutionLines(dex, rng) {
  const evolvesTo = new Map();
  for (const p of dex.pokemon) {
    if (p.evolvesFrom) evolvesTo.set(p.evolvesFrom, [...(evolvesTo.get(p.evolvesFrom) ?? []), p]);
  }
  const questions = fillLevels('evolution-lines', (level) => {
    const p = pick(anyStagePool(dex, level), rng);
    const into = rng() < 0.5;
    let answer;
    if (into) {
      const next = evolvesTo.get(p.id);
      // Branching evolutions have no single answer, so skip them.
      if (!next || next.length !== 1) return null;
      answer = next[0];
    } else {
      if (!p.evolvesFrom) return null;
      answer = dex.byId.get(p.evolvesFrom);
    }
    const others = similarPokemon(answer, dex, rng, 3, new Set([p.id]));
    return {
      key: `${p.id}-${into}`,
      prompt: into ? `What does ${p.name} evolve into?` : `Which Pokémon does ${p.name} evolve from?`,
      choices: names([answer, ...others]),
      answer: answer.name,
    };
  });
  return finish({ id: 'evolution-lines', name: 'Evolution Lines', finalEligible: false, prefix: 'evo' }, questions);
}

// ---------- Pokémon That Don't Evolve ----------

export function noEvolution(dex, rng) {
  const evolvedFrom = new Set(dex.pokemon.filter((p) => p.evolvesFrom).map((p) => p.evolvesFrom));
  const inLine = (p) => Boolean(p.evolvesFrom) || evolvedFrom.has(p.id);
  const questions = fillLevels('no-evolution', (level) => {
    const stage = anyStagePool(dex, level);
    const singles = stage.filter((p) => !inLine(p));
    if (singles.length === 0) return null;
    const p = pick(singles, rng);
    const others =
      level === 1
        ? randomPokemon(p, stage.filter(inLine), rng)
        : similarPokemon(p, dex, rng, 3, new Set(), inLine);
    if (others.length < 3) return null;
    return {
      key: String(p.id),
      prompt: 'Which of these Pokémon neither evolves nor evolves from anything?',
      choices: names([p, ...others]),
      answer: p.name,
      explanation: `${p.name} is a single-stage Pokémon. The other three are part of evolution lines.`,
    };
  });
  return finish({ id: 'no-evolution', name: "Pokémon That Don't Evolve", finalEligible: false, prefix: 'noevo' }, questions);
}

// ---------- Before and After ----------

const pairCache = new WeakMap();

/** Pairs where the end of one name is the start of another, e.g. Seel + Eelektrik. */
export function overlapPairs(dex) {
  if (pairCache.has(dex)) return pairCache.get(dex);
  const words = dex.pokemon.filter((p) => isAlpha(p.name)).map((p) => ({ p, n: p.name.toLowerCase() }));
  const pairs = [];
  for (const a of words) {
    for (const b of words) {
      if (a === b || a.n.includes(b.n) || b.n.includes(a.n)) continue;
      for (let k = Math.min(a.n.length, b.n.length) - 1; k >= 3; k--) {
        if (a.n.endsWith(b.n.slice(0, k))) {
          pairs.push({ a: a.p, b: b.p, merged: a.p.name + b.p.name.slice(k) });
          break;
        }
      }
    }
  }
  pairCache.set(dex, pairs);
  return pairs;
}

// Newer Pokémon are less familiar, so harder pairs involve later generations.
const GEN_RANGE = { 1: [1, 2], 2: [3, 4], 3: [5, 6], 4: [7, 8], 5: [9, 9] };

export function beforeAndAfter(dex, rng) {
  const pairs = overlapPairs(dex);
  const alpha = dex.pokemon.filter((p) => isAlpha(p.name));
  const questions = fillLevels('before-and-after', (level) => {
    const [lo, hi] = GEN_RANGE[level];
    const candidates = pairs.filter((x) => {
      const g = Math.max(x.a.generation, x.b.generation);
      return g >= lo && g <= hi;
    });
    if (candidates.length === 0) return null;
    const { a, b, merged } = pick(candidates, rng);
    const familiar = alpha.filter((p) => p.generation <= hi);
    const label = (x, y) => `${x.name} + ${y.name}`;
    const answer = label(a, b);
    const wrong = new Set();
    // Swap out one half, the other half, or both.
    for (let i = 0; wrong.size < 3 && i < 100; i++) {
      const options = [
        label(a, pick(familiar, rng)),
        label(pick(familiar, rng), b),
        label(pick(familiar, rng), pick(familiar, rng)),
      ];
      const option = options[wrong.size];
      if (option !== answer && !wrong.has(option)) wrong.add(option);
    }
    if (wrong.size < 3) return null;
    return {
      key: merged.toLowerCase(),
      prompt: `Which two Pokémon overlap to make "${merged}"?`,
      choices: [answer, ...wrong],
      answer,
      explanation: `${a.name} and ${b.name} share the letters where one ends and the other begins.`,
    };
  });
  return finish({ id: 'before-and-after', name: 'Before and After', finalEligible: false, prefix: 'ba' }, questions);
}

// ---------- Starters ----------

/** Starter ids by generation, in Grass, Fire, Water order. */
const STARTERS = [
  [1, 4, 7],
  [152, 155, 158],
  [252, 255, 258],
  [387, 390, 393],
  [495, 498, 501],
  [650, 653, 656],
  [722, 725, 728],
  [810, 813, 816],
  [906, 909, 912],
];
const STARTER_TYPES = ['Grass', 'Fire', 'Water'];
const STARTER_LEVEL_GENS = { 1: [1], 2: [2, 3], 3: [4, 5], 4: [6, 7], 5: [8, 9] };

export function starters(dex, rng) {
  const evolvesTo = new Map(dex.pokemon.filter((p) => p.evolvesFrom).map((p) => [p.evolvesFrom, p]));
  const finalOf = (p) => {
    let cur = p;
    while (evolvesTo.has(cur.id)) cur = evolvesTo.get(cur.id);
    return cur;
  };
  const trio = (gen) => STARTERS[gen - 1].map((id) => dex.byId.get(id));
  const questions = fillLevels('starters', (level) => {
    const gen = pick(STARTER_LEVEL_GENS[level], rng);
    const slot = Math.floor(rng() * 3);
    const mine = trio(gen);
    const target = mine[slot];
    const final = finalOf(target);
    if (final.id === target.id) return null;
    const rivals = mine.filter((_, i) => i !== slot);
    // One extra option from another generation rounds out the four.
    const otherGen = pick(
      STARTERS.map((_, i) => i + 1).filter((g) => g !== gen),
      rng,
    );
    const outsider = trio(otherGen)[Math.floor(rng() * 3)];
    // Skip lines that merge with another, which would repeat an option.
    if (new Set([final, ...rivals.map(finalOf), finalOf(outsider)].map((x) => x.id)).size < 4) return null;
    const variant = Math.floor(rng() * 3);
    const region = `Generation ${gen}`;
    if (variant === 0) {
      return {
        key: `type-${gen}-${slot}`,
        prompt: `Which of these is the ${STARTER_TYPES[slot]}-type starter of ${region}?`,
        choices: names([target, ...rivals, outsider]),
        answer: target.name,
      };
    }
    if (variant === 1) {
      return {
        key: `final-${gen}-${slot}`,
        prompt: `What does ${target.name}, the ${region} ${STARTER_TYPES[slot]} starter, fully evolve into?`,
        choices: names([final, ...rivals.map(finalOf), finalOf(outsider)]),
        answer: final.name,
      };
    }
    return {
      key: `into-${gen}-${slot}`,
      prompt: `Which ${region} starter fully evolves into ${final.name}?`,
      choices: names([target, ...rivals, outsider]),
      answer: target.name,
    };
  });
  return finish({ id: 'starters', name: 'Starters', finalEligible: false, prefix: 'start' }, questions);
}

export const MORE_GENERATORS = {
  'whats-that-type': whatsThatType,
  'evolution-lines': evolutionLines,
  'no-evolution': noEvolution,
  'before-and-after': beforeAndAfter,
  starters,
};
