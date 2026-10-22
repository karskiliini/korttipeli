// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { setLocale } from '../../src/i18n/index.ts';
import { GAME2, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const css = readFileSync(resolve(process.cwd(), 'web/src/styles.css'), 'utf8');
const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1',
  number: 3,
  gameType: 'kasino',
  gameName: 'Kasino',
  status: 'playing',
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
  ],
});

const CAP_A = { move: { type: 'capture', cards: ['8H'], take: ['3S', '5D'] }, label: 'Ota 3♠ 5♦' };
const CAP_B = { move: { type: 'capture', cards: ['8H'], take: ['8C'] }, label: 'Ota 8♣' };
const TRAIL = { move: { type: 'trail', cards: ['8H'] }, label: 'Lyö pöytään 8♥' };
const OTHER = { move: { type: 'trail', cards: ['KD'] }, label: 'Lyö pöytään K♦' };

function kasinoView(over: Record<string, unknown> = {}) {
  return view({
    game: 'kasino',
    numPlayers: 2,
    players: [{ handCount: 2, hand: ['8H', 'KD'] }, { handCount: 4 }],
    piles: [
      { id: 'table', label: 'Pöytä', cards: ['3S', '5D', '8C', '9S'], count: 4 },
      { id: 'deck', label: 'Pakka', cards: [], count: 30 },
      { id: 'taken-0', label: 'Kääntöpakka', cards: [], count: 0 },
      { id: 'taken-1', label: 'Kääntöpakka', cards: [], count: 0 },
    ],
    legalMoves: [CAP_A, CAP_B, TRAIL, OTHER],
    ...over,
  });
}

let openedView = kasinoView();
async function open(h: Harness, v = kasinoView(), seq = 4) {
  openedView = v;
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME2] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq, view: v, turn: { activeSeats: v.activePlayers, deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
}
/** Palvelin lähettää siirron aina tapahtumina ja sitä seuraavana näkymänä (sama seq): animaatiojono tarvitsee molemmat. */
function pushEv(h: Harness, events: unknown[], v: ReturnType<typeof kasinoView> = openedView): void {
  h.push({ type: 'game.event', tableId: 't1', seq: 5, events } as never);
  h.push({ type: 'game.view', tableId: 't1', seq: 5, view: v, turn: { activeSeats: [0], deadline: null } });
}
/** Lentokopio poistuu kahden kuvan päästä (saumaton luovutus kohdekorttiin). */
const frames = (): Promise<void> => act(async () => { await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); });
const handCard = (c: string): HTMLElement => document.querySelector(`.hand [data-card="${c}"]`) as HTMLElement;
const pcard = (c: string): HTMLElement => document.querySelector(`[data-pcard="${c}"]`) as HTMLElement;

afterEach(() => {
  vi.unstubAllGlobals();
  setLocale('fi');
});

