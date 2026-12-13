# Flugfiske – prototyp 1

Top-down fly-fishing game in plain HTML5 Canvas and JavaScript. No build step.

## Run

Browsers block local script files in some previews, so serve the folder:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Then open http://localhost:8765. Opening `index.html` directly also works in an ordinary browser.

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

Aim with the mouse, hold the left button to charge, release to cast. Right-click or M mends the line. Click or space strikes when the fly disappears in a rise. During the fight, hold to reel and release to give line. A/D walks along the bank, 1–3 changes fly, T changes tippet, I toggles the debug view (current map, fish, take rates).
