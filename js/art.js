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
  whitefish: {
    back: '#56677a', mid: '#c3ccd4', belly: '#f4f6f8', fin: '#8a96a2', tail: 'fork', sail: false, smallMouth: true,
    spots: [],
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
  ${a.smallMouth ? '<path d="M38,74 Q42,77 47,76" fill="none" stroke="#2229" stroke-width="2" stroke-linecap="round"/>'
    : '<path d="M37,73 Q46,78 56,76" fill="none" stroke="#2229" stroke-width="2" stroke-linecap="round"/>'}
</svg>`;
}

// Gear pictures for the upgrade card. `big` draws the upgraded version (longer rod, brighter line).
function rodSVG(big) {
  const len = big ? 290 : 220, tipX = 20 + len;
  const blank = big ? '#5b8cc0' : '#a0764a';
  const guides = [0.35, 0.5, 0.63, 0.75, 0.86, 0.95].map(t => {
    const x = 20 + 70 + (len - 70) * t, y = 96 - (96 - 30) * (x - 20) / len;
    return `<circle cx="${x.toFixed(1)}" cy="${(y + 3).toFixed(1)}" r="2.2" fill="none" stroke="#cfd8df" stroke-width="1.2"/>`;
  }).join('');
  return `<svg viewBox="0 0 320 130" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <ellipse cx="160" cy="122" rx="130" ry="5" fill="#0003"/>
  <path d="M20,98 L${tipX},29.5 L${tipX},32 L20,108 Z" fill="${blank}" stroke="#1118" stroke-width="1"/>
  ${guides}
  <rect x="16" y="88" width="58" height="16" rx="7" transform="rotate(${-Math.atan2(70, len) * 180 / Math.PI} 20 96)" fill="#d8b68a" stroke="#6b5233" stroke-width="1.5"/>
  <circle cx="44" cy="112" r="14" fill="#9aa7b6" stroke="#3a4450" stroke-width="2"/>
  <circle cx="44" cy="112" r="5" fill="#3a4450"/>
  <path d="M${tipX},31 Q${tipX + 10},70 ${tipX - 30},110" fill="none" stroke="#e8d36a" stroke-width="1.5"/>
</svg>`;
}

function lineSVG(big) {
  const c = big ? '#f2a03a' : '#b9c48a';
  const loops = [0, 1, 2, 3, 4, 5].map(i =>
    `<ellipse cx="160" cy="66" rx="${70 - i * 9}" ry="${40 - i * 5}" fill="none" stroke="${c}" stroke-width="3" opacity="${1 - i * 0.08}"/>`).join('');
  return `<svg viewBox="0 0 320 130" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <ellipse cx="160" cy="122" rx="110" ry="5" fill="#0003"/>
  ${loops}
  <path d="M230,66 C260,70 270,96 300,100" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>
  ${big ? '<path d="M60,20 l6,6 M66,20 l-6,6 M254,24 l6,6 M260,24 l-6,6" stroke="#ffe678" stroke-width="2"/>' : ''}
</svg>`;
}
