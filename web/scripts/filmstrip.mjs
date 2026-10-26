/* global window, document, getComputedStyle, requestAnimationFrame -- page.evaluate/addInitScript-koodi ajetaan selaimessa */
// Kuvasarja + automaattiset väittämät (animaatiojono.md 6): ajaa kaatoskenaarion tai 2 bottia vastaan -pelin Chromiumissa,
// ottaa kuvan ~100 ms välein ja mittaa DOMin joka animaatiokehyksellä.
//   node web/scripts/filmstrip.mjs <sc:skenaario|bots> <leveys> [kesto_s]
// Ympäristö: BASE (oletus http://localhost:5791, vite; palvelin KP_DEV_SCENARIOS=1 KP_DEV_CHECKS=1), OUT (oletus /tmp/kpweb-1730),
// CHOOSE (esim. keepFour: valitsee neljän valinnassa tämän siirron, oletus ensimmäinen laillinen = burnFour),
// LANG_UI (fi|en, oletus selaimen kieli; tallentuu localStorageen), REDUCE=1 (prefers-reduced-motion: reduce), H (korkeus), OUT-alihakemisto saa kielen perään,
// PW (playwright-core-polku), CHROME (selaimen binääri). Poistumiskoodi 1, jos jokin väittämä rikkoutuu.
// Väittämät: (1) ei kahta samaan aikaan lentävää (ei-laskeutunutta) kopiota eri siirroista (data-step),
// (2) näkyvä kortti ei katoa kehyksistä ja palaa pian takaisin (välähdys), (3) ei [KP-DEV]-varoituksia.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW ?? '/private/tmp/kpw/node_modules/playwright-core');
const [, , mode = 'bots', width = '1280', durArg = '25'] = process.argv;
const W = Number(width);
const H = Number(process.env.H ?? (W < 600 ? 780 : 800));
const out = `${process.env.OUT ?? '/tmp/kpweb-1730'}/${mode.replace(':', '_')}-${W}${process.env.LANG_UI ? `-${process.env.LANG_UI}` : ''}${process.env.REDUCE ? '-reduce' : ''}`;
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME ?? `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, ...(process.env.REDUCE ? { reducedMotion: 'reduce' } : {}) })).newPage();
const con = [];
page.on('console', async (m) => {
  if (!m.text().includes('KP-DEV') && m.type() !== 'error') return;
  const vals = await Promise.all(m.args().map((a) => a.jsonValue().catch(() => '?')));
  con.push({ type: m.type(), text: JSON.stringify(vals).slice(0, 400) });
});
page.on('pageerror', (e) => con.push({ type: 'pageerror', text: String(e).slice(0, 300) }));
if (process.env.LANG_UI) await page.addInitScript((l) => { window.localStorage.setItem('korttipeli.locale', l); }, process.env.LANG_UI);
await page.addInitScript(() => {
  const frames = [];
  window.__frames = frames;
  const t0 = performance.now();
  const tick = () => {
    const vis = (el) => getComputedStyle(el).visibility !== 'hidden';
    const fl = [...document.querySelectorAll('.flying-card')].map((el) => ({ c: el.dataset.card, s: el.dataset.step ?? null, l: !!el.dataset.landed }));
    const cards = [];
    document.querySelectorAll('[data-pcard]').forEach((el) => { if (vis(el)) cards.push(el.dataset.pcard); });
    document.querySelectorAll('.hand-card[data-card-id]').forEach((el) => { if (vis(el)) cards.push(el.dataset.cardId.replace(/#\d+$/, '')); });
    document.querySelectorAll('.burn-card[data-uid]').forEach((el) => cards.push(el.dataset.uid.replace(/#\d+$/, '')));
    frames.push({ t: Math.round(performance.now() - t0), fl, cards, burn: !!document.querySelector('.burn-stack') });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const scenario = mode.startsWith('sc:') ? mode.slice(3) : null;
// Skenaarion asetukset ja haluttu (kaatava) ensimmäinen siirto lasketaan palvelimen skenaariokoodilla samoin kuin palvelimen testeissä.
const NEL = { fourOfKindBurns: true, fourOfKindChoice: true };
const CONFIGS = {
  'paskahousu-four': NEL, 'paskahousu-four-multi': NEL, 'paskahousu-four-draw': { ...NEL, refillAfterFourChoice: true }, 'paskahousu-out-four': NEL, 'paskahousu-four-all': { ...NEL, multiCardMaxRank: 15 },
  'paskahousu-trydeck-burn': { tryDeckAlways: true }, 'paskahousu-hidden-burn': { faceDownTableCards: true }, 'paskahousu-valepaska-burn': { bluffMode: 'valepaska' },
};
let config = {};
const SEATS = scenario?.startsWith('ristikontra-') ? 4 : 2;
let wanted = null;
if (scenario) {
  const { GAMES } = await import('@korttipeli/engine');
  const ds = await import('../../server/src/devscenarios.ts');
  config = CONFIGS[scenario] ?? {};
  const module = GAMES.find((g) => g.id === ds.scenarioGameType(scenario));
  const plan = ds.buildScenario(scenario, module, config, SEATS);
  let st = module.init(module.init(config, SEATS, plan.seed).config, SEATS, plan.seed);
  for (const { seat, move } of plan.moves) st = module.apply(st, seat, move).state;
  wanted = JSON.stringify(ds.scenarioWantedMove(scenario, st, module) ?? null);
}
await page.goto(`${process.env.BASE ?? 'http://localhost:5791'}/${scenario ? `?devScenario=${scenario}` : ''}`);
await page.waitForFunction(() => window.__kp);
await page.evaluate(async () => { await window.__kp.signInAsGuest('Kuvaaja', 'napoleon'); });
await page.waitForFunction(() => window.__kp.getState().connection === 'connected' && window.__kp.getState().games.length > 0);
let stop = false;
const t0 = Date.now();
let shots = 0;
const shooter = (async () => {
  while (!stop) {
    const s = Date.now();
    await page.screenshot({ path: `${out}/f${String(shots++).padStart(4, '0')}_${s - t0}.jpg`, type: 'jpeg', quality: 55 }).catch(() => {});
    await new Promise((r) => setTimeout(r, Math.max(0, 100 - (Date.now() - s))));
  }
})();
const id = await page.evaluate(async ([sc, config, seatsN]) => {
  const app = window.__kp;
  const id = await app.createTable({ gameType: sc ? sc.split('-')[0] : 'paskahousu', variantConfig: config, seats: seatsN, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true, ...(sc ? { devScenario: sc } : {}) });
  return id ?? `ERR ${app.getState().errorMessage}`;
}, [scenario, config, SEATS]);
console.log(mode, W, 'pöytä', id);
const end = Date.now() + Number(durArg) * 1000;
while (Date.now() < end) {
  await page.evaluate(([want, choose]) => {
    const st = window.__kp.getState(); const id = st.currentTable; const s = st.sessions[id];
    if (!s?.view) return;
    const q = s.queue;
    if (q.current === null && q.inbox.length === 0 && s.view.legalMoves.length && s.turn?.activeSeats?.includes(s.mySeat) && !document.querySelector('.flying-card, .burn-stack')) {
      const m = (choose && s.view.legalMoves.find((x) => (x.move ?? x).type === choose)) || (!window.__sentWanted && want && s.view.legalMoves.find((x) => JSON.stringify(x.move ?? x) === want)) || s.view.legalMoves.find((x) => (x.move ?? x).type !== 'challenge');
      if (!m) return; // vain epäily mahdollinen (valepaska, ei vuorossa): ei epäillä, botti saa hyväksyä
      if (want && JSON.stringify(m.move ?? m) === want) { window.__sentWanted = true; window.__sentDate = Date.now(); }
      window.__kp.sendMove(m, id);
    }
  }, [wanted, process.env.CHOOSE ?? null]).catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
}
await new Promise((r) => setTimeout(r, 1500));
stop = true; await shooter;
const frames = await page.evaluate(() => window.__frames);
const sentAt = await page.evaluate(() => window.__sentDate ?? null);
if (sentAt) console.log(`haluttu siirto lähetetty kuva-ajassa ${sentAt - t0} ms`);
await browser.close();
fs.writeFileSync(`${out}/timeline.json`, JSON.stringify({ frames, con }));

// ---- väittämät ----
const fails = [];
// (1) eri siirtojen lennot samaan aikaan (laskeutunut kopio ei lasketa: saumaton luovutus saa viipyä)
let multi = 0;
for (const f of frames) {
  const steps = new Set(f.fl.filter((x) => !x.l && x.s !== null).map((x) => x.s));
  if (steps.size > 1) { if (multi++ < 3) fails.push(`t=${f.t}: lennot eri siirroista yhtä aikaa: ${[...steps].join(',')}`); }
}
if (multi > 3) fails.push(`... yhteensä ${multi} kehystä`);
// (2) näkyvän kortin (koodi) lukumäärä pinossa/kädessä/lennossa/kaatonipussa ei saa pudota ja palata <800 ms (välähdys)
const countOf = (f) => { const m = new Map(); for (const c of [...f.cards, ...f.fl.filter((x) => !x.l).map((x) => x.c)]) if (c && c !== 'back') m.set(c, (m.get(c) ?? 0) + 1); return m; };
const counts = frames.map(countOf);
let flashes = 0;
for (let i = 1; i < frames.length; i++) {
  for (const [c, n] of counts[i - 1]) {
    if ((counts[i].get(c) ?? 0) >= n) continue;
    for (let j = i + 1; j < frames.length && frames[j].t - frames[i].t < 800; j++) {
      if ((counts[j].get(c) ?? 0) >= n) { if (flashes++ < 5) fails.push(`t=${frames[i].t}-${frames[j].t}: kortti ${c} katosi ${frames[j].t - frames[i].t} ms ja palasi (välähdys)`); break; }
    }
  }
}
if (flashes > 5) fails.push(`... yhteensä ${flashes} välähdystä`);
// (3) DEV-varoitukset
for (const c of con) fails.push(`konsoli ${c.type}: ${c.text}`);
const moved = frames.filter((f) => f.fl.length > 0).length;
console.log(`kehyksiä ${frames.length}, kuvia ${shots}, lentokehyksiä ${moved}, kaatonippukehyksiä ${frames.filter((f) => f.burn).length}, haluttu siirto ${wanted ?? '-'}`);
if (scenario && scenario.includes('burn') && !frames.some((f) => f.burn)) fails.push('kaatosarjaa (burn-stack) ei havaittu');
// (4) Tikkiskenaariot: tikin viimeinen kortti lentää pöytään (lyönti) ja sen jälkeen vielä ottopakkaan (keruu) samassa siirrossa,
// eli saman kortin lentoja on samassa data-stepissä vähintään kaksi (yhtä aikaa tai peräkkäin). Ilman lyöntilentoa vain keruu näkyisi.
if (scenario?.startsWith('ristikontra-')) {
  const best = new Map(); // `${step}|${kortti}` -> { episodes, maxSimul, prev }
  for (const f of frames) {
    const now = new Map();
    for (const x of f.fl) if (x.s !== null && x.c !== 'back') now.set(`${x.s}|${x.c}`, (now.get(`${x.s}|${x.c}`) ?? 0) + 1);
    for (const [k, n] of now) { const b = best.get(k) ?? { ep: 0, simul: 0, prev: false }; if (!b.prev) b.ep++; b.simul = Math.max(b.simul, n); b.prev = true; best.set(k, b); }
    for (const [k, b] of best) if (!now.has(k)) b.prev = false;
  }
  if (![...best.values()].some((b) => b.ep >= 2 || b.simul >= 2)) fails.push('tikin viimeisen kortin lyöntilentoa ja keruulentoa ei havaittu samasta kortista (kortti ei lennä pöytään ennen keruuta?)');
}
if (moved === 0) fails.push('yhtään lentoa ei havaittu (skenaario ei edennyt?)');
if (fails.length) { console.log('FAIL', mode, W); for (const f of fails) console.log('  ', f); process.exit(1); }
console.log('OK', mode, W);
