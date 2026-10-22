// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { eventLine } from '../../src/game/eventText.ts';
import { setLocale } from '../../src/i18n/index.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const olli = { id: 'u2', displayName: 'Olli', avatarId: 'tesla' };

const T = table({
  id: 't1',
  number: 7,
  status: 'playing',
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: olli, isBot: false, connected: true },
    { index: 2, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
  ],
});

const MOVES = [
  { move: { type: 'play', cards: ['7H'] }, label: 'Pelaa 7H' },
  { move: { type: 'play', cards: ['7H', '7S'] }, label: 'Pelaa parin' },
  { move: { type: 'take' }, label: 'Ota pino' },
];

async function open(h: Harness, opts: { mySeat: number | null; spectating?: boolean; v?: ReturnType<typeof view>; turnSeats?: number[] }) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: opts.mySeat, spectating: opts.spectating ?? false });
  const v = opts.v ?? view({ legalMoves: MOVES });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: v.activePlayers, ...(opts.turnSeats ? { turnSeats: opts.turnSeats } : {}), deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
}
const handCard = (c: string): HTMLElement => document.querySelector(`.hand [data-card="${c}"]`) as HTMLElement;

describe('TableScreen', () => {
  it('näyttää oman käden ja vuoro-tilan', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    expect(screen.getByRole('heading', { name: /pöytä 7/ })).toBeInTheDocument();
    expect(document.querySelectorAll('.hand [data-card]')).toHaveLength(3);
    expect(screen.getByText(/Sinun vuorosi/)).toBeInTheDocument();
    // ilman valintaa: vain korttittomat siirrot + vihje
    expect(screen.getByRole('button', { name: 'Ota pino' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pelaa 7H' })).toBeNull();
  });

  it('kortin valinta näyttää vastaavan laillisen siirron ja lähettää sen mockatulle yhteydelle', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    const user = userEvent.setup();
    await user.click(handCard('7H'));
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Pelaa 7H' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ota pino' })).toBeNull();
    await user.click(handCard('7S'));
    expect(screen.getByRole('button', { name: 'Pelaa parin' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pelaa 7H' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Pelaa parin' }));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: { type: 'play', cards: ['7H', '7S'] }, seq: 4 });
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'false'); // valinta nollautuu
  });

  it('valinta ilman vastaavaa siirtoa antaa vihjeen; valittu kortti poistaa valinnan', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    const user = userEvent.setup();
    await user.click(handCard('KD'));
    expect(screen.getByText('Valitulle yhdistelmälle ei ole siirtoa.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tyhjennä valinta' })).toBeNull();
    await user.click(handCard('KD'));
    expect(screen.queryByText('Valitulle yhdistelmälle ei ole siirtoa.')).toBeNull();
  });

  it('kaksoisnapsautus pelaa yksikorttisen siirron', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    await userEvent.setup().dblClick(handCard('7H'));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: { type: 'play', cards: ['7H'] }, seq: 4 });
  });

  it('ei omalla vuorolla: ei siirtopainikkeita', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0, v: view({ activePlayers: [1], legalMoves: [], status: 'Paikan 2 vuoro: pelaa kortti' }) });
    expect(screen.getByText('Odotetaan toista pelaajaa…')).toBeInTheDocument();
    expect(screen.getByText(/Vuorossa Olli/)).toBeInTheDocument();
    expect(document.querySelectorAll('.move')).toHaveLength(0);
  });

  it('valepaska: vuoron ulkopuolinen epäilyoikeutettu näkee Valetta!-painikkeen, mutta vuoro korostuu vain turn-paikalla', async () => {
    const h = makeHarness();
    const v = view({ activePlayers: [1, 0], legalMoves: [{ move: { type: 'challenge' }, label: 'Valetta! (epäile)' }], status: 'Paikan 2 vuoro: ilmoitettu kuningas' });
    await open(h, { mySeat: 0, v, turnSeats: [1] });
    const user = userEvent.setup();
    expect(screen.getByRole('button', { name: 'Valetta! (epäile)' })).toBeInTheDocument();
    expect(screen.getByText('Odotetaan toista pelaajaa…')).toBeInTheDocument();
    expect(document.querySelector('[data-seat="1"]')).toHaveAttribute('data-active', 'true');
    expect(document.querySelector('[data-seat="0"]')).toHaveAttribute('data-active', 'false');
    expect(document.querySelectorAll('.badge.turn')).toHaveLength(1);
    // kortit eivät himmene, koska ei ole omaa vuoroa
    expect(handCard('KD').className).not.toContain('dimmed');
    await user.click(screen.getByRole('button', { name: 'Valetta! (epäile)' }));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: { type: 'challenge' }, seq: 4 });
  });

  it('valepaska: ilmoitetun kaadon odotuksessa näkyy automaattisen hyväksynnän vihje, muuten ei', async () => {
    const h = makeHarness();
    const v = view({
      legalMoves: [
        { move: { type: 'challenge' }, label: 'Valetta! (epäile)' },
        { move: { type: 'accept' }, label: 'Hyväksy (ei epäilyä)' },
      ],
      status: 'Paikan 1 vuoro: pinon päälle ilmoitettiin kaataja (10) – epäile vai hyväksy',
    });
    await open(h, { mySeat: 0, v });
    expect(screen.getByTestId('auto-accept-hint')).toHaveTextContent('Hyväksytään automaattisesti, ellei kukaan epäile');
  });

  it('ei vihjettä tavallisella vuorolla', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    expect(screen.queryByTestId('auto-accept-hint')).toBeNull();
  });

  it('ruotsalainen: useamman avoimen pöytäkortin valinta lähettää playTable tableCards -siirron', async () => {
    const h = makeHarness();
    const v = view({
      piles: [
        { id: 'pile', label: 'Pino', cards: ['5C'], count: 1 },
        { id: 'table-0', label: 'Pöytä · paikka 1', cards: ['9H', '9S', 'KD'], count: 3 },
      ],
      legalMoves: [
        { move: { type: 'playTable', card: '9H' }, label: 'Lyö pöytäkortti ♥9' },
        { move: { type: 'playTable', card: '9S' }, label: 'Lyö pöytäkortti ♠9' },
        { move: { type: 'playTable', tableCards: ['9H', '9S'] }, label: 'Lyö pöytäkortit ♥9, ♠9' },
        { move: { type: 'playTable', card: 'KD' }, label: 'Lyö pöytäkortti ♦K' },
      ] as never,
    });
    await open(h, { mySeat: 0, v });
    const user = userEvent.setup();
    const tc = (c: string): HTMLElement => document.querySelector(`[data-pile="table-0"] [data-card="${c}"]`) as HTMLElement;
    expect(screen.queryByRole('button', { name: /Lyö pöytäkortit/ })).toBeNull();
    await user.click(tc('9H'));
    expect(screen.getByRole('button', { name: 'Lyö pöytäkortti ♥9' })).toBeInTheDocument();
    await user.click(tc('9S'));
    expect(screen.queryByRole('button', { name: 'Lyö pöytäkortti ♥9' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Lyö pöytäkortit ♥9, ♠9' }));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: { type: 'playTable', tableCards: ['9H', '9S'] }, seq: 4 });
  });

  it('ruotsalainen: piilokortti lentää omasta piilopinosta pinoon, kääntyy eikä tuplaannu', async () => {
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const id = this.closest?.('[data-pile]')?.getAttribute('data-pile');
      const [left, top, width, height] = id === 'hidden-0' ? [40, 200, 60, 84] : id === 'pile' ? [300, 90, 60, 84] : [0, 0, 0, 0];
      return { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON: () => ({}) } as DOMRect;
    });
    try {
      const h = makeHarness();
      const before = view({
        players: [{ handCount: 0, hand: [] }, { handCount: 0 }, { handCount: 0 }],
        piles: [
          { id: 'deck', label: 'Pakka', cards: [], count: 0 },
          { id: 'pile', label: 'Pino', cards: ['5C'], count: 1 },
          { id: 'table-0', label: 'Pöytä · paikka 1', cards: [], count: 0 },
          { id: 'hidden-0', label: 'Piilo · paikka 1', cards: [], count: 3 },
        ],
        legalMoves: [{ move: { type: 'playHidden', slot: 0 }, label: 'Käännä piilokortti 1' }] as never,
      });
      await open(h, { mySeat: 0, v: before });
      h.push({
        type: 'game.event', tableId: 't1', seq: 5,
        events: [{ type: 'reveal', player: 0, card: '4S', hidden: true }, { type: 'play', player: 0, cards: ['4S'] }],
      } as never);
      h.push({
        type: 'game.view', tableId: 't1', seq: 5,
        view: view({ ...before, piles: before.piles.map((pile) => pile.id === 'pile' ? { ...pile, cards: ['5C', '4S'], count: 2 } : pile.id === 'hidden-0' ? { ...pile, count: 2 } : pile), legalMoves: [] }),
        turn: { activeSeats: [1], deadline: null },
      } as never);

      const flights = [...document.querySelectorAll('[data-testid="flight"]')] as HTMLElement[];
      expect(flights).toHaveLength(1);
      expect(flights[0]).toHaveClass('flip');
      expect(flights[0]).toHaveAttribute('data-card', '4S');
      // Heitetyn (kierretyn) kortin mitattu rajaruutu palautetaan kortin omaan kokoon, joten keskipiste (70, 242) pysyy: ±1 px.
      const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(flights[0].style.transform);
      expect(Number(m?.[1])).toBeCloseTo(40, -0.5);
      expect(Number(m?.[2])).toBeCloseTo(200, -0.5);
      expect([...flights[0].querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual([
        '/cards/standard/4S.svg', '/cards/standard/back.svg',
      ]);
      expect((document.querySelector('[data-pcard="4S"]') as HTMLElement).style.visibility).toBe('hidden');
    } finally {
      rect.mockRestore();
    }
  });

  it('ruotsalainen reduced-motion: piilokortti päivittyy staattisena ilman lento- tai kääntö-DOMia', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    try {
      const h = makeHarness();
      const before = view({
        players: [{ handCount: 0, hand: [] }, { handCount: 0 }, { handCount: 0 }],
        piles: [
          { id: 'deck', label: 'Pakka', cards: [], count: 0 },
          { id: 'pile', label: 'Pino', cards: ['5C'], count: 1 },
          { id: 'table-0', label: 'Pöytä · paikka 1', cards: [], count: 0 },
          { id: 'hidden-0', label: 'Piilo · paikka 1', cards: [], count: 3 },
        ],
        legalMoves: [{ move: { type: 'playHidden', slot: 0 }, label: 'Käännä piilokortti 1' }] as never,
      });
      await open(h, { mySeat: 0, v: before });
      h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'reveal', player: 0, card: '4S', hidden: true }, { type: 'play', player: 0, cards: ['4S'] }] } as never);
      h.push({
        type: 'game.view', tableId: 't1', seq: 5,
        view: view({ ...before, piles: before.piles.map((pile) => pile.id === 'pile' ? { ...pile, cards: ['5C', '4S'], count: 2 } : pile.id === 'hidden-0' ? { ...pile, count: 2 } : pile), legalMoves: [] }),
        turn: { activeSeats: [1], deadline: null },
      } as never);

      expect(document.querySelectorAll('[data-testid="flight"]')).toHaveLength(0);
      expect(document.querySelector('[data-pile="hidden-0"] .pile-label')).toHaveTextContent('Piilo · paikka 1 · 2');
      expect(document.querySelector('[data-pcard="4S"]')).not.toBeNull();
      expect((document.querySelector('[data-pcard="4S"]') as HTMLElement).style.visibility).toBe('');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('katsojatila: ei kättä eikä siirtoja', async () => {
    const h = makeHarness();
    const v = view({ viewer: 'spectator', players: [{ handCount: 3 }, { handCount: 5 }, { handCount: 4 }], legalMoves: [] });
    await open(h, { mySeat: null, spectating: true, v });
    expect(screen.getByText('Katsot pöytää. Käsikortit eivät näy.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Oma käsi')).toBeNull();
    expect(screen.getByRole('button', { name: 'Lopeta seuraaminen' })).toBeInTheDocument();
  });

  it('bottipaikalla on hahmo ja "botti"-merkki, joka eroaa pelaajien hahmoista', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    const bot = document.querySelector('[data-seat="2"]') as HTMLElement;
    expect(within(bot).getByText('botti')).toBeInTheDocument();
    const src = bot.querySelector('img.avatar')?.getAttribute('src');
    expect(src).toMatch(/^\/avatars\/[\w-]+\.svg$/);
    expect(src).not.toBe('/avatars/curie.svg');
    expect(src).not.toBe('/avatars/tesla.svg');
  });

  it('vapaa paikka ja odotustila: isäntä näkee Lisää botti / Aloita', async () => {
    const h = makeHarness();
    await h.signIn();
    const W = table({ id: 't1', createdBy: 'me', status: 'waiting', seats: [{ index: 0, user: me, isBot: false, connected: true }, { index: 1, user: null, isBot: false, connected: true }] });
    h.push({ type: 'table.state', table: W, mySeat: 0, spectating: false });
    act(() => h.app.openTable('t1'));
    h.renderWith(<TableScreen tableId="t1" />);
    const user = userEvent.setup();
    expect(screen.getByText(/Odotetaan pelaajia/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lisää botti' }));
    expect(h.requests).toContainEqual({ type: 'table.addBot', tableId: 't1' });
  });
  it('peräkkäiset reaktiot samalle paikalle eivät monista avatareja (avainten tulee olla eri)', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    const seat = () => document.querySelector('[data-seat="1"]') as HTMLElement;
    expect(seat().querySelectorAll('.seat-avatar')).toHaveLength(1);
    for (let n = 1; n <= 4; n++) {
      act(() => h.push({ type: 'game.event', tableId: 't1', seq: 4 + n, events: [{ type: n % 2 ? 'pickUp' : 'out', player: 1 }] }));
      expect(seat().querySelector('.react-prop')).not.toBeNull();
      expect(seat().querySelectorAll('.seat-avatar')).toHaveLength(1);
      expect(seat().querySelectorAll('.react-prop')).toHaveLength(1);
    }
  });
  it('yläpalkki: nimi, Lobbyyn ja Poistu ensimmäisellä rivillä, valinnat omassa ryhmässään', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    const bar = document.querySelector('.topbar') as HTMLElement;
    const opts = bar.querySelector('.topbar-opts') as HTMLElement;
    expect(opts).not.toBeNull();
    // valinnat ovat Options-sivulaatikossa
    await userEvent.setup().click(within(opts).getByRole('button', { name: 'Valinnat' }));
    const drawer = screen.getByRole('dialog', { name: 'Valinnat' });
    expect(within(drawer).getByLabelText(/Suomalaiset indeksit/)).toBeInTheDocument();
    expect(within(drawer).getByLabelText(/Neliväripakka/)).toBeInTheDocument();
    expect(within(drawer).getByLabelText(/sääntöviestit/)).toBeChecked();
    expect(within(drawer).getByRole('button', { name: 'Sääntöopas' })).toBeInTheDocument();
    // painikkeet ovat ryhmän ulkopuolella (suoria lapsia), ei piiloteta mitään
    expect(within(bar).getByRole('button', { name: /Poistu pöydästä/ }).parentElement).toBe(bar);
    expect(within(bar).getByRole('button', { name: /Lobbyyn/ }).parentElement).toBe(bar);
  });
  it('oman paikan reaktiokupla on .seat.me:n sisällä (CSS sijoittaa sen avatarin sivulle)', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0 });
    act(() => h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'pickUp', player: 0 }] }));
    const me = document.querySelector('.seat.me[data-seat="0"]') as HTMLElement;
    expect(me.querySelectorAll('.seat-react .react-prop')).toHaveLength(1);
  });
});

