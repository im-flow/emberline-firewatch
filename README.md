[![Best Flight Game](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/im-flow/emberline-firewatch/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/im-flow/emberline-firewatch/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# Emberline Firewatch

A wildfire airtanker game that plays offline in a desktop browser from its own
files. You fly Emberline 7, a single-engine spotter-tanker, over a pine-forested
mountain valley in fire season: spot smoke, drop water on running fronts, scoop
a refill from the lake, supply the cut-off lookout towers, and bring her home
to the mesa strip before the fuel gauge reads empty.

## Play

Open `game/index.html` in a desktop browser, or serve the `game/` folder with
any static server (`node serve.ts` serves it at http://localhost:8080).

## Controls

- **W / S** — throttle on the ground, pitch in the air (Up / Down arrows work too)
- **A / D** — bank and turn (Left / Right arrows work too)
- **SPACE** — drop water (or a supply crate on a tower sortie)
- **P** — pause, **R** — restart the sortie, **Enter** — continue

## Sorties

1. **First Light Patrol** — mark three smoke columns by flying through their rings.
2. **Line Drop** — douse two fire fronts. Refill by scooping low over Emberline Lake.
3. **Tower Supply** — drop supply crates on both lookout towers, slow and low.
4. **Night Ember Run** — kill two fires after dark and land by the runway lights on limited fuel.

Fuel, water, damage, wind gusts and spreading fire turn every sortie into
decisions: a hard bank at low speed bleeds speed, a stall drops the nose, and a
fire left alone seeds a new front.

## How it is built

Plain HTML, CSS-free canvas and vanilla JavaScript — no libraries, no network.
The chase-view renderer projects a heightfield valley (ridges, pine forest,
lake, mesa airstrip) in 3D, with a lit HUD, compass, minimap, fire spread
simulation and a four-sortie campaign.

- `game/src/config.js` — every tunable number: world, aircraft, missions, skies
- `game/src/random.js` — seeded RNG and value noise, so the valley is identical every run
- `game/src/world.js` — terrain, forest, lake, airstrip, fires and fire spread
- `game/src/physics.js` — flight model, takeoffs, landings, scooping, drops
- `game/src/render.js` — chase-view 3D renderer, aircraft, particles, sky
- `game/src/hud.js` — instruments, compass, minimap, warnings, menus
- `game/src/input.js` — keyboard and mouse input
- `game/src/shots.js` — staged screenshot scenes (`?shot=1` to `?shot=4`)
- `game/src/main.js` — game flow, missions, scoring, main loop

Entry for the [Best Flight Game bounty](https://make.fun/bounty/best-flight-game-20261126-0057)
on [make.fun](https://make.fun).
