// Generators that need the extra PokéAPI data (abilities, moves, evolutions, items).
import { TYPES } from './typechart.mjs';
import {
  assertValid,
  buildCategory,
  cap,
  fillLevels,
  mentionsAny,
  numericChoices,
  pick,
  readable,
  shuffle,
  similarMoves,
  similarPokemon,
  tierPool,
} from './util.mjs';

const finish = (meta, questions) => {
  const category = buildCategory(meta, questions);
  assertValid(category);
  return category;
};
const names = (xs) => xs.map((x) => x.name);

// ---------- Abilities ----------

/** Abilities with an effect and at least one holder, ranked by how many Pokémon have them. */
function rankedAbilities(dex) {
  const usable = dex.abilities
    .filter((a) => a.effect && a.pokemon.length > 0)
    .sort((a, b) => b.pokemon.length - a.pokemon.length);
  // The most widely held fifth is the most familiar, and so on down to the rarest.
  return usable.map((a, i) => ({ ...a, level: 1 + Math.floor((i * 5) / usable.length) }));
}

export function abilities(dex, rng) {
  const ranked = rankedAbilities(dex);
  const questions = fillLevels('abilities', (level) => {
    const a = pick(
      ranked.filter((x) => x.level === level),
      rng,
    );
    if (rng() < 0.5) {
      // Effect text to ability name.
      const others = shuffle(
        ranked.filter((x) => x.id !== a.id && Math.abs(x.level - level) <= 1),
        rng,
      ).slice(0, 3);
      const four = [a, ...others];
      if (mentionsAny(a.effect, names(four))) return null;
      return {
        key: `${a.id}-effect`,
        prompt: `Which ability does this describe? "${a.effect}"`,
        choices: names(four),
        answer: a.name,
      };
    }
    // Which Pokémon can have it.
    const holderIds = new Set(a.pokemon.map((h) => h.id));
    const holder = dex.byId.get(pick(a.pokemon, rng).id);
    const others = similarPokemon(holder, dex, rng, 3, holderIds);
    if (others.length < 3) return null;
    return {
      key: `${a.id}-holder`,
      prompt: `Which of these Pokémon can have the ability ${a.name}?`,
      choices: names([holder, ...others]),
      answer: holder.name,
      explanation: `${a.name}: ${a.effect}`,
    };
  });
  return finish({ id: 'abilities', name: 'Abilities', finalEligible: false, prefix: 'abil' }, questions);
}

// ---------- Hidden Abilities ----------

export function hiddenAbilities(dex, rng) {
  const byPokemon = new Map();
  const nameById = new Map(dex.abilities.map((a) => [a.id, a.name]));
  for (const a of dex.abilities) {
    for (const h of a.pokemon) {
      const entry = byPokemon.get(h.id) ?? { regular: [], hidden: [] };
      entry[h.hidden ? 'hidden' : 'regular'].push(a.id);
      byPokemon.set(h.id, entry);
    }
  }
  const usable = dex.abilities.filter((a) => a.pokemon.length > 0);
  const questions = fillLevels('hidden-abilities', (level) => {
    const p = pick(tierPool(dex, level), rng);
    const e = byPokemon.get(p.id);
    if (!e || e.hidden.length !== 1 || e.regular.length === 0) return null;
    const own = new Set([...e.regular, ...e.hidden]);
    const answer = nameById.get(e.hidden[0]);
    const wrong = [];
    const add = (id) => {
      const n = nameById.get(id);
      if (n && !own.has(id) && !wrong.includes(n)) wrong.push(n);
    };
    // Harder questions include the Pokémon's own regular abilities as wrong options.
    const ownWrong = level >= 3 ? Math.min(e.regular.length, level - 2) : 0;
    shuffle(e.regular, rng).slice(0, ownWrong).forEach((id) => {
      const n = nameById.get(id);
      if (n && !wrong.includes(n)) wrong.push(n);
    });
    for (const q of similarPokemon(p, dex, rng, 6)) {
      const eq = byPokemon.get(q.id);
      if (eq) shuffle([...eq.regular, ...eq.hidden], rng).forEach(add);
      if (wrong.length >= 3) break;
    }
    shuffle(usable, rng).forEach((a) => wrong.length < 3 && add(a.id));
    if (wrong.length < 3) return null;
    return {
      key: String(p.id),
      prompt: `What is ${p.name}'s Hidden Ability?`,
      choices: [answer, ...wrong.slice(0, 3)],
      answer,
      explanation: `${p.name}'s regular abilities: ${e.regular.map((id) => nameById.get(id)).join(', ')}.`,
    };
  });
  return finish({ id: 'hidden-abilities', name: 'Hidden Abilities', finalEligible: false, prefix: 'hab' }, questions);
}

