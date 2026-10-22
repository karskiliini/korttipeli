// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/components/App.tsx';
import { Lobby } from '../../src/components/Lobby.tsx';
import { Login } from '../../src/components/Login.tsx';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { LOCALE_KEY, getLocale, setLocale } from '../../src/i18n/index.ts';
import { GAME, GAME2, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Mia', avatarId: 'curie' };
const ann = { id: 'u2', displayName: 'Ann', avatarId: 'tesla' };

/** Kaikki käyttäjälle näkyvät tekstit: tekstisisältö + aria-label/title/placeholder/alt. */
function visibleStrings(root: HTMLElement = document.body): string {
  const parts = [root.textContent ?? ''];
  for (const el of root.querySelectorAll('[aria-label],[title],[placeholder],[alt]')) {
    for (const a of ['aria-label', 'title', 'placeholder', 'alt']) {
      const v = el.getAttribute(a);
      if (v) parts.push(v);
    }
  }
  return parts.join('\n');
}

/** Tunnettuja suomenkielisiä käyttöliittymämerkkijonoja (ei saa löytyä englanninkielisestä näkymästä). */
const FINNISH = [
  'Kirjaudu', 'Perusta', 'Pöytä', 'pöytä', 'paikkaa', 'katsoja', 'Liity', 'Seuraa', 'Estetyt', 'Poista tili', 'Odotetaan',
  'Suomalaiset', 'Neliväri', 'Loki', 'Keskustelu', 'Lobbyyn', 'Poistu', 'Lähetä', 'Valitse', 'Sinun vuorosi', 'Vuorossa',
  'Ilmoitukset', 'Säännöt', 'Peruuta', 'Sulje', 'Nimi', 'Hahmo', 'Tulos', 'Voittajat', 'Häviäjät', 'Katso pöytää',
  'Oma käsi', 'Siirrot', 'Yhteenveto', 'Vapaa', 'Botti', 'botti', 'vuoro', 'Yhdistetty', 'Ei yhteyttä', 'Julkinen', 'Yksityinen',
];
const expectNoFinnish = (): void => {
  const text = visibleStrings();
  for (const w of FINNISH) expect(text, `suomenkielinen "${w}" englanninkielisessä näkymässä`).not.toContain(w);
  expect(text).not.toMatch(/[äöÄÖ]/);
};

const T = table({
  id: 't1',
  number: 7,
  status: 'playing',
  turnTimeoutSec: 30,
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: ann, isBot: false, connected: false },
    { index: 2, user: null, isBot: true, connected: true, botAvatarId: 'mozart', autopilot: false },
  ],
});
// Moottorin teksteihin (siirtojen otsikot, pinon nimi, tilarivi) ei kosketa: ne tulevat palvelimelta. Fixture on englantia.
const MOVES = [
  { move: { type: 'play', cards: ['7H'] }, label: 'Play 7H' },
  { move: { type: 'take' }, label: 'Take pile' },
];

async function openTable(h: Harness): Promise<void> {
  await h.signIn('Mia');
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  const v = view({ legalMoves: MOVES, status: 'Paikan 1 vuoro: play a card' });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: [0], deadline: null } });
  h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'draw', player: 1, count: 1 }, { type: 'draw', player: 0, count: 3 }, { type: 'burn' }] });
  h.push({ type: 'game.view', tableId: 't1', seq: 5, view: v, turn: { activeSeats: [0], deadline: null } });
  h.push({ type: 'chat.message', tableId: 't1', from: ann, text: 'hello', at: '2026-01-01T00:00:00Z' });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  h.skipAnimations(); // tapahtumaloki ja tila uusimpaan (animaatiot eivät kuulu tähän testiin)
}

