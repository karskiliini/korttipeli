// Generoi korttipakan SVG:t (52 korttia, 2 jokeria ja selkä) neljänä varianttina. Aja: node assets/cards/generate.mjs
// Hakemistot: standard (A/K/Q/J), finnish (1/13/12/11), sekä *-4color (nelivärinen pakka).
// Tiedostonimet vastaavat engine-merkkijonoja (engine/src/core/cards.ts): "AS", "TD" (10), "KH" ...
// Jokerit (vain Tractor): XR = punainen (suurin), XB = musta.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url));
const INK = '#1E1B18', GOLD = '#E0B23A', FELT = '#1F6B3A', SKIN = '#F2C9A0';
const RANKS = 'A23456789TJQK';
const SUITS = ['C', 'D', 'H', 'S'];
const COLORS = {
  classic: { S: '#1A1A1A', C: '#1A1A1A', H: '#C62828', D: '#C62828' },
  four: { S: '#1A1A1A', H: '#C62828', D: '#1E5BB8', C: '#1F7A3A' }, // tyyliopas: ♠ musta, ♥ punainen, ♦ sininen, ♣ vihreä
};

// Maasymbolit keskitettynä origoon, noin 100x100.
const SHAPES = {
  H: '<path d="M0 44 C-62 0 -48 -46 -22 -42 C-9 -40 0 -30 0 -20 C0 -30 9 -40 22 -42 C48 -46 62 0 0 44Z"/>',
  D: '<path d="M0 -50 L36 0 L0 50 L-36 0Z"/>',
  S: '<path d="M0 -50 C-10 -26 -52 -10 -44 16 C-38 34 -10 30 -6 20 C-6 34 -10 44 -20 50 L20 50 C10 44 6 34 6 20 C10 30 38 34 44 16 C52 -10 10 -26 0 -50Z"/>',
  C: '<circle cx="0" cy="-26" r="22"/><circle cx="-25" cy="12" r="22"/><circle cx="25" cy="12" r="22"/><path d="M0 0 C-2 22 -8 38 -18 50 L18 50 C8 38 2 22 0 0Z"/>',
};
const suit = (s, x, y, size, color, flip = false) =>
  `<g transform="translate(${x} ${y}) scale(${size / 100}${flip ? ' -1' : ''})${flip ? '' : ''}" fill="${color}">${SHAPES[s]}</g>`;
const pip = (s, x, y, size, color) => {
  const flip = y > 175;
  return `<g transform="translate(${x} ${y}) rotate(${flip ? 180 : 0}) scale(${size / 100})" fill="${color}">${SHAPES[s]}</g>`;
};

