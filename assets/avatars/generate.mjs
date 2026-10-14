// Generoi assets/avatars/<id>.svg (12 hahmoa, docs/characters.md). Aja: node assets/avatars/generate.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url));
const K = '#1E1B18';            // ääriviiva
const SKIN = ['#F2C9A0', '#D9A27A', '#A86F4C'];
const GOLD = '#E0B23A';
const W = 3.5;

const st = (extra = '') => {
  const own = (a) => new RegExp(`(^|\\s)${a}=`).test(extra);
  return `${own('stroke') ? '' : `stroke="${K}" `}${own('stroke-width') ? '' : `stroke-width="${W}" `}stroke-linejoin="round" stroke-linecap="round" ${extra}`;
};
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${st(extra)}/>`;
const ell = (cx, cy, rx, ry, fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${st(extra)}/>`;
const circ = (cx, cy, r, fill, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${st(extra)}/>`;
const rect = (x, y, w, h, fill, rx = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${st(extra)}/>`;
const line = (d, extra = '') => `<path d="${d}" fill="none" ${st(extra)}/>`;

const body = (fill) => path('M10 130 C10 102 36 92 64 92 C92 92 118 102 118 130 Z', fill);
const neck = (skin) => rect(55, 78, 18, 18, skin, 3);
const head = (skin, rx = 24, ry = 27, cy = 56) => ell(64, cy, rx, ry, skin);
const eyes = (y = 56, dx = 10, r = 3.2) => `<circle cx="${64 - dx}" cy="${y}" r="${r}" fill="${K}"/><circle cx="${64 + dx}" cy="${y}" r="${r}" fill="${K}"/>`;
const nose = (y = 62) => line(`M64 ${y - 4} q-4 8 1 8`, 'stroke-width="2.5"');
const smile = (y = 71, w = 8) => line(`M${64 - w} ${y} Q64 ${y + 8} ${64 + w} ${y}`, 'stroke-width="3"');
const ears = (skin, y = 58) => ell(40, y, 4.5, 7, skin) + ell(88, y, 4.5, 7, skin);
const ruff = (y, fill = '#FFFFFF', n = 9, rx = 30) => {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = 64 - rx + (i * (2 * rx)) / (n - 1);
    s += circ(x, y + Math.sin((i / (n - 1)) * Math.PI) * 5, 8, fill);
  }
  return s;
};