describe('käyttöliittymä englanniksi', () => {
  it('pöytänäkymä: ei suomenkielisiä tekstejä, tapahtumaloki ja monikot englanniksi', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await openTable(h);
    expect(screen.getByText('Your turn: play a card')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '← Lobby' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave table' })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Options' }));
    const drawer = screen.getByRole('dialog', { name: 'Options' });
    expect(within(drawer).getByLabelText(/Finnish indices/)).toBeInTheDocument();
    expect(within(drawer).getByLabelText(/Four-colour deck/)).toBeInTheDocument();
    expect(within(drawer).getByLabelText(/Show rule messages/)).toBeInTheDocument();
    await userEvent.setup().click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('heading', { name: 'Paskahousu · table 7' })).toBeInTheDocument();
    const log = screen.getByRole('list', { name: 'Event log' });
    expect(within(log).getByText('Ann drew 1 card')).toBeInTheDocument(); // monikko: one
    expect(within(log).getByText('Mia drew 3 cards')).toBeInTheDocument();
    expect(within(log).getByText('The pile was burned!')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chat' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Write a message…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
    expect(within(document.querySelector('[data-seat="2"]') as HTMLElement).getByText('bot')).toBeInTheDocument();
    expect(within(document.querySelector('[data-seat="1"]') as HTMLElement).getByText('away')).toBeInTheDocument();
    expect(screen.getByLabelText('Your hand')).toBeInTheDocument();
    expectNoFinnish();
  });

  it('pöytänäkymä: chat-viestin ilmianto- ja estovalikko englanniksi', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await openTable(h);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Message actions: Ann' }));
    await user.click(screen.getByRole('menuitem', { name: 'Report' }));
    const dlg = screen.getByRole('alertdialog');
    expect(within(dlg).getByText('Report message')).toBeInTheDocument();
    expect(within(dlg).getByRole('option', { name: 'Offensive content' })).toBeInTheDocument();
    expect(within(dlg).getByRole('option', { name: 'Other reason' })).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Message actions: Ann' }));
    await user.click(screen.getByRole('menuitem', { name: 'Block' }));
    expect(screen.getByRole('heading', { name: 'Block Ann?' })).toBeInTheDocument();
    expectNoFinnish();
  });

  it('pöytänäkymä: odotustila ja tulosikkuna englanniksi', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await h.signIn('Mia');
    const W = table({ id: 't1', createdBy: 'me', status: 'waiting', seats: [{ index: 0, user: me, isBot: false, connected: true }, { index: 1, user: null, isBot: false, connected: true }] });
    h.push({ type: 'table.state', table: W, mySeat: 0, spectating: false });
    act(() => h.app.openTable('t1'));
    h.renderWith(<TableScreen tableId="t1" />);
    expect(screen.getByText('Waiting for players… 1/2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add bot' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start (fill with bots)' })).toBeInTheDocument();
    expectNoFinnish();
  });

  it('tulosikkuna englanniksi', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await h.signIn('Mia');
    const F = table({ id: 't1', status: 'finished', seats: [{ index: 0, user: me, isBot: false, connected: true }, { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'kivi' }] });
    h.push({ type: 'table.state', table: F, mySeat: 0, spectating: false });
    h.push({
      type: 'game.view', tableId: 't1', seq: 9, turn: { activeSeats: [], deadline: null },
      view: view({ numPlayers: 2, players: [{ handCount: 0, hand: [] }, { handCount: 0 }], phase: 'finished', result: { winners: [0], losers: [1], scores: [10, 2], summary: 'Seat 2 is the loser' }, activePlayers: [], legalMoves: [] }),
    });
    act(() => h.app.openTable('t1'));
    h.renderWith(<TableScreen tableId="t1" />);
    const dlg = screen.getByRole('dialog', { name: 'Result' });
    expect(within(dlg).getByRole('heading', { name: 'Game over' })).toBeInTheDocument();
    expect(within(dlg).getByText('Winners: Mia')).toBeInTheDocument();
    expect(within(dlg).getByText('Losers: Bot')).toBeInTheDocument();
    expect(within(dlg).getByRole('button', { name: 'Show table' })).toBeInTheDocument();
    expectNoFinnish();
  });

  it('lobby, pöydän perustaminen, estetyt ja tilin poisto englanniksi', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await h.signIn('Mia');
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME, GAME2] });
    h.push({
      type: 'lobby.snapshot',
      tables: [
        table({ id: 't1', number: 1, spectatorCount: 1, turnTimeoutSec: 60, seats: [{ index: 0, user: ann, isBot: false, connected: true }, { index: 1, user: null, isBot: false, connected: true }] }),
        table({ id: 't3', number: 3, status: 'playing', spectatorCount: 2, seats: [{ index: 0, user: ann, isBot: false, connected: true }, { index: 1, user: null, isBot: true, connected: true }] }),
      ],
    });
    h.renderWith(<Lobby />);
    const card = document.querySelector('[data-table-id="t1"]') as HTMLElement;
    expect(within(card).getByText('Table 1')).toBeInTheDocument();
    expect(within(card).getAllByText('1/2 seats').length).toBeGreaterThan(0);
    expect(within(card).getByText('1 spectator')).toBeInTheDocument();
    expect(within(card).getByText('60 s/turn')).toBeInTheDocument();
    expect(within(card).getByText('Waiting')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Join' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Watch' })).toBeInTheDocument();
    const playing = document.querySelector('[data-table-id="t3"]') as HTMLElement;
    expect(within(playing).getByText('2 spectators')).toBeInTheDocument();
    expect(within(playing).getByText('In progress')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Card games' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Game filter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expectNoFinnish();

    const user = userEvent.setup();
    await user.hover(card);
    expect(within(card).getByText('No additional rules.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Create game/ }));
    const dlg = screen.getByRole('dialog', { name: 'Create game' });
    expect(within(dlg).getByLabelText('Turn time limit')).toBeInTheDocument();
    expect(within(dlg).getByRole('option', { name: 'No limit' })).toBeInTheDocument();
    expect(within(dlg).getByRole('option', { name: '2 minutes' })).toBeInTheDocument();
    expect(within(dlg).getByLabelText('Visibility')).toBeInTheDocument();
    expect(within(dlg).getByRole('option', { name: 'Private' })).toBeInTheDocument();
    expect(within(dlg).getByLabelText('Fill with bots')).toBeInTheDocument();
    expect(within(dlg).getByRole('button', { name: 'Create table' })).toBeInTheDocument();
    expectNoFinnish();
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Blocked users' }));
    expect(await screen.findByText('No blocked users.')).toBeInTheDocument();
    expectNoFinnish();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    const del = screen.getByRole('alertdialog');
    expect(within(del).getByRole('heading', { name: 'Delete account?' })).toBeInTheDocument();
    expect(within(del).getByRole('button', { name: 'Delete account permanently' })).toBeInTheDocument();
    expectNoFinnish();
  });

  it('kirjautumisnäkymä englanniksi (myös sähköpostikirjautuminen)', () => {
    setLocale('en', false);
    const h = makeHarness();
    h.renderWith(<Login supabase={{ url: 'https://x.supabase.co', anonKey: 'k' }} />);
    expect(screen.getByRole('button', { name: 'Continue as guest' })).toBeDisabled();
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Nickname')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Character' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send code' })).toBeInTheDocument();
    expect(screen.getByText('Finnish card games online. Continue as guest.')).toBeInTheDocument();
    expectNoFinnish();
  });

  it('virheet ja ilmoitukset kontrollerista englanniksi', async () => {
    setLocale('en', false);
    const h = makeHarness();
    h.renderWith(<Login />);
    await act(async () => h.app.signInAsGuest('  ', 'curie'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a name.');
    expectNoFinnish();
  });

  it('table.notice-toast ja palvelinvirhe englanniksi', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await h.signIn('Mia');
    h.push({ type: 'table.notice', tableId: 't1', kind: 'turn_reminder', seat: 0, message: 'Vuorosi odottaa' });
    expect(h.app.getState().toast?.text).toBe('Your turn is waiting – time limit soon!');
    h.push({ type: 'error', code: 'bad_request', message: '' } as never);
    expect(h.app.getState().errorMessage).toBe('Server error.');
  });
});

