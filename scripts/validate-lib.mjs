// Pure validation of category data. Returns errors (break the game or the rules)
// and warnings (worth a look, but playable).

const LEVELS = [1, 2, 3, 4, 5];
// Keeps letters and numbers of any script, so fractions like ½ and ¼ stay distinct.
const normalize = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * @param {{file: string, data: any}[]} files  category files as loaded
 * @param {{mediaExists?: (src: string) => boolean}} options
 */
export function validateCategories(files, { mediaExists = () => true } = {}) {
  const errors = [];
  const warnings = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

  const categoryIds = new Map();
  const questionIds = new Map();
  const seenQuestions = new Map();
  const playable = [];

  for (const { file, data: c } of files) {
    const where = file;
    if (!c || typeof c !== 'object') {
      err(where, 'not a JSON object');
      continue;
    }
    if (typeof c.id !== 'string' || !c.id) err(where, 'missing id');
    else {
      if (categoryIds.has(c.id)) err(where, `duplicate category id "${c.id}" (also in ${categoryIds.get(c.id)})`);
      categoryIds.set(c.id, file);
      if (file.replace(/\.json$/, '') !== c.id) warn(where, `file name does not match id "${c.id}"`);
    }
    if (typeof c.name !== 'string' || !c.name) err(where, 'missing name');
    if (typeof c.finalEligible !== 'boolean') err(where, 'finalEligible must be true or false');
    if (!Array.isArray(c.questions)) {
      err(where, 'questions must be an array');
      continue;
    }

    const counts = Object.fromEntries(LEVELS.map((l) => [l, 0]));
    for (const q of c.questions) {
      const qw = `${where} ${q?.id ?? '(no id)'}`;
      if (typeof q.id !== 'string' || !q.id) err(qw, 'missing id');
      else {
        if (questionIds.has(q.id)) err(qw, `duplicate question id (also in ${questionIds.get(q.id)})`);
        questionIds.set(q.id, file);
      }
      if (!LEVELS.includes(q.difficulty)) err(qw, `difficulty must be 1-5, got ${q.difficulty}`);
      else counts[q.difficulty]++;
      if (typeof q.prompt !== 'string' || !q.prompt.trim()) err(qw, 'empty prompt');

      const choices = q.choices;
      if (!Array.isArray(choices) || choices.length !== 4) {
        err(qw, `needs exactly 4 choices, has ${Array.isArray(choices) ? choices.length : 'none'}`);
      } else {
        if (choices.some((x) => typeof x !== 'string' || !x.trim())) err(qw, 'empty choice');
        if (new Set(choices.map(normalize)).size !== 4) err(qw, 'choices are not all distinct');
        if (!choices.includes(q.answer)) err(qw, `answer "${q.answer}" is not one of the choices`);
      }

      if (q.media) {
        if (!['audio', 'image'].includes(q.media.type)) err(qw, `unknown media type "${q.media.type}"`);
        else if (!q.media.src || !mediaExists(q.media.src)) err(qw, `media file not found: ${q.media?.src}`);
      }

      // The same question (prompt, media and answer) twice is a repeat the player will notice.
      const key = [normalize(q.prompt), q.media?.src ?? '', normalize(q.answer)].join('|');
      if (seenQuestions.has(key)) warn(qw, `same question as ${seenQuestions.get(key)}`);
      else seenQuestions.set(key, qw);
    }

    const short = LEVELS.filter((l) => counts[l] < 5);
    if (short.length) {
      warn(where, `not playable yet: ${short.map((l) => `difficulty ${l} has ${counts[l]}/5`).join(', ')}`);
    } else {
      playable.push(c);
      const extra = LEVELS.filter((l) => counts[l] > 5);
      if (extra.length) warn(where, `more than 5 questions at difficulty ${extra.join(', ')} (extras are never used)`);
    }
  }

  if (playable.length < 13) warn('overall', `${playable.length} playable categories; a full game needs 13`);
  if (!playable.some((c) => c.finalEligible)) err('overall', 'no playable category is finalEligible');

  return {
    errors,
    warnings,
    summary: {
      files: files.length,
      playable: playable.length,
      finalEligible: playable.filter((c) => c.finalEligible).length,
      questions: files.reduce((n, f) => n + (f.data?.questions?.length ?? 0), 0),
    },
  };
}
