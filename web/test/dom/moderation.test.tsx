// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReportRequest, UserSummary } from '@korttipeli/protocol';
import { BlockedUsers } from '../../src/components/BlockedUsers.tsx';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness, HarnessOptions } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const olli = { id: 'u2', displayName: 'Olli', avatarId: 'tesla' };
const T = table({
  id: 't1',
  status: 'playing',
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: olli, isBot: false, connected: true },
  ],
});

async function open(opts: HarnessOptions = {}): Promise<Harness> {
  const h = makeHarness(opts);
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  const v = view({ numPlayers: 2, players: [{ handCount: 3, hand: ['7H'] }, { handCount: 3 }] });
  h.push({ type: 'game.view', tableId: 't1', seq: 1, view: v, turn: { activeSeats: [0], deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  return h;
}
const say = (h: Harness, from: UserSummary, text: string) => h.push({ type: 'chat.message', tableId: 't1', from, text, at: '2026-01-01T00:00:00Z' });
const chat = () => screen.getByRole('list', { name: 'Keskustelu' });

describe('Chat-moderointi', () => {
  it('valikko näkyy vain toisen pelaajan viesteissä', async () => {
    const h = await open();
    say(h, me, 'oma viesti');
    expect(within(chat()).queryByRole('button')).toBeNull();
    say(h, olli, 'moi');
    expect(within(chat()).getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Viestin toiminnot: Olli/ })).toBeInTheDocument();
  });

  it('Ilmianna lähettää raportin viestin tekstillä, pöydällä ja syyllä', async () => {
    const reports: ReportRequest[] = [];
    const h = await open({ reportUser: async (_t, r) => void reports.push(r) });
    say(h, olli, 'ilkeä viesti');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Viestin toiminnot/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Ilmianna' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('ilkeä viesti');
    await user.selectOptions(screen.getByRole('combobox', { name: /Syy/ }), 'harassment');
    await user.click(screen.getByRole('button', { name: 'Lähetä ilmoitus' }));
    expect(reports).toEqual([{ reportedUserId: 'u2', tableId: 't1', text: 'ilkeä viesti', reason: 'harassment' }]);
    expect(screen.getByRole('status')).toHaveTextContent('Kiitos, ilmoitus lähetetty.');
    await user.click(screen.getByRole('button', { name: 'Sulje' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // viesti jää näkyviin (ilmiantaminen ei estä)
    expect(within(chat()).getByText('ilkeä viesti', { exact: false })).toBeInTheDocument();
  });

  it('raportin virhe (esim. 429) näytetään eikä suljeta dialogia', async () => {
    const h = await open({ reportUser: async () => { throw new Error('Olet tehnyt liian monta ilmoitusta, yritä myöhemmin uudelleen.'); } });
    say(h, olli, 'x');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Viestin toiminnot/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Ilmianna' }));
    await user.click(screen.getByRole('button', { name: 'Lähetä ilmoitus' }));
    expect(screen.getByRole('alert')).toHaveTextContent('liian monta ilmoitusta');
  });

  it('Estä kutsuu API:a ja piilottaa käyttäjän vanhat ja uudet viestit', async () => {
    const blocks: string[] = [];
    const h = await open({ blockUser: async (_t, id) => void blocks.push(id) });
    say(h, olli, 'eka');
    say(h, { id: 'u3', displayName: 'Pekka', avatarId: 'curie' }, 'toinen');
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: /Viestin toiminnot/ })[0]!);
    await user.click(screen.getByRole('menuitem', { name: 'Estä' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('piilotetaan');
    await user.click(screen.getByRole('button', { name: 'Estä käyttäjä' }));
    expect(blocks).toEqual(['u2']);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(chat()).not.toHaveTextContent('eka');
    expect(chat()).toHaveTextContent('toinen');
    say(h, olli, 'uusi');
    expect(chat()).not.toHaveTextContent('uusi');
    expect(h.app.getState().sessions['t1']!.chat.map((m) => m.text)).toEqual(['toinen']);
  });

  it('estolista ladataan yhteyden muodostuttua ja estetyn viestit pudotetaan', async () => {
    const h = await open({ fetchBlocks: async () => [olli] });
    await act(async () => {});
    expect(h.app.getState().blocked).toEqual([olli]);
    say(h, olli, 'ei näy');
    expect(h.app.getState().sessions['t1']!.chat).toEqual([]);
  });

  describe('katsojan hiljennys ja bannaus', () => {
    const kati = { id: 'u9', displayName: 'Kati', avatarId: 'curie' };
    const state = (h: Harness, spectators: { user: UserSummary; muted: boolean }[], mySeat: number | null = 0) =>
      h.push({ type: 'table.state', table: T, mySeat, spectating: mySeat === null, spectators });

    it('katsojalista näkyy; Hiljennä ja Poista hiljennys lähettävät oikean viestin', async () => {
      const h = await open();
      expect(screen.queryByRole('list', { name: 'Katsojat' })).toBeNull();
      state(h, [{ user: kati, muted: false }]);
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: 'Hiljennä katsoja Kati' }));
      expect(h.requests.at(-1)).toEqual({ type: 'table.mute', tableId: 't1', userId: 'u9' });
      state(h, [{ user: kati, muted: true }]);
      expect(screen.getByRole('list', { name: 'Katsojat' })).toHaveTextContent('hiljennetty');
      await user.click(screen.getByRole('button', { name: 'Poista katsojan Kati hiljennys' }));
      expect(h.requests.at(-1)).toEqual({ type: 'table.unmute', tableId: 't1', userId: 'u9' });
    });

    it('Bannaa vaatii vahvistuksen; peruutus ei lähetä mitään', async () => {
      const h = await open();
      state(h, [{ user: kati, muted: false }]);
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: 'Bannaa katsoja Kati' }));
      expect(screen.getByRole('alertdialog')).toHaveTextContent('Kati');
      await user.click(screen.getByRole('button', { name: 'Peruuta' }));
      expect(h.requests.some((r) => r.type === 'table.ban')).toBe(false);
      await user.click(screen.getByRole('button', { name: 'Bannaa katsoja Kati' }));
      await user.click(screen.getByRole('button', { name: 'Bannaa katsoja' }));
      expect(h.requests.at(-1)).toEqual({ type: 'table.ban', tableId: 't1', userId: 'u9' });
      await act(async () => {});
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('katsoja ei näe Bannaa-nappia mutta voi hiljentää', async () => {
      const h = await open();
      state(h, [{ user: kati, muted: false }], null);
      expect(screen.queryByRole('button', { name: /Bannaa katsoja/ })).toBeNull();
      expect(screen.getByRole('button', { name: 'Hiljennä katsoja Kati' })).toBeInTheDocument();
    });

    it('table.banned sulkee pöydän ja näyttää ilmoituksen', async () => {
      const h = await open();
      h.push({ type: 'table.banned', tableId: 't1', message: 'x' });
      expect(h.app.getState().currentTable).toBeNull();
      expect(h.app.getState().sessions['t1']).toBeUndefined();
      expect(h.app.getState().errorMessage).toBe('Sinut on poistettu pöydästä, etkä voi liittyä siihen uudelleen.');
    });
  });

  it('estetyt käyttäjät -lista näyttää tyhjän tilan, listan ja Poista esto', async () => {
    const unblocked: string[] = [];
    const server = [olli];
    const h = makeHarness({
      fetchBlocks: async () => [...server],
      unblockUser: async (_t, id) => void unblocked.push(id),
    });
    await h.signIn();
    await act(async () => {});
    h.renderWith(<BlockedUsers />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Estetyt käyttäjät' }));
    await screen.findByText('Olli');
    await user.click(screen.getByRole('button', { name: 'Poista esto: Olli' }));
    expect(unblocked).toEqual(['u2']);
    expect(screen.getByText('Et ole estänyt ketään.')).toBeInTheDocument();
    expect(h.app.getState().blocked).toEqual([]);
  });
});
