# Bannerfall: The Ashen Ford

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/vip-mts/bannerfall-ashen-ford/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/vip-mts/bannerfall-ashen-ford/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game that runs offline in a desktop
browser from static files. Five heroes — Bram the knight, Yara the archer,
Sol the ember mage, Mira the cleric and Fen the scout — fight across three
hand-built battlefields: a river ford with one bridge, the ruins of a bell
tower, and the Ash Warden's crag.

## How to play

- Click a hero (or Tab to cycle). **Blue tiles** are moves, **red tiles** are
  strike range, and hovering a foe shows the full **damage forecast** —
  damage, hit and crit chances, terrain defence, flanking bonus and the
  counterattack you would eat — before you commit.
- Terrain matters: pinewood and ruins blunt blows, high ground stretches a
  bow's reach by one, the river can only be crossed at the bridge, and a
  wayshrine mends whoever holds it.
- Flank a foe (an ally on its far side) for +2 damage and better odds.
- Every hero has an ability on **Q**: Bulwark shields, Piercing Shot, Ember
  Nova area blast, Mend healing, and Second Wind to move again.
- Press **T** to reveal the enemy threat zone, **U** to undo a move, **E** to
  end the turn. Arrow keys / WASD plus Enter play the whole game by keyboard.
- Win a battle and the company levels up (+1 ATK, +4 max HP) and mends half
  its wounds. Lose every hero and the banner falls — retry the battle.

The enemy plans each move properly: it scores every reachable tile and
target for damage, kills, terrain cover and counterattack risk, and hunts
your cleric when it can.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

No libraries, no network requests, no audio files — the art is drawn on a
canvas and the sound is synthesized with WebAudio (M to mute).

## Layout

- `game/index.html` — the page
- `game/src/data.js` — classes, terrain and the three battles
- `game/src/engine.js` — movement, ranges, forecasts and enemy planning
- `game/src/render.js` — terrain painting, unit figures, overlays, panel
- `game/src/audio.js` — generated sound effects
- `game/src/main.js` — game flow, input, abilities and phases
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes the dossier)
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

Entered in the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
MIT licensed.
