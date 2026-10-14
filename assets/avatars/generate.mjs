// Generoi assets/avatars/<id>.svg (13 hahmoa, docs/characters.md). Aja: node assets/avatars/generate.mjs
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
    // villapaita: neulepinta + resorikaulus
    body('#8A6A4A'),
    line('M20 120 L24 108 M34 124 L38 106 M92 124 L88 106 M106 120 L102 108 M50 128 L52 112 M78 128 L76 112', 'stroke-width="2" stroke-opacity="0.45"'),
    path('M44 92 Q64 112 84 92 L86 102 Q64 124 42 102Z', '#6B4E34', 'stroke-width="3"'),
    line('M50 98 L48 106 M58 102 L57 111 M66 103 L66 112 M74 102 L75 111 M80 98 L82 106', 'stroke-width="1.8" stroke-opacity="0.6"'),
    neck(s),
    // villi epäsymmetrinen sojottava tukka (taustalla): piikit eri suuntiin
    path('M34 66 L12 62 L28 52 L6 40 L30 38 L18 18 L40 28 L38 4 L54 22 L68 0 L74 22 L92 6 L90 28 L114 18 L100 38 L122 42 L102 54 L118 70 L96 66 L92 78 L36 78Z', '#BFC1C4', 'stroke-width="3"'),
    head(s), ears(s),
    // otsalla sojottavat tupsut
    path('M42 44 L28 32 L48 36 L44 16 L58 32 L68 12 L74 32 L96 22 L86 42 L98 48 Q76 36 64 40 Q50 36 42 44Z', '#CDCFD2', 'stroke-width="2.5"'),
    line('M52 30 L56 20 M80 28 L90 24', 'stroke="#8E9094" stroke-width="2"'),
    path('M44 50 q6 -6 13 -2 M71 47 q7 -4 13 3', 'none', 'stroke-width="3.5"'),
    eyes(57, 10, 3), nose(62),
    // tuuheat tummemmat harmaat viikset
    path('M36 71 Q48 60 64 67 Q80 60 92 71 Q96 80 84 80 Q74 76 64 74 Q54 76 44 80 Q32 80 36 71Z', '#6E7075', 'stroke-width="3"'),
    line('M42 72 Q50 68 58 71 M70 71 Q78 68 86 72', 'stroke="#4A4C50" stroke-width="1.8"'),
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
    // takana: palmikoitu letti + musta rusetti
    path('M80 70 Q108 82 100 112 Q92 104 84 92Z', '#F7F7F7'),
    line('M88 82 q8 4 6 12 M92 94 q-6 -2 -6 6', 'stroke-width="2" stroke-opacity="0.6"'),
    path('M92 102 l-12 -9 l1 17Z M92 102 l12 -9 l-1 17Z', K, 'stroke-width="2.5"'), circ(92, 102, 3.4, K, 'stroke-width="1.5"'),
    body('#B71C2C'),
    path('M46 94 L64 126 L82 94 L64 100Z', '#FFFFFF'), // kravatti
    circ(50, 114, 2.8, GOLD, 'stroke-width="1.5"'), circ(78, 114, 2.8, GOLD, 'stroke-width="1.5"'),
    line('M20 116 q8 -10 24 -12 M108 116 q-8 -10 -24 -12', `stroke="${GOLD}" stroke-width="3"`),
    neck(s), head(s), ears(s),
    // siisti peruukki: sileä päälaki + rullakiharat (kaksi riviä) molemmilla puolilla
    path('M36 56 Q28 14 64 12 Q100 14 92 56 Q92 40 82 34 Q64 24 46 34 Q36 40 36 56Z', '#F7F7F7'),
    line('M46 30 Q64 20 82 30', 'stroke-width="2" stroke-opacity="0.35"'),
    ...[[30, 50], [30, 68], [32, 86]].map(([x, y]) => ell(x, y, 10, 7, '#F7F7F7', 'stroke-width="3"')),
    ...[[98, 50], [98, 68], [96, 86]].map(([x, y]) => ell(x, y, 10, 7, '#F7F7F7', 'stroke-width="3"')),
    line('M24 50 H36 M24 68 H36 M26 86 H38 M92 50 H104 M92 68 H104 M90 86 H102', 'stroke-width="1.8" stroke-opacity="0.45"'),
    // rusetti otsatukan takana
    path('M64 20 l-9 -7 l1 13Z M64 20 l9 -7 l-1 13Z', K, 'stroke-width="2.5"'), circ(64, 20, 2.6, K, 'stroke-width="1.5"'),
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
  mannerheim: { bg: '#4A5D6B', svg: (s = SKIN[0]) => [
    // valkoinen asetakki, korkea kaulus, kultaiset olkalaatat ja rintanauha
    body('#F2F0EA'),
    path('M42 80 L42 98 L64 106 L86 98 L86 80 L76 86 L52 86Z', '#F2F0EA'),
    rect(14, 104, 22, 7, GOLD, 2, 'transform="rotate(-18 25 107)"'), rect(92, 104, 22, 7, GOLD, 2, 'transform="rotate(18 103 107)"'),
    circ(64, 108, 2.6, GOLD, 'stroke-width="1.5"'), circ(64, 119, 2.6, GOLD, 'stroke-width="1.5"'),
    path('M84 106 l8 0 l-2 8 l-4 -3 l-4 3Z', '#C62828', 'stroke-width="2"'), circ(88, 117, 3.5, GOLD, 'stroke-width="2"'),
    neck(s), head(s), ears(s),
    // harmaat sivuhiukset ja kulmat
    path('M40 54 q-3 -8 1 -14 q4 8 3 14Z M88 54 q3 -8 -1 -14 q-4 8 -3 14Z', '#CFCFCF', 'stroke-width="2.5"'),
    path('M46 50 l10 -3 M82 50 l-10 -3', 'none', 'stroke-width="4"'),
    eyes(57, 10, 3), nose(63),
    // upea valkoinen viikset
    path('M44 70 Q54 62 64 68 Q74 62 84 70 Q80 78 64 73 Q48 78 44 70Z', '#EDEDED', 'stroke-width="3"'),
    line('M57 80 Q64 82 71 80', 'stroke-width="3"'),
    // valkoinen virkalakki (kepi), kultainen nauha ja lippa
    path('M32 42 Q32 16 64 14 Q96 16 96 42 Q64 32 32 42Z', '#FFFFFF'),
    path('M30 42 Q64 30 98 42 L98 50 Q64 38 30 50Z', '#2B3A4A'),
    path('M30 46 Q64 34 98 46', 'none', `stroke="${GOLD}" stroke-width="2.5"`),
    path('M34 50 Q64 40 94 50 Q94 58 80 56 Q64 52 48 56 Q34 58 34 50Z', '#23201D'),
    circ(64, 38, 4, GOLD, 'stroke-width="2"'),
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
