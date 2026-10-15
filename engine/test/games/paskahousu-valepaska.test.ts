import { describe, it, expect } from 'vitest';
import { standardDeck, sortCards } from '../../src/core/cards.ts';
import type { Card } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { clientView } from '../../src/core/moves.ts';
import { checkInvariants, runStandardPlayouts as runPlayouts } from '../../src/core/testing.ts';
import { ConfigError, IllegalMoveError } from '../../src/core/types.ts';
import { configSchema, paskahousu, presets } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';

// Valepaska (bluffMode): ks. tulkinnat engine/src/games/paskahousu.ts:n alussa.

const vp = { bluffMode: 'valepaska' as const };
const cfg = (o: Partial<PaskahousuConfig> = {}): PaskahousuConfig => resolveConfig<PaskahousuConfig>(configSchema, { ...vp, ...o });
const rankOf = (c: Card): number => 'A23456789TJQK'.indexOf(c[0]) + 1;

interface Setup {
  config?: Partial<PaskahousuConfig>;
  hands?: Card[][];
  /** Pino; ilmoitetut arvot = korttien todelliset arvot ellei `claims` annettu. */
  pile?: Card[];
  claims?: number[];
  lastPlay?: PaskahousuState['lastPlay'];
  deckTop?: Card[];
  withDeck?: boolean;
  current?: number;
}

