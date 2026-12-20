// Content lists. Kept separate from logic so the career mode can unlock items later.

const FLIES = [
  { id: 'olive_dun', name: 'Olive Dun #16', imitates: 'mayfly', color: '#a9b86a', note: 'Imiterar dagsländor' },
  { id: 'elk_caddis', name: 'Elk Hair Caddis #14', imitates: 'caddis', color: '#c79a5c', note: 'Imiterar nattsländor' },
  { id: 'griffiths_gnat', name: "Griffith's Gnat #20", imitates: 'midge', color: '#2e2e2e', note: 'Imiterar fjädermygg' },
  // bigFishBonus: take-rate multiplier is 1 + bigFishBonus * (fish size within its species, 0..1).
  // unlock: { landed: n } = unlocked after n landed fish.
  { id: 'abo_puppa', name: 'Åbo-puppan', imitates: 'caddis', color: '#5f8a4a', note: 'Nattsländepuppa, extra bra på stora fiskar',
    bigFishBonus: 1.0, unlock: { landed: 2 } },
  // takeMultiplier: multiplies the whole take rate, for every fish.
  { id: 'lars_special', name: 'Lars specialare', imitates: 'mayfly', color: '#d6b04a', note: 'Dagsländeimitation, effektivare än Olive Dun',
    takeMultiplier: 1.5, unlock: { landed: 4 } },
  // smallFishBonus: take-rate multiplier is 1 + smallFishBonus * (1 - fish size within its species),
  // applied only to the species listed in bonusSpecies.
  { id: 'oskar_sik', name: 'Oskars "kan vara sik"-fluga', imitates: 'midge', color: '#5a5f6e', note: 'Fjädermyggsimitation, mycket effektiv på liten harr',
    smallFishBonus: 3.0, bonusSpecies: ['grayling'], unlock: { landed: 6 } },
  // dragForgiveness: share of the drag the fish ignore (0 = none, 1 = all). A foam fly that
  // skitters like a running caddis still looks alive when the line drags it.
  { id: 'gedda_foam', name: 'Eriks foam-fluga', imitates: 'caddis', color: '#e07a2e',
    note: 'Nattsländeimitation i foam, extra bra på stora fiskar och tål mycket drag',
    bigFishBonus: 1.0, dragForgiveness: 0.6, unlock: { landed: 20 } },
];

// River stretches. The game plays the first one; more come with the career layer.
const STRETCHES = [
  { id: 'kransforsen', name: 'Kransforsen', river: 'Pite Älv' },
];

// abundance: relative chance of being picked for a lie the species accepts.
const SPECIES = [
  { id: 'brown', name: 'Öring', weight: [0.25, 2.8], weightSkew: 2.2, wariness: 0.65,
    power: 1.0, stamina: 1.0, riseRate: 1.0, jumpChance: 0.15, lies: ['stone', 'seam'], abundance: 2, color: '#8a6a3a' },
  { id: 'grayling', name: 'Harr', weight: [0.2, 1.3], weightSkew: 1.6, wariness: 0.35,
    power: 0.75, stamina: 0.75, riseRate: 1.5, jumpChance: 0.05, lies: ['seam', 'stone', 'fast'], abundance: 5, color: '#7f8fa0' },
  // Sik (whitefish): shy, small mouth, rare here. Took over the rainbow trout's place and frequency.
  { id: 'whitefish', name: 'Sik', weight: [0.3, 1.6], weightSkew: 1.8, wariness: 0.6,
    power: 0.85, stamina: 0.9, riseRate: 1.3, jumpChance: 0.03, lies: ['seam', 'fast'], abundance: 0.5, color: '#a9b4be' },
];

// Top-list categories shown as tabs in the menu: everything, then one list per species.
// plural: used in "Plats 2 bland de största harrarna".
const RECORD_LISTS = [
  { id: 'all', label: 'Alla', plural: 'fiskarna' },
  { id: 'Öring', label: 'Öring', plural: 'öringarna' },
  { id: 'Harr', label: 'Harr', plural: 'harrarna' },
  { id: 'Sik', label: 'Sik', plural: 'sikarna' },
];

const GEAR = {
  // Rods and lines are upgrades: the player always fishes with the best one unlocked.
  // unlock: { landed: n } = unlocked after n landed fish. note: shown when it unlocks.
  rods: [
    { id: 'rod_start', name: 'Startspö 8 fot klass 4', maxCast: 325, note: 'når lite mer än halvvägs över älven' },
    { id: 'rod_9ft_5', name: 'Spö 9 fot klass 5', maxCast: 560, unlock: { landed: 5 }, note: 'nu når du över hela älven' },
  ],
  // spookFactor: scales the chance that line landing over a fish spooks it.
  // mendFactor / mendCooldownFactor: a softer, quicker mend (smaller throw, can be repeated sooner).
  lines: [
    { id: 'line_start', name: 'Standardlina', spookFactor: 1, mendFactor: 1, mendCooldownFactor: 1, note: '' },
    { id: 'line_soft', name: 'Mjuk flytlina', spookFactor: 0.45, mendFactor: 0.7, mendCooldownFactor: 0.55, unlock: { landed: 15 },
      note: 'landar mjukare så fiskarna skräms mindre av linan, och mändar mjukare och oftare' },
  ],
  // strength: tension the tippet holds (fish pull is in the same units).
  // stealth: take-rate multiplier for a fully wary fish (shy fish see thick tippet).
  tippets: [
    { id: '5x', name: 'Tafs 0,14 mm', strength: 1.0, stealth: 1.0 },
    { id: '3x', name: 'Tafs 0,20 mm', strength: 1.7, stealth: 0.45 },
  ],
};

const HATCHES = [
  { id: 'olive', insect: 'mayfly', name: 'Små olivgröna dagsländor', hint: 'upprätta vingar som små segel', color: '#a9b86a', riseFactor: 1.2 },
  { id: 'caddis', insect: 'caddis', name: 'Nattsländor', hint: 'tältformade vingar, ljust bruna', color: '#c79a5c', riseFactor: 1.0 },
  { id: 'midge', insect: 'midge', name: 'Fjädermygg', hint: 'mycket små och mörka', color: '#2e2e2e', riseFactor: 1.4 },
];
