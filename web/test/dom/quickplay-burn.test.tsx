// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { RULE_POPUPS_OFF_KEY } from '../../src/game/ruleHints.ts';
import { setLocale } from '../../src/i18n/index.ts';
import { ServerError } from '../../src/net/connection.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1',
  number: 7,
  status: 'playing',
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
    { index: 2, user: null, isBot: true, connected: true, botAvatarId: 'tesla' },
  ],
});

const pl = (cards: string[]) => ({ move: { type: 'play', cards }, label: `Pelaa ${cards.join(' ')}` });
const PICKUP = { move: { type: 'pickUp' }, label: 'Nosta pino' };
const ILLEGAL_RULE = { key: 'eng.rule.paskahousu.lowerRank', params: { topRank: '9', cardRank: '7' } };
const rejectIllegal = async (): Promise<never> => { throw new ServerError('illegal_move', 'x', ILLEGAL_RULE); };

async function open(h: Harness, v: ReturnType<typeof view>, seq = 4) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq, view: v, turn: { activeSeats: v.activePlayers, deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  h.skipAnimations();
}
const handCard = (c: string): HTMLElement => document.querySelector(`.hand [data-card="${c}"]`) as HTMLElement;
const moveReq = (h: Harness) => h.requests.filter((r) => r.type === 'game.move');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  setLocale('fi');
});

describe('Pikalyönti: valitut samanarvoiset kortit kerralla', () => {
  const v = (hand: string[], legalMoves: ReturnType<typeof pl>[]) => view({ players: [{ handCount: hand.length, hand }, { handCount: 3 }, { handCount: 3 }], legalMoves });

  it('kaksi seiskaa valitaan ja tuplaklikkaus viimeiseen lyö molemmat', async () => {
    const h = makeHarness();
    await open(h, v(['7H', '7S', 'KD'], [pl(['7H']), pl(['7S']), pl(['7H', '7S']), pl(['KD'])]));
    const user = userEvent.setup();
    await user.click(handCard('7H'));
    await user.dblClick(handCard('7S'));
    const reqs = moveReq(h);
    expect(reqs).toHaveLength(1);
    expect((reqs[0] as { move: unknown }).move).toEqual({ type: 'play', cards: ['7H', '7S'] });
  });

  it('eriarvoisen kortin valinta poistaa aiemmat valinnat', async () => {
    const h = makeHarness();
    await open(h, v(['7H', '7S', 'KD'], [pl(['7H']), pl(['7S']), pl(['7H', '7S']), pl(['KD'])]));
    const user = userEvent.setup();
    await user.click(handCard('7H'));
    await user.click(handCard('7S'));
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'true');
    expect(handCard('7S')).toHaveAttribute('aria-pressed', 'true');
    await user.click(handCard('KD'));
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'false');
    expect(handCard('7S')).toHaveAttribute('aria-pressed', 'false');
    expect(handCard('KD')).toHaveAttribute('aria-pressed', 'true');
  });

  it('punainen ja musta kakkonen eivät ole samaa arvoa: laillisten siirtojen perusteella vain yksi kerrallaan', async () => {
    const h = makeHarness();
    await open(h, v(['2H', '2S'], [pl(['2H']), pl(['2S'])]));
    const user = userEvent.setup();
    await user.click(handCard('2H'));
    await user.click(handCard('2S'));
    expect(handCard('2H')).toHaveAttribute('aria-pressed', 'false');
    expect(handCard('2S')).toHaveAttribute('aria-pressed', 'true');
    await user.dblClick(handCard('2S'));
    expect((moveReq(h)[0] as { move: unknown }).move).toEqual({ type: 'play', cards: ['2S'] });
  });

  it('yhden kortin tuplaklikkaus lyö kortin kuten ennen', async () => {
    const h = makeHarness();
    await open(h, v(['7H', 'KD'], [pl(['7H']), pl(['KD'])]));
    const user = userEvent.setup();
    await user.dblClick(handCard('KD'));
    expect((moveReq(h)[0] as { move: unknown }).move).toEqual({ type: 'play', cards: ['KD'] });
  });
});

