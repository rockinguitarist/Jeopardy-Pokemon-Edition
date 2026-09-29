import type { Category, Difficulty } from './types';

/** Builds a complete category: 5 questions at each of the 5 difficulties. */
export function makeCategory(id: string, finalEligible = false, perLevel = 5): Category {
  const questions: Category['questions'] = [];
  for (const difficulty of [1, 2, 3, 4, 5] as Difficulty[]) {
    for (let n = 0; n < perLevel; n++) {
      questions.push({
        id: `${id}-d${difficulty}-${n}`,
        difficulty,
        prompt: `${id} d${difficulty} #${n}`,
        choices: ['right', 'wrong-1', 'wrong-2', 'wrong-3'],
        answer: 'right',
      });
    }
  }
  return { id, name: id.toUpperCase(), finalEligible, questions };
}

export function makePool(count: number, finalEligibleCount = 3): Category[] {
  return Array.from({ length: count }, (_, i) => makeCategory(`cat${i}`, i < finalEligibleCount));
}
