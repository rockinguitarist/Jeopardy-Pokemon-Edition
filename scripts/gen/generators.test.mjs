import { describe, expect, it } from 'vitest';
import { makeFixtureRaw } from './fixture.mjs';
import { GENERATORS, maskEntry } from './generators.mjs';
import { matchup, typeMultiplier } from './typechart.mjs';
import { assertValid, makeDex, numericChoices, seededRng } from './util.mjs';

const dex = makeDex(makeFixtureRaw());

describe('type chart', () => {
  it('computes known matchups', () => {
    expect(typeMultiplier('electric', 'ground')).toBe(0);
    expect(typeMultiplier('fairy', 'dragon')).toBe(2);
    expect(matchup('ice', ['dragon', 'ground'])).toBe(4);
    expect(matchup('fire', ['water', 'rock'])).toBe(0.25);
    expect(matchup('ground', ['fire', 'flying'])).toBe(0);
    expect(matchup('fighting', ['bug', 'steel'])).toBe(1);
  });
});

describe('generators', () => {
  for (const [id, generate] of Object.entries(GENERATORS)) {
    it(`${id} produces a valid 25-question category`, () => {
      const category = generate(dex, seededRng(7));
      expect(category.id).toBe(id);
      expect(category.questions).toHaveLength(25);
      assertValid(category);
    });

    it(`${id} never repeats a question at another difficulty`, () => {
      const category = generate(dex, seededRng(9));
      const keys = category.questions.map((q) => `${q.prompt}|${q.media?.src ?? ''}|${q.answer}`);
      expect(new Set(keys).size).toBe(keys.length);
    });

    it(`${id} is deterministic for a seed`, () => {
      expect(generate(dex, seededRng(3))).toEqual(generate(dex, seededRng(3)));
    });
  }

  it('dual type matchup answers agree with the chart', () => {
    const category = GENERATORS['dual-type-matchups'](dex, seededRng(11));
    const labels = { '4×': 4, '2×': 2, '1×': 1, '½×': 0.5, '¼×': 0.25, '0×': 0 };
    for (const q of category.questions) {
      const m = q.prompt.match(/does an? (\w+)-type move deal to ([A-Za-z]+)\?/);
      const p = dex.pokemon.find((x) => x.name === m[2]);
      expect(labels[q.answer]).toBe(matchup(m[1].toLowerCase(), p.types));
    }
  });

  it('uses the right article before type names', () => {
    const category = GENERATORS['dual-type-matchups'](dex, seededRng(4));
    for (const q of category.questions) {
      expect(q.prompt).not.toMatch(/does a [AEIOU]/);
      expect(q.prompt).not.toMatch(/does an [^AEIOU]/);
    }
  });

  it('cries only use Pokémon with a cry file and point at it', () => {
    const limited = makeDex(makeFixtureRaw(), { hasCry: (id) => id % 2 === 0 });
    const category = GENERATORS.cries(limited, seededRng(5));
    for (const q of category.questions) {
      const id = Number(q.media.src.match(/(\d+)\.ogg/)[1]);
      expect(id % 2).toBe(0);
      expect(dex.byId.get(id).name).toBe(q.answer);
    }
  });

  it('pokedex numbers answers match the dex number in the prompt', () => {
    const category = GENERATORS['pokedex-numbers'](dex, seededRng(2));
    for (const q of category.questions) {
      const id = Number(q.prompt.match(/#(\d+)/)[1]);
      expect(dex.byId.get(id).name).toBe(q.answer);
    }
  });

  it('is flagged final-eligible only where the design says', () => {
    const flags = Object.fromEntries(
      Object.entries(GENERATORS).map(([id, g]) => [id, g(dex, seededRng(1)).finalEligible]),
    );
    expect(flags['pokedex-numbers']).toBe(true);
    expect(flags['pokedex-entries']).toBe(true);
    expect(flags['cries']).toBe(false);
  });
});

describe('maskEntry', () => {
  it('hides the name and rejects short text', () => {
    const p = { name: 'Pikachu', flavor: 'Pikachu stores electricity in its cheeks.\nWhen angry,\fPikachu shocks foes with a big jolt.' };
    const text = maskEntry(p);
    expect(text).not.toMatch(/pikachu/i);
    expect(text).toContain('this Pokémon');
    expect(maskEntry({ name: 'Ditto', flavor: 'Short text.' })).toBeNull();
    expect(maskEntry({ name: 'Ditto', flavor: null })).toBeNull();
  });
});

describe('numericChoices', () => {
  it('gives 4 distinct positive numbers including the answer', () => {
    for (let seed = 0; seed < 50; seed++) {
      const c = numericChoices(100, 30, seededRng(seed));
      expect(new Set(c).size).toBe(4);
      expect(c).toContain('100');
      expect(c.every((x) => Number(x) > 0)).toBe(true);
    }
  });
});
