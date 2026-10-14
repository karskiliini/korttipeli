// Päästä päähän -savutesti ilman selainta: ajaa oikean AppController-/GameConnection-koodin Nodessa
// (ws-paketti WebSocketina) Viten dev-proxyn tai palvelimen läpi.
//   node web/scripts/smoke.ts [http://localhost:5173]   (osoite: dev-proxy, jossa /api ja /ws)
import WebSocket from 'ws';
import { GameConnection } from '../src/net/connection.ts';
import type { SocketLike } from '../src/net/connection.ts';
import { fetchWsTicket, guestLogin } from '../src/net/rest.ts';
import { AppController } from '../src/state/controller.ts';
import { makeSeatDisplays } from '../src/game/layout.ts';

const origin = new URL(process.argv[2] ?? 'http://localhost:5173');
const store = new Map<string, string>();
const app = new AppController({
  storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) },
  location: { protocol: origin.protocol, host: origin.host },
  login: (r) => guestLogin(r, `${origin.origin}/api`),
  fetchTicket: (t) => fetchWsTicket(t, `${origin.origin}/api`),
  makeConnection: (o, h) => new GameConnection({ ...o, socketFactory: (u) => new WebSocket(u) as unknown as SocketLike }, h),
});

const until = async (what: string, pred: () => boolean, ms = 8000): Promise<void> => {
  const t0 = Date.now();
  while (!pred()) {
    if (Date.now() - t0 > ms) throw new Error(`Aikakatkaisu: ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  console.log(`ok: ${what}`);
};

await app.signInAsGuest('Smoke', 'napoleon');
await until('yhdistetty ja pelilista saatu', () => app.getState().connection === 'connected' && app.getState().games.length > 0);
const game = app.getState().games.find((g) => g.id === 'paskahousu') ?? app.getState().games[0];
const id = await app.createTable({ gameType: game.id, variantConfig: {}, seats: Math.max(game.minPlayers, 3), visibility: 'public', turnTimeoutSec: 0, fillWithBots: true });
if (!id) throw new Error(`Pöydän luonti epäonnistui: ${app.getState().errorMessage}`);
await until('lobby näyttää pöydän', () => id in app.getState().tables);
await until('game.view saatu', () => app.getState().sessions[id]?.view != null);
const s = app.getState().sessions[id];
const seats = makeSeatDisplays({ table: s.table, base: s.view, activeSeats: s.turn.activeSeats, mySeat: s.mySeat });
console.log(`peli ${s.view?.game}, paikkoja ${seats.length}, oma paikka ${s.mySeat}, käsi ${s.view?.players[s.mySeat ?? 0]?.hand?.length ?? 0} korttia, siirtoja ${s.view?.legalMoves.length}`);
if (seats.length < 2 || s.mySeat === null) throw new Error('Näkymä puutteellinen');
// Tee siirto, jos vuoro on meillä
if (s.view?.legalMoves.length) {
  const seq = s.seq;
  await app.sendMove(s.view.legalMoves[0], id);
  await until('siirto hyväksytty ja uusi näkymä', () => app.getState().sessions[id].seq > seq);
}
await app.leave(id);
console.log('SMOKE OK');
process.exit(0);
