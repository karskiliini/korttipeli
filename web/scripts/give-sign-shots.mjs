/* global window, document -- page.evaluate-koodi ajetaan selaimessa */
// Risti-seiskan antamisen merkin kuvakaappaukset (antaja / vastaanottaja / sivullinen) oikeassa Chromiumissa.
//   node web/scripts/give-sign-shots.mjs [leveys x korkeus ...]   (oletus: 1280x800 375x667)
// Ympäristö: BASE (oletus http://localhost:5791, vite; palvelin KP_DEV_SCENARIOS=1 antajalle/vastaanottajalle), OUT (oletus /tmp/kpgive/shots),
// REDUCE=1 (prefers-reduced-motion: reduce), PW (playwright-core-polku), CHROME (selaimen binääri).
// Ihminen pelaa ensimmäisen laillisen kortin ja pyytää (ask), kun ei voi pelata; kuva otetaan, kun kyseisen roolin merkki ilmestyy.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW ?? '/private/tmp/kpw/node_modules/playwright-core');
const sizes = (process.argv.length > 2 ? process.argv.slice(2) : ['1280x800', '375x667']).map((s) => s.split('x').map(Number));
const out = process.env.OUT ?? '/tmp/kpgive/shots';
fs.mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME ?? `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const fails = [];
// [rooli, paikkoja]
const CASES = [['giver', 3], ['receiver', 3], ['other', 3]];

for (const [W, H] of sizes) {
  for (const [role, seats] of CASES) {
    const tag = `${role}-${W}x${H}${process.env.REDUCE ? '-reduce' : ''}`;
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, ...(process.env.REDUCE ? { reducedMotion: 'reduce' } : {}) });
    const page = await ctx.newPage();
    await page.goto(`${process.env.BASE ?? 'http://localhost:5791'}/`);
    await page.waitForFunction(() => window.__kp);
    await page.evaluate(async () => { await window.__kp.signInAsGuest('Kuvaaja', 'napoleon'); });
    await page.waitForFunction(() => window.__kp.getState().connection === 'connected' && window.__kp.getState().games.length > 0);
    // Antaja ja vastaanottaja: DEV-skenaario (palvelin KP_DEV_SCENARIOS=1, vite dev) vie suoraan antovaiheeseen; sivullinen samoin.
    const devScenario = role === 'giver' ? 'ristiseiska-give-giver' : role === 'receiver' ? 'ristiseiska-give-receiver' : 'ristiseiska-give-other';
    await page.evaluate(async ([n, sc]) => window.__kp.createTable({ gameType: 'ristiseiska', variantConfig: { cannotPlay: 'prevGives' }, seats: n, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true, ...(sc ? { devScenario: sc } : {}) }), [seats, devScenario]);
    await page.waitForSelector('[data-testid="sevens-board"]', { timeout: 15000 });
    let shot = false;
    for (let i = 0; i < 1500 && !shot; i++) {
      const r = await page.evaluate((want) => {
        const el = document.querySelector('[data-testid="give-sign"]');
        if (el && el.getAttribute('data-role') === want) return 'shot';
        const st = window.__kp.getState(); const s = st.sessions[st.currentTable];
        if (s?.view?.phase === 'finished') return 'finished';
        if (!s?.view || s.queue.current !== null || s.queue.inbox.length > 0 || document.querySelector('.flying-card')) return 'wait';
        if (!s.turn?.activeSeats?.includes(s.mySeat)) return 'wait';
        if (want === 'giver' && el) return 'wait';
        const m = s.view.legalMoves.find((x) => (x.move ?? x).type === 'play') ?? s.view.legalMoves.find((x) => (x.move ?? x).type === 'ask') ?? s.view.legalMoves[0];
        if (!m) return 'wait';
        // antajana: ei anneta (merkki odottaa), mutta give-siirtoja ei lähetetä
        if ((m.move ?? m).type === 'give') return 'wait';
        window.__kp.sendMove(m, st.currentTable);
        return 'sent';
      }, role).catch(() => 'wait');
      if (r === 'finished') {
        await page.evaluate(async (n) => window.__kp.createTable({ gameType: 'ristiseiska', variantConfig: { cannotPlay: 'prevGives' }, seats: n, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true }), seats);
        await page.waitForTimeout(800);
      } else if (r === 'shot') {
        // Kuva otetaan mahdollisimman myöhään (nuoli ehtii piirtyä), mutta ennen kuin botti ehtii antaa: viimeinen kehys, jossa merkki vielä näkyy.
        const info = await page.evaluate(() => ({
          hand: !!document.querySelector('[data-testid="give-hand"]'),
          arrow: !!document.querySelector('[data-testid="give-arrow"]'),
          glow: !!document.querySelector('.hand[data-give]'),
          hint: document.querySelector('[data-testid="give-hint"]')?.textContent ?? null,
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          ...(() => {
            const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
            const ctl = r('.controls');
            const mine = r('.seat[data-slot="0"]');
            const board = r('.sevens-board');
            const hand = r('.hand');
            const bottomLimit = hand ? hand.top : window.innerHeight;
            return { geo: { vh: window.innerHeight, docH: document.documentElement.scrollHeight, controls: ctl, mine, board, hand }, mineVisible: !!mine && mine.bottom <= bottomLimit + 2, boardVisible: !!board && board.bottom <= bottomLimit + 2 };
          })(),
        }));
        const settle = Number(process.env.SETTLE ?? 1300);
        let last = await page.screenshot();
        let still = true;
        for (let t = 0; t < settle && still; t += 250) {
          await page.waitForTimeout(250);
          still = await page.evaluate((want) => document.querySelector('[data-testid="give-sign"]')?.getAttribute('data-role') === want, role);
          if (still) last = await page.screenshot();
        }
        fs.writeFileSync(`${out}/${tag}.png`, last);
        console.log(tag, 'kuva', '', JSON.stringify(info));
        if (!info.mineVisible) fails.push(`${tag}: oma paikka ei näy kokonaan (huopa leikkautuu)`);
        if (!info.boardVisible) fails.push(`${tag}: pöydän pakat eivät näy kokonaan`);
        if (info.overflowX) fails.push(`${tag}: vaakaylivuoto`);
        if (!info.arrow) fails.push(`${tag}: nuoli puuttuu`);
        if (role === 'giver' && !info.glow) fails.push(`${tag}: korostus puuttuu`);
        if (role !== 'giver' && W > 400 && !info.hand) fails.push(`${tag}: käsi puuttuu`);
        if (W <= 400 && info.hand) fails.push(`${tag}: käsi näkyy kapealla`);
        shot = true;
      } else await page.waitForTimeout(r === 'sent' ? 150 : 100);
    }
    if (!shot) fails.push(`${tag}: merkkiä ei ilmestynyt`);
    await ctx.close();
  }
}
await browser.close();
if (fails.length > 0) {
  console.error('EPÄONNISTUI:\n' + fails.join('\n'));
  process.exit(1);
}
console.log('kaikki väittämät ok, kuvat', out);