// ---------- Signature Moves ----------

/** Species generation to difficulty: the more recent, the less familiar. */
const SIG_LEVEL = (gen) => (gen <= 3 ? 1 : gen === 4 ? 2 : gen <= 6 ? 3 : gen <= 8 ? 4 : 5);

export function signatureMoves(dex, rng) {
  const sig = dex.moves
    .filter((m) => m.learnedBy.length === 1 && m.learnedByTotal <= 5)
    .map((m) => ({ move: m, owner: dex.byId.get(m.learnedBy[0]) }))
    .map((x) => ({ ...x, level: SIG_LEVEL(x.owner.generation) }));
  const questions = fillLevels('signature-moves', (level) => {
    const pool = sig.filter((x) => x.level === level);
    if (pool.length === 0) return null;
    const { move, owner } = pick(pool, rng);
    const others = similarPokemon(owner, dex, rng, 3);
    return {
      key: String(move.id),
      prompt: `Which Pokémon is the only one that can learn ${move.name}?`,
      choices: names([owner, ...others]),
      answer: owner.name,
      explanation: move.effect ?? undefined,
    };
  });
  return finish({ id: 'signature-moves', name: 'Signature Moves', finalEligible: false, prefix: 'sig' }, questions);
}

// ---------- Status Conditions ----------

const STATUSES = { burn: 'Burn', freeze: 'Freeze', paralysis: 'Paralysis', poison: 'Poison', sleep: 'Sleep', confusion: 'Confusion' };
const MOVE_LEVEL = (gen) => (gen <= 1 ? 1 : gen <= 3 ? 2 : gen === 4 ? 3 : gen <= 6 ? 4 : 5);

export function statusConditions(dex, rng) {
  const causes = dex.moves.filter(
    (m) => STATUSES[m.ailment] && ['ailment', 'damage-ailment'].includes(m.category),
  );
  // Safe wrong options: moves with no ailment at all.
  const clean = dex.moves.filter((m) => m.ailment === 'none' && m.power);
  const questions = fillLevels('status-conditions', (level) => {
    const pool = causes.filter((m) => MOVE_LEVEL(m.generation) === level);
    if (pool.length === 0) return null;
    const m = pick(pool, rng);
    const label = STATUSES[m.ailment];
    if (rng() < 0.5) {
      const others = similarMoves(m, clean, rng, 3, (x) => !new RegExp(label, 'i').test(x.effect ?? ''));
      if (others.length < 3) return null;
      return {
        key: `${m.id}-which`,
        prompt: `Which of these moves can cause ${label}?`,
        choices: names([m, ...others]),
        answer: m.name,
      };
    }
    const wrong = shuffle(Object.values(STATUSES).filter((s) => s !== label), rng).slice(0, 3);
    return {
      key: `${m.id}-status`,
      prompt: `Which status condition can ${m.name} cause?`,
      choices: [label, ...wrong],
      answer: label,
      explanation: m.effect ?? undefined,
    };
  });
  return finish({ id: 'status-conditions', name: 'Status Conditions', finalEligible: false, prefix: 'status' }, questions);
}

// ---------- Recoil and Risky Moves ----------

const RISK_LEVEL = (gen) => (gen <= 1 ? 1 : gen <= 3 ? 2 : gen === 4 ? 3 : gen === 5 ? 4 : 5);
const FAINTS = ['Self-Destruct', 'Explosion', 'Misty Explosion', 'Memento', 'Healing Wish', 'Lunar Dance', 'Final Gambit'];
const RECOIL_FRACTION = /(1\/\d) the damage (?:it inflicts|inflicted) in recoil/;

