# makefun-best-maze-game-01

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/yzrzlrizal-blip/makefun-best-maze-game-01/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/yzrzlrizal-blip/makefun-best-maze-game-01/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**LANTERNDEEP** — a sunken maze, one lantern, and the way down. Walk a flooded
labyrinth by lantern light: the map fills in as you go, brass keys open barred
gates, embers keep your oil burning, and the sentinels in the dark do not
forgive a wrong turn. Reach the golden portal to descend — five depths down
lies the Heart of the Deep, then endless descent. Every run is timed, stepped
and scored; every depth is wider, darker and better guarded than the last.

Played with arrows/WASD (Shift sprints, and burns oil), mouse hold, or a
touch joystick. All art is canvas code and all sound is synthesised with
WebAudio — no asset files, no network requests, works offline from `game/`.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand the entry in (copies `game/` + `screenshots/` out and writes
`dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; `game/src/` — `maze.js` (generation,
  pathfinding, gates/keys), `render.js` (stone, lantern dark, minimap,
  screens), `main.js` (run state, sentinels, scoring), `audio.js`
  (synthesised sound), `input.js` (keyboard/mouse/touch), `rng.js` (seeded
  randomness), `shots.js` (staged screenshot states).
- `screenshots/` — real renders of the game.
- `main.ts` — the Node 22 hand-in program; `vendor/makefun-game.ts` — the
  kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?ref=wdbz3sg5&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