describe('Paskahousu: piilotettu poistopakka', () => {
  const pileView = (removedCount: number) =>
    view({
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards: ['4H', '6H'], count: 2 },
        { id: 'removed', label: 'Poistetut', cards: [], count: removedCount },
      ],
    });

  it('poisto näytetään nostopakan vieressä selkäpuolin ilman korttimäärää', async () => {
    const h = makeHarness();
    await open(h, { mySeat: 0, v: pileView(6) });
    const removed = document.querySelector('[data-pile="removed"]') as HTMLElement;
    expect(removed.querySelector('.pile-label')?.textContent).toBe('Poistetut');
    // Pieni pino nostopakan vieressä pöydän keskialueella (ei paikan päällä, ei huovan reunassa).
    expect(removed.closest('.felt-center .piles .pile-pair')).not.toBeNull();
    expect(removed.previousElementSibling?.getAttribute('data-pile')).toBe('deck');
    expect(removed.classList.contains('small')).toBe(true);
    expect(removed.closest('.seat')).toBeNull();
    expect(removed.querySelectorAll('[data-pcard]')).toHaveLength(0);
    expect(removed.querySelector('.pile-cards')?.children.length).toBeGreaterThan(0); // selkäkortti
    expect(removed.querySelector('.pile-empty')).toBeNull();
    // pino sen sijaan näkyy
    expect(document.querySelectorAll('[data-pile="pile"] [data-pcard]')).toHaveLength(2);
  });

  it('pelin päätyttyä poistopakan voi avata kaadoittain ja kaatokortti on merkitty', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
    const h = makeHarness();
    const result = {
      winners: [0], losers: [1], summary: 'Paikka 2 on paskahousu',
      details: {
        removedBeforeDeal: [],
        burnHistory: [
          { cards: ['5H', 'TH'], burnCard: 'TH' },
          { cards: ['7C', '7D', '7H', '7S'], burnCard: '7S' },
        ],
      },
    };
    await open(h, { mySeat: 0, v: pileView(6) });
    act(() => h.push({ type: 'game.view', tableId: 't1', seq: 5, view: view({ ...pileView(6), phase: 'finished', result, activePlayers: [], legalMoves: [] }), turn: { activeSeats: [], deadline: null } } as never));
    expect(screen.queryByRole('button', { name: 'Katso pöytää' })).toBeNull();
    act(() => void vi.advanceTimersByTime(2999));
    expect(screen.queryByRole('button', { name: 'Katso pöytää' })).toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: 'Katso pöytää' }));
    await user.click(screen.getByRole('button', { name: 'Tarkastele poistopakkaa' }));
    const dialog = screen.getByRole('dialog', { name: 'Poistopakka' });
    expect(within(dialog).getAllByText(/Kaato \d/)).toHaveLength(2);
    expect(within(dialog).getAllByText('Kaatokortti')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('kaato-tapahtuma lennättää kortit pinosta poistoon selkäpuoli ylöspäin (2 s pidätyksen jälkeen)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const h = makeHarness();
      await open(h, { mySeat: 0, v: pileView(0) });
      h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'burn', player: 1, count: 2 }] } as never);
      const fl = [...document.querySelectorAll('[data-testid="flight"]')] as HTMLElement[];
      expect(fl.map((f) => f.dataset.card)).toEqual(['back', 'back']);
      expect(screen.getByText('Kaato!')).toBeInTheDocument();
      act(() => void vi.advanceTimersByTime(1999));
      expect(screen.getByText('Kaato!')).toBeInTheDocument();
      act(() => void vi.advanceTimersByTime(2));
      expect(screen.queryByText('Kaato!')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('aloittajan tapahtumateksti kertoo aloituskortin (fi ja en)', () => {
    const line = eventLine('paskahousu', { type: 'starter', player: 1, card: '2H' }, (p) => `P${p}`);
    expect(line).toContain('P1');
    expect(line).toContain('aloittaa');
    setLocale('en');
    try {
      expect(eventLine('paskahousu', { type: 'starter', player: 1, card: '2H' }, (p) => `P${p}`)).toContain('starts');
    } finally {
      setLocale('fi');
    }
  });
});