export function recoilAndRiskyMoves(dex, rng) {
  const recoil = dex.moves.filter((m) => m.name !== 'Struggle' && /recoil/i.test(m.effect ?? ''));
  const recharge = dex.moves.filter((m) => /recharge/i.test(m.effect ?? ''));
  const faint = dex.moves.filter((m) => FAINTS.includes(m.name));
  const fractions = recoil.filter((m) => RECOIL_FRACTION.test(m.effect));
  const risky = new Set([...recoil, ...recharge, ...faint].map((m) => m.id));
  // Wrong options: strong damaging moves with no drawback.
  const safe = dex.moves.filter((m) => m.power >= 60 && !risky.has(m.id) && !/user|recoil|recharge/i.test(m.effect ?? ''));
  const questions = fillLevels('recoil-and-risky-moves', (level) => {
    const variant = pick(['recoil', 'recharge', 'faint', 'fraction'], rng);
    const source = { recoil, recharge, faint, fraction: fractions }[variant];
    const pool = source.filter((m) => RISK_LEVEL(m.generation) === level);
    if (pool.length === 0) return null;
    const m = pick(pool, rng);
    if (variant === 'fraction') {
      const answer = m.effect.match(RECOIL_FRACTION)[1];
      return {
        key: `${m.id}-fraction`,
        prompt: `How much of the damage it deals does ${m.name} take back as recoil?`,
        choices: ['1/8', '1/4', '1/3', '1/2'],
        answer,
        explanation: m.effect,
      };
    }
    const others = similarMoves(m, safe, rng, 3);
    if (others.length < 3) return null;
    const prompts = {
      recoil: 'Which of these moves damages the user as recoil or a crash?',
      recharge: 'Which of these moves forces the user to recharge on the next turn?',
      faint: 'Which of these moves makes the user faint?',
    };
    return {
      key: `${m.id}-${variant}`,
      prompt: prompts[variant],
      choices: names([m, ...others]),
      answer: m.name,
      explanation: m.effect ?? undefined,
    };
  });
  return finish(
    { id: 'recoil-and-risky-moves', name: 'Recoil and Risky Moves', finalEligible: false, prefix: 'risk' },
    questions,
  );
}

// ---------- Evolution Methods ----------

/** Turns one evolution detail into a short answer, plus a kind used for grouping. */
export function describeEvolution(d) {
  const time = d.timeOfDay ? (d.timeOfDay === 'day' ? ' during the day' : ' at night') : '';
  if (d.trigger === 'use-item' && d.item) {
    return { text: readable(d.item), kind: d.item.endsWith('stone') ? 'stone' : 'item' };
  }
  if (d.trigger === 'trade') {
    if (d.tradeSpecies) return null;
    return { text: d.heldItem ? `Trade holding ${readable(d.heldItem)}` : 'Trade', kind: 'trade' };
  }
  if (d.trigger !== 'level-up') return null;
  if (d.minHappiness) return { text: `Level up with high friendship${time}`, kind: 'friendship' };
  if (d.knownMove) return { text: `Level up knowing ${readable(d.knownMove)}`, kind: 'move' };
  if (d.knownMoveType) return { text: `Level up knowing a ${readable(d.knownMoveType)}-type move`, kind: 'move' };
  if (d.heldItem) return { text: `Level up holding ${readable(d.heldItem)}${time}`, kind: 'held' };
  if (d.location) return { text: 'Level up at a special location', kind: 'location' };
  if (d.minAffection) return { text: 'Level up with high affection', kind: 'other' };
  if (d.minLevel && !d.timeOfDay) return { text: `Level ${d.minLevel}`, kind: 'level', level: d.minLevel };
  if (d.timeOfDay && d.minLevel) return { text: `Level ${d.minLevel}${time}`, kind: 'held' };
  return null;
}

const EVO_LEVEL = (kind, gen) => {
  if (kind === 'level' || kind === 'stone') return gen <= 1 ? 1 : gen <= 3 ? 2 : gen <= 6 ? 3 : 4;
  if (kind === 'trade' || kind === 'friendship') return gen <= 3 ? 2 : 3;
  if (kind === 'item' || kind === 'held') return 4;
  return 5;
};

