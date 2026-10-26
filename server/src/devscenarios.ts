// VAIN KEHITYS/DEMO: pöydän luontiasetus `devScenario` aloittaa pelin valmiiksi pelatusta alkuvaiheesta (esim. iOS-livetestien
// piilokorttivaihe). Käytössä vain, kun ympäristömuuttuja KP_DEV_SCENARIOS=1 (tai true) JA NODE_ENV != production.
//
// Skenaario EI ole erillistä pelilogiikkaa: se on deterministinen siirtosarja (siemen + siirrot), jonka jokainen siirto
// kulkee moottorin `apply`/`legalMoves`-validoinnin läpi ja tallennetaan event logiin. Siksi restore/replay toimii kuten
// tavallisessa pelissä. Siirtosarja haetaan simuloimalla pelaaja 0 (ihminen) ja muut paikat (botit: nostavat pinon aina kun voivat,
// jolloin niiden kädet kasvavat eivätkä ne voita) kunnes skenaarion maalitila on saavutettu.

import type { BaseMove, BaseState, GameModule } from '@korttipeli/engine';

export interface ScenarioMove {
  seat: number;
  move: BaseMove;
}

export interface ScenarioPlan {
  seed: string;
  moves: ScenarioMove[];
}

interface ScenarioDef {
  gameType: string;
  /** Lähtösiemen; jos maalia ei löydy, kokeillaan seuraavia (viimeinen heksamerkki kasvaa) deterministisesti. */
  baseSeed: string;
  /** Tarkistaa pelaajan ja asetusten sopivuuden; palauttaa virheviestin tai null. */
  check(config: Record<string, unknown>, numPlayers: number): string | null;
  /** Maali tarkistetaan myös silloin, kun toimijana on joku muu kuin pelaaja 0 (esim. pelaaja 0 odottaa kortin saantia). */
  anySeat?: boolean;
  /** Maalitila: pelaaja 0 on vuorossa ja hänen seuraava laillinen siirto on haluttu. */
  goal(state: BaseState<any>): boolean;
  /**
   * Haluttu siirto maalitilassa (esim. kaatava lyönti) pelaajan 0 laillisista siirroista, tai undefined. Maali on saavutettu vasta,
   * kun goal(state) pätee JA tällainen siirto löytyy. Ilman tätä riittää goal.
   */
  wanted?(state: BaseState<any>, legal: BaseMove[], module: GameModule): BaseMove | undefined;
  /** Pelaajan 0 (ihmisen) siirtovalinta simulaatiossa; oletus: deterministinen satunnaiskävely. */
  human?(moves: BaseMove[], state: BaseState<any>): BaseMove;
  /** Muiden paikkojen (bottien) siirtovalinta simulaatiossa; oletus: deterministinen satunnaiskävely. */
  bot?(moves: BaseMove[], state: BaseState<any>): BaseMove;
  /** Syvyyshaku: kun `when` pätee pelaajan 0 vuorolla, etsitään siirtosarja (enintään `depth` siirtoa) maalitilaan. */
  lookahead?: { when(state: BaseState<any>): boolean; depth: number };
  /** Siemenyritysten määrä (oletus SEED_TRIES). */
  tries?: number;
}

const MAX_STEPS = 4000;
const SEED_TRIES = 16;

type PaskahousuLike = BaseState<any> & {
  current: number;
  swapping: boolean;
  hands: string[][];
  deck: string[];
  pile: string[];
  dead: boolean;
  fourPending?: boolean;
  tableUp: (string | null)[][];
  hidden: (string | null)[][];
};

/** Vuorossa oleva paikka: `current` (paskahousu ym.) tai `turn` (ristikontra). */
const seatOf = (state: BaseState<any>): number => {
  const s = state as unknown as { current?: number; turn?: number | null; pendingFor?: number | null; hands?: unknown[] };
  // Risti-seiskan antovaihe: toimijana on antaja (edellinen paikka), ei pyytäjä.
  if (typeof s.pendingFor === 'number' && Array.isArray(s.hands)) return (s.pendingFor + s.hands.length - 1) % s.hands.length;
  return s.current ?? s.turn ?? 0;
};

