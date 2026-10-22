import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en.ts';
import { fi } from '../src/i18n/fi.ts';
import { DICTIONARIES, detectLocale, getLocale, hasMessage, interpolate, pluralCategory, resetLocale, setLocale, subscribeLocale, t, translate } from '../src/i18n/index.ts';
import { eventLine, noticeText } from '../src/game/eventText.ts';
import { BUBBLE_TEXT_KEYS, CHARACTER_REACTIONS, bubbleContent } from '../src/game/reactions.ts';
import { turnStatusText } from '../src/game/layout.ts';

const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(() => resetLocale());

describe('sanakirjat fi <-> en', () => {
  it('avainjoukot ovat samat (ei puuttuvia, ei ylimääräisiä)', () => {
    const f = Object.keys(fi).sort();
    const e = Object.keys(en).sort();
    expect(e.filter((k) => !(k in fi))).toEqual([]);
    expect(f.filter((k) => !(k in en))).toEqual([]);
    expect(e).toEqual(f);
  });

  it('{param}-paikkamerkit ovat samat joka avaimella', () => {
    // {count} saa puuttua monikon .one-muodosta jommallakummalla kielellä ("nosti kortin" / "drew 1 card").
    const named = (s: string): string[] => placeholders(s).filter((p) => p !== 'count');
    for (const k of Object.keys(fi) as (keyof typeof fi)[]) {
      expect(named(en[k]), k).toEqual(named(fi[k]));
      if (!k.endsWith('.one')) expect(placeholders(en[k]), k).toEqual(placeholders(fi[k]));
    }
  });

  it('arvot eivät ole tyhjiä ja avaimet eivät ole kaksoiskappaleita saman tiedoston sisällä', () => {
    for (const [lang, dict] of [['fi', fi], ['en', en]] as const) {
      for (const [k, v] of Object.entries(dict)) expect(v.trim(), `${lang}:${k}`).not.toBe('');
    }
    for (const lang of ['fi', 'en']) {
      const src = readFileSync(new URL(`../src/i18n/${lang}.ts`, import.meta.url), 'utf8');
      const keys = [...src.matchAll(/^\s+'([\w.]+)':/gm)].map((m) => m[1]);
      expect(keys.length, lang).toBe(new Set(keys).size);
    }
  });

  it('monikkoavaimilla on aina sekä .one että .other (molemmilla kielillä) ja kantaosa ei ole itsekin avain', () => {
    for (const dict of [fi, en] as Record<string, string>[]) {
      for (const k of Object.keys(dict)) {
        const m = /^(.*)\.(one|other)$/.exec(k);
        if (!m) continue;
        expect(dict[`${m[1]}.one`], m[1]).toBeDefined();
        expect(dict[`${m[1]}.other`], m[1]).toBeDefined();
        expect(dict[m[1]], m[1]).toBeUndefined();
        expect(placeholders(dict[`${m[1]}.other`]), m[1]).toContain('count');
      }
    }
  });

  it('dynaamisesti haettavat avaimet löytyvät: ilmoitukset, tapahtumaverbit, kuplatekstit', () => {
    for (const kind of ['turn_reminder', 'turn_timeout', 'autopilot_on', 'autopilot_off', 'replaced_by_bot']) expect(hasMessage(`notice.${kind}`), kind).toBe(true);
    for (const s of ['C', 'D', 'H', 'S']) expect(hasMessage(`suit.${s}`), s).toBe(true);
    const verbs = Object.keys(fi).filter((k) => k.startsWith('ev.verb.'));
    expect(verbs.length).toBeGreaterThan(20);
    for (const k of verbs) expect(en[k as keyof typeof en], k).toBeTruthy();
  });

  it('kaikki lähdekoodissa käytetyt staattiset avaimet ovat sanakirjassa', () => {
    const files = ['components', 'game', 'state', 'net'].flatMap((d) =>
      readdirRecursive(new URL(`../src/${d}/`, import.meta.url)),
    );
    const used = new Set<string>();
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\bt\(\s*'([\w.]+)'/g)) used.add(m[1]);
      for (const m of src.matchAll(/(?:labelKey|key):\s*'((?:timeout|report|ev)\.[\w.]+)'/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(80);
    for (const k of used) expect(hasMessage(k), k).toBe(true);
  });

  it('jokainen avain on käytössä lähdekoodissa (ei kuolleita käännöksiä)', () => {
    const src = ['components', 'game', 'state', 'net'].flatMap((d) => readdirRecursive(new URL(`../src/${d}/`, import.meta.url))).map((f) => readFileSync(f, 'utf8')).join('\n');
    const dynamicPrefixes = ['ev.verb.', 'notice.', 'suit.', 'lang.', 'cs.row.'];
    const unused = Object.keys(fi)
      .map((k) => k.replace(/\.(one|other)$/, ''))
      .filter((k, i, a) => a.indexOf(k) === i)
      .filter((k) => !dynamicPrefixes.some((p) => k.startsWith(p)))
      .filter((k) => !src.includes(`'${k}'`));
    expect(unused).toEqual([]);
  });
});

/** Hakemiston .ts/.tsx-tiedostot (ei alihakemistoja; src/-alikansiot ovat litteitä). */
function readdirRecursive(dir: URL): string[] {
  return readdirSync(dir)
    .filter((n) => /\.tsx?$/.test(n))
    .map((n) => fileURLToPath(new URL(n, dir)));
}

describe('samat käsitteet kuin iOS:n String Catalogissa', () => {
  const catalog = JSON.parse(
    readFileSync(new URL('../../ios/KorttipeliKit/Sources/KorttipeliUI/Resources/Localizable.xcstrings', import.meta.url), 'utf8'),
  ) as { strings: Record<string, { localizations?: { en?: { stringUnit?: { value: string } } } }> };

  it('jos web-fi-teksti (ilman paikkamerkkejä) on iOS:n lähdeteksti, web-en on iOS:n englanti', () => {
    // Tarkoituksella poikkeavat avaimet (perustelu kommenttina) lisätään tähän; nyt ei yhtään.
    const intentional = new Set<string>();
    let compared = 0;
    for (const k of Object.keys(fi) as (keyof typeof fi)[]) {
      if (intentional.has(k) || /\{\w+\}/.test(fi[k])) continue;
      const ios = catalog.strings[fi[k]]?.localizations?.en?.stringUnit?.value;
      if (ios === undefined) continue;
      compared++;
      expect(en[k], `${k} (${fi[k]})`).toBe(ios);
    }
    // vähintään kymmeniä yhteisiä käsitteitä, ettei vertailu ole hiljaa tyhjä
    expect(compared).toBeGreaterThan(50);
  });
});

describe('monikot (Intl.PluralRules)', () => {
  it('englanti: 1 -> one, muut -> other', () => {
    expect(translate('en', 'ev.drewCards', { actor: 'Ann', count: 1 })).toBe('Ann drew 1 card');
    expect(translate('en', 'ev.drewCards', { actor: 'Ann', count: 0 })).toBe('Ann drew 0 cards');
    expect(translate('en', 'ev.drewCards', { actor: 'Ann', count: 3 })).toBe('Ann drew 3 cards');
    expect(translate('en', 'lobby.spectators', { count: 1 })).toBe('1 spectator');
    expect(translate('en', 'lobby.spectators', { count: 2 })).toBe('2 spectators');
  });
  it('suomi: 1 -> one, muut -> other', () => {
    expect(translate('fi', 'ev.drewCards', { actor: 'Aino', count: 1 })).toBe('Aino nosti 1 kortin');
    expect(translate('fi', 'ev.drewCards', { actor: 'Aino', count: 5 })).toBe('Aino nosti 5 korttia');
    expect(translate('fi', 'lobby.spectators', { count: 1 })).toBe('1 katsoja');
    expect(translate('fi', 'lobby.spectators', { count: 0 })).toBe('0 katsojaa');
  });
  it('pluralCategory vastaa Intl.PluralRules:ia', () => {
    expect(pluralCategory('en', 1)).toBe('one');
    expect(pluralCategory('en', 2)).toBe('other');
    expect(pluralCategory('fi', 1)).toBe('one');
    expect(pluralCategory('fi', 11)).toBe('other');
  });
  it('ilman count-parametria käytetään tavallista avainta', () => {
    expect(translate('en', 'ev.drewCard', { actor: 'Ann' })).toBe('Ann drew a card');
  });
  it('interpolate jättää tuntemattoman paikkamerkin ja hyväksyy numeroarvot', () => {
    expect(interpolate('{a}-{b}', { a: 1 })).toBe('1-{b}');
    expect(interpolate('ei paikkamerkkejä', undefined)).toBe('ei paikkamerkkejä');
  });
});

describe('kielen valinta', () => {
  it('tallennettu asetus voittaa selaimen kielen', () => {
    expect(detectLocale('en', 'fi-FI')).toBe('en');
    expect(detectLocale('fi', 'en-US')).toBe('fi');
  });
  it('selaimen kieli: fi* -> fi, muuten en', () => {
    expect(detectLocale(null, 'fi')).toBe('fi');
    expect(detectLocale(null, 'fi-FI')).toBe('fi');
    expect(detectLocale(null, 'FI_fi')).toBe('fi');
    expect(detectLocale(null, 'en-US')).toBe('en');
    expect(detectLocale(null, 'sv-FI')).toBe('en');
    expect(detectLocale(null, 'fil')).toBe('en'); // filipino ei ole suomi
    expect(detectLocale(undefined, undefined)).toBe('en');
  });
  it('virheellinen tallennettu arvo ohitetaan', () => {
    expect(detectLocale('de', 'fi-FI')).toBe('fi');
    expect(detectLocale('', 'en-GB')).toBe('en');
  });
  it('testien oletus on fi (setup.ts) ja setLocale vaihtaa t():n kielen sekä ilmoittaa kuuntelijoille', () => {
    expect(getLocale()).toBe('fi');
    expect(t('lobby.join')).toBe('Liity');
    let calls = 0;
    const off = subscribeLocale(() => calls++);
    setLocale('en', false);
    expect(getLocale()).toBe('en');
    expect(t('lobby.join')).toBe('Join');
    setLocale('en', false); // ei muutosta -> ei ilmoitusta
    expect(calls).toBe(1);
    off();
    setLocale('fi', false);
    expect(calls).toBe(1);
  });
  it('puuttuva käännös putoaa suomeen ja lopulta avaimeen', () => {
    const saved = DICTIONARIES.en;
    try {
      DICTIONARIES.en = { 'lobby.join': 'Join' };
      expect(translate('en', 'lobby.join')).toBe('Join');
      expect(translate('en', 'lobby.open')).toBe(fi['lobby.open']);
      expect(translate('en', 'no.such.key' as never)).toBe('no.such.key');
    } finally {
      DICTIONARIES.en = saved;
    }
  });
});

describe('käännetyt pelitekstit', () => {
  const name = (i: number): string => ['Ann', 'Bob', 'Cy'][i] ?? '?';
  it('tapahtumarivit englanniksi (samat käsitteet kuin iOS:llä)', () => {
    setLocale('en', false);
    expect(eventLine('paskahousu', { type: 'draw', player: 0, count: 1 }, name)).toBe('Ann drew 1 card');
    expect(eventLine('paskahousu', { type: 'draw', player: 0, count: 4 }, name)).toBe('Ann drew 4 cards');
    expect(eventLine('ramina', { type: 'drawCount', player: 0, count: 3 }, name)).toBe('Ann drew 3 cards');
    expect(eventLine('paskahousu', { type: 'burn' }, name)).toBe('The pile was burned!');
    expect(eventLine('paskahousu', { type: 'challenge', player: 1, target: 0, outOfTurn: true }, name)).toBe('Bob challenged Ann’s claim out of turn: Bluff!');
    expect(eventLine('paskahousu', { type: 'play', player: 0, faceDown: true, count: 2, claim: 'T' }, name)).toBe('Ann played 2 cards face down: 10');
    expect(eventLine('kasino', { type: 'build', player: 1, value: 9, multi: true, card: '9H' }, name)).toBe('Bob made a multiple build of 9 ♥9');
    expect(eventLine('kasino', { type: 'mokki', player: 2 }, name)).toBe('Cy made a sweep');
    expect(eventLine('kasino', { type: 'newDeal', deckCount: 1 }, name)).toBe('New deal (1 card in the deck)');
    expect(eventLine('seiskanvaihto', { type: 'seven', player: 0, suit: 'H' }, name)).toBe('Ann changed the suit to hearts');
    expect(eventLine('ramina', { type: 'burn', player: 0, lostScore: 1 }, name)).toBe('Ann burned and lost 1 point');
    expect(eventLine('ramina', { type: 'chip', player: 0, reason: 'x', pot: 3 }, name)).toBe('Ann paid into the pot (x), pot: 3');
    expect(eventLine('marjapussi', { type: 'answer', player: 0, suit: 'S' }, name)).toBe('Ann answered: yes (spades)');
    expect(eventLine('ristikontra', { type: 'trickWon', player: 0, points: 5 }, name)).toBe('Ann won the trick (5 pts)');
    // tuntematon peli -> yleinen muoto käännetyillä verbeillä
    expect(eventLine('uusi-peli', { type: 'pass', player: 1 }, name)).toBe('Bob passed');
    expect(eventLine('uusi-peli', { type: 'tuntematon', player: 1 }, name)).toBe('Bob tuntematon');
  });
  it('sama suomeksi', () => {
    expect(eventLine('paskahousu', { type: 'draw', player: 0, count: 4 }, name)).toBe('Ann nosti 4 korttia');
    expect(eventLine('kasino', { type: 'mokki', player: 2 }, name)).toBe('Cy teki mökin');
    expect(eventLine('ristikontra', { type: 'trickWon', player: 0, points: 5 }, name)).toBe('Ann voitti tikin (5 p)');
  });
  it('ilmoitukset, vuorotila ja kuplatekstit kielen mukaan', () => {
    expect(noticeText('turn_timeout', 'x')).toBe('Aika loppui – botti pelasi siirtosi.');
    expect(noticeText('muu', 'palvelimen teksti')).toBe('palvelimen teksti');
    expect(noticeText('muu', '')).toBeNull();
    setLocale('en', false);
    expect(noticeText('turn_timeout', 'x')).toBe('Time ran out – the bot played your move.');
    expect(noticeText('muu', 'server text')).toBe('server text');
    expect(turnStatusText('Paikan 1 vuoro: pelaa', 0, () => 'Ann')).toBe('Your turn: pelaa');
    expect(turnStatusText('Paikan 2 vuoro: pelaa', 0, () => 'Bob')).toBe('Bob’s turn: pelaa');
    expect(bubbleContent(CHARACTER_REACTIONS.kivi.lose)).toBe('No, no, no!');
    expect(bubbleContent(CHARACTER_REACTIONS.shakespeare.lose)).toBe('To be or not to be…');
    expect(bubbleContent(CHARACTER_REACTIONS.napoleon.win)).toBe('🗺️');
    setLocale('fi', false);
    expect(bubbleContent(CHARACTER_REACTIONS.kivi.lose)).toBe('Ei, ei, ei!');
  });
  it('jokaisella hahmoreaktion tekstikuplalla on käännösavain', () => {
    const texts = Object.values(CHARACTER_REACTIONS).flatMap((p) => [p.win.text, p.lose.text]).filter((x): x is string => !!x);
    expect(texts.length).toBeGreaterThan(0);
    for (const txt of texts) {
      expect(BUBBLE_TEXT_KEYS[txt], txt).toBeDefined();
      expect(fi[BUBBLE_TEXT_KEYS[txt] as keyof typeof fi]).toBe(txt);
    }
  });
});