export function evolutionMethods(dex, rng) {
  const links = dex.evolutions
    .filter((l) => l.details.length === 1)
    .map((l) => ({ ...l, how: describeEvolution(l.details[0]) }))
    .filter((l) => l.how && dex.byId.has(l.from) && dex.byId.has(l.to))
    .map((l) => ({ ...l, level: EVO_LEVEL(l.how.kind, dex.byId.get(l.to).generation) }));
  const questions = fillLevels('evolution-methods', (level) => {
    const pool = links.filter((l) => l.level === level);
    if (pool.length === 0) return null;
    const l = pick(pool, rng);
    const from = dex.byId.get(l.from);
    const to = dex.byId.get(l.to);
    let wrong;
    if (l.how.kind === 'level') {
      // Nearby levels: the gap shrinks as the difficulty rises.
      const step = [0, 12, 8, 5, 3, 2][level];
      wrong = numericChoices(l.how.level, step, rng)
        .filter((n) => Number(n) !== l.how.level && Number(n) <= 100)
        .map((n) => `Level ${n}`);
    } else {
      const sameKind = links.filter((x) => x.how.kind === l.how.kind && x.how.text !== l.how.text).map((x) => x.how.text);
      const anyKind = links.filter((x) => x.how.text !== l.how.text).map((x) => x.how.text);
      wrong = [...new Set([...shuffle(sameKind, rng), ...shuffle(anyKind, rng)])];
    }
    wrong = [...new Set(wrong)].slice(0, 3);
    if (wrong.length < 3) return null;
    return {
      key: `${l.from}-${l.to}`,
      prompt: `How does ${from.name} evolve into ${to.name}?`,
      choices: [l.how.text, ...wrong],
      answer: l.how.text,
    };
  });
  return finish({ id: 'evolution-methods', name: 'Evolution Methods', finalEligible: false, prefix: 'evom' }, questions);
}

// ---------- Items ----------

/** Item categories by how familiar they are to a fan. */
const ITEM_LEVELS = {
  1: ['evolution-stone', 'healing', 'revival'],
  2: ['status-cures', 'held-items', 'pp-recovery', 'vitamins'],
  3: ['type-enhancement', 'choice', 'in-a-pinch', 'stat-boosts', 'training'],
  4: ['plates', 'species-specific', 'type-protection', 'bad-held-items', 'effort-drop', 'flutes'],
  5: ['jewels', 'baking-only', 'evolution-other'],
};

export function items(dex, rng) {
  const tagged = dex.items
    .filter((i) => i.effect && !/balls$/.test(i.category))
    .map((i) => {
      // Split evolution items into the famous stones and everything else.
      const cat = i.category === 'evolution' ? (/Stone$/.test(i.name) ? 'evolution-stone' : 'evolution-other') : i.category;
      const level = Object.keys(ITEM_LEVELS).find((l) => ITEM_LEVELS[l].includes(cat));
      return level ? { ...i, cat, level: Number(level) } : null;
    })
    .filter(Boolean);
  const seen = new Set();
  const unique = tagged.filter((i) => (seen.has(i.name) ? false : seen.add(i.name)));
  const questions = fillLevels('items', (level) => {
    const it = pick(
      unique.filter((i) => i.level === level),
      rng,
    );
    // Wrong options come from the same category first, so the effect text has to be read.
    const same = shuffle(unique.filter((i) => i.cat === it.cat && i.id !== it.id), rng);
    const rest = shuffle(unique.filter((i) => i.cat !== it.cat && Math.abs(i.level - level) <= 1), rng);
    const four = [it, ...same.concat(rest).slice(0, 3)];
    if (four.length < 4 || mentionsAny(it.effect, names(four))) return null;
    return {
      key: String(it.id),
      prompt: `Which item does this describe? "${it.effect}"`,
      choices: names(four),
      answer: it.name,
    };
  });
  return finish({ id: 'items', name: 'Items', finalEligible: false, prefix: 'item' }, questions);
}

// ---------- Poké Balls ----------