const firstOfTypes = (moves: BaseMove[], types: string[]): BaseMove | undefined => {
  for (const t of types) {
    const m = moves.find((x) => x.type === t);
    if (m) return m;
  }
  return undefined;
};


// ---------- Kaatoskenaariot (docs/kaatoanimaatiot.md luku 6) ----------

const RANK_VALUE: Record<string, number> = { A: 1, T: 10, J: 11, Q: 12, K: 13 };
/** Kortin arvo 1 (ässä) … 13 (kuningas). */
const val = (c: string): number => RANK_VALUE[c[0]] ?? Number(c[0]);
const topVal = (s: PaskahousuLike): number | null => (s.pile.length === 0 ? null : val(s.pile[s.pile.length - 1]));
const isLow = (v: number | null): boolean => v !== null && v >= 3 && v <= 9;
/** Pelaaja 0 vuorossa tavallisessa pelivaiheessa (ei vaihto, kuollut pino, neljän valinta tai ilmoitetun kaadon odotus). */
const ready = (s: PaskahousuLike & { burnPending?: boolean }): boolean =>
  s.phase === 'playing' && s.current === 0 && !s.swapping && !s.dead && s.fourPending !== true && s.burnPending !== true;
/** Pinon päällimmäisten samanarvoisten korttien määrä (arvo `r`). */
const runOf = (pile: string[], r: number): number => {
  let n = 0;
  for (let i = pile.length - 1; i >= 0 && val(pile[i]) === r; i--) n++;
  return n;
};
const cardsOf = (m: BaseMove): string[] => ((m as { cards?: string[] }).cards ?? []);
const plays = (legal: BaseMove[]): BaseMove[] => legal.filter((m) => m.type === 'play');
const eventsOf = (module: GameModule, state: BaseState<any>, move: BaseMove): { type: string }[] =>
  module.apply(state, 0, move).events as { type: string }[];
const burns = (module: GameModule, state: BaseState<any>, move: BaseMove): boolean => eventsOf(module, state, move).some((e) => e.type === 'burn');
/** Siirto jättää pelin odottamaan neljän samaan valintaa. */
const leavesFourPending = (module: GameModule, state: BaseState<any>, move: BaseMove): boolean =>
  (module.apply(state, 0, move).state as PaskahousuLike).fourPending === true;
const fourOn = (c: Record<string, unknown>): boolean => c.fourOfKindBurns !== false && c.fourOfKindChoice !== false;
const needFour = (c: Record<string, unknown>): string | null => (fourOn(c) ? null : 'Skenaario vaatii asetukset fourOfKindBurns ja fourOfKindChoice');
const needSeats = (n: number, min: number, max: number): string | null => (n >= min && n <= max ? null : `Skenaario vaatii ${min}–${max} paikkaa`);