// Pip-asettelut: [sarake(0=vasen,1=keski,2=oikea), rivi 0..1]
const L = 0, C = 1, R = 2;
const LAYOUT = {
  1: [[C, 0.5]], 2: [[C, 0], [C, 1]], 3: [[C, 0], [C, 0.5], [C, 1]],
  4: [[L, 0], [R, 0], [L, 1], [R, 1]],
  5: [[L, 0], [R, 0], [C, 0.5], [L, 1], [R, 1]],
  6: [[L, 0], [R, 0], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  7: [[L, 0], [R, 0], [C, 0.25], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  8: [[L, 0], [R, 0], [C, 0.25], [L, 0.5], [R, 0.5], [C, 0.75], [L, 1], [R, 1]],
  9: [[L, 0], [R, 0], [L, 1 / 3], [R, 1 / 3], [C, 0.5], [L, 2 / 3], [R, 2 / 3], [L, 1], [R, 1]],
  10: [[L, 0], [R, 0], [C, 1 / 6], [L, 1 / 3], [R, 1 / 3], [L, 2 / 3], [R, 2 / 3], [C, 5 / 6], [L, 1], [R, 1]],
};
const COLX = [82, 125, 168];

function faceFigure(rank, s, color) {
  // Ylempi puolisko (y 50..175); alapuoli peilataan kierrolla.
  const body = `<path d="M72 175 Q72 140 125 136 Q178 140 178 175Z" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
<path d="M104 140 L125 160 L146 140" fill="none" stroke="${GOLD}" stroke-width="5" stroke-linejoin="round"/>`;
  const head = `<circle cx="125" cy="114" r="21" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
<circle cx="117" cy="112" r="2.6" fill="${INK}"/><circle cx="133" cy="112" r="2.6" fill="${INK}"/>
<path d="M118 124 Q125 129 132 124" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`;
  let extra = '';
  if (rank === 13) {
    extra = `<path d="M104 118 Q125 160 146 118 Q125 130 104 118Z" fill="#8A8A8A" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
<path d="M102 98 L104 72 L115 86 L125 66 L135 86 L146 72 L148 98Z" fill="${GOLD}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  } else if (rank === 12) {
    extra = `<path d="M103 108 Q96 150 112 152 L113 116Z M147 108 Q154 150 138 152 L137 116Z" fill="#7A4A2A" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
<path d="M105 96 L107 78 L116 87 L125 74 L134 87 L143 78 L145 96Z" fill="${GOLD}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  } else {
    extra = `<path d="M103 108 Q98 128 108 134 L112 114Z M147 108 Q152 128 142 134 L138 114Z" fill="#7A4A2A" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
<path d="M99 100 Q102 66 125 70 Q150 66 151 100Z" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
<path d="M146 78 Q164 60 168 80 Q158 78 146 78Z" fill="#F4F4F4" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
  }
  return `<g>${body}${head}${extra}</g>`;
}

function face(rank, s, color) {
  const half = faceFigure(rank, s, color);
  return `<rect x="58" y="50" width="134" height="250" rx="8" fill="#FBF6E6" stroke="${color}" stroke-width="3"/>
<line x1="58" y1="175" x2="192" y2="175" stroke="${color}" stroke-width="2" stroke-opacity="0.5"/>
${half}
<g transform="rotate(180 125 175)">${half}</g>
${suit(s, 80, 74, 22, color)}${suit(s, 170, 276, 22, color)}`;
}

function cardSvg(rank, s, palette, finnish) {
  const color = COLORS[palette][s];
  const rankText = finnish ? String(rank) : rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank);
  const fs = rankText.length > 1 ? 34 : 42;
  const idx = `<text x="28" y="${rankText.length > 1 ? 50 : 52}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${fs}" fill="${color}"${rankText.length > 1 ? ' letter-spacing="-3"' : ''}>${rankText}</text>${suit(s, 28, 78, 28, color)}`;
  let center;
  if (rank >= 11) center = face(rank, s, color);
  else if (rank === 1) center = suit(s, 125, 175, 96, color);
  else center = LAYOUT[rank].map(([c, r]) => pip(s, COLX[c], 62 + r * 226, 40, color)).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350" width="250" height="350">
<title>${rankText} ${s}</title>
<rect x="2" y="2" width="246" height="346" rx="18" fill="#FFFFFF" stroke="${INK}" stroke-width="3"/>
${idx}
<g transform="rotate(180 125 175)">${idx}</g>
${center}
</svg>
`;
}

/** Jokeri: narrin hiippa ja naama. Punainen on täytetty tähti ja värikäs hiippa, musta ontto tähti ja harmaa hiippa. */
function jokerSvg(red) {
  const color = red ? '#C62828' : '#1A1A1A';
  const second = red ? GOLD : '#9A9A9A';
  const bell = red ? GOLD : '#FFFFFF';
  const star = 'M0 -20 L5.6 -7.2 L19 -6.2 L8.8 2.8 L11.8 16.2 L0 9 L-11.8 16.2 L-8.8 2.8 L-19 -6.2 L-5.6 -7.2Z';
  const letters = [...'JOKER'].map((ch, i) => `<text x="28" y="${78 + i * 23}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="24" fill="${color}">${ch}</text>`).join('');
  const idx = `<path transform="translate(28 34)" d="${star}" fill="${red ? color : '#FFFFFF'}" stroke="${color}" stroke-width="4" stroke-linejoin="round"/>${letters}`;
  const bells = [[62, 150], [125, 62], [188, 150]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="${bell}" stroke="${INK}" stroke-width="3"/>`).join('');
  const center = `<path d="M84 186 Q40 176 62 150 Q74 116 100 128 Q104 92 125 62 Q146 92 150 128 Q176 116 188 150 Q210 176 166 186Z" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
<path d="M100 128 Q104 92 125 62 Q146 92 150 128 Q140 160 125 186 Q110 160 100 128Z" fill="${second}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
${bells}
<circle cx="125" cy="218" r="40" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
<path d="M82 186 H168 V200 H82Z" fill="${second}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
<circle cx="111" cy="216" r="4.5" fill="${INK}"/><circle cx="139" cy="216" r="4.5" fill="${INK}"/>
<path d="M104 230 Q125 254 146 230" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
<path d="M88 252 L100 288 L112 262 L125 294 L138 262 L150 288 L162 252 Q125 276 88 252Z" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350" width="250" height="350">
<title>${red ? 'Punainen jokeri' : 'Musta jokeri'}</title>
<rect x="2" y="2" width="246" height="346" rx="18" fill="#FFFFFF" stroke="${INK}" stroke-width="3"/>
${idx}
<g transform="rotate(180 125 175)">${idx}</g>
${center}
</svg>
`;
}

function backSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350" width="250" height="350">
<title>Selkä</title>
<defs>
<pattern id="lattice" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
<rect width="24" height="24" fill="${FELT}"/>
<path d="M0 0 H24 M0 0 V24" stroke="${GOLD}" stroke-width="2.5"/>
<circle cx="12" cy="12" r="2.5" fill="${GOLD}"/>
</pattern>
<clipPath id="inner"><rect x="18" y="18" width="214" height="314" rx="8"/></clipPath>
</defs>
<rect x="2" y="2" width="246" height="346" rx="18" fill="#FFFFFF" stroke="${INK}" stroke-width="3"/>
<rect x="10" y="10" width="230" height="330" rx="12" fill="${FELT}"/>
<rect x="18" y="18" width="214" height="314" rx="8" fill="url(#lattice)"/>
<rect x="18" y="18" width="214" height="314" rx="8" fill="none" stroke="${GOLD}" stroke-width="4"/>
<rect x="10" y="10" width="230" height="330" rx="12" fill="none" stroke="${INK}" stroke-width="2"/>
<g transform="translate(125 175)"><circle r="34" fill="${FELT}" stroke="${GOLD}" stroke-width="4"/><path d="M0 -22 L16 0 L0 22 L-16 0Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/></g>
</svg>
`;
}

const VARIANTS = [
  { dir: 'standard', palette: 'classic', finnish: false },
  { dir: 'finnish', palette: 'classic', finnish: true },
  { dir: 'standard-4color', palette: 'four', finnish: false },
  { dir: 'finnish-4color', palette: 'four', finnish: true },
];
let n = 0;
for (const v of VARIANTS) {
  const dir = join(OUT, v.dir);
  mkdirSync(dir, { recursive: true });
  for (let r = 1; r <= 13; r++) for (const s of SUITS) {
    writeFileSync(join(dir, `${RANKS[r - 1]}${s}.svg`), cardSvg(r, s, v.palette, v.finnish));
    n++;
  }
  writeFileSync(join(dir, 'XR.svg'), jokerSvg(true));
  writeFileSync(join(dir, 'XB.svg'), jokerSvg(false));
  writeFileSync(join(dir, 'back.svg'), backSvg());
  n += 3;
}
console.log(`Kirjoitettu ${n} tiedostoa`);
