# First Stone — a curling match

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Leoyen1/makefun-curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Leoyen1/makefun-curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Night ice, a full sheet seen from above, and ten ends against Blue's skip.
You throw the red stones; the hammer (last stone of the end) decides games.

## How it plays

- **Drag** to set the line and weight — the dotted preview bends with the
  curl your turn will give the stone, the gold ring marks the predicted
  stop, and the skip's call card says what the end is asking for — then
  **release** to deliver. A first-delivery coach walks through the three
  moves; after each stone, a result call names the takeout, guard or count.
- **A / D** choose in-turn or out-turn; the stone curls late as it slows,
  the way real granite bites.
- **Hold the mouse or S** while your stone slides to sweep: brooms glow
  ahead of the stone, ice spray kicks up, friction drops and the line
  straightens. Sweeping is how a draw becomes a freeze and a takeout
  stays on line. Granite impacts ring and shake the camera a touch.
- Weight is called like a skip calls it: guard, draw, hack, takeout, peel
  zones on the power meter. Counting stones wear gold rank halos, and a
  live house cam keeps the button readable while the whole sheet is in
  frame; the auto camera eases in as a stone reaches the house.
- Full rules that matter: hog line, back line, free-guard zone (early
  guards can't be removed), blank ends keep the hammer, only the closest
  team's stones in the house count.
- Blue's skip plans draws, guards, come-arounds, freezes, tap-backs,
  takeouts and peels by simulating candidate shots with the same physics
  you get, protects a late lead, and chases the extra point with hammer.

## Controls

Drag + release deliver · Esc cancels a drag · arrows fine-tune · Space
delivers the previewed shot · hold mouse/S sweep · Z house zoom · C auto
camera · M sound · R new match.

## Run it

Static files, no build step: serve `game/` with any static server, or
`node serve.ts` and open http://localhost:8080. Sounds are synthesised
with WebAudio; there are no assets and no network requests.

Source is split by job: `config` (sheet and tuning), `physics` (friction,
curl, collisions), `state` (ends, hammer, scoring), `ai` (the skip),
`coach` (shot calls and result calls), `effects` (impact frost and sweep
spray), `render` (rink, stones, brush trail, scoreboard), `input`,
`audio`, and `main` (match flow).
