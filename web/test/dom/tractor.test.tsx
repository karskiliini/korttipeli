// @vitest-environment jsdom
// Tractorin pöytänäkymä oikean moottorin näkymillä: valinta paikan mukaan, vapaa lähetys, hylkäys, tilarivi ja jaon tulos.
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GAMES, defaultConfig } from '@korttipeli/engine';
import type { ClientView } from '@korttipeli/engine';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { ServerError } from '../../src/net/connection.ts';
import { GAME, makeHarness, table } from './helpers.tsx';
import type { HarnessOptions } from './helpers.tsx';

const game = GAMES.find((g) => g.id === 'tractor')!;
const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1', gameType: 'tractor', gameName: 'Tractor', status: 'playing',
  seats: [0, 1, 2, 3].map((index) => (index === 0 ? { index, user: me, isBot: false, connected: true } : { index, user: null, isBot: true, connected: true, botAvatarId: 'kivi' })),
});

const HAND = ['3H', 'KH', 'KH', '5C', '9D', '3S', 'XB', 'XR'];
function stateOf(over: Record<string, unknown>): any {
  const s: any = game.init(defaultConfig(game.configSchema), 4, 1);
  return { ...s, stage: 'play', trump: 'S', starter: 0, declarerTeam: 0, turn: 0, hands: [HAND, ['4H'], ['6H'], ['7H']], kitty: [], trick: [], ...over };
}
function viewOf(state: any): ClientView {
  return { ...game.view(state, 0), legalMoves: game.legalMoves(state, 0).map((move) => ({ move, label: 'x' })) } as ClientView;
}

async function open(state: any, opts: HarnessOptions = {}) {
  const h = makeHarness(opts);
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [{ ...GAME, id: 'tractor', name: 'Tractor', minPlayers: 4, maxPlayers: 4 }] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq: 1, view: viewOf(state), turn: { activeSeats: [state.turn], turnSeats: [state.turn], turnDeadline: null } } as never);
  const r = h.renderWith(<TableScreen tableId="t1" />);
  h.skipAnimations();
  const card = (i: number): HTMLElement => r.container.querySelector<HTMLElement>(`[data-hand-idx="${i}"] .card`)!;
  return { h, r, card, user: userEvent.setup(), moves: () => h.requests.filter((m) => m.type === 'game.move') as { move: { type: string; cards?: string[] } }[] };
}

describe('tractorin pöytä', () => {
  it('kaksi samanlaista korttia valitaan paikan mukaan ja lyödään parina', async () => {
    const { r, card, user, moves } = await open(stateOf({}));
    const idx = [...r.container.querySelectorAll<HTMLElement>('.hand-card')].flatMap((e, i) => (e.dataset.cardId!.startsWith('KH') ? [i] : []));
    expect(idx).toHaveLength(2);
    await user.click(card(idx[0]));
    expect(r.container.querySelectorAll('.hand-card .selected')).toHaveLength(1);
    await user.click(card(idx[1]));
    expect(r.container.querySelectorAll('.hand-card .selected')).toHaveLength(2);
    await user.click(screen.getByTestId('tractor-submit'));
    expect(moves().map((m) => m.move)).toEqual([{ type: 'play', cards: ['KH', 'KH'] }]);
  });

  it('listalla olematon valinta lähetetään ja hylkäys selitetään', async () => {
    const { card, user, moves } = await open(stateOf({}), {
      request: async (m) => {
        if (m.type === 'game.move') throw new ServerError('illegal_move', 'x', { key: 'eng.rule.tractor.leadOneSuit' } as never);
        return {};
      },
    });
    for (const i of [0, 1, 2]) await user.click(card(i));
    await user.click(screen.getByTestId('tractor-submit'));
    expect(moves()).toHaveLength(1);
    expect(moves()[0].move.cards).toHaveLength(3);
    expect(await screen.findByText(/sallittu/i)).toBeInTheDocument();
  });

  it('hautauksessa 33 korttia on valittavissa ja painike näyttää määrän', async () => {
    const s = game.init(defaultConfig(game.configSchema), 4, 3) as any;
    const { r, card, user } = await open({ ...s, stage: 'bury', trump: 'S', starter: 0, declarerTeam: 0, turn: 0, hands: [[...s.hands[0], ...s.kitty], ...s.hands.slice(1)], kitty: [] });
    expect(r.container.querySelectorAll('.hand-card')).toHaveLength(33);
    for (let i = 0; i < 3; i++) await user.click(card(i * 10));
    expect(screen.getByTestId('tractor-submit')).toHaveTextContent('3/8');
    expect(screen.getByTestId('tractor-submit')).toBeEnabled();
  });

  it('ilmoitusvaihtoehdot näkyvät ilman kortin valintaa', async () => {
    const { r } = await open(stateOf({ stage: 'declare', trump: null, starter: null, declarerTeam: null, hands: [['2H', '2C', '3H'], [], [], []] }));
    expect(r.container.querySelectorAll('.move-bar button')).toHaveLength(3);
  });

  it('tilarivi näyttää tason, valtin, joukkueet ja pisteet; jaon tulos näkyy jakojen välissä', async () => {
    const lastHand = { attackerPoints: 35, kittyPoints: 10, multiplier: 0, kitty: ['5C', '5D', '3C', '4C', '6C', '7C', '8C', '9C'], winnerTeam: 0, levelsGained: 2, levels: [4, 2] };
    const { r } = await open(stateOf({ stage: 'handOver', levels: [4, 2], attackerPoints: 35, lastHand, kitty: lastHand.kitty, hands: [[], [], [], []], turn: 2 }));
    const info = r.container.querySelector('.tractor-info')!;
    expect(info.textContent).toMatch(/Tasoarvo 2/);
    expect(info.textContent).toMatch(/pata/);
    expect(info.textContent).toMatch(/pelinviejät/);
    expect(info.textContent).toMatch(/35/);
    const result = within(screen.getByTestId('tractor-result'));
    expect(result.getByText(/\+2 tasoa/)).toBeInTheDocument();
    expect(screen.getByTestId('tractor-result').querySelectorAll('.card')).toHaveLength(8);
  });
});
