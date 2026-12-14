// Cartoon side-view fish for the catch card, drawn as SVG so the page needs no image files.
// One shared body shape; each species gets its own colours, fins and spot pattern.

const FISH_ART = {
  brown: {
    back: '#5b4a24', mid: '#a8843a', belly: '#f1d27a', fin: '#8a6a34', tail: 'square', sail: false,
    spots: [{ color: '#1e1a12', n: 26, r: [3, 5], area: 'upper' }, { color: '#c8402e', n: 9, r: [3, 4], area: 'mid', halo: '#f4e3b0' }],
  },
  grayling: {
    back: '#4d5664', mid: '#9aa7b6', belly: '#e9eef2', fin: '#6a5a7a', tail: 'fork', sail: true,
    spots: [{ color: '#2a2f38', n: 8, r: [2, 3], area: 'front' }],
  },
  rainbow: {
    back: '#4f6236', mid: '#a9b69a', belly: '#f2f2ec', fin: '#7a8a5a', tail: 'square', sail: false, band: '#e0708a',
    spots: [{ color: '#1e2418', n: 40, r: [1.5, 2.8], area: 'upper' }],
  },
};

let fishSvgCount = 0;
function fishSVG(speciesId) {
  const uid = `${speciesId}-${++fishSvgCount}`; // unique ids: a hidden copy elsewhere must not own the gradient
  const a = FISH_ART[speciesId] || FISH_ART.brown;
  // Deterministic "random" so the same species always looks the same.
  let seed = speciesId.length * 9301 + 49297;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const areas = {
    upper: () => [70 + rnd() * 185, 44 + rnd() * 30],
    mid: () => [80 + rnd() * 160, 62 + rnd() * 20],
    front: () => [90 + rnd() * 50, 52 + rnd() * 26],
  };
  let spots = '';
  for (const s of a.spots) {
    for (let i = 0; i < s.n; i++) {
      const [x, y] = areas[s.area]();
      const r = s.r[0] + rnd() * (s.r[1] - s.r[0]);
      if (s.halo) spots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r + 2).toFixed(1)}" fill="${s.halo}"/>`;
      spots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${s.color}"/>`;
    }
  }
  const body = 'M36,72 C56,40 120,30 180,36 C220,40 250,52 262,64 L262,80 C250,92 220,104 180,106 C120,110 56,102 36,72 Z';
  const tail = a.tail === 'fork'
    ? 'M256,64 L304,30 C296,50 290,62 286,72 C290,82 296,94 304,114 L256,82 Z'
    : 'M256,64 L300,36 C294,58 294,86 300,108 L256,82 Z';
  const dorsal = a.sail
    ? `<path d="M100,42 C104,4 184,-2 214,42 Z" fill="${a.fin}" stroke="#2228" stroke-width="1.5"/>` +
      [[130, 22], [152, 16], [174, 18], [194, 28], [118, 32], [142, 32], [166, 30], [188, 36]]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#c0506e"/>`).join('') +
      [120, 140, 160, 180, 200].map(x => `<path d="M${x},42 L${x + 4},${x < 170 ? 12 : 20}" stroke="#2224" stroke-width="1"/>`).join('')
    : `<path d="M146,38 C154,16 182,14 198,40 Z" fill="${a.fin}" stroke="#2228" stroke-width="1.5"/>`;
  const band = a.band ? `<path d="M60,70 C120,58 200,60 260,72 C200,84 120,86 60,76 Z" fill="${a.band}" opacity="0.75"/>` : '';
  const g = 'g-' + uid;
  return `<svg viewBox="0 0 320 130" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${a.back}"/><stop offset="0.5" stop-color="${a.mid}"/><stop offset="1" stop-color="${a.belly}"/>
    </linearGradient>
    <clipPath id="c-${uid}"><path d="${body}"/></clipPath>
  </defs>
  <ellipse cx="160" cy="122" rx="120" ry="6" fill="#0003"/>
  <path d="${tail}" fill="${a.fin}" stroke="#2228" stroke-width="1.5"/>
  ${dorsal}
  <path d="M222,48 C228,40 238,42 240,54 Z" fill="${a.fin}"/>
  <path d="M158,102 C164,118 178,120 186,104 Z" fill="${a.fin}" stroke="#2228" stroke-width="1.2"/>
  <path d="M206,98 C212,114 228,112 234,92 Z" fill="${a.fin}" stroke="#2228" stroke-width="1.2"/>
  <path d="${body}" fill="url(#${g})" stroke="#2229" stroke-width="2"/>
  <g clip-path="url(#c-${uid})">${band}${spots}</g>
  <path d="M86,50 Q76,72 88,96" fill="none" stroke="#2227" stroke-width="2"/>
  <path d="M80,86 C90,102 106,106 114,96 Z" fill="${a.fin}" stroke="#2228" stroke-width="1.2"/>
  <circle cx="58" cy="64" r="7" fill="#fff"/><circle cx="56" cy="64" r="4" fill="#111"/><circle cx="54.5" cy="62.5" r="1.3" fill="#fff"/>
  <path d="M37,73 Q46,78 56,76" fill="none" stroke="#2229" stroke-width="2" stroke-linecap="round"/>
</svg>`;
}
