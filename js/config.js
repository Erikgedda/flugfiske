// All tuning numbers for the prototype live here.
// Units: pixels, seconds, kilograms. 20 px on screen is roughly 1 metre.

const CONFIG = {
  world: { width: 1100, height: 680, pxPerMetre: 20 },

  river: {
    topBank: 70, topBankWave: 12,          // far bank edge (y) and how much it wiggles
    bottomBank: 585, bottomBankWave: 14,   // near bank edge, where the angler stands
    channelCenter: 300,                    // y of the fast main channel
    channelMeander: 70,                    // how far the channel swings up and down
    channelMeanderLength: 260,             // wavelength of the swing
    channelHalfWidth: 150,                 // how wide the fast water is
  },

  flow: {
    maxSpeed: 95,          // px/s in the fastest water
    minSpeed: 10,          // px/s in the slowest open water
    bankSlowZone: 45,      // px from a bank where the water slows towards zero
    stoneWakeLength: 6,    // wake length behind a stone, in stone radii
    stoneWakeStrength: 0.85, // 1 = dead water behind the stone
    particles: 320,        // flow streaks drawn on the surface
  },

  stones: [
    { x: 260, y: 230, r: 16 },
    { x: 470, y: 420, r: 20 },
    { x: 650, y: 180, r: 14 },
    { x: 820, y: 360, r: 18 },
    { x: 380, y: 520, r: 12 },
    { x: 960, y: 250, r: 15 },
  ],

  angler: { startX: 560, speed: 160, yOffset: 30, minX: 40, maxX: 1060, rodLength: 34 },

  cast: {
    chargeTime: 1.1,       // seconds from zero to full power
    minDist: 80,           // shortest cast, px
    scatterBase: 3,        // random spread (1 sd, px) on a very short cast
    scatterAtMax: 38,      // random spread (1 sd, px) at full distance
    scatterExponent: 2,    // how fast spread grows with distance
    flightTime: 0.45,      // seconds for the line to unroll
  },

  drift: {
    nodes: 14,             // line simulation points
    slack: 1.10,           // line length / straight distance when it lands (more = longer drag-free drift)
    waterGrip: 3.0,        // how quickly line on the water takes the current's speed
    constraintIterations: 8,
    dragTolerance: 45,     // px/s of fly-vs-water speed difference that counts as full drag
    dragShowAt: 0.65,      // naturalness below this shows the drag warning
    dragSmoothing: 6,      // smoothing of the naturalness value
    maxTime: 30,           // seconds before a drift ends by itself
    mendStrength: 110,     // px the line belly is thrown upstream by a mend
    mendCooldown: 0.6,
    endNearAngler: 45,     // drift ends when the fly comes this close to the rod tip
  },

  take: {
    baseRate: 3.0,         // takes per second for a perfect presentation to a fully trusting fish
    feedRadius: 34,        // px; how far a fish will move to a fly
    upstreamBonus: 1.3,    // fly coming down to the fish (from upstream) is better
    match: { exact: 1.0, none: 0.05 },  // fly matches what the fish eats now, or not
    dragExponent: 3,       // naturalness ^ this; higher = drag punished harder
    warinessWeight: 0.8,   // 1 - weight * wariness
  },

  strike: {
    delayBase: 0.12,       // s from the rise until the fly is in the mouth
    delayPerKg: 0.10,      // bigger fish take slower
    window: 0.5,           // s you have to strike once the fly has gone
  },

  spook: {
    lineRadius: 20,        // px; line landing this close over a fish can spook it
    leaderFraction: 0.88,  // last part of the cast is fine tippet and does not count as lining
    lineOverChance: 0.7,   // chance * (0.5 + wariness)
    flyTooCloseRadius: 10, // fly slapping down right on the fish's head
    flyTooCloseChance: 0.5,
    dragSpookRate: 0.6,    // per second, while a dragging fly is near a fish
    duration: [25, 45],    // s a spooked fish stays down
    missedStrikeDuration: 20,
    warinessAfterMiss: 0.12,
    warinessAfterLost: 0.2,
  },

  fish: {
    count: 8,
    lieCount: 12,          // good lies found in the river; spare ones are used for respawns
    lieSpacing: 75,
    riseInterval: [6, 18], // s between rises, divided by species and hatch factors
    respawnTime: 40,
    shadowRange: 140,      // px from the angler where you can see fish (polarised glasses)
    shadowAlpha: 0.22,
    holdWobble: 4,
    warinessPerSize: 0.15, // the biggest fish of a species is this much warier
  },

  fight: {
    pullScale: 0.42,       // fish pull = species.power * this * weight^pullExponent (in tippet-strength units)
    pullExponent: 0.7,
    idlePull: 0.3,         // pull between runs, as a share of base pull
    runForce: [1.3, 1.9],  // run pull, as a multiple of base pull
    runRate: 0.45,         // runs per second for a fresh fish
    runDuration: [0.8, 2.2],
    runSpeed: 120,         // px/s line taken by a running fresh fish
    reelPull: 0.32,        // extra tension when reeling
    reelSpeed: 70,         // px/s line gained when reeling a fish that is not running
    reelDragFactor: 0.45,  // tension when giving line, as a share of fish pull
    tensionResponse: 7,
    slackThreshold: 0.12,  // below this share of tippet strength the line is slack
    slackGrace: 1.3,       // s of slack before the hook falls out
    snapGrace: 0.25,       // s of overload before the tippet breaks
    firstRunDelay: 0.6,    // s after the strike before the first run
    // A big fish that comes close to land may make one hard last run: give line or the tippet breaks.
    lastRun: {
      minWeight: 1.0,      // kg; smaller fish never do it
      distance: 110,       // px from the rod tip where it can happen (about 5.5 m)
      chance: 0.4,         // chance for a fish of minWeight ...
      chancePerKg: 0.2,    // ... plus this per kg above it (max 0.9)
      force: 3.0,          // pull, as a multiple of base pull
      vigorFloor: 0.75,    // even a tired fish pulls at least this hard in the last run
      ramp: 0.35,          // s for the pull to build up: your time to release
      reelPenalty: 3.0,    // reeling against this run adds reelPull × this (cranking against a fish taking line)
      duration: [2.2, 3.4],
    },
    meterHeadroom: 1.25,   // tension meter top = strongest tippet × this; thin tippet shows more red
    staminaDrain: 0.11,
    staminaPerKg: 0.6,     // heavier fish last longer
    netDistance: 50,       // px from the rod tip where the net reaches
    landStamina: 0.28,     // fish must be this tired to go in the net
    maxLine: 800,          // px; beyond this the fish has taken all your line
  },

  hatch: { duration: 120, naturalsOnWater: 26 },

  records: { keep: 5 },   // size of the all-time top list per stretch

  // Shared top list in Supabase. Leave url/key empty to use only the local list.
  // The key is the project's public (publishable/anon) key: it is meant to sit in web pages.
  // emailDomain: accounts are username + password; Supabase gets a made-up address on this domain (no mail is sent).
  shared: { url: 'https://etsbggbnvjifdiewzdlv.supabase.co', key: 'sb_publishable_tH26hzNBICCVDJByUZQmvw_eBs9Wn6R', refreshEvery: 60,
    emailDomain: 'spelare.flugfiske.se' },

  ui: { messageTime: 2.8 },
};
