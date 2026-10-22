// @vitest-environment jsdom
// Casino: mökkimerkit ottopakassa, laajempi ottovalikko (J+A+A / 9+3+A), tuplaklikkauksen oletusotto.
import { describe, expect, it } from 'vitest';
import { act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { mokitOf, mokkiMarkers } from '../../src/game/casino.ts';
import { GAME2, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1', number: 3, gameType: 'kasino', gameName: 'Kasino', status: 'playing',
  seats: [{ index: 0, user: me, isBot: false, connected: true }, { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }],
});
const handCard = (c: string): HTMLElement => document.querySelector(`.hand [data-card="${c}"]`) as HTMLElement;

const CAP_JAA = { move: { type: 'capture', cards: ['KH'], take: ['JD', 'AS', 'AC'] }, label: 'Ota J A A', details: { captureGroups: [['JD', 'AS', 'AC']] } };
const CAP_93A = { move: { type: 'capture', cards: ['KH'], take: ['9S', '3D', 'AS'] }, label: 'Ota 9 3 A', details: { captureGroups: [['9S', '3D', 'AS']] } };

function kasinoView(over: Record<string, unknown> = {}) {
  return view({
    game: 'kasino',
    numPlayers: 2,
    players: [{ handCount: 1, hand: ['KH'], info: { 'Mökit': 0 } }, { handCount: 4, info: { 'Mökit': 0 } }],
    piles: [
      { id: 'table', label: 'Pöytä', cards: ['JD', 'AS', 'AC', '9S', '3D'], count: 5 },
      { id: 'deck', label: 'Pakka', cards: [], count: 30 },
      { id: 'taken-0', label: 'Kääntöpakka', cards: [], count: 4 },
      { id: 'taken-1', label: 'Kääntöpakka', cards: [], count: 6 },
    ],
    legalMoves: [CAP_JAA, CAP_93A],
    ...over,
  });
}
async function open(h: Harness, v = kasinoView()) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME2] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: v.activePlayers, deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
}

describe('mökkimerkit: puhdas logiikka', () => {
  it('mokitOf: paikkojen info (pareittain yksikköindeksillä)', () => {
    const v = kasinoView({ players: [{ handCount: 1, info: { 'Mökit': 2 } }, { handCount: 1, info: { 'Mökit': 1 } }] });
    expect(mokitOf(v, false)).toEqual([2, 1]);
    expect(mokitOf({ ...v, mokit: [3, 0] } as never, false)).toEqual([3, 0]);
  });
  it('markers: mökin tehneen oton kortti; purkautuva poistaa vastustajan viimeisen; uusi jako nollaa', () => {
    const ev = [
      { type: 'capture', player: 0, card: '9H', take: [] },
      { type: 'mokki', player: 0, mokit: [1, 0], made: true, cancelled: [] },
      { type: 'capture', player: 0, card: '4C', take: [] },
      { type: 'mokki', player: 0, mokit: [2, 0], made: true, cancelled: [] },
    ];
    expect(mokkiMarkers(ev, [2, 0], false)).toEqual([['9H', '4C'], []]);
    const cancel = [...ev, { type: 'capture', player: 1, card: 'QD', take: [] }, { type: 'mokki', player: 1, mokit: [1, 0], made: false, cancelled: [0] }];
    expect(mokkiMarkers(cancel, [1, 0], false)).toEqual([['9H'], []]);
    expect(mokkiMarkers([...ev, { type: 'newDeal' }], [0, 0], false)).toEqual([[], []]);
    expect(mokkiMarkers(undefined, [1, 0], false)).toEqual([[null], []]);
  });
});

describe('mökkimerkit pöydässä', () => {
  const marks = (pile: string) => Array.from(document.querySelectorAll(`[data-pile="${pile}"] [data-testid="mokki-mark"]`));

  it('yksi merkkikortti per mökki ottopakassa', async () => {
    const h = makeHarness();
    await open(h, kasinoView({ players: [{ handCount: 1, hand: ['KH'], info: { 'Mökit': 2 } }, { handCount: 4, info: { 'Mökit': 1 } }], legalMoves: [] }));
    expect(marks('taken-0')).toHaveLength(2);
    expect(marks('taken-1')).toHaveLength(1);
  });

  it('mökki syntyy: uusi merkki kääntyy esiin (made); purkautuu: merkki kääntyy takaisin (leaving) ja poistuu', async () => {
    const h = makeHarness();
    await open(h, kasinoView({ players: [{ handCount: 1, hand: ['KH'], info: { 'Mökit': 0 } }, { handCount: 4, info: { 'Mökit': 1 } }], legalMoves: [] }));
    expect(marks('taken-0')).toHaveLength(0);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: kasinoView({ players: [{ handCount: 1, hand: ['KH'], info: { 'Mökit': 1 } }, { handCount: 4, info: { 'Mökit': 1 } }], legalMoves: [] }), turn: { activeSeats: [0], deadline: null } });
    const made = marks('taken-0');
    expect(made).toHaveLength(1);
    expect(made[0].className).toContain('made');
    // vastustajan mökki purkautuu
    h.push({ type: 'game.view', tableId: 't1', seq: 6, view: kasinoView({ players: [{ handCount: 1, hand: ['KH'], info: { 'Mökit': 1 } }, { handCount: 4, info: { 'Mökit': 0 } }], legalMoves: [] }), turn: { activeSeats: [0], deadline: null } });
    const leaving = marks('taken-1');
    expect(leaving).toHaveLength(1);
    expect(leaving[0].className).toContain('leaving');
  });
});

describe('ottovalikko: useita maksimiottoja', () => {
  it('J+A+A ja 9+3+A omina nappeinaan; valinta lähettää oikean oton', async () => {
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    await user.click(handCard('KH'));
    const group = document.querySelector('.take-options') as HTMLElement;
    expect(within(group).getByText('J+A+A')).toBeInTheDocument();
    expect(within(group).getByText('9+3+A')).toBeInTheDocument();
    expect(within(group).getAllByRole('button')).toHaveLength(2);
    await user.click(within(group).getByText('9+3+A'));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: CAP_93A.move, seq: 4 });
  });
  it('tuplaklikkaus ottaa moottorin oletuksen (J+A+A: enemmän pisteitä: kaksi ässää)', async () => {
    const h = makeHarness();
    await open(h);
    await userEvent.setup().dblClick(handCard('KH'));
    const sent = h.requests.filter((r) => r.type === 'game.move');
    expect(sent).toHaveLength(1);
    expect((sent[0] as unknown as { move: { take: string[] } }).move.take).toContain('AC');
  });
});