describe('Liukuvalinta', () => {
  const v = (hand: string[], legalMoves: ReturnType<typeof pl>[], active = [0]) => view({ activePlayers: active, players: [{ handCount: hand.length, hand }, { handCount: 3 }, { handCount: 3 }], legalMoves });
  const sevens = [pl(['7H']), pl(['7S']), pl(['7D']), pl(['7H', '7S']), pl(['7S', '7D']), pl(['7H', '7D']), pl(['7H', '7S', '7D']), pl(['KD'])];
  const slide = (cards: string[]): void => {
    fireEvent.pointerDown(handCard(cards[0]), { button: 0 });
    for (const c of cards.slice(1)) fireEvent.pointerMove(handCard(c));
  };

  it('liuku kolmen seiskan yli lyö ne kerralla; liukuman aikana kortit korostuvat', async () => {
    const h = makeHarness();
    await open(h, v(['7H', '7S', '7D', 'KD'], sevens));
    slide(['7H', '7S', '7D']);
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'true');
    expect(handCard('7D')).toHaveAttribute('aria-pressed', 'true');
    expect(moveReq(h)).toHaveLength(0);
    fireEvent.pointerUp(handCard('7D'));
    const reqs = moveReq(h);
    expect(reqs).toHaveLength(1);
    expect((reqs[0] as { move: unknown }).move).toEqual({ type: 'play', cards: ['7H', '7S', '7D'] });
  });

  it('eriarvoinen kortti ohitetaan liukumassa', async () => {
    const h = makeHarness();
    await open(h, v(['7H', 'KD', '7S', '7D'], sevens));
    slide(['7H', 'KD', '7S']);
    expect(handCard('KD')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.pointerUp(handCard('7S'));
    expect((moveReq(h)[0] as { move: unknown }).move).toEqual({ type: 'play', cards: ['7H', '7S'] });
  });

  it('pelkkä klikkaus (ei liukumaa) valitsee kuten ennen eikä lyö', async () => {
    const h = makeHarness({ request: rejectIllegal });
    await open(h, v(['7H', '7S', '7D', 'KD'], sevens));
    const user = userEvent.setup();
    await user.click(handCard('7H'));
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'true');
    expect(moveReq(h)).toHaveLength(0);
    expect(screen.queryByTestId('rule-popup')).toBeNull();
  });

  it('tuplaklikkaus toimii edelleen', async () => {
    const h = makeHarness();
    await open(h, v(['7H', '7S', '7D', 'KD'], sevens));
    const user = userEvent.setup();
    await user.dblClick(handCard('KD'));
    expect((moveReq(h)[0] as { move: unknown }).move).toEqual({ type: 'play', cards: ['KD'] });
  });

  it('laiton joukko jää valituksi ja näyttää sääntö-toastin', async () => {
    const h = makeHarness({ request: rejectIllegal });
    await open(h, v(['7H', '7S', 'KD'], [pl(['7H']), pl(['7S']), pl(['7H', '7S', '7D']), pl(['KD'])]));
    slide(['7H', '7S']);
    fireEvent.pointerUp(handCard('7S'));
    expect(moveReq(h)).toHaveLength(1);
    expect((moveReq(h)[0] as { move: unknown }).move).toEqual({ type: 'play', cards: ['7H', '7S'] });
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'true');
    expect(handCard('7S')).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByTestId('rule-popup')).toHaveTextContent('pienempää korttia');
  });

  it('laiton joukko ei näytä sääntö-toastia, kun sääntö-popupit ovat pois päältä', async () => {
    localStorage.setItem(RULE_POPUPS_OFF_KEY, '1');
    const h = makeHarness({ request: rejectIllegal });
    await open(h, v(['7H', '7S', 'KD'], [pl(['7H']), pl(['7S']), pl(['7H', '7S', '7D']), pl(['KD'])]));
    slide(['7H', '7S']);
    fireEvent.pointerUp(handCard('7S'));
    await act(async () => {});
    expect(moveReq(h)).toHaveLength(1);
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'true');
    expect(handCard('7S')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('rule-popup')).toBeNull();
  });

  it('mustat kakkoset yksitellen: liukuma ei lisää toista eikä lyö mitään', async () => {
    const h = makeHarness();
    await open(h, v(['2S', '2C', '7H'], [pl(['2S']), pl(['2C']), pl(['7H']), pl(['7H', '7S'])]));
    slide(['2S', '2C']);
    fireEvent.pointerUp(handCard('2C'));
    expect(moveReq(h)).toHaveLength(0);
  });

  it('ei käytössä, kun ei ole oma vuoro', async () => {
    const h = makeHarness();
    await open(h, v(['7H', '7S', 'KD'], sevens, [1]));
    slide(['7H', '7S']);
    fireEvent.pointerUp(handCard('7S'));
    expect(moveReq(h)).toHaveLength(0);
    expect(document.querySelector('.hand[data-swipe]')).toBeNull();
  });

  it('pointercancel peruu liukuman', async () => {
    const h = makeHarness();
    await open(h, v(['7H', '7S', 'KD'], sevens));
    slide(['7H', '7S']);
    fireEvent.pointerCancel(handCard('7S'));
    expect(moveReq(h)).toHaveLength(0);
    expect(handCard('7S')).toHaveAttribute('aria-pressed', 'false');
  });

  it('käsialueella on touch-action-merkki kun liukuvalinta on käytössä', async () => {
    const h = makeHarness();
    await open(h, v(['7H', '7S'], sevens));
    expect(document.querySelector('.hand[data-swipe]')).not.toBeNull();
  });
});

