# Jeopardy: Pokemon Edition

Single-player Jeopardy-style Pokémon quiz. See the design doc for the full plan; this is Phase 1
(engine, board, three sample categories).

## Run

Install Node.js LTS, then:

    npm install
    npm test        # engine unit tests
    npm run dev     # play in the browser

## Layout

- `src/engine/` pure game logic, `(state, action) -> state`, unit tested
- `src/ui/` React screens
- `data/categories/*.json` one file per category; drop a file in to add one
- `scripts/` reserved for the PokéAPI pipeline (Phase 2)

With fewer than 13 playable categories the boards shrink (3 categories = 1 per round + Final).
