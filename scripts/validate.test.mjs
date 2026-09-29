import { describe, expect, it } from 'vitest';
import { validateCategories } from './validate-lib.mjs';

const question = (id, difficulty, extra = {}) => ({
  id,
  difficulty,
  prompt: `Prompt ${id}`,
  choices: ['A', 'B', 'C', 'D'],
  answer: 'A',
  ...extra,
});

function category(id, overrides = {}) {
  const questions = [];
  for (const d of [1, 2, 3, 4, 5]) for (let n = 0; n < 5; n++) questions.push(question(`${id}-${d}-${n}`, d));
  return { file: `${id}.json`, data: { id, name: id, finalEligible: true, questions, ...overrides } };
}

const run = (files, options) => validateCategories(files, options);

describe('validateCategories', () => {
  it('accepts a complete category', () => {
    const r = run([category('a')]);
    expect(r.errors).toEqual([]);
    expect(r.summary.playable).toBe(1);
  });

  it('reports a category missing questions at a difficulty', () => {
    const c = category('a');
    c.data.questions = c.data.questions.filter((q) => !(q.difficulty === 3 && q.id.endsWith('-0')));
    const r = run([c]);
    expect(r.warnings.some((w) => w.includes('difficulty 3 has 4/5'))).toBe(true);
    expect(r.summary.playable).toBe(0);
  });

  it('reports duplicate question ids across files', () => {
    const a = category('a');
    const b = category('b');
    b.data.questions[0].id = a.data.questions[0].id;
    expect(run([a, b]).errors.some((e) => e.includes('duplicate question id'))).toBe(true);
  });

  it('reports duplicate category ids', () => {
    const a = category('a');
    const b = { ...category('b'), file: 'b.json' };
    b.data.id = 'a';
    expect(run([a, b]).errors.some((e) => e.includes('duplicate category id'))).toBe(true);
  });

  it('reports an answer that is not in the choices', () => {
    const c = category('a');
    c.data.questions[0].answer = 'Z';
    expect(run([c]).errors.some((e) => e.includes('not one of the choices'))).toBe(true);
  });

  it('reports the wrong number of choices and repeated choices', () => {
    const c = category('a');
    c.data.questions[0].choices = ['A', 'B', 'C'];
    c.data.questions[1].choices = ['A', 'a', 'C', 'D'];
    const errors = run([c]).errors;
    expect(errors.some((e) => e.includes('exactly 4 choices'))).toBe(true);
    expect(errors.some((e) => e.includes('not all distinct'))).toBe(true);
  });

  it('reports bad difficulty values', () => {
    const c = category('a');
    c.data.questions[0].difficulty = 6;
    expect(run([c]).errors.some((e) => e.includes('difficulty must be 1-5'))).toBe(true);
  });

  it('checks that media files exist', () => {
    const c = category('a');
    c.data.questions[0].media = { type: 'audio', src: 'cries/1.ogg' };
    expect(run([c], { mediaExists: () => false }).errors.some((e) => e.includes('media file not found'))).toBe(true);
    expect(run([c], { mediaExists: () => true }).errors).toEqual([]);
  });

  it('warns about repeated questions but allows the same prompt with different media', () => {
    const c = category('a');
    c.data.questions[1].prompt = c.data.questions[0].prompt;
    expect(run([c]).warnings.some((w) => w.includes('same question as'))).toBe(true);

    const d = category('d');
    d.data.questions[0].prompt = d.data.questions[1].prompt = 'Whose cry is this?';
    d.data.questions[0].media = { type: 'audio', src: 'cries/1.ogg' };
    d.data.questions[1].media = { type: 'audio', src: 'cries/2.ogg' };
    expect(run([d]).warnings.some((w) => w.includes('same question as'))).toBe(false);
  });

  it('requires a playable final-eligible category', () => {
    const r = run([category('a', { finalEligible: false })]);
    expect(r.errors.some((e) => e.includes('finalEligible'))).toBe(true);
  });

  it('flags missing fields and non-boolean finalEligible', () => {
    const r = run([{ file: 'x.json', data: { id: 'x', finalEligible: 'yes', questions: [] } }]);
    expect(r.errors.some((e) => e.includes('missing name'))).toBe(true);
    expect(r.errors.some((e) => e.includes('true or false'))).toBe(true);
  });
});