const BALL_LEVELS = {
  1: ['Poké Ball', 'Great Ball', 'Ultra Ball', 'Master Ball', 'Premier Ball'],
  2: ['Safari Ball', 'Net Ball', 'Dive Ball', 'Nest Ball', 'Repeat Ball', 'Timer Ball', 'Luxury Ball'],
  3: ['Quick Ball', 'Dusk Ball', 'Heal Ball', 'Level Ball', 'Lure Ball', 'Moon Ball'],
  4: ['Friend Ball', 'Love Ball', 'Heavy Ball', 'Fast Ball', 'Sport Ball'],
  5: ['Dream Ball', 'Beast Ball', 'Cherish Ball', 'Park Ball'],
};

export function pokeBalls(dex, rng) {
  const balls = [];
  const seen = new Set();
  for (const i of dex.items) {
    if (!/balls$/.test(i.category) || !i.effect || seen.has(i.name)) continue;
    const level = Object.keys(BALL_LEVELS).find((l) => BALL_LEVELS[l].includes(i.name));
    if (level) {
      seen.add(i.name);
      balls.push({ ...i, level: Number(level) });
    }
  }
  // Some balls share the same effect text, so asking about them would have two right answers.
  const effectCount = new Map();
  for (const b of balls) effectCount.set(b.effect, (effectCount.get(b.effect) ?? 0) + 1);
  balls.splice(0, balls.length, ...balls.filter((b) => effectCount.get(b.effect) === 1));
  const questions = fillLevels('poke-balls', (level) => {
    const b = pick(
      balls.filter((x) => x.level === level),
      rng,
    );
    const others = shuffle(balls.filter((x) => x.id !== b.id && x.effect !== b.effect), rng).slice(0, 3);
    const four = [b, ...others];
    if (four.length < 4) return null;
    if (rng() < 0.5) {
      if (mentionsAny(b.effect, names(four))) return null;
      return {
        key: `${b.id}-name`,
        prompt: `Which Poké Ball does this describe? "${b.effect}"`,
        choices: names(four),
        answer: b.name,
      };
    }
    return {
      key: `${b.id}-effect`,
      prompt: `What does the ${b.name} do?`,
      choices: four.map((x) => x.effect),
      answer: b.effect,
    };
  });
  return finish({ id: 'poke-balls', name: 'Poké Balls', finalEligible: false, prefix: 'ball' }, questions);
}

// ---------- Move Stats ----------

const PP_VALUES = [5, 10, 15, 20, 25, 30, 35, 40];
const ACCURACY_VALUES = [30, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];
const POWER_STEP = { 1: 40, 2: 30, 3: 20, 4: 15, 5: 10 };

/** The answer plus its three nearest neighbours from a fixed list of real values. */
function nearestValues(answer, values, rng) {
  const near = values
    .filter((v) => v !== answer)
    .map((v) => [Math.abs(v - answer) + rng() * 2, v])
    .sort((a, b) => a[0] - b[0])
    .slice(0, 3)
    .map(([, v]) => v);
  return shuffle([answer, ...near], rng);
}

export function moveStats(dex, rng) {
  // Moves that many Pokémon learn are the familiar ones; the fewest learners are the deep cuts.
  const known = dex.moves.filter((m) => m.learnedBy.length > 0).sort((a, b) => b.learnedBy.length - a.learnedBy.length);
  const ranked = known.map((m, i) => ({ ...m, level: 1 + Math.floor((i * 5) / known.length) }));
  const questions = fillLevels('move-stats', (level) => {
    const m = pick(
      ranked.filter((x) => x.level === level),
      rng,
    );
    const variant = pick(['type', 'power', 'pp', 'accuracy'], rng);
    const base = { key: `${m.id}-${variant}`, explanation: m.effect ?? undefined };
    if (variant === 'type') {
      const wrong = shuffle(TYPES.filter((t) => t !== m.type), rng).slice(0, 3);
      return { ...base, prompt: `What type is the move ${m.name}?`, choices: [m.type, ...wrong].map(cap), answer: cap(m.type) };
    }
    if (variant === 'power') {
      if (!m.power) return null;
      return {
        ...base,
        prompt: `What is the base power of ${m.name}?`,
        choices: numericChoices(m.power, POWER_STEP[level], rng),
        answer: String(m.power),
      };
    }
    if (variant === 'pp') {
      if (!PP_VALUES.includes(m.pp)) return null;
      return {
        ...base,
        prompt: `What is the base PP of ${m.name}?`,
        choices: nearestValues(m.pp, PP_VALUES, rng).map(String),
        answer: String(m.pp),
      };
    }
    if (!ACCURACY_VALUES.includes(m.accuracy)) return null;
    return {
      ...base,
      prompt: `What is the accuracy of ${m.name}?`,
      choices: nearestValues(m.accuracy, ACCURACY_VALUES, rng).map((v) => `${v}%`),
      answer: `${m.accuracy}%`,
    };
  });
  return finish({ id: 'move-stats', name: 'Move Stats', finalEligible: false, prefix: 'move' }, questions);
}

