# Ember Coast Courier

A golden-hour chase-view flight game. Pilot the little red mail plane **Kestrel** over a coastal island — beaches, a harbour town with a lighthouse, pine hills, a river valley and a turning windmill — fly through the glowing checkpoint rings in order, then land gently on the island runway before the timer runs out.

Everything is static, offline Canvas code with a hand-written software-3D projector: no external assets, fonts, libraries, network requests or build step.

![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/aww17/ember-coast-courier-flight-20261219/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/aww17/ember-coast-courier-flight-20261219/reward.svg)

[Bounty page on make.fun](https://make.fun/c/best-flight-game-20261219-1200)

## How to play

- Pick a course: **Dawn Run** (6 rings), **Harbour Circuit** (9 rings) or **Ember Final** (12 rings, crosswind gusts).
- Fly through the **gold ring** next; teal rings queue behind it. Centre hits earn bonus points and refill boost.
- After the last ring, land on the runway flying **north**, slow and gentle, for the landing + time bonuses and up to three stars.
- Watch **ALTITUDE**, **SPEED** and **HEADING** on the HUD tapes, compass and lit instrument gauges. Too slow and the wing stalls.

## Controls

| Input | Action |
| --- | --- |
| Hold mouse / `←` `→` or `A` `D` | Bank and turn |
| `↑` `↓` | Climb and dive |
| `W` / `S` or mouse wheel | Throttle |
| `Space` | Boost (rings refill it) |
| `B` or right mouse | Brake |
| `C` | Chase / close / cockpit camera |
| `P` / `Esc` | Pause |
| `R` | Restart course |
| `H` | Help overlay |
| `M` | Mute synthesized sound |
| `1`–`3` | Start a course from the title |

## Run it

Serve the `game/` folder with any static HTTP server (or `node serve.ts` from the repo root) and open it in a desktop browser. `?seed=` reseeds the island scenery; `?shot=1..4` stages the four deterministic screenshot scenes listed in `shots.json`.

## Layout

- `game/` — the playable static game (`index.html` + ES modules in `game/src/`)
- `main.ts` — Node 22 entry that hands the game and screenshots in with a dossier
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
- `screenshots/` — real renders of the game's own code

MIT licensed. Original idea, art, sounds and names.
