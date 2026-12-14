# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/hannanfen4157/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/hannanfen4157/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# ⚑ Ember Banner

A complete turn-based tactics campaign that runs offline in a desktop
browser from its own static files — no network, no assets, no build step.
Lead a squad of four (knight, archer, mage, cleric) through three battles:
a river-ford ambush, cultist ruins, and the wraith-lord's ember throne.

## Play

Open `game/index.html` in Chrome, or serve the folder:

```sh
node serve.ts --port 8000   # then visit http://localhost:8000/
```

- **Mouse:** click blue tiles to move, red foes to strike, buttons for
  Move / Attack / Ability / End turn. Hover any unit to inspect it and
  see a damage forecast before you commit.
- **Keyboard:** `M` move · `A` attack · `Q` ability · `Space` end turn ·
  `Tab` inspect next hero · `R` restart battle.

## Rules

- **Initiative:** every round, all living units act in speed order; the
  turn-order strip shows who is next. A unit may move once and act once,
  in either order — strike, then slip away.
- **Terrain:** pinewood and ruins soak damage, high ground hits harder
  and extends ranged attacks by a tile, the river is impassable except
  at the stone bridge. Enemies block movement; allies can be passed.
- **Facing & flanking:** striking from behind deals +3, from the side
  +1, and an ally on the far side of your target adds +2 for a flank.
- **Abilities** (with cooldowns): Shield Bash stuns, Piercing Shot
  ignores terrain defence, Ember Nova burns a whole 3×3 patch (allies
  included), Mend restores health.
- **Enemy AI** weighs damage, kills, wounded and caster targets, stun
  value, terrain, and how exposed a tile is to counter-attacks.
- Win all three battles; survivors carry wounds (partly bound) and kill
  counts between battles. Score rewards kills, survivors and health.

Sounds are synthesized with WebAudio; all art is drawn on canvas.

## Layout

- `game/` — the playable static game (`index.html` + `src/*.js` modules:
  seeded RNG, data, pure tactics engine, canvas renderer, audio,
  screenshot scenes, browser shell)
- `main.ts` — copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR`
  (or `/output`) and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — tiny static server for local play (`--port`)
- `shots.json` — the deterministic screenshot scenes (`?shot=…&seed=1`)
- `screenshots/` — real renders of the game

## License

MIT — see `LICENSE`.