function kaatoScenarios(): Record<string, ScenarioDef> {
  const base = (seedTail: string): string => `${'0'.repeat(64 - seedTail.length)}${seedTail}`;
  const pk = (state: BaseState<any>): PaskahousuLike => state as PaskahousuLike;
  const burnSingle = (rank: number) => (state: BaseState<any>, legal: BaseMove[], module: GameModule): BaseMove | undefined =>
    plays(legal).find((m) => cardsOf(m).length === 1 && val(cardsOf(m)[0]) === rank && burns(module, state, m));
  return {
    // Oma kaato 10:llä: pino ≥3, päällimmäinen 3–9, pakassa vielä kortteja (kaadon jälkeen nosto).
    'paskahousu-burn10': {
      gameType: 'paskahousu', baseSeed: base('b10b10'),
      check: (_c, n) => needSeats(n, 2, 8),
      goal: (st) => { const s = pk(st); return ready(s) && s.pile.length >= 3 && isLow(topVal(s)) && s.deck.length >= 1 && s.hands[0].some((c) => val(c) === 10); },
      wanted: burnSingle(10),
    },
    // Ässä kaataa kuvakortin (bugi 15:50): ässä laskeutuu ennen kaatoa.
    'paskahousu-burnace': {
      gameType: 'paskahousu', baseSeed: base('ace14'),
      check: (c, n) => (c.aceIsHigh14 === true ? 'Skenaario paskahousu-burnace vaatii asetuksen aceIsHigh14 pois' : needSeats(n, 2, 8)),
      goal: (st) => { const s = pk(st); const t = topVal(s); return ready(s) && t !== null && t >= 11 && t <= 13 && s.deck.length >= 1 && s.hands[0].some((c) => val(c) === 1); },
      wanted: burnSingle(1),
    },
    // Neljän korostus: pinon 3 päällimmäistä samanarvoisia, lyödään neljäs.
    'paskahousu-four': {
      gameType: 'paskahousu', baseSeed: base('f0f0'),
      check: (c, n) => needFour(c) ?? needSeats(n, 2, 8),
      goal: (st) => { const s = pk(st); const t = topVal(s); return ready(s) && s.deck.length >= 1 && t !== null && s.pile.length >= 3 && runOf(s.pile, t) === 3 && s.hands[0].some((c) => val(c) === t); },
      wanted: (st, legal, module) => plays(legal).find((m) => cardsOf(m).length === 1 && leavesFourPending(module, st, m)),
    },
    // Neljän kaato + täydennysnosto: pakassa on kortteja ja täydennys tehdään vasta valinnan jälkeen (refillAfterFourChoice), joten kaadon (tai Älä kaada -valinnan) jälkeen nostetaan.
    'paskahousu-four-draw': {
      gameType: 'paskahousu', baseSeed: base('f5f5'), tries: 200,
      check: (c, n) => (c.refillAfterFourChoice !== true ? 'Skenaario paskahousu-four-draw vaatii asetuksen refillAfterFourChoice' : needFour(c) ?? needSeats(n, 2, 8)),
      goal: (st) => { const s = pk(st); const t = topVal(s); return ready(s) && s.deck.length >= 2 && t !== null && s.pile.length >= 3 && runOf(s.pile, t) === 3 && s.hands[0].some((c) => val(c) === t); },
      wanted: (st, legal, module) => plays(legal).find((m) => cardsOf(m).length === 1 && leavesFourPending(module, st, m)),
    },
    // Monikorttilyönti täydentää neljän: pinon 2 päällimmäistä samanarvoisia, lyödään 2 samaa.
    'paskahousu-four-multi': {
      gameType: 'paskahousu', baseSeed: base('f2f2'),
      check: (c, n) => needFour(c) ?? needSeats(n, 2, 8),
      goal: (st) => { const s = pk(st); const t = topVal(s); return ready(s) && s.deck.length >= 1 && t !== null && runOf(s.pile, t) === 2 && s.hands[0].filter((c) => val(c) === t).length >= 2; },
      wanted: (st, legal, module) => plays(legal).find((m) => cardsOf(m).length === 2 && leavesFourPending(module, st, m)),
    },
    // Kaikki neljä yhdellä lyönnillä (preset neloset: multiCardMaxRank 15).
    'paskahousu-four-all': {
      gameType: 'paskahousu', baseSeed: base('f4f4'),
      check: (c, n) => (c.multiCardMaxRank !== 15 ? 'Skenaario paskahousu-four-all vaatii presetin neloset (multiCardMaxRank 15)' : needFour(c) ?? needSeats(n, 2, 8)),
      goal: (st) => {
        const s = pk(st);
        return ready(s) && s.deck.length >= 1 && s.pile.length >= 1 && s.hands[0].some((c) => val(c) !== 1 && s.hands[0].filter((d) => val(d) === val(c)).length === 4);
      },
      wanted: (st, legal, module) => plays(legal).find((m) => cardsOf(m).length === 4 && (leavesFourPending(module, st, m) || burns(module, st, m))),
    },
    // Vastustajan kaato: pelaajan 0 tavallisen lyönnin jälkeen kaikki paikan 1 lailliset lyönnit ovat kaatoja, ja botti lyö.
    'paskahousu-bot-burn': {
      gameType: 'paskahousu', baseSeed: base('b07b07'), tries: 40,
      check: (_c, n) => needSeats(n, 2, 3),
      goal: (st) => { const s = pk(st); return ready(s) && s.pile.length >= 1 && s.deck.length >= 1; },
      wanted: (st, legal, module) =>
        plays(legal).find((m) => {
          if (burns(module, st, m)) return false;
          const next = module.apply(st, 0, m).state as PaskahousuLike;
          if (next.phase !== 'playing' || next.current !== 1 || next.fourPending === true || next.dead) return false;
          const l1 = module.legalMoves(next, 1);
          const p1 = plays(l1);
          // Botti lyö (tryDeck suodatetaan pois, kun lyönti on mahdollinen; bots.ts), joten kaikkien lyöntien kaatavuus riittää.
          return p1.length > 0 && p1.every((x) => module.apply(next, 1, x).events.some((e) => e.type === 'burn'));
        }),
    },
    // Pakan kääntö kaataa: pakan päällimmäinen 10, pinon päällimmäinen 3–9.
    'paskahousu-trydeck-burn': {
      gameType: 'paskahousu', baseSeed: base('d3c0'),
      check: (c, n) => (c.tryDeckAlways === false ? 'Skenaario vaatii asetuksen tryDeckAlways' : needSeats(n, 2, 8)),
      goal: (st) => { const s = pk(st); return ready(s) && s.deck.length >= 2 && val(s.deck[s.deck.length - 1]) === 10 && s.pile.length >= 1 && isLow(topVal(s)); },
      wanted: (st, legal, module) => legal.find((m) => m.type === 'tryDeck' && burns(module, st, m)),
    },
    // Piilokortin kaato: kuten paskahousu-hidden, mutta pinossa on kortteja (päällimmäinen 3–9) ja jokin piilokortti on 10.
    'paskahousu-hidden-burn': {
      gameType: 'paskahousu', baseSeed: base('41d41d'), tries: 120,
      check: (c, n) => (c.faceDownTableCards === true ? needSeats(n, 2, 8) : 'Skenaario paskahousu-hidden-burn vaatii faceDownTableCards-asetuksen'),
      goal: (st) => {
        const s = pk(st);
        return (
          ready(s) && s.pile.length >= 1 && isLow(topVal(s)) && s.hands[0].length === 0 && s.tableUp[0].every((c) => c === null) &&
          s.hidden[0].some((c) => c !== null && val(c) === 10) && s.hands.every((h, i) => i === 0 || h.length > 0)
        );
      },
      wanted: (st, legal, module) => {
        const s = pk(st);
        return legal.find((m) => m.type === 'playHidden' && val(s.hidden[0][(m as unknown as { slot: number }).slot] as string) === 10 && burns(module, st, m));
      },
    },
    // Valepaska: pelaaja 0 ilmoittaa 10:n pinoon, jonka ilmoitettu päällimmäinen on 3–9; kaato toteutuu hyväksynnällä.
    'paskahousu-valepaska-burn': {
      gameType: 'paskahousu', baseSeed: base('7a1e'),
      check: (c, n) => (c.bluffMode === 'valepaska' ? needSeats(n, 2, 8) : 'Skenaario paskahousu-valepaska-burn vaatii bluffMode valepaska'),
      goal: (st) => {
        const s = pk(st) as PaskahousuLike & { claims: number[] };
        const top = s.claims.length === 0 ? null : s.claims[s.claims.length - 1];
        return ready(s) && s.pile.length >= 2 && isLow(top) && s.hands[0].length >= 2;
      },
      wanted: (_st, legal) => plays(legal).find((m) => cardsOf(m).length === 1 && (m as { claim?: string }).claim === 'T'),
    },
    // Ulos pääsy neljännellä: pakka tyhjä, pelaajan 0 käsi on kokonaan yhtä arvoa ja täydentää pinon neljäksi.
    'paskahousu-out-four': {
      gameType: 'paskahousu', baseSeed: base('0f4'), tries: 60,
      check: (c, n) => needFour(c) ?? needSeats(n, 2, 8),
      // Loppupelissä (pakka tyhjä, pelaajan 0 ≤3 korttia samaa arvoa) haetaan maali syvyyshaulla.
      lookahead: { when: (st) => { const s = pk(st); const h = s.hands[0]; return s.deck.length === 0 && h.length >= 1 && h.length <= 3 && h.every((c) => val(c) === val(h[0])); }, depth: 6 },
      goal: (st) => {
        const s = pk(st);
        const h = s.hands[0];
        const r = h.length > 0 ? val(h[0]) : null;
        return (
          ready(s) && s.deck.length === 0 && r !== null && r !== 10 && h.every((c) => val(c) === r) && s.tableUp[0].every((c) => c === null) &&
          s.hidden[0].every((c) => c === null) && runOf(s.pile, r) >= 1 && runOf(s.pile, r) + h.length >= 4 && s.hands.every((x, i) => i === 0 || x.length > 0)
        );
      },
      wanted: (st, legal, module) => {
        const s = pk(st);
        return plays(legal).find((m) => {
          if (cardsOf(m).length !== s.hands[0].length) return false;
          const ev = eventsOf(module, st, m);
          return ev.some((e) => e.type === 'out') && ev.some((e) => e.type === 'burn');
        });
      },
    },
    // Seiskanvaihto: nostopakka tyhjä, poistopinossa ≥4, ainoa laillinen siirto on nosto (sekoitus).
    'seiskanvaihto-reshuffle': {
      gameType: 'seiskanvaihto', baseSeed: base('5e15'), tries: 60,
      check: (_c, n) => needSeats(n, 2, 6),
      goal: (st) => {
        const s = st as BaseState<any> & { current: number; stock: string[]; discard: string[] };
        return s.phase === 'playing' && s.current === 0 && s.stock.length === 0 && s.discard.length >= 4;
      },
      wanted: (_st, legal) => (legal.length === 1 && legal[0].type === 'draw' ? legal[0] : undefined),
    },
  };
}

