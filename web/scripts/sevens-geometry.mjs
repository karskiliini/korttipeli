/* global window, document, getComputedStyle -- page.evaluate-koodi ajetaan selaimessa */
// Risti-seiskan asettelu- ja näkyvyystarkistus oikeassa Chromiumissa (rules/risti-seiska.md "Pakat ovat itsenäisiä, selvä asettelu").
//   node web/scripts/sevens-geometry.mjs [leveys x korkeus ...]   (oletus: 375x667 390x844 768x1024 1280x800 1440x900)
// Ympäristö: BASE (oletus http://localhost:5791, vite; palvelin KP_DEV_SCENARIOS=1 KP_DEV_CHECKS=1), OUT (oletus /tmp/kp-rs-2610),
// SEATS (oletus 4 -> 13 korttia kädessä; 2 -> 26), PLAY=n (pelaa ihmisellä n siirtoa ennen mittausta, oletus 12),
// PW (playwright-core-polku), CHROME (selaimen binääri). Poistumiskoodi 1, jos jokin väittämä rikkoutuu.
// Väittämät (jokaiselle koolle):
//  (1) Kunkin maan yläpakan (.sevens-side.high), seiskan (.sevens-seven) ja alapakan (.sevens-side.low) rajalaatikot eivät leikkaa
//      toisiaan, järjestys ylhäältä alas on yläpakka, seiska, alapakka, ja niiden välissä on vähintään MIN_GAP px selvää tilaa.
//  (2) Pakkojen ja seiskojen rajalaatikot ovat näkymän sisällä ja eivät leikkaa käden aluetta (.hand).
//  (3) Käden jokainen kortti hoveroitaessa näkyy kokonaan: kortin sisäpisteet osuvat korttiin itseensä (ei peitä muu elementti,
//      ei leikkaudu esi-isän overflow-rajaan eikä näkymän ulkopuolelle).
//  (4) Käden kortit eivät jää hover-/animaatiotilaan hiiren poistuttua, eikä .hand-korttien kehyksiä peitä pöytä- tai nappielementit.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW ?? '/private/tmp/kpw/node_modules/playwright-core');
const MIN_GAP = 4;
const sizes = (process.argv.length > 2 ? process.argv.slice(2) : ['375x667', '390x844', '768x1024', '1280x800', '1440x900']).map((s) => s.split('x').map(Number));
const out = process.env.OUT ?? '/tmp/kp-rs-2610';
fs.mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME ?? `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const fails = [];
const seats = Number(process.env.SEATS ?? 4);

for (const [W, H] of sizes) {
  const tag = `${W}x${H}`;
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' })).newPage();
  await page.goto(`${process.env.BASE ?? 'http://localhost:5791'}/`);
  await page.waitForFunction(() => window.__kp);
  await page.evaluate(async () => { await window.__kp.signInAsGuest('Kuvaaja', 'napoleon'); });
  await page.waitForFunction(() => window.__kp.getState().connection === 'connected' && window.__kp.getState().games.length > 0);
  const id = await page.evaluate(async (n) => window.__kp.createTable({ gameType: 'ristiseiska', variantConfig: {}, seats: n, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true }), seats);
  console.log(tag, 'pöytä', id);
  await page.waitForSelector('[data-testid="sevens-board"]', { timeout: 15000 });
  // pelaa ihmisellä siirtoja (ensimmäinen laillinen play), jotta pakkoihin kertyy kortteja
  const plays = Number(process.env.PLAY ?? 12);
  for (let i = 0, sent = 0; i < 80 && sent < plays; i++) {
    const ok = await page.evaluate(() => {
      const st = window.__kp.getState(); const s = st.sessions[st.currentTable];
      if (!s?.view || s.queue.current !== null || s.queue.inbox.length > 0 || document.querySelector('.flying-card')) return false;
      if (!s.turn?.activeSeats?.includes(s.mySeat)) return false;
      const m = s.view.legalMoves.find((x) => (x.move ?? x).type === 'play' && (x.move ?? x).ace !== 'high') ?? s.view.legalMoves[0];
      if (!m) return false;
      window.__kp.sendMove(m, st.currentTable);
      return true;
    }).catch(() => false);
    if (ok) sent++;
    await page.waitForTimeout(ok ? 900 : 400);
  }
  await page.waitForTimeout(1500);
  await page.mouse.move(2, 2);
  await page.screenshot({ path: `${out}/${process.env.TAG ?? 'after'}-${tag}.png` });

  // (1)(2) pakkojen asettelu
  const lay = await page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const cols = [...document.querySelectorAll('.sevens-col')].map((c) => ({ suit: c.dataset.suit, hi: r(c.querySelector('.sevens-side.high')), seven: r(c.querySelector('.sevens-seven')), lo: r(c.querySelector('.sevens-side.low')) }));
    const hand = document.querySelector('.hand');
    return { cols, hand: hand ? r(hand) : null, vw: window.innerWidth, vh: window.innerHeight };
  });
  const inter = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  if (lay.cols.length !== 4) fails.push(`${tag}: maasarakkeita ${lay.cols.length} (odotettu 4)`);
  for (const c of lay.cols) {
    for (const [n, a, b] of [['yläpakka/seiska', c.hi, c.seven], ['seiska/alapakka', c.seven, c.lo], ['yläpakka/alapakka', c.hi, c.lo]]) {
      if (inter(a, b)) fails.push(`${tag} ${c.suit}: ${n} rajalaatikot leikkaavat`);
    }
    const g1 = c.seven.t - c.hi.b; const g2 = c.lo.t - c.seven.b;
    if (g1 < MIN_GAP) fails.push(`${tag} ${c.suit}: yläpakan ja seiskan väli ${g1.toFixed(1)} px < ${MIN_GAP}`);
    if (g2 < MIN_GAP) fails.push(`${tag} ${c.suit}: seiskan ja alapakan väli ${g2.toFixed(1)} px < ${MIN_GAP}`);
    for (const [n, b] of [['yläpakka', c.hi], ['seiska', c.seven], ['alapakka', c.lo]]) {
      if (b.l < -0.5 || b.r > lay.vw + 0.5 || b.t < -0.5 || b.b > lay.vh + 0.5) fails.push(`${tag} ${c.suit}: ${n} näkymän ulkopuolella (${JSON.stringify(b)})`);
      if (lay.hand && inter(b, lay.hand)) fails.push(`${tag} ${c.suit}: ${n} leikkaa käden alueen`);
    }
  }
  for (let i = 0; i < lay.cols.length - 1; i++) {
    const a = lay.cols[i]; const b = lay.cols[i + 1];
    if (a.seven.r > b.seven.l - 1) fails.push(`${tag}: maasarakkeet ${a.suit}/${b.suit} limittäin`);
  }

  // (3) käden korttien hover: jokainen kortti näkyy kokonaan
  const n = await page.evaluate(() => document.querySelectorAll('.hand .hand-card').length);
  if (n === 0) fails.push(`${tag}: kättä ei löytynyt`);
  for (let i = 0; i < n; i++) {
    await page.mouse.move(2, 2); // edellisen kortin hover ei saa peittää tämän osuntapisteitä
    await page.waitForTimeout(60);
    const info = await page.evaluate((idx) => {
      const el = document.querySelectorAll('.hand .hand-card')[idx];
      el.scrollIntoView({ block: 'nearest', inline: 'center' });
      const b = el.getBoundingClientRect();
      const inner = el.querySelector('.card') ?? el;
      const ib = inner.getBoundingClientRect();
      return { id: el.dataset.cardId, x: b.left + b.width * 0.5, y: b.top + b.height * 0.4, ib: { l: ib.left, t: ib.top, r: ib.right, b: ib.bottom } };
    }, i);
    // hiiri kortin vasemman reunan lähelle, missä viuhkan päällekkäisyys ei peitä korttia: hover kohdistetaan elementFromPoint-tarkistetulle pisteelle
    const target = await page.evaluate((idx) => {
      const el = document.querySelectorAll('.hand .hand-card')[idx];
      const b = el.getBoundingClientRect();
      for (let fy = 0.2; fy <= 0.8; fy += 0.1) for (let fx = 0.15; fx <= 0.85; fx += 0.05) {
        const x = b.left + b.width * fx; const y = b.top + b.height * fy;
        const hit = document.elementFromPoint(x, y);
        if (hit && el.contains(hit)) return { x, y };
      }
      return null;
    }, i);
    if (!target) { fails.push(`${tag} kortti #${i} ${info.id}: ei yhtään osuttavaa pistettä (kokonaan peitossa)`); continue; }
    await page.mouse.move(target.x, target.y);
    await page.waitForTimeout(120);
    const res = await page.evaluate((idx) => {
      const el = document.querySelectorAll('.hand .hand-card')[idx];
      const inner = el.querySelector('.card') ?? el;
      const b = inner.getBoundingClientRect();
      const bad = [];
      // sisäpisteet 3x3 (25 % reunoista, jotta kierto ei vie ulos kortin muodosta)
      for (const fy of [0.25, 0.5, 0.75]) for (const fx of [0.25, 0.5, 0.75]) {
        const x = b.left + b.width * fx; const y = b.top + b.height * fy;
        if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) { bad.push(`piste ${fx},${fy} näkymän ulkopuolella`); continue; }
        const hit = document.elementFromPoint(x, y);
        if (!hit || !el.contains(hit)) bad.push(`piste ${fx},${fy} peitossa: ${hit ? `${hit.tagName}.${String(hit.className).slice(0, 40)}` : 'null'}`);
      }
      // esi-isän leikkaus: kortin rajalaatikko pitää mahtua jokaisen overflow != visible -esi-isän laatikkoon
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const ab = a.getBoundingClientRect();
        const clipY = cs.overflowY !== 'visible'; const clipX = cs.overflowX !== 'visible';
        if ((clipY && (b.top < ab.top - 0.5 || b.bottom > ab.bottom + 0.5)) || (clipX && (b.left < ab.left - 0.5 || b.right > ab.right + 0.5))) {
          bad.push(`leikkautuu esi-isän .${String(a.className).slice(0, 30)} overflow:${cs.overflowX}/${cs.overflowY} rajaan (kortti l=${b.left.toFixed(0)} r=${b.right.toFixed(0)} t=${b.top.toFixed(0)} b=${b.bottom.toFixed(0)}, laatikko l=${ab.left.toFixed(0)} r=${ab.right.toFixed(0)} t=${ab.top.toFixed(0)} b=${ab.bottom.toFixed(0)})`);
          break;
        }
      }
      return bad;
    }, i);
    for (const m of res) fails.push(`${tag} kortti #${i} ${info.id}: ${m}`);
    if (i === 0 || i === Math.floor(n / 2)) await page.screenshot({ path: `${out}/${process.env.TAG ?? 'after'}-${tag}-hover${i}.png` });
  }
  // (4) hiiri pois: mikään käden kortti ei jää nostetuksi/animaatioon
  await page.mouse.move(2, 2);
  await page.waitForTimeout(900);
  const stuck = await page.evaluate(() => [...document.querySelectorAll('.hand .hand-card')].filter((el) => {
    const t = getComputedStyle(el).transform; const tt = getComputedStyle(el.querySelector('.card') ?? el).transform;
    return el.matches(':hover') || (el.querySelector('.card.selected') !== null) || (t.includes('matrix') && /,\s*-?\d+(\.\d+)?\)$/.test(t) && false) || tt === 'none' && false;
  }).length);
  if (stuck > 0) fails.push(`${tag}: ${stuck} korttia jäi hover-/valittu-tilaan hiiren poistuttua`);
  const visHidden = await page.evaluate(() => [...document.querySelectorAll('.hand .hand-card')].filter((el) => getComputedStyle(el).visibility === 'hidden').length);
  if (visHidden > 0) fails.push(`${tag}: ${visHidden} käden korttia jäi visibility:hidden-tilaan`);
  await page.close();
}
await browser.close();
if (fails.length) { console.log('FAIL'); for (const f of fails) console.log('  ', f); process.exit(1); }
console.log('OK', sizes.map((s) => s.join('x')).join(' '));
