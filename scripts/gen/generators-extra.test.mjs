import { describe, expect, it } from 'vitest';
import { describeEvolution, EXTRA_GENERATORS } from './generators-extra.mjs';
import { hasRealData, loadRealDex } from './load.mjs';
import { assertValid, seededRng } from './util.mjs';

const base = {
  trigger: 'level-up', minLevel: null, item: null, heldItem: null, timeOfDay: null, minHappiness: null,
  minAffection: null, knownMove: null, knownMoveType: null, location: null, tradeSpecies: null,
};

describe('describeEvolution', () => {
  it('describes each kind of method', () => {
    expect(describeEvolution({ ...base, minLevel: 16 })).toEqual({ text: 'Level 16', kind: 'level', level: 16 });
    expect(describeEvolution({ ...base, trigger: 'use-item', item: 'fire-stone' })).toEqual({ text: 'Fire Stone', kind: 'stone' });
    expect(describeEvolution({ ...base, trigger: 'trade' })).toEqual({ text: 'Trade', kind: 'trade' });
    expect(describeEvolution({ ...base, trigger: 'trade', heldItem: 'metal-coat' }).text).toBe('Trade holding Metal Coat');
    expect(describeEvolution({ ...base, minHappiness: 220, timeOfDay: 'night' }).text).toBe('Level up with high friendship at night');
    expect(describeEvolution({ ...base, knownMove: 'ancient-power' }).text).toBe('Level up knowing Ancient Power');
  });

  it('skips methods it cannot describe', () => {
    expect(describeEvolution({ ...base, trigger: 'spin' })).toBeNull();
    expect(describeEvolution({ ...base, trigger: 'trade', tradeSpecies: 617 })).toBeNull();
  });
});

// These check generated answers against the downloaded data, so they only run when it is present.
describe.skipIf(!hasRealData() || !loadRealDex().moves)('generators on real data', () => {
  const dex = loadRealDex();
  const gen = (id, seed = 5) => EXTRA_GENERATORS[id].run(dex, seededRng(seed));
  const move = (name) => dex.moves.find((m) => m.name === name);

  for (const id of Object.keys(EXTRA_GENERATORS)) {
    it(`${id} produces a valid category`, () => {
      const category = gen(id);
      expect(category.questions).toHaveLength(25);
      assertValid(category);
    });
  }

  it('signature move owners are the only learner', () => {
    for (const q of gen('signature-moves').questions) {
      const m = move(q.prompt.match(/learn (.+)\?$/)[1]);
      expect(m.learnedBy).toHaveLength(1);
      expect(dex.byId.get(m.learnedBy[0]).name).toBe(q.answer);
    }
  });

  it('status condition answers agree with the move data', () => {
    for (const q of gen('status-conditions').questions) {
      const which = q.prompt.match(/^Which status condition can (.+) cause\?$/);
      if (which) {
        expect(move(which[1]).ailment).toBe(q.answer.toLowerCase());
      } else {
        const status = q.prompt.match(/can cause (\w+)\?$/)[1].toLowerCase();
        expect(move(q.answer).ailment).toBe(status);
        // No wrong option may cause any ailment.
        for (const c of q.choices.filter((x) => x !== q.answer)) expect(move(c).ailment).toBe('none');
      }
    }
  });

  it('risky move answers are risky and wrong options are not', () => {
    const risky = /recoil|recharge|faints/i;
    for (const q of gen('recoil-and-risky-moves').questions) {
      if (q.prompt.startsWith('How much')) {
        expect(move(q.prompt.match(/does (.+) take back/)[1]).effect).toContain(`${q.answer} the damage`);
        continue;
      }
      expect(risky.test(move(q.answer).effect) || ['Self-Destruct', 'Explosion', 'Misty Explosion', 'Memento', 'Healing Wish', 'Lunar Dance', 'Final Gambit'].includes(q.answer)).toBe(true);
      for (const c of q.choices.filter((x) => x !== q.answer)) expect(risky.test(move(c).effect ?? '')).toBe(false);
    }
  });

  it("hidden ability answers are the Pokémon's hidden ability", () => {
    const hiddenOf = new Map();
    for (const a of dex.abilities) for (const h of a.pokemon) if (h.hidden) hiddenOf.set(h.id, a.name);
    for (const q of gen('hidden-abilities').questions) {
      const p = dex.pokemon.find((x) => x.name === q.prompt.match(/^What is (.+)'s Hidden Ability\?$/)[1]);
      expect(hiddenOf.get(p.id)).toBe(q.answer);
    }
  });

  it('ability holder answers can actually have the ability and wrong options cannot', () => {
    const ability = (name) => dex.abilities.find((a) => a.name === name);
    for (const q of gen('abilities').questions) {
      const m = q.prompt.match(/can have the ability (.+)\?$/);
      if (!m) continue;
      const holders = new Set(ability(m[1]).pokemon.map((h) => dex.byId.get(h.id).name));
      expect(holders.has(q.answer)).toBe(true);
      for (const c of q.choices.filter((x) => x !== q.answer)) expect(holders.has(c)).toBe(false);
    }
  });

  it('evolution method answers match the evolution data', () => {
    const byName = (n) => dex.pokemon.find((p) => p.name === n);
    for (const q of gen('evolution-methods').questions) {
      const [, from, to] = q.prompt.match(/^How does (.+) evolve into (.+)\?$/);
      const link = dex.evolutions.find((l) => l.from === byName(from).id && l.to === byName(to).id);
      expect(describeEvolution(link.details[0]).text).toBe(q.answer);
    }
  });

  it('move stats answers match the move data', () => {
    for (const q of gen('move-stats').questions) {
      const name = q.prompt.match(/(?:move|of|does) (.+?)\?$/)[1];
      const m = move(name);
      if (q.prompt.startsWith('What type')) expect(q.answer).toBe(m.type[0].toUpperCase() + m.type.slice(1));
      else if (q.prompt.includes('base power')) expect(q.answer).toBe(String(m.power));
      else if (q.prompt.includes('PP')) expect(q.answer).toBe(String(m.pp));
      else expect(q.answer).toBe(`${m.accuracy}%`);
    }
  });

  it('baby Pokémon answers are correct', () => {
    const byName = (n) => dex.pokemon.find((p) => p.name === n);
    for (const q of gen('baby-pokemon').questions) {
      if (q.prompt === 'Which of these is a Baby Pokémon?') {
        expect(byName(q.answer).baby).toBe(true);
        for (const c of q.choices.filter((x) => x !== q.answer)) expect(byName(c).baby).toBe(false);
        continue;
      }
      const evolves = q.prompt.match(/^What does (.+) evolve into\?$/);
      if (evolves) {
        const baby = byName(evolves[1]);
        expect(baby.baby).toBe(true);
        expect(dex.evolutions.some((l) => l.from === baby.id && l.to === byName(q.answer).id)).toBe(true);
        continue;
      }
      const baby = byName(q.prompt.match(/^What is (.+)'s type\?$/)[1]);
      expect(baby.baby).toBe(true);
      expect(q.answer).toBe(baby.types.map((t) => t[0].toUpperCase() + t.slice(1)).join('/'));
    }
  });
});