type RistikontraLike = BaseState<any> & {
  turn: number | null;
  hands: string[][];
  deck: string[];
  trick: { player: number; card: string }[];
};

/** Ristikontran tikkiskenaariot (tikin viimeisen kortin lento pöytään ja tikin otto; SPEC §10 Tikkipinot). */
function ristikontraScenarios(): Record<string, ScenarioDef> {
  const base = (seedTail: string): string => `${'0'.repeat(64 - seedTail.length)}${seedTail}`;
  const rk = (st: BaseState<any>): RistikontraLike => st as RistikontraLike;
  const rankOf = (c: string): string => c[0];
  const playOf = (legal: BaseMove[], pred: (card: string) => boolean): BaseMove | undefined =>
    legal.find((m) => m.type === 'play' && cardsOf(m).length === 1 && pred(cardsOf(m)[0]));
  return {
    // Oma lyönti päättää tikin ja ihminen ottaa sen: pelaaja 0 lyö neljäntenä aloituskortin numeron kortin (voittaa tikin).
    'ristikontra-own-last': {
      gameType: 'ristikontra', baseSeed: base('0a1'), tries: 200,
      check: (_c, n) => needSeats(n, 4, 4),
      goal: (st) => { const s = rk(st); return s.phase === 'playing' && s.turn === 0 && s.trick.length === 3 && s.deck.length >= 4; },
      wanted: (st, legal) => { const lead = rankOf(rk(st).trick[0].card); return playOf(legal, (c) => rankOf(c) === lead); },
    },
    // Oikeanpuoleinen (paikka 3) lyö tikin viimeisen kortin: ihminen aloittaa, ja paikalla 3 on aloitusnumeron kortti (voi ottaa tikin).
    'ristikontra-right-last': {
      gameType: 'ristikontra', baseSeed: base('0b2'), tries: 400,
      check: (_c, n) => needSeats(n, 4, 4),
      goal: (st) => { const s = rk(st); return s.phase === 'playing' && s.turn === 0 && s.trick.length === 0 && s.deck.length >= 4; },
      wanted: (st, legal) => {
        const s = rk(st);
        return playOf(legal, (c) => s.hands[3].some((h) => rankOf(h) === rankOf(c)) && !s.hands[1].some((h) => rankOf(h) === rankOf(c)) && !s.hands[2].some((h) => rankOf(h) === rankOf(c)));
      },
    },
  };
}