describe('kielivalitsin', () => {
  it('vaihtaa kielen livenä, tallentaa valinnan ja päivittää sivun lang-attribuutin sekä otsikon', async () => {
    const h = makeHarness();
    h.renderWith(<App controller={h.app} />);
    const user = userEvent.setup();
    expect(getLocale()).toBe('fi');
    expect(screen.getByRole('button', { name: 'Kirjaudu vieraana' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('fi');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Kieli' }), 'en');
    expect(screen.getByRole('button', { name: 'Continue as guest' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kirjaudu vieraana' })).toBeNull();
    expect(localStorage.getItem(LOCALE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe('Card games');
    expectNoFinnish();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'fi');
    expect(screen.getByRole('button', { name: 'Kirjaudu vieraana' })).toBeInTheDocument();
    expect(localStorage.getItem(LOCALE_KEY)).toBe('fi');
    expect(document.title).toBe('Korttipelit');
  });

  it('kirjautuneena kielivalitsin on lobbyn ja pöydän yläpalkissa, ja pöydän valintaryhmässä (.topbar-opts)', async () => {
    const h = makeHarness();
    await openTable(h);
    const opts = document.querySelector('.topbar-opts') as HTMLElement;
    const user = userEvent.setup();
    await user.click(within(opts).getByRole('button', { name: 'Valinnat' }));
    const drawer = screen.getByRole('dialog', { name: 'Valinnat' });
    expect(within(drawer).getByRole('combobox', { name: 'Kieli' })).toBeInTheDocument();
    await user.selectOptions(within(drawer).getByRole('combobox', { name: 'Kieli' }), 'en');
    expect(screen.getByLabelText(/Finnish indices/)).toBeInTheDocument();
    // tapahtumaloki muotoillaan uudelleen valitulla kielellä
    expect(within(screen.getByRole('list', { name: 'Event log' })).getByText('Mia drew 3 cards')).toBeInTheDocument();
  });

  it('tallennettu kieli otetaan käyttöön käynnistyksessä (selaimen kieli fi, tallennettu en)', async () => {
    localStorage.setItem(LOCALE_KEY, 'en');
    const { resetLocale } = await import('../../src/i18n/index.ts');
    resetLocale();
    expect(getLocale()).toBe('en');
    localStorage.removeItem(LOCALE_KEY);
    resetLocale();
    expect(getLocale()).toBe('fi');
  });
});