/** Rakentaa käsin tilan; käyttämättömät kortit menevät poistettuihin (tai pakkaan, jos withDeck). */
function bs(o: Setup = {}): PaskahousuState {
  const hands = o.hands ?? [['7H', '9D', 'KS'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']];
  const pile = o.pile ?? [];
  const base = paskahousu.init(cfg(o.config), hands.length, 1);
  const used = [...hands.flat(), ...pile, ...(o.deckTop ?? [])];
  const rest = standardDeck().filter((c) => !used.includes(c));
  return {
    ...base,
    starter: null,
    starterAnnounced: true,
    hands: hands.map((h) => sortCards(h)),
    pile: [...pile],
    deck: o.withDeck ? [...rest, ...[...(o.deckTop ?? [])].reverse()] : [],
    removed: o.withDeck ? [] : rest,
    current: o.current ?? 0,
    out: hands.map(() => false),
    claims: o.claims ?? pile.map(rankOf),
    lastPlay: o.lastPlay ?? (pile.length > 0 ? { player: hands.length - 1, count: 1 } : null),
  };
}

const claimMove = (claim: string, ...cards: Card[]): PaskahousuMove => ({ type: 'play', cards: sortCards(cards), claim });
const challenge: PaskahousuMove = { type: 'challenge' };
const accept: PaskahousuMove = { type: 'accept' };
const pickUp: PaskahousuMove = { type: 'pickUp' };

function ok(s: PaskahousuState, p: number, m: PaskahousuMove) {
  const r = paskahousu.apply(s, p, m);
  checkInvariants(paskahousu, r.state);
  return r;
}
const bad = (s: PaskahousuState, p: number, m: PaskahousuMove) => expect(() => paskahousu.apply(s, p, m)).toThrow(IllegalMoveError);
const has = (s: PaskahousuState, m: PaskahousuMove) => paskahousu.legalMoves(s, s.current).some((x) => JSON.stringify(x) === JSON.stringify(m));
const events = (r: { events: { type: string }[] }, type: string) => r.events.filter((e) => e.type === type);

describe('paskahousu valepaska: config', () => {
  it('bluffMode on merkkijono none|valepaska, oletus none; preset Valepaska', () => {
    expect(configSchema.properties.bluffMode.default).toBe('none');
    expect(resolveConfig<PaskahousuConfig>(configSchema, {}).bluffMode).toBe('none');
    expect(() => cfg({ bluffMode: 'foo' as never })).toThrow(ConfigError);
    expect(presets.find((p) => p.id === 'valepaska')?.config).toEqual({ bluffMode: 'valepaska' });
  });
  it('ei yhdisty pöytä- ja piilokortteihin', () => {
    expect(() => paskahousu.init(cfg({ faceDownTableCards: true }), 3, 1)).toThrow(ConfigError);
  });
});

describe('paskahousu valepaska: siirrot ja ilmoitukset', () => {
  it('tyhjään pöytään saa ilmoittaa minkä arvon tahansa; ei tryDeck-, challenge- eikä pickUp-siirtoa', () => {
    const s = bs();
    for (const c of '23456789TJQKA') expect(has(s, claimMove(c, '7H'))).toBe(true);
    expect(paskahousu.legalMoves(s, 0).some((m) => ['tryDeck', 'challenge', 'pickUp'].includes(m.type))).toBe(false);
    expect(paskahousu.legalMoves(bs({ withDeck: true }), 0).some((m) => m.type === 'tryDeck')).toBe(false);
  });
  it('ilmoituksen pitää olla laillinen edelliseen ilmoitukseen nähden, ei kortin oikeaan arvoon', () => {
    const s = bs({ pile: ['8H'] });
    s.current = 0;
    expect(has(s, claimMove('7', '7H'))).toBe(false);
    expect(has(s, claimMove('9', '7H'))).toBe(true);
    expect(has(s, claimMove('8', '7H'))).toBe(true);
    expect(has(s, claimMove('2', '9D'))).toBe(true);
    expect(has(s, claimMove('T', '9D'))).toBe(true);
    bad(s, 0, claimMove('5', '9D'));
  });
  it('vain samanarvoisia kortteja; useat kortit ilmoitetun arvon mukaan (multiCardMaxRank 7)', () => {
    const s = bs({ config: { multiCardMaxRank: 7 }, hands: [['7H', '7D', 'KS'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']] });
    expect(has(s, claimMove('6', '7H', '7D'))).toBe(true);
    expect(has(s, claimMove('K', '7H', '7D'))).toBe(false);
    expect(has(s, claimMove('K', '7H'))).toBe(true);
    bad(s, 0, claimMove('6', '7H', 'KS'));
  });
  it('kova kakkonen ilmoituksena: 2:n päälle vain 2', () => {
    const s = ok(bs(), 0, claimMove('2', '7H')).state;
    const plays = paskahousu.legalMoves(s, 1).filter((m) => m.type === 'play');
    expect(plays.length).toBeGreaterThan(0);
    expect(plays.every((m) => (m as { claim: string }).claim === '2')).toBe(true);
  });
  it('moveLabel', () => {
    expect(paskahousu.moveLabel!(claimMove('K', '7H'))).toContain('ilmoita kuningas');
    expect(paskahousu.moveLabel!(challenge)).toContain('Valetta');
    expect(paskahousu.moveLabel!(accept)).toContain('Hyväksy');
  });
});

describe('paskahousu valepaska: epäily', () => {
  it('onnistunut bluffi: valhe hyväksytään kun seuraava ei epäile', () => {
    const r1 = ok(bs(), 0, claimMove('K', '7H'));
    expect(r1.state.pile).toEqual(['7H']);
    expect(r1.state.claims).toEqual([13]);
    expect(r1.state.current).toBe(1);
    expect(r1.state.lastPlay).toEqual({ player: 0, count: 1 });
    expect(has(r1.state, challenge)).toBe(true);
    const r2 = ok(r1.state, 1, claimMove('A', '8C'));
    expect(r2.state.pile).toEqual(['7H', '8C']);
    expect(r2.state.claims).toEqual([13, 1]);
    expect(r2.state.lastPlay).toEqual({ player: 1, count: 1 });
    expect(r2.state.hands[0]).toEqual(sortCards(['9D', 'KS']));
  });
  it('kiinni jäänyt bluffi: valehtelija nostaa koko pinon, epäilijä aloittaa tyhjään pöytään', () => {
    const s = ok(bs(), 0, claimMove('K', '7H')).state;
    const r = ok(s, 1, challenge);
    expect(events(r, 'reveal')[0]).toMatchObject({ player: 0, cards: ['7H'], claim: 'K', lie: true });
    expect(r.state.pile).toEqual([]);
    expect(r.state.claims).toEqual([]);
    expect(r.state.hands[0]).toEqual(sortCards(['7H', '9D', 'KS']));
    expect(r.state.current).toBe(1);
    expect(r.state.lastPlay).toBeNull();
    expect(events(r, 'pickUp')[0]).toMatchObject({ player: 0, count: 1 });
  });
  it('väärä epäily: totuudenmukainen lyönti, epäilijä nostaa pinon ja vuoro siirtyy seuraavalle', () => {
    const s = ok(bs(), 0, claimMove('7', '7H')).state;
    const r = ok(s, 1, challenge);
    expect(events(r, 'reveal')[0]).toMatchObject({ player: 0, cards: ['7H'], claim: '7', lie: false });
    expect(r.state.hands[1]).toEqual(sortCards(['7H', '8C', 'QD', '3S']));
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(2);
  });
  it('monen kortin lyönti: kaikkien korttien pitää vastata ilmoitusta; vain viimeisin lyönti paljastuu ja koko pino nostetaan', () => {
    const mk = () => bs({ pile: ['4D'], hands: [['7H', '7D', 'KS'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']], lastPlay: { player: 2, count: 1 } });
    const s1 = ok(mk(), 0, claimMove('7', '7H', '7D')).state;
    expect(s1.lastPlay).toEqual({ player: 0, count: 2 });
    const r = ok(s1, 1, challenge);
    expect(events(r, 'reveal')[0]).toMatchObject({ cards: ['7D', '7H'], lie: false });
    expect(r.state.hands[1]).toHaveLength(3 + 3);
    const lie = ok(ok(mk(), 0, claimMove('6', '7H', '7D')).state, 1, challenge);
    expect(events(lie, 'reveal')[0]).toMatchObject({ lie: true });
    expect(lie.state.hands[0]).toHaveLength(1 + 3);
  });
  it('epäily ei ole mahdollinen ilman edellistä lyöntiä; muut eivät ole vuorossa', () => {
    const s = bs();
    bad(s, 0, challenge);
    expect(paskahousu.legalMoves(s, 1)).toEqual([]);
  });
  it('epäilemättä jättäminen sulkee epäilyn: seuraava voi epäillä vain uusinta lyöntiä', () => {
    const a = ok(bs(), 0, claimMove('K', '7H')).state;
    const b = ok(a, 1, claimMove('A', '8C')).state;
    const r = ok(b, 2, challenge);
    expect(events(r, 'reveal')[0]).toMatchObject({ player: 1, cards: ['8C'], claim: 'A', lie: true });
  });
  it('vapaaehtoinen nosto sulkee epäilyn ja tyhjentää ilmoitukset', () => {
    const s = ok(bs(), 0, claimMove('K', '7H')).state;
    const r = ok(s, 1, pickUp);
    expect(r.state.hands[1]).toHaveLength(4);
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(2);
    expect(r.state.claims).toEqual([]);
    expect(r.state.lastPlay).toBeNull();
  });
  it('apply ei muuta syötetilaa', () => {
    const s = ok(bs(), 0, claimMove('K', '7H')).state;
    const before = JSON.stringify(s);
    paskahousu.apply(s, 1, challenge);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('paskahousu valepaska: vuoron ulkopuolinen epäily (kaikki voivat epäillä)', () => {
  const four = (): Card[][] => [['7H', '9D', 'KS'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD'], ['6S', '6D', 'AC']];
  const turn = (s: PaskahousuState) => paskahousu.turnPlayers!(s);
  const act = (s: PaskahousuState) => paskahousu.activePlayers(s);

  it('lyönnin jälkeen kaikki muut kortilliset paitsi lyöjä ovat aktiivisia; vuoroa odotetaan vain seuraavalta', () => {
    const s = ok(bs({ hands: four() }), 0, claimMove('K', '7H')).state;
    expect(turn(s)).toEqual([1]);
    expect(act(s)).toEqual([1, 2, 3]);
    expect(paskahousu.legalMoves(s, 2)).toEqual([challenge]);
    expect(paskahousu.legalMoves(s, 3)).toEqual([challenge]);
    expect(paskahousu.legalMoves(s, 0)).toEqual([]);
    expect(paskahousu.view(s, 2).activePlayers).toEqual([1, 2, 3]);
  });
  it('ennen ensimmäistä lyöntiä tai nostoa ei epäilyikkunaa: vain vuorossa oleva', () => {
    const s = bs({ hands: four() });
    expect(act(s)).toEqual([0]);
    const r = ok(ok(s, 0, claimMove('K', '7H')).state, 1, pickUp);
    expect(act(r.state)).toEqual([2]);
    expect(paskahousu.legalMoves(r.state, 3)).toEqual([]);
  });
  it('kaksi pelaajaa: ei ketään vuoron ulkopuolista', () => {
    const s = ok(bs({ hands: [['7H', 'KS'], ['8C', 'QD']] }), 0, claimMove('K', '7H')).state;
    expect(act(s)).toEqual([1]);
  });
  it('vuoron ulkopuolinen epäily, valhe: valehtelija nostaa pinon ja epäilijä aloittaa tyhjään pöytään', () => {
    const s = ok(bs({ hands: four() }), 0, claimMove('K', '7H')).state;
    const r = ok(s, 2, challenge);
    expect(events(r, 'challenge')[0]).toMatchObject({ player: 2, target: 0, outOfTurn: true });
    expect(events(r, 'reveal')[0]).toMatchObject({ player: 0, cards: ['7H'], claim: 'K', lie: true });
    expect(r.state.hands[0]).toEqual(sortCards(['7H', '9D', 'KS']));
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(2);
    expect(r.state.lastPlay).toBeNull();
    expect(act(r.state)).toEqual([2]);
  });
  it('vuoron ulkopuolinen väärä epäily: epäilijä nostaa pinon, seuraavan pelaajan vuoro säilyy', () => {
    const s = ok(bs({ hands: four() }), 0, claimMove('7', '7H')).state;
    const r = ok(s, 3, challenge);
    expect(events(r, 'reveal')[0]).toMatchObject({ player: 0, lie: false });
    expect([...r.state.hands[3]].sort()).toEqual(['6D', '6S', '7H', 'AC']);
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(1);
    expect(r.state.hands[1]).toHaveLength(3);
    expect(act(r.state)).toEqual([1]);
  });
  it('vuorossa olevan oma väärä epäily toimii kuten ennen: vuoro siirtyy hänen jälkeensä', () => {
    const s = ok(bs({ hands: four() }), 0, claimMove('7', '7H')).state;
    const r = ok(s, 1, challenge);
    expect(events(r, 'challenge')[0]).toMatchObject({ player: 1, outOfTurn: false });
    expect(r.state.current).toBe(2);
  });
  it('seuraavan pelaajan siirto sulkee ikkunan: vanhaa lyöntiä ei voi enää epäillä, uutta voi', () => {
    const a = ok(bs({ hands: four() }), 0, claimMove('K', '7H')).state;
    const b = ok(a, 1, claimMove('A', '8C')).state;
    expect(act(b)).toEqual([2, 3, 0]);
    // pelaajan 3 epäily kohdistuu nyt vain pelaajan 1 lyöntiin
    const r = ok(b, 3, challenge);
    expect(events(r, 'reveal')[0]).toMatchObject({ player: 1, cards: ['8C'], claim: 'A', lie: true });
    expect(r.state.hands[0]).toHaveLength(2);
  });
  it('seuraavan nosto sulkee ikkunan', () => {
    const a = ok(bs({ hands: four() }), 0, claimMove('K', '7H')).state;
    const b = ok(a, 1, pickUp).state;
    expect(paskahousu.legalMoves(b, 2)).not.toContainEqual(challenge);
    bad(b, 3, challenge);
    bad(b, 0, challenge);
  });
  it('myöhässä tullut epäily hylätään laittomana: ensimmäinen epäily ratkaisee', () => {
    const a = ok(bs({ hands: four() }), 0, claimMove('K', '7H')).state;
    const first = ok(a, 2, challenge).state;
    bad(first, 3, challenge); // ikkuna on sulkeutunut
    bad(first, 1, challenge);
    expect(paskahousu.legalMoves(first, 3)).toEqual([]);
  });
  it('lyöjä ei voi epäillä omaa lyöntiään; ulkona olevat ja kortittomat eivät voi epäillä', () => {
    const a = ok(bs({ hands: four() }), 0, claimMove('K', '7H')).state;
    bad(a, 0, challenge);
    const outS: PaskahousuState = { ...a, out: [false, false, true, false], hands: [a.hands[0], a.hands[1], [], a.hands[3]] };
    expect(act(outS)).toEqual([1, 3]);
    bad(outS, 2, challenge);
  });
  it('viimeisen kortin lyöjä ei voi epäillä, mutta muut voivat; ulos vasta kun epäily on ohi', () => {
    const hands = [['7H'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD'], ['6S', '6D', 'AC']];
    const s = ok(bs({ hands }), 0, claimMove('K', '7H')).state;
    expect(s.pendingOut).toBe(0);
    expect(act(s)).toEqual([1, 2, 3]);
    // vuoron ulkopuolinen oikea epäily: lyöjä palaa peliin
    const c = ok(s, 2, challenge);
    expect(c.state.out[0]).toBe(false);
    expect(c.state.pendingOut).toBeNull();
    expect(c.state.hands[0]).toEqual(['7H']);
    expect(c.state.current).toBe(2);
    // vuoron ulkopuolinen väärä epäily: lyöjä ulos
    const t = ok(bs({ hands }), 0, claimMove('7', '7H')).state;
    const w = ok(t, 3, challenge);
    expect(w.state.out[0]).toBe(true);
    expect(w.state.finishOrder).toEqual([0]);
    expect(w.state.current).toBe(1);
    expect(w.state.hands[3]).toHaveLength(4);
  });
  it('kaatoilmoitus: kaikki voivat epäillä, mutta vain seuraava voi hyväksyä', () => {
    const hands = [['7H', 'TD', 'KS'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD'], ['6S', '6D', 'AC']];
    const mk = () => bs({ pile: ['5D'], hands, lastPlay: { player: 3, count: 1 } });
    const s = ok(mk(), 0, claimMove('T', 'TD')).state;
    expect(s.burnPending).toBe(true);
    expect(paskahousu.legalMoves(s, 1)).toEqual([challenge, accept]);
    expect(paskahousu.legalMoves(s, 2)).toEqual([challenge]);
    expect(paskahousu.legalMoves(s, 3)).toEqual([challenge]);
    bad(s, 2, accept);
    // vuoron ulkopuolinen oikea epäily: kaato ei toteudu, epäilijä nostaa pinon kaatajan kanssa
    const r = ok(s, 2, challenge);
    expect(events(r, 'burn')).toHaveLength(0);
    expect(r.state.hands[2]).toEqual(sortCards(['4H', '5C', 'JD', '5D', 'TD']));
    expect(r.state.burnPending).toBe(false);
    expect(r.state.current).toBe(1);
    // vuoron ulkopuolinen epäily valekaatajaan
    const lie = ok(ok(mk(), 0, claimMove('T', '7H')).state, 3, challenge);
    expect(lie.state.hands[0]).toEqual(sortCards(['7H', '5D', 'TD', 'KS']));
    expect(lie.state.current).toBe(3);
    // hyväksyntä sulkee ikkunan
    const acc = ok(s, 1, accept);
    expect(act(acc.state)).toEqual([0]);
    expect(events(acc, 'burn')).toHaveLength(1);
  });
  it('kuollut pino (ilmoitettu 10 tyhjään pöytään) on epäiltävissä vuoron ulkopuolelta', () => {
    const s = ok(bs({ hands: four() }), 0, claimMove('T', '7H')).state;
    expect(s.dead).toBe(true);
    expect(act(s)).toEqual([1, 2, 3]);
    const r = ok(s, 3, challenge);
    expect(r.state.dead).toBe(false);
    expect(r.state.hands[0]).toContain('7H');
    expect(r.state.current).toBe(3);
  });
  it('clientView: epäilypainike näkyy kaikille oikeutetuille, ei lyöjälle eikä katsojalle; ei piilotietoa', () => {
    const s = ok(bs({ hands: four() }), 0, claimMove('K', '7H')).state;
    const lm = (v: 0 | 1 | 2 | 3 | 'spectator') => clientView(paskahousu, s, v).legalMoves.map((m) => m.move.type);
    expect(lm(1)).toContain('challenge');
    expect(lm(2)).toEqual(['challenge']);
    expect(lm(3)).toEqual(['challenge']);
    expect(lm(0)).toEqual([]);
    expect(lm('spectator')).toEqual([]);
    expect(clientView(paskahousu, s, 2).legalMoves[0].label).toContain('Valetta');
    for (const v of [1, 2, 3, 'spectator'] as const) {
      const view = clientView(paskahousu, s, v);
      expect(JSON.stringify(view)).not.toContain('7H'); // lyödyn kortin arvo ei näy kenellekään ennen paljastusta
      expect(view.status).toContain('epäillä');
    }
  });
  it('epäilyn mahdollisuus ei paljasta mitään: sama näkymä rehelliselle lyönnille ja valheelle', () => {
    const t = ok(bs({ hands: four() }), 0, claimMove('7', '7H')).state;
    const l = ok(bs({ hands: four() }), 0, claimMove('K', '7H')).state;
    for (const v of [2, 3] as const) {
      const a = clientView(paskahousu, t, v);
      const b = clientView(paskahousu, l, v);
      expect(a.legalMoves).toEqual(b.legalMoves);
      expect(a.piles).toEqual(b.piles);
      expect(a.players).toEqual(b.players);
    }
  });
  it('korttien säilyvyys vuoron ulkopuolisissa epäilyissä satunnaisesti (kaikki aktiiviset pelaajat arvotaan)', () => {
    for (let seed = 1; seed <= 15; seed++) {
      let s = paskahousu.init(cfg(), 4, seed);
      let x = seed * 104729;
      const pick = (n: number): number => {
        x = (Math.imul(x, 1103515245) + 12345) >>> 0;
        return (x >>> 8) % n;
      };
      let guard = 0;
      let offTurnMoves = 0;
      while (s.phase !== 'finished' && guard++ < 8000) {
        const off = paskahousu.activePlayers(s).filter((p) => p !== s.current);
        const p = off.length > 0 && pick(3) === 0 ? off[pick(off.length)] : s.current;
        const ms = paskahousu.legalMoves(s, p);
        const m = p === s.current ? bluffChoose(ms, pick) : ms[0];
        if (p !== s.current) offTurnMoves++;
        s = ok(s, p, m).state;
      }
      expect(s.phase).toBe('finished');
      expect(offTurnMoves).toBeGreaterThan(0);
    }
  });
});

describe('paskahousu valepaska: kaato', () => {
  const hands = (): Card[][] => [['7H', 'TD', 'KS'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']];
  const burnSetup = () => bs({ pile: ['5D'], hands: hands() });
  it('ilmoitettu 10 3–9:n päälle jää odottamaan epäilyä (vain challenge/accept)', () => {
    const r = ok(burnSetup(), 0, claimMove('T', 'TD'));
    expect(r.state.burnPending).toBe(true);
    expect(r.state.pile).toHaveLength(2);
    expect(r.state.current).toBe(1);
    expect(events(r, 'burn')).toHaveLength(0);
    expect(paskahousu.legalMoves(r.state, 1)).toEqual([challenge, accept]);
    expect(paskahousu.view(r.state, 1).status).toContain('epäile');
  });
  it('hyväksytty kaato: pino poistetaan piilossa ja kaataja jatkaa', () => {
    const r1 = ok(burnSetup(), 0, claimMove('T', '7H'));
    const r2 = ok(r1.state, 1, accept);
    expect(events(r2, 'burn')[0]).toMatchObject({ player: 0, count: 2 });
    expect(r2.state.pile).toEqual([]);
    expect(r2.state.removed).toHaveLength(52 - 9 - 1 + 2);
    expect(r2.state.current).toBe(0);
    expect(r2.state.burnPending).toBe(false);
    expect(r2.state.claims).toEqual([]);
    expect(JSON.stringify(paskahousu.view(r2.state, 'spectator'))).not.toMatch(/7H|5D/);
  });
  it('kaato epäilty ja valhe: kaato ei toteudu, valekaataja nostaa pinon, epäilijä aloittaa', () => {
    const r1 = ok(burnSetup(), 0, claimMove('T', '7H'));
    const removedBefore = r1.state.removed.length;
    const r2 = ok(r1.state, 1, challenge);
    expect(events(r2, 'burn')).toHaveLength(0);
    expect(r2.state.hands[0]).toEqual(sortCards(['7H', '5D', 'TD', 'KS']));
    expect(r2.state.current).toBe(1);
    expect(r2.state.removed).toHaveLength(removedBefore);
  });
  it('kaato epäilty ja tosi: epäilijä nostaa pinon kaatajan kanssa', () => {
    const r1 = ok(burnSetup(), 0, claimMove('T', 'TD'));
    const r2 = ok(r1.state, 1, challenge);
    expect(r2.state.hands[1]).toEqual(sortCards(['8C', 'QD', '3S', '5D', 'TD']));
    expect(r2.state.current).toBe(2);
  });
  it('ilmoitettu ässä kuvakortin päälle odottaa epäilyä; ässä 3–9:n päälle ei kaada', () => {
    const k = bs({ pile: ['KD'], hands: [['AS', '9D', '3S'], ['8C', 'QD', '3H'], ['4H', '5C', 'JD']] });
    expect(ok(k, 0, claimMove('A', 'AS')).state.burnPending).toBe(true);
    const low = bs({ pile: ['5D'], hands: [['AS', '9D', '3S'], ['8C', 'QD', '3H'], ['4H', '5C', 'JD']] });
    // strictBurners: ässää ei saa ilmoittaa 3–9:n päälle
    expect(() => paskahousu.apply(low, 0, claimMove('A', 'AS'))).toThrow();
    const old = bs({ config: { strictBurners: false }, pile: ['5D'], hands: [['AS', '9D', '3S'], ['8C', 'QD', '3H'], ['4H', '5C', 'JD']] });
    expect(ok(old, 0, claimMove('A', 'AS')).state.burnPending).toBe(false);
  });
  it('ilmoitettu 10 tyhjään pöytään = kuollut pino: seuraava voi vain nostaa tai epäillä', () => {
    const r = ok(bs(), 0, claimMove('T', '7H'));
    expect(r.state.dead).toBe(true);
    expect(r.state.burnPending).toBe(false);
    expect(paskahousu.legalMoves(r.state, 1).map((m) => m.type).sort()).toEqual(['challenge', 'pickUp']);
    const c = ok(r.state, 1, challenge);
    expect(c.state.dead).toBe(false);
    expect(c.state.current).toBe(1);
    expect(c.state.hands[0]).toContain('7H');
  });
  it('neljä samaa ilmoitettua (fourOfKindBurns) odottaa epäilyä', () => {
    const s = bs({
      config: { fourOfKindBurns: true, multiCardMaxRank: 15 },
      pile: ['9H', '9S'],
      hands: [['2H', '2D', 'KS'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']],
    });
    const r = ok(s, 0, claimMove('9', '2H', '2D'));
    expect(r.state.burnPending).toBe(true);
  });
});

describe('paskahousu valepaska: viimeinen kortti', () => {
  const last = (): PaskahousuState => bs({ hands: [['7H'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']] });
  it('ulospääsy vasta kun epäily on ohi, eikä se paljasta totuutta', () => {
    const t = ok(last(), 0, claimMove('7', '7H'));
    const l = ok(last(), 0, claimMove('K', '7H'));
    expect(t.state.out[0]).toBe(false);
    expect(t.state.pendingOut).toBe(0);
    expect(l.state.out[0]).toBe(false);
    for (const viewer of [1, 2, 'spectator'] as const) {
      const vt = paskahousu.view(t.state, viewer);
      const vl = paskahousu.view(l.state, viewer);
      expect(vl.players).toEqual(vt.players);
      expect(vl.piles).toEqual(vt.piles);
    }
  });
  it('ei epäilyä: ulos; väärä epäily: ulos ja epäilijä nostaa; oikea epäily: lyöjä palaa peliin', () => {
    const t = ok(last(), 0, claimMove('7', '7H')).state;
    const n = ok(t, 1, claimMove('K', '8C'));
    expect(n.state.out[0]).toBe(true);
    expect(n.state.finishOrder).toEqual([0]);
    expect(events(n, 'out')).toHaveLength(1);
    const w = ok(t, 1, challenge);
    expect(w.state.out[0]).toBe(true);
    expect(w.state.current).toBe(2);
    const l = ok(last(), 0, claimMove('K', '7H')).state;
    const c = ok(l, 1, challenge);
    expect(c.state.out[0]).toBe(false);
    expect(c.state.pendingOut).toBeNull();
    expect(c.state.hands[0]).toEqual(['7H']);
    expect(c.state.current).toBe(1);
  });
  it('kaksi pelaajaa: ei epäilyä päättää pelin, kiinni jäänyt valhe ei; väärä epäily päättää', () => {
    const two = (): PaskahousuState => bs({ hands: [['7H'], ['8C', 'QD']] });
    const s = ok(two(), 0, claimMove('K', '7H')).state;
    expect(s.phase).toBe('playing');
    const caught = ok(s, 1, challenge);
    expect(caught.state.phase).toBe('playing');
    expect(caught.state.hands[0]).toEqual(['7H']);
    const done = ok(s, 1, pickUp);
    expect(done.state.phase).toBe('finished');
    expect(done.state.result?.losers).toEqual([1]);
    const wrong = ok(ok(two(), 0, claimMove('7', '7H')).state, 1, challenge);
    expect(wrong.state.phase).toBe('finished');
    expect(wrong.state.result?.winners).toEqual([0]);
  });
  it('viimeisen kortin kaatoilmoitus: hyväksyntä vie kaataja ulos', () => {
    const s = bs({ pile: ['5D'], hands: [['TD'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']] });
    const r1 = ok(s, 0, claimMove('T', 'TD'));
    expect(r1.state.pendingOut).toBe(0);
    const r2 = ok(r1.state, 1, accept);
    expect(r2.state.out[0]).toBe(true);
    expect(r2.state.current).toBe(1);
  });
  it('käden täydennys pakasta säilyy: ei ulos ennen pakan loppua', () => {
    const s = bs({ withDeck: true, deckTop: ['2C', '2D'], hands: [['7H'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']] });
    const r = ok(s, 0, claimMove('9', '7H'));
    expect(r.state.hands[0]).toHaveLength(5);
    expect(r.state.pendingOut).toBeNull();
  });
});

// Satunnainen mutta päättyvä valinta: suosii lyöntejä, epäilee silloin tällöin.
function bluffChoose(moves: PaskahousuMove[], pick: (n: number) => number): PaskahousuMove {
  const plays = moves.filter((m) => m.type === 'play');
  const ch = moves.find((m) => m.type === 'challenge');
  const ac = moves.find((m) => m.type === 'accept');
  if (ac && ch) return pick(2) === 0 ? ch : ac;
  if (ch && pick(5) === 0) return ch;
  if (plays.length > 0 && pick(10) !== 0) return plays[pick(plays.length)];
  return moves[pick(moves.length)];
}

describe('paskahousu valepaska: piilotieto', () => {
  it('view ei vuoda pinon eikä poistettujen kortteja kenellekään', () => {
    let s = bs({ pile: ['5D'], hands: [['7H', 'TD', 'KS'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']] });
    expect(s.removed).toContain('2S');
    s = ok(s, 0, claimMove('K', '7H')).state;
    for (const viewer of [0, 1, 2, 'spectator'] as const) {
      const v = paskahousu.view(s, viewer);
      const pile = v.piles.find((p) => p.id === 'pile')!;
      expect(pile.cards).toEqual([]);
      expect(pile.count).toBe(2);
      expect(v.piles.find((p) => p.id === 'removed')!.cards).toEqual([]);
      expect(v.claimed).toBe('K');
      expect(v.claimedCount).toBe(1);
      expect(JSON.stringify(v)).not.toMatch(/7H|5D|2S/);
    }
  });
  it('play-tapahtuma ei sisällä kortteja, vain määrän ja ilmoituksen', () => {
    const r = ok(bs(), 0, claimMove('K', '7H'));
    const play = events(r, 'play')[0] as unknown as Record<string, unknown>;
    expect(play).toMatchObject({ player: 0, count: 1, claim: 'K', faceDown: true });
    expect(play.cards).toBeUndefined();
    expect(JSON.stringify(r.events)).not.toContain('7H');
  });
  it('satunnaispeleissä pino/poistetut eivät vuoda näkymiin eikä julkisiin tapahtumiin ennen paljastusta', () => {
    let leaks = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let s = paskahousu.init(cfg(), 3, seed);
      let guard = 0;
      let x = seed * 7919;
      const pick = (n: number): number => {
        x = (Math.imul(x, 1103515245) + 12345) >>> 0;
        return (x >>> 8) % n;
      };
      while (s.phase !== 'finished' && guard++ < 6000) {
        const hidden = new Set([...s.pile, ...s.removed].filter((c) => c !== s.starter?.card)); // aloituskortti on julkinen
        for (const viewer of [0, 1, 2, 'spectator'] as const) {
          const v = paskahousu.view(s, viewer);
          for (const p of v.piles) for (const c of p.cards) if (hidden.has(c)) leaks++;
          v.players.forEach((p, i) => {
            // omassa kädessä kortti saa olla (esim. valehtelijan oma kortti on pinossa, ei kädessä); muiden käsissä ei.
            if (viewer !== i) for (const c of p.hand ?? []) if (hidden.has(c)) leaks++;
          });
        }
        const r = paskahousu.apply(s, s.current, bluffChoose(paskahousu.legalMoves(s, s.current), pick));
        for (const e of r.events) {
          if (e.visibleTo !== undefined || e.type === 'reveal' || e.type === 'challenge' || e.type === 'starter') continue;
          if (e.cards !== undefined || e.card !== undefined) leaks++;
        }
        s = r.state;
      }
      expect(s.phase).toBe('finished');
    }
    expect(leaks).toBe(0);
  });
});

describe('paskahousu valepaska: property-testit', () => {
  const run = (c: Partial<PaskahousuConfig>, counts: number[], games: number) =>
    runPlayouts(paskahousu, cfg(c), counts, games, { choose: bluffChoose as never });
  for (const n of [2, 3, 4, 6, 8]) {
    it(`oletuksilla, ${n} pelaajaa: korttien säilyvyys, ei-tyhjät siirrot, päättyminen, replay`, () => {
      run({}, [n], 12);
    }, 60000);
  }
  const variants: [string, Partial<PaskahousuConfig>][] = [
    ['6 korttia', { handSize: 6 }],
    ['ässä ylin', { aceIsHigh14: true }],
    ['pehmeä kakkonen', { hardTwo: false }],
    ['kakkosen päälle mikä tahansa', { anyOnTwo: true }],
    ['neljä samaa kaataa', { fourOfKindBurns: true, multiCardMaxRank: 15 }],
  ];
  for (const [name, o] of variants) {
    it(`satunnaispelit: ${name}`, () => {
      run(o, [2, 3, 5], 8);
    }, 60000);
  }
  it('preset Valepaska pelataan loppuun', () => {
    run(presets.find((p) => p.id === 'valepaska')!.config, [3, 4], 10);
  }, 60000);
});

describe('valepaska: autoMove-vihje (kaadon automaattinen accept)', () => {
  it('vihje vain kun kaato odottaa epäilyä: accept vuorossa olevalle, viive 4 s', () => {
    const plain = bs({ pile: ['3C'], claims: [3], lastPlay: { player: 0, count: 1 }, current: 1 });
    expect(paskahousu.autoMove!(plain)).toBeNull();
    const burn = { ...plain, burnPending: true };
    expect(paskahousu.autoMove!(burn)).toEqual({ move: { type: 'accept' }, seat: 1, delayMs: 4000 });
    // Vihjeen siirto on laillinen ja ratkaisee kaadon kuten käsin tehty accept.
    const r = paskahousu.apply(burn, 1, paskahousu.autoMove!(burn)!.move);
    expect(r.state.burnPending).toBe(false);
    expect(r.events.some((e) => e.type === 'burn')).toBe(true);
    // Epäily vie vihjeen pois (tila ei ole enää burnPending).
    const ch = paskahousu.apply(burn, 2, { type: 'challenge' });
    expect(paskahousu.autoMove!(ch.state)).toBeNull();
  });

  it('ei vihjettä ilman valepaskaa', () => {
    const s = paskahousu.init(resolveConfig<PaskahousuConfig>(configSchema, {}), 3, 1);
    expect(paskahousu.autoMove!(s)).toBeNull();
  });
});

describe('paskahousu valepaska 15.10.: ilmoitetun arvon rajoitukset', () => {
  const hands: Card[][] = [['9H', '9D', 'TH', 'TD'], ['8C', 'QD', '3S'], ['4H', '5C', 'JD']];
  it('oletuksella K asti useita; ilmoitus 10 tai kaatava A vain yhdellä kortilla', () => {
    const s = bs({ hands });
    expect(has(s, claimMove('K', '9H', '9D'))).toBe(true);
    expect(has(s, claimMove('T', 'TH', 'TD'))).toBe(false);
    expect(has(s, claimMove('T', 'TH'))).toBe(true);
    expect(has(s, claimMove('T', '9H', '9D'))).toBe(false);
    expect(has(s, claimMove('A', '9H', '9D'))).toBe(false);
    expect(has(s, claimMove('A', '9H'))).toBe(true);
  });
  it('kaatoSingle=false palauttaa useat 10/A-ilmoitukset', () => {
    const s = bs({ config: { kaatoSingle: false, multiCardMaxRank: 15 }, hands });
    expect(has(s, claimMove('T', 'TH', 'TD'))).toBe(true);
    expect(has(s, claimMove('A', '9H', '9D'))).toBe(true);
  });
  it('kakkosen ilmoitus yksitellen (twoSingle), twoSingle=false + raja 15 sallii useat', () => {
    const s = bs({ config: { multiCardMaxRank: 15 }, hands });
    expect(has(s, claimMove('2', '9H', '9D'))).toBe(false);
    expect(has(s, claimMove('2', '9H'))).toBe(true);
    const t = bs({ config: { multiCardMaxRank: 15, twoSingle: false }, hands });
    expect(has(t, claimMove('2', '9H', '9D'))).toBe(true);
  });
});
