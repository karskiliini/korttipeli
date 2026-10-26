// @vitest-environment jsdom
// Risti-seiska, antopeli: antamisen merkki (käsi + kaareva nuoli muille, korostus + ohjeteksti antajalle).
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { act, screen } from '@testing-library/react';
import type { GameInfo } from '@korttipeli/protocol';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { giveGeometry, giveSignOf, isCompactSign } from '../../src/game/giveSign.ts';
import { setLocale } from '../../src/i18n/index.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const SEVENS: GameInfo = { ...GAME, id: 'ristiseiska', name: 'Ristiseiska' };
const emptyRow = { open: false, seven: null, lowCards: [] as string[], highCards: [] as string[], lowClosed: false, highClosed: false };

function seatsOf(n: number) {
  return Array.from({ length: n }, (_, i) => (i === 0 ? { index: 0, user: me, isBot: false, connected: true } : { index: i, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }));
}

/** Näkymä, jossa `pendingFor` pyytää korttia; antaja on edellinen paikka. Minä = paikka 0. */
function askView(n: number, pendingFor: number | null) {
  const giver = pendingFor === null ? -1 : (pendingFor + n - 1) % n;
  return view({
    game: 'ristiseiska',
    numPlayers: n,
    activePlayers: giver >= 0 ? [giver] : [0],
    players: Array.from({ length: n }, (_, i) => (i === 0 ? { handCount: 3, hand: ['3H', '9C', 'KD'] } : { handCount: 4 })),
    piles: [],
    legalMoves: giver === 0 ? (['3H', '9C', 'KD'].map((c) => ({ move: { type: 'give', cards: [c] }, label: `Anna ${c}` })) as never) : [],
    ...({ rows: { C: emptyRow, D: emptyRow, H: emptyRow, S: emptyRow }, aceEnd: null, aceValue: null, aceChoicePending: false, pendingFor, pledges: Array(n).fill(0) } as object),
  });
}

async function open(n: number, pendingFor: number | null, locale: 'fi' | 'en' = 'fi') {
  setLocale(locale);
  const h = makeHarness();
  const tbl = table({ id: 't1', number: 1, gameType: 'ristiseiska', gameName: 'Ristiseiska', status: 'playing', seats: seatsOf(n) });
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [SEVENS] });
  h.push({ type: 'lobby.snapshot', tables: [tbl] });
  h.push({ type: 'table.state', table: tbl, mySeat: 0, spectating: false });
  const v = askView(n, pendingFor);
  const giver = v.activePlayers[0];
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: [giver], deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  return h;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('giveSignOf (puhdas logiikka)', () => {
  it('antaja on pyytäjää edeltävä paikka; rooli katsojan paikasta', () => {
    const v = askView(4, 2);
    expect(giveSignOf(v, 1)).toEqual({ giver: 1, receiver: 2, role: 'giver' });
    expect(giveSignOf(v, 2)?.role).toBe('receiver');
    expect(giveSignOf(v, 3)?.role).toBe('other');
    expect(giveSignOf(v, null)?.role).toBe('other');
  });

  it('kierros: paikan 0 pyyntö -> antaja viimeinen paikka', () => {
    expect(giveSignOf(askView(3, 0), 0)).toEqual({ giver: 2, receiver: 0, role: 'receiver' });
  });

  it('ei pyyntöä, ei muu peli, ei päättynyt peli -> ei merkkiä', () => {
    expect(giveSignOf(askView(3, null), 0)).toBeNull();
    expect(giveSignOf(view(), 0)).toBeNull();
    expect(giveSignOf(null, 0)).toBeNull();
    expect(giveSignOf({ ...askView(3, 1), phase: 'finished' } as never, 0)).toBeNull();
  });

  it('kapea näyttö: ≤ 400 px', () => {
    expect(isCompactSign(375)).toBe(true);
    expect(isCompactSign(400)).toBe(true);
    expect(isCompactSign(401)).toBe(false);
    expect(isCompactSign(0)).toBe(false);
  });

  it('geometria: nuoli alkaa antajan puolelta ja päättyy vastaanottajan suuntaan; käsi osoittaa antajaa kohti', () => {
    // minä alhaalla (50, 91), vastustaja ylhäällä (50, 9); vastaanottaja ylhäällä, antaja alhaalla
    const g = giveGeometry({ left: 50, top: 91 }, { left: 50, top: 9 }, 800, 500);
    expect(g.start.y).toBeGreaterThan(g.end.y);
    expect(g.path.startsWith('M ')).toBe(true);
    expect(g.ctrl.x).not.toBeCloseTo(400, 0); // kaareva, ei suora
    expect(Math.abs(g.handAngle)).toBeCloseTo(180, 0); // käsi (ylhäällä) osoittaa alas
    expect(g.hand.y).toBeGreaterThan(9 * 5); // käsi on vastaanottajan ja antajan välissä
  });
});

