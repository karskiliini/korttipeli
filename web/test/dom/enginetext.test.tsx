// @vitest-environment jsdom
// Moottorin tuottamat näyttötekstit (pinot, tilarivi, tulos, siirtonapit, pelinimet, sääntöeditori, lobbyn yhteenveto)
// englanniksi oikeilla moottorinäkymillä: suomea ei saa näkyä; suomeksi teksti on täsmälleen moottorin oma.
import { describe, expect, it } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GAMES, clientView, defaultConfig } from '@korttipeli/engine';
import type { GameInfo } from '@korttipeli/protocol';
import { CreateTable } from '../../src/components/CreateTable.tsx';
import { Lobby } from '../../src/components/Lobby.tsx';
import { RuleEditor } from '../../src/components/RuleEditor.tsx';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { resetLocale, setLocale } from '../../src/i18n/index.ts';
import { makeHarness, table } from './helpers.tsx';

const me = { id: 'me', displayName: 'Mia', avatarId: 'curie' };
const infos = (): GameInfo[] =>
  GAMES.map((g) => ({ id: g.id, name: g.name, nameEn: g.nameEn, minPlayers: g.minPlayers, maxPlayers: g.maxPlayers, configSchema: g.configSchema, presets: g.presets as GameInfo['presets'] }));

const FINNISH_WORD = /[äöÄÖ]|\b(Pöytä|Pakka|Tikki|Jako|Pisteet|vuoro|Vuorossa|paikka|Paikka|Joukkue|tikit|Mökit|Pelaa|Ota|Kääntöpakka|Voitetut|Tavoite)\b/;

function visible(root: HTMLElement = document.body): string {
  const parts = [root.textContent ?? ''];
  for (const el of root.querySelectorAll('[aria-label],[title],[placeholder],[alt]')) {
    for (const a of ['aria-label', 'title', 'placeholder', 'alt']) {
      const v = el.getAttribute(a);
      if (v) parts.push(v);
    }
  }
  return parts.join('\n');
}

async function openEngineTable(gameId: string, seats: number, locale: 'fi' | 'en') {
  setLocale(locale, false);
  const game = GAMES.find((g) => g.id === gameId)!;
  const state = game.init(defaultConfig(game.configSchema), seats, 11);
  const h = makeHarness();
  await h.signIn('Mia');
  const T = table({
    id: 't1',
    number: 3,
    gameType: gameId,
    gameName: game.name,
    status: 'playing',
    seats: Array.from({ length: seats }, (_, i) => (i === 0 ? { index: 0, user: me, isBot: false, connected: true } : { index: i, user: null, isBot: true, connected: true, botAvatarId: 'mozart', autopilot: false })),
  });
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: infos() });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  const v = clientView(game, state, 0);
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: game.activePlayers(state), deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  return { h, view: v };
}