/** Deterministinen satunnaiskävely: siirto valitaan (yritys, askel, pelaaja) -hajautuksella. */
function wanderIndex(t: number, step: number, n: number): number {
  let h = Math.imul(t + 1, 0x9e3779b1) ^ Math.imul(step + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) % n;
}

type GiveLike = BaseState<any> & { pendingFor: number | null };
function giveScenario(seedTail: string, at: (s: GiveLike) => boolean): ScenarioDef {
  return {
    gameType: 'ristiseiska',
    baseSeed: `${'0'.repeat(64 - seedTail.length)}${seedTail}`,
    check: (c, n) => (c.cannotPlay !== undefined && c.cannotPlay !== 'prevGives' ? 'Skenaario vaatii asetuksen cannotPlay = prevGives' : needSeats(n, 3, 3)),
    anySeat: true,
    goal: (st) => st.phase === 'playing' && at(st as GiveLike),
    tries: 200,
  };
}

const SCENARIOS: Record<string, ScenarioDef> = {
  'paskahousu-hidden': {
    gameType: 'paskahousu',
    baseSeed: '00000000000000000000000000000000000000000000000000000000d3adc0d0',
    check: (config, n) => (config.faceDownTableCards === true && n >= 2 ? null : 'Skenaario paskahousu-hidden vaatii faceDownTableCards-asetuksen ja vähintään 2 paikkaa'),
    goal: (state) => {
      const s = state as PaskahousuLike;
      return (
        s.phase === 'playing' && s.current === 0 && !s.swapping && !s.dead && s.fourPending !== true &&
        s.pile.length === 0 && s.deck.length === 0 && s.hands[0].length === 0 &&
        s.tableUp[0].every((c) => c === null) && s.hidden[0].filter((c) => c !== null).length === 3 &&
        // Botit eivät saa olla ehtineet voittaa: jokaisella toisella paikalla on kortteja kädessä.
        s.hands.every((h, i) => i === 0 || h.length > 0)
      );
    },
    human: (moves) => firstOfTypes(moves, ['ready', 'play', 'playTable', 'burnFour', 'tryDeck', 'pickUp']) ?? moves[0],
    bot: (moves) => firstOfTypes(moves, ['ready', 'keepFour', 'pickUp', 'play', 'playTable', 'playHidden', 'tryDeck']) ?? moves[0],
  },
  ...kaatoScenarios(),
  // Risti-seiska: kaikilla neljällä maalla sekä ylä- (8–) että alapakkaa pelattu, vähintään yksi K-pakka (8–K) ja A-pakka (A–6) suljettu;
  // pelaaja 0 vuorossa. Iltatarkistuksiin (iOS/web kuvat, pakkojen asettelu ja itsenäinen kaatuminen).
  'ristiseiska-decks': {
    gameType: 'ristiseiska',
    baseSeed: '00000000000000000000000000000000000000000000000000000000d3adc0d1',
    check: (_config, n) => (n === 3 ? null : 'Skenaario ristiseiska-decks vaatii 3 paikkaa'),
    goal: (state) => {
      const s = state as BaseState<any> & { turn: number; rows: Record<string, { lo: number; hi: number }> };
      if (s.phase !== 'playing' || s.turn !== 0) return false;
      const rows = Object.values(s.rows);
      return rows.every((r) => r.lo > 0 && r.lo <= 5 && r.hi >= 9) &&
        rows.some((r) => r.hi >= 13) && rows.some((r) => r.lo === 1) && rows.some((r) => r.hi < 13 && r.lo > 1);
    },
    tries: 400,
  },
  // Risti-seiskan antovaihe (antamisen merkki, SPEC §10): pelaaja 0 on antaja (pyytäjä on paikka 1), vastaanottaja (pyytäjä on paikka 0) tai sivullinen (pyytäjä on paikka 2).
  // Vaatii asetuksen cannotPlay = prevGives (oletus) ja 3 paikkaa.
  'ristiseiska-give-giver': giveScenario('0c1', (s) => s.pendingFor === 1),
  'ristiseiska-give-receiver': giveScenario('0c2', (s) => s.pendingFor === 0),
  // Sivullinen: pelaaja 0 ei anna eikä saa (antaja on paikka 1, vastaanottaja paikka 2).
  'ristiseiska-give-other': giveScenario('0c3', (s) => s.pendingFor === 2),
  ...ristikontraScenarios(),
};

