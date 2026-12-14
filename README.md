# Flugfiske – prototyp 1

Top-down fly-fishing game in plain HTML5 Canvas and JavaScript. No build step.

## Run

Double-click `index.html`, or run `open index.html`. No server is needed in an ordinary browser.

Claude's built-in browser pane does not load local script files, so it needs a server. The `flugfiske` entry in `.claude/launch.json` starts one at http://localhost:8765. That server only runs while the Claude session that started it is running.

## Files

| File | What it holds |
|---|---|
| `js/config.js` | Every tuning number (current, cast, drift, take, strike, spook, fight) |
| `js/data.js` | Content lists: `FLIES`, `SPECIES`, `GEAR` (rods, tippets), `HATCHES`, `STRETCHES` |
| `js/storage.js` | `Store`: players (catches, stats, unlocked flies) and the top list per stretch, in localStorage key `flugfiske.v1` |
| `js/art.js` | `fishSVG(speciesId)`: cartoon side-view of each species, shown on the catch card |
| `js/river.js` | Banks, stones, the current map `flowAt(x, y)`, lie finder, flow streaks |
| `js/fish.js` | `Fish`: lie, species, weight, wariness, rises, take-rate formula |
| `js/line.js` | `FlyLine`: the line as a chain of points carried by the current (drag, mending) |
| `js/fight.js` | `Fight`: tension, runs, stamina, snap, thrown hook, landing |
| `js/game.js` | State machine, input, rendering, side-panel HUD |

## Players and saving

The game starts with a name screen. A new name starts from scratch; the same name again (case and spacing ignored) continues that player's catches, stats and unlocked flies. The top list holds the 5 biggest fish ever landed on the stretch, by any player. Everything is saved in the browser's localStorage, so it is per browser and per address: `file://` and `http://localhost:8765` keep separate saves.

## Controls

Aim with the mouse, hold the left button to charge, release to cast. Right-click or M mends the line. Click or space strikes when the fly disappears in a rise. During the fight, hold to reel and release to give line. A/D walks along the bank, 1–6 changes fly (Åbo-puppan unlocks after 2 landed fish, Lars specialare after 4, Oskars "kan vara sik"-fluga after 6), T changes tippet, I toggles the debug view (current map, fish, take rates).

### Touch screens

On a phone or tablet the page switches to touch controls: hold a finger where the fly should land (drag to adjust), release to cast; tap the water to strike; hold to reel and release to give line. Buttons above the panel walk (◀ ▶), mend and change tippet; flies are picked in the panel. Landscape gives the river most of the screen; in portrait the panel sits under the river. Saves and the top list stay per browser, so a phone has its own players and top list.