describe('Pinon nosto klikkaamalla', () => {
  const pv = (legalMoves: unknown[], active = [0]) =>
    view({
      activePlayers: active,
      players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 3 }],
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards: ['4H', '9S'], count: 2 },
        { id: 'removed', label: 'Poistetut', cards: [], count: 0 },
      ],
      legalMoves: legalMoves as never,
    });

  it('pino on painike kun nosto on laillinen ja klikkaus nostaa sen', async () => {
    const h = makeHarness();
    await open(h, pv([PICKUP, pl(['KD'])]));
    const user = userEvent.setup();
    const pile = document.querySelector('.pile-cards.pickable') as HTMLElement;
    expect(pile).toHaveAttribute('role', 'button');
    expect(pile.className).toContain('pickable');
    await user.click(pile);
    expect((moveReq(h)[0] as { move: unknown }).move).toEqual({ type: 'pickUp' });
  });

  it('ei painike, jos nosto ei ole laillinen tai ei ole oma vuoro', async () => {
    const h = makeHarness();
    await open(h, pv([pl(['KD'])]));
    expect(document.querySelector('.pile-cards.pickable')).toBeNull();
  });

  it('ei painike toisen pelaajan vuorolla', async () => {
    const h = makeHarness();
    await open(h, pv([], [1]));
    expect(document.querySelector('.pile-cards.pickable')).toBeNull();
  });
});

describe('Vastustajien kädet viuhkana', () => {
  const width = (seat: number): number => Number((document.querySelector(`[data-seat="${seat}"] .seat-hand`) as HTMLElement).dataset.fanWidth);
  const cards = (seat: number): number => document.querySelectorAll(`[data-seat="${seat}"] .seat-hand .fan-card`).length;

  it('viuhkan leveys kasvaa korttimäärän mukana, kortit ovat selkäpuoli ylöspäin, ja leveys rajautuu', async () => {
    const h = makeHarness();
    await open(h, view({ players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 13 }] }));
    expect(cards(1)).toBe(3);
    expect(cards(2)).toBe(13);
    expect(width(2)).toBeGreaterThan(width(1));
    const w13 = width(2);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: view({ players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 20 }] }), turn: { activeSeats: [0], deadline: null } });
    // Viuhka kasvaa vasta, kun lentävät kortit ovat perillä.
    expect(cards(2)).toBeLessThan(20);
    await waitFor(() => expect(cards(2)).toBe(20), { timeout: 3000 });
    expect(width(2)).toBeCloseTo(w13, 5);
    expect(document.querySelector('[data-seat="2"] .seat-hand img')?.getAttribute('src')).toContain('back');
  });

  it('viuhka päivittyy kun kortteja lähtee', async () => {
    const h = makeHarness();
    await open(h, view({ players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 5 }, { handCount: 3 }] }));
    expect(cards(1)).toBe(5);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: view({ players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 3 }] }), turn: { activeSeats: [0], deadline: null } });
    expect(cards(1)).toBe(3);
  });
});