export const DEV_SCENARIO_NAMES = Object.keys(SCENARIOS);

/** KP_DEV_SCENARIOS=1|true kehityksessä; NODE_ENV=production estää aina. */
export function devScenariosFromEnv(env: Record<string, string | undefined>): boolean {
  if (env.NODE_ENV === 'production') return false;
  return /^(1|true)$/i.test(env.KP_DEV_SCENARIOS?.trim() ?? '');
}

/** KP_DEV_CHECKS=1|true kehityksessä (dev.check); NODE_ENV=production estää aina. */
export function devChecksFromEnv(env: Record<string, string | undefined>): boolean {
  if (env.NODE_ENV === 'production') return false;
  return /^(1|true)$/i.test(env.KP_DEV_CHECKS?.trim() ?? '');
}

export function scenarioGameType(name: string): string | undefined {
  return SCENARIOS[name]?.gameType;
}

export function checkScenario(name: string, config: Record<string, unknown>, numPlayers: number): string | null {
  const def = SCENARIOS[name];
  if (!def) return `Tuntematon kehitysskenaario: ${name} (tunnetut: ${DEV_SCENARIO_NAMES.join(', ')})`;
  return def.check(config, numPlayers);
}

function bumpSeed(seed: string, i: number): string {
  return (BigInt(`0x${seed}`) + BigInt(i)).toString(16).padStart(64, '0');
}

