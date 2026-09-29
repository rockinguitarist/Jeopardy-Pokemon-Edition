// Gen 6+ type chart. Anything not listed is neutral (1x).
const RAW = {
  normal: { half: 'rock steel', none: 'ghost' },
  fire: { double: 'grass ice bug steel', half: 'fire water rock dragon' },
  water: { double: 'fire ground rock', half: 'water grass dragon' },
  electric: { double: 'water flying', half: 'electric grass dragon', none: 'ground' },
  grass: { double: 'water ground rock', half: 'fire grass poison flying bug dragon steel' },
  ice: { double: 'grass ground flying dragon', half: 'fire water ice steel' },
  fighting: { double: 'normal ice rock dark steel', half: 'poison flying psychic bug fairy', none: 'ghost' },
  poison: { double: 'grass fairy', half: 'poison ground rock ghost', none: 'steel' },
  ground: { double: 'fire electric poison rock steel', half: 'grass bug', none: 'flying' },
  flying: { double: 'grass fighting bug', half: 'electric rock steel' },
  psychic: { double: 'fighting poison', half: 'psychic steel', none: 'dark' },
  bug: { double: 'grass psychic dark', half: 'fire fighting poison flying ghost steel fairy' },
  rock: { double: 'fire ice flying bug', half: 'fighting ground steel' },
  ghost: { double: 'psychic ghost', half: 'dark', none: 'normal' },
  dragon: { double: 'dragon', half: 'steel', none: 'fairy' },
  dark: { double: 'psychic ghost', half: 'fighting dark fairy' },
  steel: { double: 'ice rock fairy', half: 'fire water electric steel' },
  fairy: { double: 'fighting dragon dark', half: 'fire poison steel' },
};

export const TYPES = Object.keys(RAW);

const list = (s) => (s ? s.split(' ') : []);

/** Damage multiplier of one attacking type against one defending type. */
export function typeMultiplier(attack, defend) {
  const row = RAW[attack];
  if (list(row.none).includes(defend)) return 0;
  if (list(row.double).includes(defend)) return 2;
  if (list(row.half).includes(defend)) return 0.5;
  return 1;
}

/** Damage multiplier of an attacking type against a Pokémon's full typing. */
export function matchup(attack, defendingTypes) {
  return defendingTypes.reduce((m, t) => m * typeMultiplier(attack, t), 1);
}