describe('Paskahousun kaatosarja (kaatoanimaatiot.md)', () => {
  const pre = () =>
    view({
      players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 3 }],
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards: ['4H', '6H'], count: 2 },
        { id: 'removed', label: 'Poistetut', cards: [], count: 0 },
      ],
    });
  const post = () =>
    view({
      players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 3 }],
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards: [], count: 0 },
        { id: 'removed', label: 'Poistetut', cards: [], count: 3 },
      ],
    });
  const burnEvents = [{ type: 'play', player: 1, cards: ['TH'] }, { type: 'burn', player: 1, count: 3 }];

  function stubAudio() {
    const created: number[] = [];
    class FakeAudio {
      state = 'running';
      currentTime = 0;
      sampleRate = 8000;
      destination = {};
      constructor() {
        created.push(1);
      }
      resume() { return Promise.resolve(); }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 }, connect() {} }; }
      createBuffer(_c: number, len: number) { return { getChannelData: () => new Float32Array(len) }; }
      createBufferSource() { return { buffer: null, connect() {}, start() {} }; }
      createBiquadFilter() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
      createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    }
    vi.stubGlobal('AudioContext', FakeAudio);
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudio;
    return created;
  }

  const pushBurn = (h: Harness): void => {
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: burnEvents } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: post(), turn: { activeSeats: [2], deadline: null } });
  };
  const pileCards = (): number => document.querySelectorAll('[data-pile="pile"] [data-pcard]').length;
  const advance = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

  it('järjestys: lyönti laskeutuu -> "Kaato!" + ääni -> kokoaminen/kääntö/liuku -> pino tyhjä; poistopinoa ei näy', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const audio = stubAudio();
    const h = makeHarness();
    await open(h, pre());
    pushBurn(h);
    // Lyönti: kaatokortti lentää (pysähdys lyöjän paikalla), pino näyttää vanhan pinon + saapuvan kortin; ei bannerria, ei ääntä.
    expect(screen.queryByTestId('burn-banner')).toBeNull();
    expect(audio).toHaveLength(0);
    expect(pileCards()).toBe(3);
    expect(document.querySelector('[data-pile="pile"] [data-pcard="TH"]')).toHaveStyle({ visibility: 'hidden' });
    advance(900);
    expect(screen.queryByTestId('burn-banner')).toBeNull();
    // Lyönti on laskeutunut (1130 ms): yhdistelmä korostuu, banneri ja ääni.
    advance(400);
    expect(screen.getByTestId('burn-banner')).toHaveTextContent('Kaato!');
    expect(audio.length).toBeGreaterThan(0);
    expect(document.querySelector('[data-pile="pile"] [data-pcard="TH"]')).toHaveClass('burn-hi');
    expect(pileCards()).toBe(3);
    expect(screen.queryByTestId('burn-stack')).toBeNull();
    // Kokoaminen alkaa 1400 ms näytön jälkeen (t = 2530): pino tyhjenee, nippu on lentokerroksessa; poistopinoa ei ole.
    advance(1400);
    expect(pileCards()).toBe(0);
    expect(screen.getByTestId('burn-stack')).toBeInTheDocument();
    expect(screen.queryByTestId('burn-banner')).toBeNull();
    expect(document.querySelector('[data-pile="removed"]')).toBeNull();
    // Liuku päättyy (endAt = 3580): nippu pois, pino tyhjä.
    advance(1200);
    expect(screen.queryByTestId('burn-stack')).toBeNull();
    expect(pileCards()).toBe(0);
    advance(400);
    expect(h.app.getState().sessions.t1.queue.current).toBeNull();
  });

  it('valepaska: hyväksytty kaato (nurin olevat kortit) kootaan ja liu\'utetaan kuten muutkin (nippu piirtyy, pino tyhjenee)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const h = makeHarness();
    // Valepaskan näkymässä nurin olevat kortit eivät ole pinon cards-listassa, vain count.
    const faceDownView = (cards: string[], count: number) =>
      view({
        players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 3 }],
        piles: [{ id: 'deck', label: 'Pakka', cards: [], count: 20 }, { id: 'pile', label: 'Pino', cards, count }, { id: 'removed', label: 'Poistetut', cards: [], count: count }],
      });
    await open(h, faceDownView([], 3));
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'accept', player: 0 }, { type: 'burn', player: 1, count: 3 }] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: faceDownView([], 0), turn: { activeSeats: [2], deadline: null } });
    expect(screen.getByTestId('burn-banner')).toBeInTheDocument();
    expect(screen.queryByTestId('burn-stack')).toBeNull();
    advance(1500);
    expect(screen.getByTestId('burn-stack')).toBeInTheDocument();
    expect(document.querySelectorAll('.burn-card.faceDown').length).toBe(3);
    advance(1500);
    expect(screen.queryByTestId('burn-stack')).toBeNull();
  });

  it('englanniksi "Burn!"', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setLocale('en');
    const h = makeHarness();
    await open(h, pre());
    pushBurn(h);
    advance(1300);
    expect(screen.getByTestId('burn-banner')).toHaveTextContent('Burn!');
  });

  it('Äänet pois: ääntä ei soiteta', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const audio = stubAudio();
    localStorage.setItem('korttipeli.sounds', '0');
    const h = makeHarness();
    await open(h, pre());
    pushBurn(h);
    advance(1300);
    expect(audio).toHaveLength(0);
    expect(screen.getByTestId('burn-banner')).toBeInTheDocument();
  });

  it('prefers-reduced-motion: järjestys säilyy (lyönti -> teksti -> häivytys), lennot lyhenevät', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    const h = makeHarness();
    await open(h, pre());
    pushBurn(h);
    // Reduce Motion: ei laskeutumislentoja; lyöjän paikan suurennus (pysähdys säilyy) on ainoa lento, ja teksti tulee sen jälkeen.
    expect([...document.querySelectorAll('[data-testid="flight"]')].every((f) => f.classList.contains('showcase'))).toBe(true);
    expect(screen.queryByTestId('burn-banner')).toBeNull();
    advance(700);
    expect(screen.getByTestId('burn-banner')).toBeInTheDocument();
    expect(pileCards()).toBe(3);
    advance(900);
    expect(screen.queryByTestId('burn-banner')).toBeNull();
    advance(500);
    expect(pileCards()).toBe(0);
    expect(screen.queryByTestId('burn-stack')).toBeNull();
  });
});