describe('moottorin tekstit englanniksi', () => {
  it.each([['kasino', 2], ['ristikontra', 4], ['paskahousu', 3], ['marjapussi', 4], ['ristiseiska', 3], ['seiskanvaihto', 3], ['ramina', 3], ['laistokasino', 2]] as const)(
    '%s: pöytänäkymässä ei suomea',
    async (id, seats) => {
      await openEngineTable(id, seats, 'en');
      const felt = visible();
      expect(felt).not.toMatch(FINNISH_WORD);
    },
  );

  it('kasino: pinojen nimet, tilarivi ja pelin nimi englanniksi', async () => {
    await openEngineTable('kasino', 2, 'en');
    expect(screen.getByText(/^Table · \d+$/)).toBeInTheDocument();
    expect(screen.getByText(/^Deck$/)).toBeInTheDocument(); // ottopakalla ei korttimäärää
    expect(screen.getByLabelText('Won pile (seat 1)')).toBeInTheDocument();
    expect(screen.queryByText(/^Won pile \(seat 1\) · \d+$/)).toBeNull();
    expect(screen.getByText('Deal 1, seat 1 to play. Score: 0 – 0 (target 16)')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Casino · table 3' })).toBeInTheDocument();
    expect(screen.getAllByText('Sweeps: 0')).toHaveLength(2);
  });

  it('paskahousu: vuoroteksti personoidaan (turn) ja pinot englanniksi', async () => {
    await openEngineTable('paskahousu', 3, 'en');
    expect(screen.getByText(/^(Your turn|.+’s turn): /)).toBeInTheDocument();
    expect(screen.getByText(/^Pile · \d+$/)).toBeInTheDocument();
  });

  it('suomeksi teksti on täsmälleen moottorin oma', async () => {
    const { view } = await openEngineTable('kasino', 2, 'fi');
    expect(screen.getByText(view.status!)).toBeInTheDocument();
    for (const p of view.piles) {
      if (p.id.startsWith('taken-')) expect(screen.getByLabelText(p.label)).toBeInTheDocument();
      // Aloitusjaon lennot ovat kesken: pinon määrä kasvaa vasta kun kortit ovat perillä.
      else await waitFor(() => expect(screen.getAllByText(p.id === 'deck' ? p.label : `${p.label} · ${p.count}`).length).toBeGreaterThan(0), { timeout: 4000 });
    }
  });

  it('sääntöeditori ja luontidialogi englanniksi', async () => {
    setLocale('en', false);
    const kasino = infos().find((g) => g.id === 'kasino')!;
    render(<RuleEditor schema={kasino.configSchema} values={{}} onChange={() => {}} />);
    expect(screen.getByLabelText('Target score')).toBeInTheDocument();
    expect(screen.getByLabelText('Sweeps')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'At most one per deal' })).toBeInTheDocument();
    expect(visible()).not.toMatch(FINNISH_WORD);
  });

  it('luontidialogi: pelin ja esiasetusten nimet sekä yhteenveto englanniksi', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await h.signIn('Mia');
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: infos() });
    h.renderWith(<CreateTable initialGame="kasino" onClose={() => {}} />);
    const dlg = screen.getByRole('dialog', { name: 'Create game' });
    expect(within(dlg).getByRole('option', { name: 'Casino' })).toBeInTheDocument();
    expect(within(dlg).getByRole('option', { name: 'Traditional' })).toBeInTheDocument();
    expect(within(dlg).getByText('Target score: 16 points')).toBeInTheDocument();
    expect(visible()).not.toMatch(FINNISH_WORD);
  });

  it('lobby: pelinimi, suodatin ja hover-yhteenveto englanniksi, suomeksi ennallaan', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await h.signIn('Mia');
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: infos() });
    const T = table({
      id: 't1', number: 2, gameType: 'kasino', gameName: 'Kasino', variantConfig: { targetScore: 21, mokkiMode: 'none' },
      configSummary: ['Tavoitepisteet: 21 pistettä'],
      seats: [{ index: 0, user: null, isBot: false, connected: true }, { index: 1, user: null, isBot: false, connected: true }],
    });
    h.push({ type: 'lobby.snapshot', tables: [T] });
    const { unmount } = h.renderWith(<Lobby />);
    const card = document.querySelector('[data-table-id="t1"]') as HTMLElement;
    expect(within(card).getByRole('heading', { name: 'Casino' })).toBeInTheDocument();
    await userEvent.setup().hover(card);
    const tip = within(card).getByRole('tooltip');
    expect(tip).toHaveTextContent('Target score: 21 points');
    expect(tip).toHaveTextContent('Sweeps: No sweeps');
    expect(tip.textContent).not.toMatch(FINNISH_WORD);
    expect(screen.getByRole('button', { name: 'Casino' })).toBeInTheDocument();
    unmount();
    act(() => setLocale('fi', false));
    const h2 = makeHarness();
    await h2.signIn('Mia');
    h2.push({ type: 'welcome', protocolVersion: 1, user: me, games: infos() });
    h2.push({ type: 'lobby.snapshot', tables: [T] });
    h2.renderWith(<Lobby />);
    const card2 = document.querySelector('[data-table-id="t1"]') as HTMLElement;
    await userEvent.setup().hover(card2);
    expect(within(card2).getByRole('tooltip')).toHaveTextContent('Tavoitepisteet: 21 pistettä');
    expect(within(card2).getByRole('tooltip')).toHaveTextContent('Mökit: Ei mökkejä');
    resetLocale();
  });
});