describe('Antamisen merkki: käyttöliittymä', () => {
  it('antajalle: korostus (data-give), ohjeteksti ja nuoli; ei kättä ei tarvita mutta nuoli on', async () => {
    await open(2, 1); // pyytäjä paikka 1 -> antaja minä (0)
    const hint = screen.getByTestId('give-hint');
    expect(hint).toHaveAttribute('data-role', 'giver');
    expect(hint.textContent).toMatch(/Anna kortti/);
    expect(document.querySelector('.hand')).toHaveAttribute('data-give');
    expect(screen.getByTestId('give-sign')).toHaveAttribute('data-role', 'giver');
    expect(screen.getByTestId('give-arrow').querySelector('path')).toBeTruthy();
  });

  it('englanniksi: Give a card', async () => {
    await open(2, 1, 'en');
    expect(screen.getByTestId('give-hint').textContent).toMatch(/^Give a card/);
  });

  it('vastaanottajalle: käsi ja nuoli, ohjeteksti "miettii", ei korostusta kädessä', async () => {
    await open(2, 0); // pyytäjä minä, antaja paikka 1
    expect(screen.getByTestId('give-hand')).toBeInTheDocument();
    expect(screen.getByTestId('give-arrow')).toBeInTheDocument();
    expect(screen.getByTestId('give-hint')).toHaveAttribute('data-role', 'receiver');
    expect(screen.getByTestId('give-hint').textContent).toMatch(/miettii/);
    expect(document.querySelector('.hand')).not.toHaveAttribute('data-give');
  });

  it('sivulliselle (3 pelaajaa): käsi + nuoli, ei korostusta', async () => {
    // pyytäjä 2, antaja 1; minä (0) olen sivullinen
    await open(3, 2);
    expect(screen.getByTestId('give-sign')).toHaveAttribute('data-role', 'other');
    expect(screen.getByTestId('give-sign')).toHaveAttribute('data-giver', '1');
    expect(screen.getByTestId('give-sign')).toHaveAttribute('data-receiver', '2');
    expect(screen.getByTestId('give-hand')).toBeInTheDocument();
    expect(document.querySelector('.hand')).not.toHaveAttribute('data-give');
  });

  it('ei merkkiä, kun kenenkään ei tarvitse antaa (pendingFor = null)', async () => {
    await open(2, null);
    expect(screen.queryByTestId('give-sign')).toBeNull();
    expect(screen.queryByTestId('give-hint')).toBeNull();
    expect(document.querySelector('.hand')).not.toHaveAttribute('data-give');
  });

  it('merkki häviää annon jälkeen: uusi näkymä (pendingFor = null) poistaa käden, nuolen ja korostuksen', async () => {
    const h = await open(2, 0);
    expect(screen.getByTestId('give-hand')).toBeInTheDocument();
    act(() => {
      h.push({ type: 'game.view', tableId: 't1', seq: 5, view: askView(2, null), turn: { activeSeats: [1], deadline: null } });
    });
    expect(screen.queryByTestId('give-hand')).toBeNull();
    expect(screen.queryByTestId('give-arrow')).toBeNull();
    expect(screen.queryByTestId('give-hint')).toBeNull();
  });

  it('vähennetty liike: data-reduced, ei animaatioluokkia', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    await open(2, 0);
    const sign = screen.getByTestId('give-sign');
    expect(sign).toHaveAttribute('data-reduced');
    expect(sign).toHaveClass('reduced');
    expect(screen.getByTestId('give-hand')).toBeInTheDocument(); // käsi näkyy staattisena
  });

  it('normaali liike: ei data-reduced', async () => {
    await open(2, 0);
    expect(screen.getByTestId('give-sign')).not.toHaveAttribute('data-reduced');
  });

  it('kapea näyttö (375 px): vain nuoli ja korostus, ei kättä', async () => {
    const orig = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    try {
      await open(2, 0);
      expect(screen.getByTestId('give-sign')).toHaveAttribute('data-compact');
      expect(screen.getByTestId('give-arrow')).toBeInTheDocument();
      expect(screen.queryByTestId('give-hand')).toBeNull();
      expect(screen.getByTestId('give-hint')).toBeInTheDocument();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: orig });
    }
  });

  it('kapealla näytöllä antajan korostus säilyy', async () => {
    const orig = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    try {
      await open(2, 1);
      expect(document.querySelector('.hand')).toHaveAttribute('data-give');
      expect(screen.queryByTestId('give-hand')).toBeNull();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: orig });
    }
  });
});
