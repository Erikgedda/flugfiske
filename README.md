# Flugfiske – prototyp 1

Top-down fly-fishing game in plain HTML5 Canvas and JavaScript. No build step.

## Run

Double-click `index.html`, or run `open index.html`. No server is needed in an ordinary browser.

Claude's built-in browser pane does not load local script files, so it needs a server. The `flugfiske` entry in `.claude/launch.json` starts one at http://localhost:8765. That server only runs while the Claude session that started it is running.

## Files

| File | What it holds |
|---|---|
| `js/config.js` | Every tuning number (current, cast, drift, take, strike, spook, fight) |
| `js/data.js` | Content lists: `FLIES`, `SPECIES`, `GEAR` (rods, tippets), `HATCHES` |
| `js/river.js` | Banks, stones, the current map `flowAt(x, y)`, lie finder, flow streaks |
| `js/fish.js` | `Fish`: lie, species, weight, wariness, rises, take-rate formula |
| `js/line.js` | `FlyLine`: the line as a chain of points carried by the current (drag, mending) |
| `js/fight.js` | `Fight`: tension, runs, stamina, snap, thrown hook, landing |
| `js/game.js` | State machine, input, rendering, side-panel HUD |

## Controls

Aim with the mouse, hold the left button to charge, release to cast. Right-click or M mends the line. Click or space strikes when the fly disappears in a rise. During the fight, hold to reel and release to give line. A/D walks along the bank, 1–4 changes fly (Åbo-puppan unlocks after 2 landed fish), T changes tippet, I toggles the debug view (current map, fish, take rates).
