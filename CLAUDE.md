# Jeopardy: Pokémon Edition

A Jeopardy-style Pokémon quiz for the browser. Personal, non-commercial, family use.
Difficulty targets a kid who knows Pokémon well (medium to hard). Runs fully offline.

Stack: Vite + React + TypeScript (UI and engine), Node `.mjs` scripts (data pipeline), Vitest (tests).
Windows is the main platform. The shell is PowerShell/Git Bash, so avoid heredocs with lots of
quotes or backslashes in Bash and use the file tools for those edits.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (needs Node 20+). |
| `npm run dev` | Dev server at http://localhost:5173. |
| `npm test` | Vitest: engine, scores, generators, validator. |
| `npx tsc --noEmit` | Type-check. |
| `npm run data:validate` | Check every file in `data/categories/` (exit 1 on errors). |
| `npm run data:generate` | Rebuild the generated categories from `data/raw/`. Deterministic per category id. |
| `npm run data:download` / `data:download-extra` | One-time PokéAPI, cries and sprite downloads. Not needed if `data/raw` and `public/media` exist. |
| `npm run package` | Validate, build, and make `release/Jeopardy-Pokemon-Edition.zip` (play-only copy with `Play Jeopardy.bat`). Fails with a clear message if the game is still running from the release folder. |

## Layout

- `src/engine/` pure game logic, `(state, action) -> state`. No UI code. Fully unit tested.
  - `game.ts` reducer and selectors; `board.ts` board building, Daily Double placement, category selection; `history.ts` repeat avoidance.
- `src/ui/` React screens. `src/data.ts` loads every `data/categories/*.json` at build time. `src/storage.ts` localStorage (settings, history, scores).
- `data/categories/*.json` one file per category. Adding a category is adding a file, no code changes.
- `data/raw/` downloaded PokéAPI JSON. `public/media/` cries (.ogg) and sprites (.png).
- `scripts/` `download*.mjs`, `generate.mjs`, `validate*.mjs`, `package.mjs`, and `scripts/gen/` (generators, type chart, test fixture).
- `launcher/` files copied into the play-only package (PowerShell mini web server, .bat, README).

## Game rules (decisions already made)

- 13 categories drawn at random per game, no repeats. Round 1: 6 categories, values 200-1000, one Daily Double. Round 2: 6 categories, values 400-2000, two Daily Doubles. Then Final Jeopardy. Boards shrink if fewer than 13 categories are playable.
- A question has `difficulty` 1-5, not a fixed value. Difficulty d is worth `d * 200` in round 1 and `d * 400` in round 2. Final Jeopardy uses a difficulty 5 question from a `finalEligible` category.
- A category is playable only with at least 5 questions at every difficulty.
- Multiple choice, 4 options, shuffled when the game is built. **No hints of any kind.** Wrong options should be sneaky (same type, same generation, close numbers).
- Correct adds the value, wrong subtracts it, pass is free. Passing or timing out on a Daily Double or in Final Jeopardy forfeits the wager.
- Daily Double wager: min 5, max is the larger of the score or 1000 (round 1) / 2000 (round 2). Final wager: 0 to the score, only with a score above 0.
- Repeat avoidance: question IDs from the last 5 games are remembered per profile, and unseen questions are chosen first.
- Multiplayer (1-4 on one screen): winner-keeps-control or rotate turns (setting); lowest score starts round 2; steals after a wrong answer on a normal tile (others in seat order, wrong choices crossed out, wrong steal costs the value, pass is free; setting); Final Jeopardy is hot-seat with a "pass the keyboard" gate per player and results revealed together. Group games do not touch the solo high-score table.

## Data notes

- Question format: `{ id, difficulty, prompt, choices[4], answer, explanation?, media? }`. `media` is `{type:'audio'|'image', src, silhouette?}` with `src` relative to `public/media/`.
- Generated categories (from PokéAPI data, seeds in `scripts/generate.mjs`): stat-comparisons, base-stat-totals, dual-type-matchups, pokedex-numbers, higher-or-lower, which-generation, pokedex-entries, cries, whos-that-pokemon, whats-that-type, evolution-lines, no-evolution, before-and-after, starters, abilities, hidden-abilities, signature-moves, status-conditions, recoil-and-risky-moves, evolution-methods, items, poke-balls, move-stats, baby-pokemon.
- Hand-written categories: eeveelutions, type-trivia, legendaries (samples), name-origins, origins-and-design, gym-leaders-and-elite-four, champions-and-rivals, villain-teams, regions-and-real-world, mega-evolutions, paradox-pokemon, ultra-beasts, fossil-pokemon, mythicals, weather-and-terrain, z-moves-and-max-moves, regional-forms.
- Hand-written facts were checked against PokéAPI where it has the data (types, abilities, evolutions). Name origins, design inspirations, trainer aces and weather rules are from memory and unverified.
- Not written yet: Terastal, Gigantamax and Dynamax, Rhyme Time.
- Difficulty tiers for generated categories are a guess: older generations are treated as more familiar.
- Some tests read the real files in `data/raw` and skip if they are missing.

## Gotchas

- `vite.config.ts` uses `base: './'` and media URLs go through `BASE_URL`, so the built game works from any folder.
- The play-only package serves on `http://localhost:8765/`. Scores and history live in each browser's localStorage, so they are per PC.
- Category prompts are not unique (many Stat Comparisons share text), so anything matching questions to answers must also use the choices or the ID.
