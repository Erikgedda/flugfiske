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
| `js/shared.js` | `Shared`: the shared top list in Supabase (read every minute, one row per landed fish); falls back to the local list |
| `js/account.js` | `Account`: username + password accounts through Supabase Auth; progress saved per account in the `players` table |
| `supabase-accounts.sql` | Creates `players` and limits the shared top list to signed-in players under their own name |
| `supabase-sik.sql` | Allows Sik on the shared top list (run once on an existing project) |
| `supabase.sql` | Creates the `catches` table and its access rules (anyone may read and add, nobody may change or delete) |
| `js/river.js` | Banks, stones, the current map `flowAt(x, y)`, lie finder, flow streaks |
| `js/fish.js` | `Fish`: lie, species, weight, wariness, rises, take-rate formula |
| `js/line.js` | `FlyLine`: the line as a chain of points carried by the current (drag, mending) |
| `js/fight.js` | `Fight`: tension, runs, stamina, snap, thrown hook, landing |
| `js/game.js` | State machine, input, rendering, side-panel HUD |

## Players and saving

The game starts with a name screen. A new name starts from scratch; the same name again (case and spacing ignored) continues that player's catches, stats and unlocked flies. The top list holds the 5 biggest fish ever landed on the stretch, by any player. Everything is saved in the browser's localStorage, so it is per browser and per address: `file://` and `http://localhost:8765` keep separate saves.

## Controls

Aim with the mouse, hold the left button to charge, release to cast. Right-click or M mends the line. Click or space strikes when the fly disappears in a rise. During the fight, hold to reel and release to give line. A/D walks along the bank, 1–7 changes fly (Åbo-puppan unlocks after 2 landed fish, Lars specialare after 4, Oskars "kan vara sik"-fluga after 6, Eriks foam-fluga after 20), T changes tippet, I toggles the debug view (current map, fish, take rates).

### Touch screens

On a phone or tablet the page switches to touch controls: hold a finger where the fly should land (drag to adjust), release to cast; tap the water to strike; hold to reel and release to give line. Buttons above the panel walk (◀ ▶), mend and change tippet; flies are picked in the panel. Landscape gives the river most of the screen; in portrait the panel sits under the river. Saves and the top list stay per browser, so a phone has its own players and top list.

### Shared top list

Run `supabase.sql` in a Supabase project's SQL editor, then put the project URL and its public (publishable or anon) key in `CONFIG.shared` in `js/config.js`. Leave them empty to keep the top list local. The Claude artifact version cannot reach outside hosts, so it always shows the local list.

### Accounts

Players sign up with a username and password (Supabase Auth with "Confirm email" turned off; the username becomes a made-up address `p<hash>@spelare.flugfiske.se`, so no mail is sent). Progress (stats, catch log, unlocked flies and gear) is saved to the account a moment after each change and loads on any device. "Spela utan konto" keeps the old local-only mode; guest catches stay off the shared top list. Run `supabase-accounts.sql` after `supabase.sql`. A forgotten password is reset by the project owner in Supabase (Authentication → Users).
