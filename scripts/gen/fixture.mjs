import { TYPES } from './typechart.mjs';
import { seededRng } from './util.mjs';

/** A fake but structurally realistic Pokédex, for testing the generators offline. */
const SYLLABLES = ['ka', 'mi', 'to', 'ra', 'ne', 'lu', 'sa', 'po', 'vi', 'do', 'be', 'fu'];
const fakeName = (id) => {
  const s = SYLLABLES;
  const w = s[id % 12] + s[Math.floor(id / 12) % 12] + s[Math.floor(id / 144) % 12] + s[(id * 7) % 12];
  return w.charAt(0).toUpperCase() + w.slice(1);
};

export function makeFixtureRaw(count = 1025, seed = 42) {
  const rng = seededRng(seed);
  const int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  const perGen = Math.ceil(count / 9);
  const pokemon = [];
  for (let id = 1; id <= count; id++) {
    const name = fakeName(id);
    const t1 = TYPES[int(0, TYPES.length - 1)];
    const t2 = rng() < 0.6 ? TYPES[int(0, TYPES.length - 1)] : null;
    pokemon.push({
      id,
      name,
      types: t2 && t2 !== t1 ? [t1, t2] : [t1],
      stats: {
        hp: int(20, 130),
        attack: int(20, 150),
        defense: int(20, 150),
        spAtk: int(20, 150),
        spDef: int(20, 150),
        speed: int(20, 150),
      },
      height: int(3, 200),
      weight: int(5, 9000),
      generation: Math.min(9, Math.floor((id - 1) / perGen) + 1),
      legendary: id % 50 === 0,
      mythical: false,
      baby: id % 40 === 1 && id > 1,
      // Every third Pokémon evolves from the one before it, forming short chains.
      evolvesFrom: id % 3 === 0 ? id - 1 : null,
      flavor: `${name} lives deep in the mountains and eats only sweet berries. Number ${id} is very shy around people.`,
    });
  }
  // The real starters are three-stage lines on consecutive ids.
  for (const s of [1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501, 650, 653, 656, 722, 725, 728, 810, 813, 816, 906, 909, 912]) {
    pokemon[s - 1].evolvesFrom = null;
    pokemon[s].evolvesFrom = s;
    pokemon[s + 1].evolvesFrom = s + 1;
  }
  return { pokemon };
}