describe('Kasino: ottokombinaatiot pöydän päällä', () => {
  it('käsikortin valinta näyttää jokaisen kombinaation omana nappinaan ja lyönnin', async () => {
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    expect(document.querySelector('.take-options')).toBeNull();
    await user.click(handCard('8H'));
    const group = screen.getByRole('group', { name: 'Ottovaihtoehdot' });
    expect(group.querySelectorAll('.take-option')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Ota ♠3 + ♦5' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ota ♣8' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lyö pöytään ♥8' })).toBeInTheDocument();
    // samat siirrot eivät ole kahdesti siirtopalkissa
    expect(document.querySelector('.move-bar')?.querySelectorAll('button.move')).toHaveLength(0);
  });

  it('hover ja fokus korostavat otettavat kortit ja himmentävät loput', async () => {
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    await user.click(handCard('8H'));
    await user.hover(screen.getByRole('button', { name: 'Ota ♠3 + ♦5' }));
    expect(pcard('3S')).toHaveClass('take-hi');
    expect(pcard('5D')).toHaveClass('take-hi');
    expect(pcard('8C')).toHaveClass('take-dim');
    expect(pcard('9S')).toHaveClass('take-dim');
    await user.unhover(screen.getByRole('button', { name: 'Ota ♠3 + ♦5' }));
    expect(pcard('8C')).not.toHaveClass('take-dim');
    act(() => screen.getByRole('button', { name: 'Ota ♣8' }).focus());
    expect(pcard('8C')).toHaveClass('take-hi');
    expect(pcard('3S')).toHaveClass('take-dim');
    act(() => screen.getByRole('button', { name: 'Ota ♣8' }).blur());
    expect(pcard('3S')).not.toHaveClass('take-dim');
  });

  it('klikkaus lähettää oikean capture-siirron; lyönti lähettää trailin', async () => {
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    await user.click(handCard('8H'));
    await user.click(screen.getByRole('button', { name: 'Ota ♠3 + ♦5' }));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: CAP_A.move, seq: 4 });
    expect(document.querySelector('.take-options')).toBeNull();
  });

  it('lyönti pöytään lähettää trail-siirron', async () => {
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    await user.click(handCard('8H'));
    await user.click(screen.getByRole('button', { name: 'Lyö pöytään ♥8' }));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: TRAIL.move, seq: 4 });
  });

  it('käsikortin hover näyttää vaihtoehdot heti ilman valintaa; pois hoverista ne katoavat', async () => {
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    await user.hover(handCard('8H'));
    expect(screen.getByRole('group', { name: 'Ottovaihtoehdot' })).toBeInTheDocument();
    expect(handCard('8H')).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Ota ♣8' }));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: CAP_B.move, seq: 4 });
  });

  it('tuplaklikkaus tekee oletusoton (casinoDefaultMove), kun otto on mahdollinen', async () => {
    const h = makeHarness();
    await open(h);
    await userEvent.setup().dblClick(handCard('8H'));
    // 3♠+5♦ (pata mukana) voittaa 8♣:n moottorin oletusotto-järjestyksessä
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: CAP_A.move, seq: 4 });
    expect(h.requests.some((r) => r.type === 'game.move' && (r.move as { type: string }).type === 'trail')).toBe(false);
  });

  it('tuplaklikkaus lyö kortin pöytään (trail), kun ottoa ei ole', async () => {
    const h = makeHarness();
    await open(h, kasinoView({ legalMoves: [TRAIL, OTHER] }));
    await userEvent.setup().dblClick(handCard('8H'));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: TRAIL.move, seq: 4 });
  });

  it('laiston ainoa pakollinen otto näkyy valintanappina ja tehdään myös tuplaklikkauksella', async () => {
    const h = makeHarness();
    await open(h, kasinoView({ game: 'laistokasino', legalMoves: [CAP_B, OTHER] }));
    const user = userEvent.setup();
    await user.click(handCard('8H'));
    expect(screen.getByRole('button', { name: 'Ota ♣8' })).toBeInTheDocument();
    expect(document.querySelector('.move-bar')?.querySelectorAll('button.move')).toHaveLength(0);
    await user.dblClick(handCard('8H'));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: CAP_B.move, seq: 4 });
  });

  it('ainoa maksimiotto näyttää ryhmät ja Mökki!-merkin sekä korostaa kortit heti', async () => {
    const capture = {
      move: { type: 'capture', cards: ['JH'], take: ['6H', '5D', 'JS', '7C', '4D'] },
      label: 'Ota',
      details: { captureGroups: [['JS'], ['6H', '5D'], ['7C', '4D']], captureValue: 11, mokki: true },
    } as never;
    const h = makeHarness();
    await open(h, kasinoView({
      game: 'laistokasino',
      players: [{ handCount: 1, hand: ['JH'] }, { handCount: 4 }],
      piles: [
        { id: 'table', label: 'Pöytä', cards: ['6H', '5D', 'JS', '7C', '4D'], count: 5 },
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'taken-0', label: 'Kääntöpakka', cards: [], count: 0 },
        { id: 'taken-1', label: 'Kääntöpakka', cards: [], count: 0 },
      ],
      legalMoves: [capture, OTHER],
    }));
    await userEvent.setup().hover(handCard('JH'));
    const option = screen.getByText('J · 6+5 · 7+4').closest('button');
    expect(option).not.toBeNull();
    expect(option).toHaveTextContent('Mökki!');
    expect(option).toBeInTheDocument();
    for (const card of ['6H', '5D', 'JS', '7C', '4D']) expect(pcard(card)).toHaveClass('take-hi');
  });

  it('vain yksi otto: valintanappi pöydän päällä (otto + Lyö pöytään); tuplaklikkaus lähettää oletusoton', async () => {
    const h = makeHarness();
    await open(h, kasinoView({ legalMoves: [CAP_B, TRAIL, OTHER] }));
    const user = userEvent.setup();
    await user.click(handCard('8H'));
    const group = document.querySelector('.take-options') as HTMLElement;
    expect(group).not.toBeNull();
    expect(within(group).getByRole('button', { name: 'Ota ♣8' })).toBeInTheDocument();
    expect(within(group).getByRole('button', { name: 'Lyö pöytään ♥8' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tyhjennä valinta' })).toBeNull();
    await user.click(handCard('8H'));
    await user.dblClick(handCard('8H'));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: CAP_B.move, seq: 4 });
    expect(h.requests.some((r) => r.type === 'game.move' && (r.move as { type: string }).type === 'trail')).toBe(false);
  });

  it('kädestä valitaan vain yksi kortti kerrallaan: toinen klikkaus korvaa aiemman', async () => {
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    await user.click(handCard('8H'));
    expect(handCard('8H')).toHaveAttribute('aria-pressed', 'true');
    await user.click(handCard('KD'));
    expect(handCard('8H')).toHaveAttribute('aria-pressed', 'false');
    expect(handCard('KD')).toHaveAttribute('aria-pressed', 'true');
    await user.click(handCard('KD'));
    expect(handCard('KD')).toHaveAttribute('aria-pressed', 'false');
  });

  it('vain lennon kohdekortti piilotetaan pinossa kunnes lento laskeutuu', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const h = makeHarness();
      await open(h, kasinoView({
        piles: [
          { id: 'table', label: 'Pöytä', cards: ['3S', '5D', '8C', '9S'], count: 4 },
          { id: 'build-0', label: 'Rakennus', cards: ['9S'], count: 1 },
          { id: 'deck', label: 'Pakka', cards: [], count: 30 },
          { id: 'taken-0', label: 'Kääntöpakka', cards: [], count: 0 },
          { id: 'taken-1', label: 'Kääntöpakka', cards: [], count: 0 },
        ],
      }));
      pushEv(h, [{ type: 'trail', player: 1, card: '9S' }]);
      const copies = Array.from(document.querySelectorAll<HTMLElement>('[data-pcard="9S"]'));
      expect(copies).toHaveLength(2);
      expect(copies.find((card) => card.closest('[data-pile="table"]'))?.style.visibility).toBe('hidden');
      expect(copies.find((card) => card.closest('[data-pile="build-0"]'))?.style.visibility).toBe('');
      expect(pcard('8C').style.visibility).toBe('');
      act(() => void vi.advanceTimersByTime(1500));
      expect(copies.every((card) => card.style.visibility === '')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('yksi ottokombinaatio (summaotto): tarjotaan valintanappina hoverilla ilman valintaa ja klikkaus ottaa', async () => {
    const h = makeHarness();
    await open(h, kasinoView({ legalMoves: [CAP_B, TRAIL] }));
    const user = userEvent.setup();
    await user.hover(handCard('8H'));
    const group = document.querySelector('.take-options') as HTMLElement;
    expect(within(group).getByRole('button', { name: 'Ota ♣8' })).toBeInTheDocument();
    await user.click(within(group).getByRole('button', { name: 'Ota ♣8' }));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: CAP_B.move, seq: 4 });
  });

  it('englanniksi', async () => {
    setLocale('en');
    const h = makeHarness();
    await open(h);
    await userEvent.setup().click(handCard('8H'));
    expect(screen.getByRole('group', { name: 'Capture options' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take ♣8' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trail ♥8' })).toBeInTheDocument();
  });
});