const chars = {
  napoleon: { bg: '#1F4E9C', svg: (s = SKIN[0]) => [
    body('#16335F'),
    path('M44 94 L64 118 L52 128 L36 100Z', '#FFFFFF'), path('M84 94 L64 118 L76 128 L92 100Z', '#FFFFFF'),
    path('M64 100 L40 128 L88 128Z', '#16335F'),
    ell(66, 112, 9, 6, s, 'transform="rotate(-15 66 112)"'), // käsi takin sisällä
    circ(78, 120, 2.5, GOLD, 'stroke-width="1.5"'), circ(52, 120, 2.5, GOLD, 'stroke-width="1.5"'),
    neck(s), head(s), ears(s),
    path('M40 52 q-2 14 3 20 M88 52 q2 14 -3 20', 'none', 'stroke-width="3"'),
    eyes(58), nose(64), line('M56 72 Q64 75 72 72', 'stroke-width="3"'),
    // kaksikolkkahattu
    path('M14 50 Q20 16 64 14 Q108 16 114 50 Q96 36 64 36 Q32 36 14 50Z', '#23201D'),
    path('M24 44 Q64 28 104 44', 'none', `stroke="${GOLD}" stroke-width="3"`),
    circ(64, 30, 5, '#FFFFFF'), circ(64, 30, 2.2, '#C62828', 'stroke-width="1"'),
  ] },
  kleopatra: { bg: '#B8860B', svg: (s = SKIN[1]) => [
    path('M22 130 C22 104 40 94 64 94 C88 94 106 104 106 130Z', '#F6EBC8'),
    path('M44 96 Q64 112 84 96 L84 104 Q64 120 44 104Z', GOLD),
    path('M30 56 Q30 14 64 14 Q98 14 98 56 L98 98 L82 98 L82 60 L46 60 L46 98 L30 98Z', K), // tukka
    neck(s), head(s), 
    path('M38 44 Q64 30 90 44 L90 36 Q64 22 38 36Z', K),  // otsatukka
    path('M40 46 L50 38 L64 44 L78 38 L88 46', 'none'),
    path('M50 56 q6 -5 12 0 M66 56 q6 -5 12 0', 'none', 'stroke-width="3"'),
    eyes(58, 10, 2.6), line('M48 57 L42 54 M80 57 L86 54', 'stroke-width="3"'), nose(64), smile(72, 6),
    // diadeemi + käärme
    rect(38, 36, 52, 7, GOLD, 2),
    path('M64 36 q-8 -4 -4 -14 q4 -6 8 0 q4 6 -4 14Z', '#2E9E5B'), circ(64, 24, 1.6, K, 'stroke-width="0.5"'),
  ] },
  sibelius: { bg: '#2E7D6B', svg: (s = SKIN[0]) => [
    body('#25282B'),
    path('M50 88 L64 108 L78 88 Z', '#FFFFFF'),
    path('M48 74 L48 92 L64 100 L80 92 L80 74 L72 80 L56 80Z', '#FFFFFF'), // korkea kaulus
    neck(s), 
    ell(64, 54, 27, 29, s), ears(s, 56),
    path('M38 50 q-3 -6 0 -12 q5 6 4 12Z M90 50 q3 -6 0 -12 q-5 6 -4 12Z', '#E8E8E8', 'stroke-width="2.5"'),
    line('M50 38 Q64 30 78 38', 'stroke-width="2" stroke-opacity="0.35"'),
    path('M48 50 l10 -3 M80 50 l-10 -3', 'none', 'stroke-width="4"'), // kulmat
    eyes(56, 11, 3), nose(63), path('M52 68 Q64 66 76 68 Q70 72 64 70 Q58 72 52 68Z', '#6B5B4B', 'stroke-width="2.5"'),
    line('M56 76 Q64 78 72 76', 'stroke-width="3"'),
    // kahvikuppi
    '<g transform="translate(-16 -12)">',
    path('M88 104 h22 v14 q0 8 -11 8 q-11 0 -11 -8Z', '#FFFFFF'), path('M110 108 q9 0 7 8 q-2 4 -7 3', 'none'),
    line('M94 98 q-3 -5 0 -9 M101 98 q-3 -5 0 -9', 'stroke-width="2.5" stroke-opacity="0.8"'),
    '</g>',
  ] },
  einstein: { bg: '#7A4FB5', svg: (s = SKIN[0]) => [
    body('#5C5F66'), path('M52 92 L64 110 L76 92Z', '#FFFFFF'), neck(s),
    // pörrötukka (taustalla)
    ...[[30, 40, 13], [40, 24, 14], [56, 17, 14], [72, 17, 14], [88, 24, 14], [98, 40, 13], [26, 58, 11], [102, 58, 11], [30, 74, 9], [98, 74, 9]].map(([x, y, r]) => circ(x, y, r, '#F4F4F4')),
    head(s), ears(s),
    path('M42 42 Q50 30 64 32 Q78 30 86 42 Q76 36 64 38 Q52 36 42 42Z', '#F4F4F4', 'stroke-width="2.5"'),
    path('M46 50 q6 -4 12 -1 M70 49 q6 -3 12 1', 'none', 'stroke-width="3.5"'),
    eyes(57, 10, 3), nose(63),
    path('M44 70 Q54 64 64 69 Q74 64 84 70 Q80 82 64 78 Q48 82 44 70Z', '#F4F4F4'),
  ] },
  'da-vinci': { bg: '#C0562B', svg: (s = SKIN[1]) => [
    body('#7B3F2B'), path('M44 94 L64 112 L84 94', 'none'),
    neck(s),
    path('M36 50 Q30 100 64 112 Q98 100 92 50 Z', '#CFCFCF'), // parta
    head(s, 24, 27), ears(s),
    path('M38 56 Q36 100 64 108 Q92 100 90 56 Q86 80 64 82 Q42 80 38 56Z', '#D8D8D8'),
    path('M50 70 Q64 64 78 70 Q64 76 50 70Z', '#EDEDED', 'stroke-width="2.5"'),
    path('M46 49 q6 -5 12 -1 M70 48 q6 -4 12 1', 'none', 'stroke-width="3.5"'),
    eyes(56, 10, 3), nose(62),
    // baretti
    path('M30 40 Q30 12 66 14 Q100 14 98 40 Q64 28 30 40Z', '#B4262B'),
    path('M30 40 Q64 30 98 40 Q98 46 90 46 Q64 38 38 46 Q30 46 30 40Z', '#8E1D21'),
    circ(66, 12, 3, '#8E1D21', 'stroke-width="2.5"'),
    // sivellin
    line('M104 126 L92 96', 'stroke-width="5"'), line('M104 126 L92 96', `stroke="${GOLD}" stroke-width="2"`),
    path('M92 96 l-4 -10 l8 2Z', '#C62828', 'stroke-width="2.5"'),
  ] },
  mozart: { bg: '#B03A6B', svg: (s = SKIN[0]) => [
    // takana: letti + rusetti
    path('M82 70 Q108 80 100 108 Q92 100 84 90Z', '#F7F7F7'), path('M92 98 l-12 -8 l2 14Z M92 98 l12 -4 l-2 14Z', '#1E1B18', 'stroke-width="2.5"'),
    body('#B71C2C'),
    path('M46 94 L64 126 L82 94 L64 100Z', '#FFFFFF'), // kravatti
    circ(50, 114, 2.8, GOLD, 'stroke-width="1.5"'), circ(78, 114, 2.8, GOLD, 'stroke-width="1.5"'),
    line('M20 116 q8 -10 24 -12 M108 116 q-8 -10 -24 -12', `stroke="${GOLD}" stroke-width="3"`),
    neck(s), head(s), ears(s),
    // peruukki
    path('M38 58 Q30 18 64 16 Q98 18 90 58 Q90 44 80 38 Q64 28 48 38 Q38 44 38 58Z', '#F7F7F7'),
    ...[[30, 56], [28, 72], [34, 86]].map(([x, y]) => circ(x, y, 9, '#F7F7F7')),
    ...[[98, 56], [100, 72], [94, 86]].map(([x, y]) => circ(x, y, 9, '#F7F7F7')),
    eyes(58), nose(64), smile(71, 7),
  ] },
  curie: { bg: '#3A8F9E', svg: (s = SKIN[0]) => [
    body('#FFFFFF'), path('M50 94 L64 128 L78 94 L64 100Z', '#D8E6EA', 'stroke-width="3"'), path('M58 92 L64 100 L70 92Z', '#3A3A3A'),
    neck(s),
    path('M34 56 Q30 24 64 22 Q98 24 94 56 Q90 36 64 36 Q38 36 34 56Z', '#5A3E2B'),
    head(s), ears(s),
    path('M40 52 Q42 34 64 34 Q86 34 88 52 Q76 40 64 42 Q52 40 40 52Z', '#5A3E2B'),
    circ(64, 18, 12, '#5A3E2B'), // nuttura
    eyes(58), nose(64), smile(71, 6),
    // koeputki
    path('M94 96 h13 v18 q0 8 -6.5 8 q-6.5 0 -6.5 -8Z', '#B6F5C8'),
    rect(92, 92, 17, 6, '#E8E8E8', 2),
    line('M100 86 l0 -10 M92 90 l-6 -6 M108 90 l6 -6', `stroke="#7DFF9E" stroke-width="3"`),
  ] },
  canth: { bg: '#6B4E9C', svg: (s = SKIN[0]) => [
    body('#2B2438'),
    path('M42 80 L42 100 L64 108 L86 100 L86 80 L76 86 L52 86Z', '#2B2438'), path('M50 88 L64 104 L78 88', 'none'),
    circ(64, 102, 4, '#E8E8E8', 'stroke-width="2"'),
    neck(s),
    path('M32 60 Q28 18 64 16 Q100 18 96 60 L96 66 Q94 40 64 38 Q34 40 32 66Z', '#6B4A33'),
    head(s), ears(s),
    path('M38 56 Q40 32 64 32 Q88 32 90 56 Q80 42 64 44 Q48 42 38 56Z', '#6B4A33'),
    circ(64, 18, 10, '#6B4A33'),
    // silmälasit
    circ(52, 58, 8.5, '#DDEEFF', 'stroke-width="3"'), circ(76, 58, 8.5, '#DDEEFF', 'stroke-width="3"'), line('M60.5 58 h7', 'stroke-width="3"'),
    circ(52, 58, 2.6, K, 'stroke-width="0"'), circ(76, 58, 2.6, K, 'stroke-width="0"'), nose(66), line('M57 73 Q64 76 71 73', 'stroke-width="3"'),
    // kynä
    line('M100 126 L108 96', 'stroke-width="5"'), line('M100 126 L108 96', 'stroke="#E0B23A" stroke-width="2"'), path('M108 96 l2 -8 l3 9Z', K, 'stroke-width="2"'),
  ] },
  kivi: { bg: '#5C6B2E', svg: (s = SKIN[0]) => [
    body('#6E7377'), path('M52 92 L64 108 L76 92', 'none'), path('M50 92 L64 100 L78 92 L64 116Z', '#F3EFE3', 'stroke-width="3"'),
    neck(s), head(s), ears(s),
    path('M38 54 Q34 20 64 20 Q94 20 90 54 Q84 36 70 36 Q56 30 44 40 Q40 44 38 54Z', '#6B4A33'),
    path('M46 48 q6 -3 12 0 M70 48 q6 -3 12 0', 'none', 'stroke-width="3.5"'),
    eyes(56, 10, 3), nose(63),
    path('M46 68 Q55 62 64 67 Q73 62 82 68 Q78 78 64 73 Q50 78 46 68Z', '#6B4A33'),
    // kirja
    '<g transform="translate(-16 -12)">',
    path('M84 104 L118 100 L120 124 L86 128Z', '#9C2B2B'), path('M88 108 L114 105', 'none', 'stroke="#E0B23A" stroke-width="2.5"'), path('M88 114 L110 112', 'none', 'stroke="#E0B23A" stroke-width="2"'),
    '</g>',
  ] },
  shakespeare: { bg: '#8C2F39', svg: (s = SKIN[0]) => [
    body('#2B2B2B'), neck(s),
    path('M32 66 Q28 40 40 34 L40 74Z M96 66 Q100 40 88 34 L88 74Z', '#4A3426'), // sivuhiukset
    head(s), ears(s),
    path('M36 56 Q34 40 42 34 Q46 46 44 62Z M92 56 Q94 40 86 34 Q82 46 84 62Z', '#4A3426', 'stroke-width="2.5"'),
    path('M42 40 Q64 22 86 40 Q76 30 64 30 Q52 30 42 40Z', s, 'stroke-width="2"'),
    path('M46 50 q6 -4 12 -1 M70 49 q6 -3 12 1', 'none', 'stroke-width="3.5"'),
    eyes(57, 10, 3), nose(63),
    path('M48 70 Q56 66 64 69 Q72 66 80 70', 'none', 'stroke-width="3"'), path('M58 76 Q64 90 70 76 Q64 80 58 76Z', '#4A3426', 'stroke-width="2.5"'),
    circ(40, 66, 2.4, GOLD, 'stroke-width="1.5"'),
    ruff(94, '#FFFFFF', 9, 32),
    // sulkakynä
    line('M104 126 L112 80', 'stroke-width="3"'), path('M112 80 Q124 66 118 54 Q108 62 112 80Z', '#F4F4F4', 'stroke-width="2.5"'),
  ] },
  tesla: { bg: '#2F5D8C', svg: (s = SKIN[0]) => [
    body('#222831'), path('M50 92 L64 112 L78 92Z', '#FFFFFF'), path('M64 100 l-4 6 l4 20 l4 -20Z', '#2F5D8C', 'stroke-width="2.5"'),
    neck(s), head(s, 23, 27), ears(s),
    path('M41 54 Q38 22 64 22 Q90 22 87 54 Q84 38 64 36 Q44 38 41 54Z', K),
    line('M64 22 Q60 30 56 38', `stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="2"`),
    path('M46 50 l10 -2 M82 50 l-10 -2', 'none', 'stroke-width="3.5"'),
    eyes(57, 10, 3), nose(63),
    path('M48 70 Q56 66 64 70 Q72 66 80 70 Q72 72 64 71 Q56 72 48 70Z', K, 'stroke-width="2"'),
    line('M57 77 Q64 79 71 77', 'stroke-width="3"'),
    // kipinät
    path('M96 84 L104 96 L98 98 L108 114', 'none', 'stroke="#FFE24A" stroke-width="5"'),
    path('M96 84 L104 96 L98 98 L108 114', 'none', 'stroke="#FFFFFF" stroke-width="1.8"'),
    path('M22 34 l8 8 l-6 2 l8 8', 'none', 'stroke="#FFE24A" stroke-width="3.5"'),
  ] },
  elisabet: { bg: '#A3342B', svg: (s = SKIN[0]) => [
    body('#1E1B18'), path('M30 112 Q64 96 98 112', 'none', `stroke="${GOLD}" stroke-width="3"`),
    circ(64, 118, 3.5, '#FFFFFF', 'stroke-width="2"'), circ(50, 112, 2.8, '#FFFFFF', 'stroke-width="2"'), circ(78, 112, 2.8, '#FFFFFF', 'stroke-width="2"'),
    ...[[28, 40], [24, 56], [26, 72], [34, 86], [100, 40], [104, 56], [102, 72], [94, 86]].map(([x, y]) => circ(x, y, 11, '#D9541E')),
    ...[[40, 26], [54, 20], [68, 20], [82, 24], [92, 30]].map(([x, y]) => circ(x, y, 12, '#D9541E')),
    head('#F7E3D0'), 
    path('M40 46 Q50 30 64 34 Q78 30 88 46 Q78 38 64 42 Q50 38 40 46Z', '#D9541E', 'stroke-width="2.5"'),
    path('M48 52 q6 -3 12 0 M68 52 q6 -3 12 0', 'none', 'stroke-width="2.5"'),
    eyes(58, 10, 2.8), nose(64), path('M56 72 Q64 78 72 72 Q64 70 56 72Z', '#C62828', 'stroke-width="2.5"'),
    circ(46, 66, 4, '#F2A59A', 'stroke-width="0"'), circ(82, 66, 4, '#F2A59A', 'stroke-width="0"'),
    ruff(92, '#FFFFFF', 9, 34),
    // kruunu
    path('M42 30 L46 12 L55 22 L64 8 L73 22 L82 12 L86 30Z', GOLD),
    circ(64, 10, 2.6, '#C62828', 'stroke-width="1.5"'), circ(46, 14, 2.2, '#2E9E5B', 'stroke-width="1.5"'), circ(82, 14, 2.2, '#2E9E5B', 'stroke-width="1.5"'),
  ] },
};

for (const [id, c] of Object.entries(chars)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
<title>${id}</title>
<defs><clipPath id="c"><circle cx="64" cy="64" r="62"/></clipPath></defs>
<circle cx="64" cy="64" r="62" fill="${c.bg}"/>
<g clip-path="url(#c)">
${c.svg().join('\n')}
</g>
<circle cx="64" cy="64" r="62" fill="none" stroke="${K}" stroke-width="4"/>
</svg>
`;
  writeFileSync(join(OUT, `${id}.svg`), svg);
}
console.log(`Kirjoitettu ${Object.keys(chars).length} avataria`);