/**
 * Rakentaa skenaarion siirtosarjan moottorin läpi. Heittää, jos maalia ei löydy.
 * Jokainen siirto valitaan moduulin legalMoves-listasta ja sovelletaan moduulin apply:lla.
 */
export function buildScenario(name: string, module: GameModule, config: object, numPlayers: number, dealer?: number): ScenarioPlan {
  const def = SCENARIOS[name];
  if (!def) throw new Error(`Tuntematon kehitysskenaario: ${name}`);
  const tries = def.tries ?? SEED_TRIES;
  for (let t = 0; t < tries; t++) {
    const seed = bumpSeed(def.baseSeed, t);
    let state: BaseState<any> = module.init(config, numPlayers, seed, dealer);
    const moves: ScenarioMove[] = [];
    for (let step = 0; step < MAX_STEPS; step++) {
      const seat = seatOf(state);
      if (state.phase === 'finished') break;
      const legal = module.legalMoves(state, seat);
      if ((seat === 0 || def.anySeat) && def.goal(state) && (def.wanted === undefined || def.wanted(state, legal, module) !== undefined)) return { seed, moves };
      if (seat === 0 && def.lookahead?.when(state)) {
        const found = searchGoal(def, module, state, def.lookahead.depth);
        if (found) return { seed, moves: [...moves, ...found] };
      }
      if (legal.length === 0) break;
      const pick = seat === 0 ? def.human : def.bot;
      const move = pick ? pick(legal, state) : legal[wanderIndex(t, step, legal.length)];
      state = module.apply(state, seat, move).state;
      moves.push({ seat, move });
    }
  }
  throw new Error(`Kehitysskenaarion ${name} rakentaminen epäonnistui`);
}

const SEARCH_NODES = 6000;

/** Syvyyshaku (kaikki lailliset siirrot, vuorossa oleva paikka): palauttaa siirrot maalitilaan tai null. */
function searchGoal(def: ScenarioDef, module: GameModule, from: BaseState<any>, depth: number): ScenarioMove[] | null {
  let nodes = 0;
  const go = (state: BaseState<any>, d: number): ScenarioMove[] | null => {
    if (state.phase === 'finished' || nodes++ > SEARCH_NODES) return null;
    const seat = seatOf(state);
    const legal = module.legalMoves(state, seat);
    if (seat === 0 && def.goal(state) && (def.wanted === undefined || def.wanted(state, legal, module) !== undefined)) return [];
    if (d === 0) return null;
    for (const move of legal) {
      const rest = go(module.apply(state, seat, move).state, d - 1);
      if (rest) return [{ seat, move }, ...rest];
    }
    return null;
  };
  return go(from, depth);
}

/** Maalitilan haluttu siirto (testit ja tarkistukset): maalitilassa pelaajan 0 laillisista siirroista. */
export function scenarioWantedMove(name: string, state: BaseState<any>, module: GameModule): BaseMove | undefined {
  const def = SCENARIOS[name];
  if (!def) return undefined;
  const legal = module.legalMoves(state, 0);
  return def.wanted ? def.wanted(state, legal, module) : legal[0];
}