describe('Lentävät kortit', () => {
  const flights = () => [...document.querySelectorAll('[data-testid="flight"]')] as HTMLElement[];

  it('botin otto näyttää pelatun kortin, summan ja lopullisen keräyksen', async () => {
    const h = makeHarness();
    await open(h, kasinoView({ activePlayers: [1], legalMoves: [] }));
    expect(flights()).toHaveLength(0); // historiaa ei toisteta
    pushEv(h, [{
      type: 'capture', player: 1, card: '9D', take: ['4S', '5D', '9S'],
      captureGroups: [['4S', '5D'], ['9S']], captureValue: 9,
    }]);
    expect(flights().map((f) => f.dataset.phase)).toEqual([
      'played', 'group', 'group', 'group', 'collect', 'collect', 'collect', 'collect',
    ]);
    expect(screen.getByText('4+5 = 9')).toBeInTheDocument();
    expect(screen.getByText('9 = 9')).toBeInTheDocument();
  });

  it('lennot poistuvat ajastettuna eivätkä estä syötettä', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const h = makeHarness();
      await open(h);
      pushEv(h, [{ type: 'trail', player: 1, card: '2C' }]);
      expect(flights()).toHaveLength(1); // yksi ja sama kortti: paikalta suurena pöytään
      expect(flights()[0].closest('.flight-layer')).toHaveAttribute('aria-hidden', 'true');
      expect(css).toMatch(/\.flight-layer \{[^}]*pointer-events: none/);
      expect(css).not.toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.flight-layer[^{]*\{ display: none/);
      act(() => void vi.advanceTimersByTime(1500));
      await frames();
      expect(flights()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('vastustajan korttimäärän kasvu ilman tapahtumaa lennättää selkäkortit pakasta', async () => {
    const h = makeHarness();
    await open(h, kasinoView({ players: [{ handCount: 2, hand: ['8H', 'KD'] }, { handCount: 0 }] }));
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: kasinoView(), turn: { activeSeats: [0], deadline: null } });
    expect(flights().map((f) => f.dataset.card)).toEqual(['back', 'back', 'back', 'back']);
  });

  it('ei-korttiliike (mökki) korostaa paikan', async () => {
    const h = makeHarness();
    await open(h);
    pushEv(h, [{ type: 'mokki', player: 1, mokit: [0, 1] }]);
    expect(document.querySelector('[data-seat="1"] [data-testid="seat-pulse"]')).not.toBeNull();
    expect(screen.getByText('Mökki!')).toBeInTheDocument();
  });

  it('prefers-reduced-motion: otto näytetään lyhyenä, muu korostus jätetään pois', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    const h = makeHarness();
    await open(h);
    pushEv(h, [{ type: 'capture', player: 1, card: '9D', take: ['9S'], captureGroups: [['9S']], captureValue: 9 }, { type: 'mokki', player: 1, mokit: [0, 1] }]);
    expect(flights().length).toBeGreaterThan(0);
    expect(flights().every((f) => Number(f.dataset.duration) <= 140)).toBe(true);
    expect(document.querySelector('[data-testid="seat-pulse"]')).toBeNull();
  });

  it('Mökki!-animaatio alkaa vasta oton keräyslennon jälkeen', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const h = makeHarness();
      await open(h);
      pushEv(h, [{
        type: 'capture', player: 1, card: '9D', take: ['9S'], captureGroups: [['9S']], captureValue: 9,
      }, { type: 'mokki', player: 1, mokit: [0, 1] }]);
      expect(screen.queryByText('Mökki!')).toBeNull();
      act(() => void vi.advanceTimersByTime(1550));
      expect(screen.getByText('Mökki!')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('F18: jaon yhteenveto avautuu vasta lentojen loputtua + viive', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const h = makeHarness();
      await open(h);
      const summary = { dealNo: 1, units: [], removed: [], dead: [], complete: true };
      pushEv(h, [
        { type: 'capture', player: 1, card: '9D', take: ['9S'], captureGroups: [['9S']], captureValue: 9 },
        { type: 'dealScore', points: [0, 0], scores: [0, 0], summary },
      ]);
      const panel = (): HTMLElement | null => screen.queryByRole('dialog', { name: 'Jaon yhteenveto' });
      expect(panel()).toBeNull();
      act(() => void vi.advanceTimersByTime(1000)); // lennot kesken
      expect(panel()).toBeNull();
      act(() => void vi.advanceTimersByTime(1000)); // lennot loppu (~1,7 s), viive vielä kesken
      await frames();
      expect(flights()).toHaveLength(0);
      expect(panel()).toBeNull();
      act(() => void vi.advanceTimersByTime(1600));
      expect(panel()).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  describe('neljä samaa -napit odottavat lentoa', () => {
    const FOUR = [{ move: { type: 'burnFour' }, label: 'Kaada' }, { move: { type: 'keepFour' }, label: 'Älä kaada' }];
    const fourGroup = () => screen.queryByRole('group', { name: 'Neljä samaa' });

    it('napit piilossa lennon ajan ja ilmestyvät kun lento on perillä', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        const h = makeHarness();
        await open(h, kasinoView({ legalMoves: FOUR }));
        expect(fourGroup()).not.toBeNull();
        pushEv(h, [{ type: 'trail', player: 1, card: '2C' }]);
        expect(flights()).toHaveLength(1);
        expect(fourGroup()).toBeNull();
        expect(screen.queryByRole('button', { name: 'Kaada' })).toBeNull();
        act(() => void vi.advanceTimersByTime(1500));
        await frames();
        expect(flights()).toHaveLength(0);
        act(() => void vi.advanceTimersByTime(200)); // vaiheen loppuväli: vasta sitten jono on levossa ja napit näkyvät
        expect(fourGroup()).not.toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('prefers-reduced-motion: ei lentoja, mutta lyöty kortti näkyy hetken suurena ja napit tulevat sen jälkeen', async () => {
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
      const h = makeHarness();
      await open(h, kasinoView({ legalMoves: FOUR }));
      pushEv(h, [{ type: 'trail', player: 1, card: '2C' }]);
      // Vain lyöjän paikan päällä näytettävä suurennus (ei laskeutumislentoa); pysähdyksen jälkeen napit.
      const live = [...document.querySelectorAll('[data-testid="flight"]')];
      expect(live).toHaveLength(1);
      expect(live[0]).toHaveClass('showcase');
      await waitFor(() => expect(fourGroup()).not.toBeNull(), { timeout: 2000 });
    });
  });
});