// ---------- Baby Pokémon ----------

export function babyPokemon(dex, rng) {
  const evolvesTo = new Map();
  for (const p of dex.pokemon) {
    if (p.evolvesFrom) evolvesTo.set(p.evolvesFrom, [...(evolvesTo.get(p.evolvesFrom) ?? []), p]);
  }
  const babies = dex.pokemon.filter((p) => p.baby);
  const genOffset = (g) => (g <= 2 ? 0 : g === 3 ? 1 : 2);
  const VARIANTS = ['evolves', 'which', 'type'];
  const questions = fillLevels('baby-pokemon', (level) => {
    const baby = pick(babies, rng);
    const variant = pick(VARIANTS, rng);
    // Older babies and the simplest question style come first; later babies and typings are harder.
    const wanted = Math.min(5, 1 + genOffset(baby.generation) + VARIANTS.indexOf(variant));
    if (wanted !== level) return null;
    const key = `${baby.id}-${variant}`;
    if (variant === 'evolves') {
      const next = evolvesTo.get(baby.id);
      // Tyrogue branches into three Pokémon, so it has no single answer.
      if (!next || next.length !== 1) return null;
      const others = similarPokemon(next[0], dex, rng, 3, new Set([baby.id]));
      return { key, prompt: `What does ${baby.name} evolve into?`, choices: names([next[0], ...others]), answer: next[0].name };
    }
    if (variant === 'which') {
      const others = similarPokemon(baby, dex, rng, 3, new Set(), (p) => !p.baby);
      return {
        key,
        prompt: 'Which of these is a Baby Pokémon?',
        choices: names([baby, ...others]),
        answer: baby.name,
        explanation: `${baby.name} was introduced in Generation ${baby.generation}.`,
      };
    }
    const answer = baby.types.map(cap).join('/');
    const wrong = new Set();
    for (const q of similarPokemon(baby, dex, rng, 8)) {
      const t = q.types.map(cap).join('/');
      if (t !== answer) wrong.add(t);
    }
    for (let i = 0; wrong.size < 3 && i < 50; i++) {
      const swapped = baby.types.slice();
      swapped[Math.floor(rng() * swapped.length)] = pick(TYPES, rng);
      const t = swapped.map(cap).join('/');
      if (new Set(swapped).size === swapped.length && t !== answer) wrong.add(t);
    }
    if (wrong.size < 3) return null;
    return { key, prompt: `What is ${baby.name}'s type?`, choices: [answer, ...[...wrong].slice(0, 3)], answer };
  });
  return finish({ id: 'baby-pokemon', name: 'Baby Pokémon', finalEligible: false, prefix: 'baby' }, questions);
}

export const EXTRA_GENERATORS = {
  'move-stats': { needs: ['moves'], run: moveStats },
  'baby-pokemon': { needs: [], run: babyPokemon },
  abilities: { needs: ['abilities'], run: abilities },
  'hidden-abilities': { needs: ['abilities'], run: hiddenAbilities },
  'signature-moves': { needs: ['moves'], run: signatureMoves },
  'status-conditions': { needs: ['moves'], run: statusConditions },
  'recoil-and-risky-moves': { needs: ['moves'], run: recoilAndRiskyMoves },
  'evolution-methods': { needs: ['evolutions'], run: evolutionMethods },
  items: { needs: ['items'], run: items },
  'poke-balls': { needs: ['items'], run: pokeBalls },
};
