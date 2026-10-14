import { useEffect, useMemo, useRef, useState } from 'react';
import type { LabeledMove, PileView } from '@korttipeli/engine';
import type { ChatLine, TableSession } from '../state/reducer.ts';
import { eventLines } from '../game/eventText.ts';
import { AUTO_ACCEPT_HINT, showAutoAcceptHint, displayOrder, fanAngles, makeSeatDisplays, playerName, remainingMs, seatPosition, timerProgress, timerText, turnStatusText } from '../game/layout.ts';
import type { SeatDisplay } from '../game/layout.ts';
import { hasCardMoves, isDimmed, moveButtons, playableTableCards, quickMove, uniqueIds } from '../game/moves.ts';
import { FINNISH_INDEX_KEY, FOUR_COLOR_KEY } from '../state/controller.ts';
import { useAppState, useController, useLocalFlag } from '../state/useApp.ts';
import { Avatar } from './Avatar.tsx';
import { CardView } from './CardView.tsx';
import { ChatMessageMenu } from './ChatMessageMenu.tsx';
import { PushToggle } from './PushToggle.tsx';
import { characterReaction, eventsAfter, reactionClass, reactionsForEvents, reactionsForResult } from '../game/reactions.ts';
import type { Reaction, ReactionKind } from '../game/reactions.ts';
import type { GameEvent } from '@korttipeli/engine';

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** Hahmokohtainen rekvisiittakupla (ei pyöri avatarin mukana: sisarelementti). */
function ReactionProp({ avatarId, kind }: { avatarId: string | null | undefined; kind: ReactionKind }) {
  const cr = characterReaction(avatarId, kind);
  const content = cr.emoji ?? cr.text;
  if (!content) return null;
  return <span className={`react-prop${cr.motion === 'rise' ? ' rise' : ''}`} aria-hidden="true">{content}</span>;
}

function Seat(props: { seat: SeatDisplay; deadline: string | null; totalMs: number; now: number; left: number; top: number; scale: number; fourColor: boolean; reaction?: { kind: ReactionKind; n: number } }) {
  const { seat, deadline, totalMs, now, left, top, scale, fourColor, reaction } = props;
  const rem = seat.isActive ? remainingMs(deadline, now) : null;
  const progress = rem !== null ? timerProgress(rem, totalMs) : 1;
  const cls = ['seat', seat.isActive ? 'active' : '', seat.isMe ? 'me' : '', seat.isFree ? 'free' : '', !seat.connected ? 'offline' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls} style={{ left: `${left}%`, top: `${top}%`, transform: `translate(-50%, -50%) scale(${scale})` }} data-seat={seat.index} data-active={seat.isActive}>
      <div className="seat-react">
      <div key={`av-${reaction?.n ?? 0}`} className={`seat-avatar ${reactionClass(reaction?.kind, seat.avatarId)}`} style={{ ['--progress' as string]: progress }}>
        {seat.isFree ? <div className="avatar avatar-fallback free-slot" style={{ width: 52, height: 52 }}>?</div> : <Avatar name={seat.name} avatarId={seat.avatarId} size={52} className={seat.isActive ? 'idle-sway' : ''} />}
        {rem !== null && <span className="timer-text">{timerText(rem)}</span>}
      </div>
      {reaction && !seat.isFree && <ReactionProp key={`prop-${reaction.n}`} avatarId={seat.avatarId} kind={reaction.kind} />}
      </div>
      <div className="seat-name">{seat.name}</div>
      <div className="seat-badges">
        {seat.isBot && <span className="badge">botti</span>}
        {seat.autopilot && <span className="badge warn">autopilotti</span>}
        {!seat.connected && <span className="badge warn">poissa</span>}
        {seat.isActive && <span className="badge turn">vuoro</span>}
      </div>
      {!seat.isMe && seat.handCount > 0 && (
        <div className="seat-hand" title={`${seat.handCount} korttia`}>
          {Array.from({ length: Math.min(seat.handCount, 5) }, (_, i) => (
            <span key={i} style={{ left: i * 7 }}><CardView card={null} fourColor={fourColor} width={20} /></span>
          ))}
          <b>{seat.handCount}</b>
        </div>
      )}
      {seat.scoreText !== null && <div className="seat-score">{seat.scoreText} p</div>}
      {seat.infoLines.map((l) => (
        <div key={l} className="seat-info">{l}</div>
      ))}
    </div>
  );
}

function Pile({ pile, finnish, fourColor, pick }: { pile: PileView; finnish: boolean; fourColor: boolean; pick?: { playable: Set<string>; selected: number[]; toggle: (i: number) => void } }) {
  const shown = pile.cards.slice(-8);
  return (
    <div className="pile" data-pile={pile.id}>
      <div className="pile-cards" style={{ width: 44 + Math.max(0, shown.length - 1) * 16 }}>
        {shown.length === 0 && pile.count === 0 && <div className="pile-empty" />}
        {shown.length === 0 && pile.count > 0 && <CardView card={null} fourColor={fourColor} width={44} />}
        {shown.map((c, i) => (
          <span key={`${c}#${i}`} style={{ left: i * 16 }}>
            {pick && pick.playable.has(c) ? (
              <CardView card={c} finnish={finnish} fourColor={fourColor} width={44} selected={pick.selected.includes(i)} onClick={() => pick.toggle(i)} />
            ) : (
              <CardView card={c} finnish={finnish} fourColor={fourColor} width={44} />
            )}
          </span>
        ))}
      </div>
      <div className="pile-label">{pile.label} · {pile.count}</div>
    </div>
  );
}

function ResultDialog({ session, seats, name, onClose }: { session: TableSession; seats: SeatDisplay[]; name: (i: number) => string; onClose: () => void }) {
  const r = session.result;
  if (!r) return null;
  const face = (i: number, kind: ReactionKind) => {
    const s = seats.find((x) => x.index === i);
    return (
      <span key={i} className="result-face-wrap">
        <span className={`result-face ${reactionClass(kind, s?.avatarId)}`}>
          <Avatar name={name(i)} avatarId={s?.avatarId ?? null} size={56} />
        </span>
        <ReactionProp avatarId={s?.avatarId} kind={kind} />
      </span>
    );
  };
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Tulos">
      <div className="modal result">
        <h2>Peli päättyi</h2>
        <p>{r.summary}</p>
        <div className="result-faces" aria-hidden="true">
          {r.winners.map((i) => face(i, 'win'))}
          {r.losers.map((i) => face(i, 'lose'))}
        </div>
        {r.winners.length > 0 && <p>Voittajat: {r.winners.map(name).join(', ')}</p>}
        {r.losers.length > 0 && <p>Häviäjät: {r.losers.map(name).join(', ')}</p>}
        {r.scores && (
          <table>
            <tbody>
              {r.scores.map((s, i) => (
                <tr key={i}>
                  <td>{name(i)}</td>
                  <td>{s}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>Katso pöytää</button>
        </div>
      </div>
    </div>
  );
}

/** Vakaa avain chat-riville (rivit poistuvat estäessä, joten indeksi ei kelpaa; ChatLine-olio säilyy redusoinnissa). */
const chatKeys = new WeakMap<ChatLine, number>();
let chatKeyCounter = 0;
function chatKey(m: ChatLine): number {
  let k = chatKeys.get(m);
  if (k === undefined) chatKeys.set(m, (k = ++chatKeyCounter));
  return k;
}

function SidePanel({ session, game, name, tableId }: { session: TableSession; game: string; name: (i: number) => string; tableId: string }) {
  const app = useController();
  const { user, blocked } = useAppState();
  const [text, setText] = useState('');
  const logRef = useRef<HTMLUListElement>(null);
  const lines = useMemo(() => eventLines(game, session.events, name, 60), [game, session.events, name]);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines.length, session.chat.length]);
  return (
    <aside className="side">
      <h3>Loki</h3>
      <ul className="log" ref={logRef} aria-label="Tapahtumaloki">
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      <h3>Keskustelu</h3>
      <ul className="chat" aria-label="Keskustelu">
        {session.chat
          .filter((m) => !blocked.some((u) => u.id === m.from.id))
          .map((m) => (
            <li key={chatKey(m)}>
              <b>{m.from.displayName}:</b> {m.text}
              {m.from.id !== user?.id && <ChatMessageMenu from={m.from} text={m.text} tableId={tableId} />}
            </li>
          ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void app.sendChat(tableId, text);
          setText('');
        }}
      >
        <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Kirjoita viesti…" aria-label="Viesti" />
        <button type="submit" disabled={text.trim() === ''}>Lähetä</button>
      </form>
    </aside>
  );
}

export function TableScreen({ tableId }: { tableId: string }) {
  const app = useController();
  const state = useAppState();
  const session = state.sessions[tableId];
  const [finnish, setFinnish] = useLocalFlag(FINNISH_INDEX_KEY);
  const [fourColor, setFourColor] = useLocalFlag(FOUR_COLOR_KEY);
  const [selected, setSelected] = useState<number[]>([]);
  const [showResult, setShowResult] = useState(true);
  const [selectedTable, setSelectedTable] = useState<number[]>([]);

  const table = session?.table ?? state.tables[tableId] ?? null;
  const view = session?.view ?? null;
  const base = view;
  const spectator = !session || session.spectating || base?.viewer === 'spectator' || (session.mySeat === null && base !== null);
  const mySeat = base && typeof base.viewer === 'number' ? base.viewer : spectator ? null : (session?.mySeat ?? null);
  const hand: string[] = base && mySeat !== null ? (base.players[mySeat]?.hand ?? []) : [];
  const moves: LabeledMove[] = view?.legalMoves ?? [];
  const finished = base?.phase === 'finished';
  // activeSeats = kaikki siirtokelpoiset (valepaskassa myös epäilijät); turnSeats = vuoropaikat (korostus, vuoroaika).
  const activeSeats = session && session.turn.activeSeats.length > 0 ? session.turn.activeSeats : (base?.activePlayers ?? []);
  const turnSeats = session?.turn.turnSeats ?? activeSeats;
  const canAct = !spectator && !finished && mySeat !== null && activeSeats.includes(mySeat);
  const myTurn = canAct && turnSeats.includes(mySeat);
  const waiting = table?.status === 'waiting' || !base;

  // Valinta nollataan kun käsi muuttuu
  const handKey = hand.join(',');
  useEffect(() => {
    setSelected([]);
    setSelectedTable([]);
  }, [handKey, session?.seq]);
  useEffect(() => {
    if (finished) setShowResult(true);
  }, [finished]);

  const seats = makeSeatDisplays({ table, base, activeSeats: turnSeats, mySeat, playing: !finished && !waiting });
  const nameOf = useMemo(() => {
    const names = new Map(seats.map((s) => [s.index, s.name]));
    return (i: number): string => names.get(i) ?? `Paikka ${i + 1}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(seats.map((s) => [s.index, s.name]))]);

  const deadline = session?.turn.deadline ?? null;
  const now = useNow(deadline !== null);
  const totalMs = (table?.turnTimeoutSec ?? 0) * 1000;

  // Reaktiot: uusista tapahtumista ja pelin päättymisestä (ei toisteta historiaa pöydän avautuessa).
  const [reactions, setReactions] = useState<Record<number, { kind: ReactionKind; n: number }>>({});
  const reactionN = useRef(0);
  const lastEvent = useRef<GameEvent | null | undefined>(undefined);
  const events = session?.events;
  const result = session?.result ?? null;
  const fire = (list: Reaction[]): void => {
    if (list.length === 0) return;
    setReactions((cur) => {
      const next = { ...cur };
      for (const r of list) next[r.seat] = { kind: r.kind, n: ++reactionN.current };
      return next;
    });
  };
  useEffect(() => {
    if (!events) return;
    if (lastEvent.current === undefined) {
      lastEvent.current = events[events.length - 1] ?? null; // pöydän avautuessa ei toisteta historiaa
      return;
    }
    const prev = lastEvent.current;
    lastEvent.current = events[events.length - 1] ?? null;
    const fresh = eventsAfter(events, prev ?? null);
    fire(reactionsForEvents(fresh));
  }, [events]);
  useEffect(() => {
    if (result) fire(reactionsForResult(result));
  }, [result]);
  useEffect(() => {
    if (Object.keys(reactions).length === 0) return;
    const id = setTimeout(() => setReactions({}), 1600);
    return () => clearTimeout(id);
  }, [reactions]);

  if (!session) return null;

  const selectedCards = selected.flatMap((i) => (i < hand.length ? [hand[i]] : []));
  // Omat avoimet pöytäkortit (ruotsalainen paskahousu): valittavissa omalla vuorolla, jos jokin pöytäkorttisiirto on laillinen.
  const myTablePile = mySeat !== null ? base?.piles.find((p) => p.id === `table-${mySeat}`) : undefined;
  const tableCardsShown = myTablePile ? myTablePile.cards.slice(-8) : [];
  const selectedTableCards = selectedTable.flatMap((i) => (i < tableCardsShown.length ? [tableCardsShown[i]] : []));
  const buttons = canAct ? moveButtons(moves, selectedCards, selectedTableCards) : [];
  const ids = uniqueIds(hand);
  const toggle = (i: number): void => setSelected((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((a, b) => a - b)));
  const toggleTable = (i: number): void => setSelectedTable((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((a, b) => a - b)));
  const play = (m: LabeledMove): void => {
    setSelected([]);
    setSelectedTable([]);
    void app.sendMove(m, tableId);
  };
  const count = seats.length;
  const order = displayOrder(count, mySeat);
  const scale = count > 6 ? 0.85 : 1;
  const angles = fanAngles(hand.length);
  const iAmHost = !!table && table.createdBy === state.user?.id;

  return (
    <div className="table-screen">
      <header className="topbar">
        <button type="button" onClick={() => app.closeTable(tableId)}>← Lobbyyn</button>
        <h2>{table?.gameName ?? 'Pöytä'}{table?.number !== undefined ? ` · pöytä ${table.number}` : ''}</h2>
        <span className="muted">{spectator ? 'Katsot pöytää' : ''}</span>
        <button type="button" onClick={() => void app.leave(tableId)}>{spectator ? 'Lopeta seuraaminen' : 'Poistu pöydästä'}</button>
        <div className="topbar-opts">
          <label className="toggle">
            <input type="checkbox" checked={finnish} onChange={(e) => setFinnish(e.target.checked)} /> Suomalaiset indeksit
          </label>
          <label className="toggle">
            <input type="checkbox" checked={fourColor} onChange={(e) => setFourColor(e.target.checked)} /> Neliväripakka
          </label>
          <PushToggle />
        </div>
      </header>
      <div className="table-body">
        <section className="stage">
          <div className="felt" aria-label="Pelipöytä">
            <div className="felt-center">
              {waiting ? (
                <div className="waiting">
                  <p>Odotetaan pelaajia… {table ? `${table.seats.filter((s) => s.user || s.isBot).length}/${table.seats.length}` : ''}</p>
                  {iAmHost && !spectator && (
                    <div className="actions">
                      <button type="button" onClick={() => void app.addBot(tableId)}>Lisää botti</button>
                      <button type="button" className="primary" onClick={() => void app.startTable(tableId)}>Aloita (botit täyttävät)</button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="piles">
                    {base?.piles.map((p) => (
                      <Pile
                        key={p.id}
                        pile={p}
                        finnish={finnish}
                        fourColor={fourColor}
                        pick={myTurn && p.id === myTablePile?.id ? { playable: playableTableCards(moves), selected: selectedTable, toggle: toggleTable } : undefined}
                      />
                    ))}
                  </div>
                  {base?.status && <div className="status-line">{turnStatusText(base.status, mySeat, (i) => playerName(seats, i))}</div>}
                  {!spectator && showAutoAcceptHint(moves) && <div className="status-line muted" data-testid="auto-accept-hint">{AUTO_ACCEPT_HINT}</div>}
                </>
              )}
            </div>
            {seats.map((s) => {
              const slot = order.indexOf(s.index);
              const pos = seatPosition(slot < 0 ? 0 : slot, count);
              return <Seat key={s.index} seat={s} deadline={deadline} totalMs={totalMs} now={now} left={pos.left} top={pos.top} scale={scale} fourColor={fourColor} reaction={reactions[s.index]} />;
            })}
          </div>
          {session.message && <p className="error" role="alert">{session.message}</p>}
          <div className="controls">
            {spectator ? (
              <p className="muted">Katsot pöytää. Käsikortit eivät näy.</p>
            ) : (
              <>
                <div className="move-bar" aria-label="Siirrot">
                  {canAct && buttons.map((m, i) => (
                    <button key={i} type="button" className="primary move" onClick={() => play(m)}>{m.label}</button>
                  ))}
                  {myTurn && buttons.length === 0 && (
                    <span className="muted">{selectedCards.length + selectedTableCards.length > 0 ? 'Valitulle yhdistelmälle ei ole siirtoa.' : hasCardMoves(moves) ? 'Valitse pelattavat kortit.' : ''}</span>
                  )}
                  {!myTurn && !finished && !waiting && <span className="muted">Odotetaan toista pelaajaa…</span>}
                  {selected.length + selectedTable.length > 0 && <button type="button" onClick={() => (setSelected([]), setSelectedTable([]))}>Tyhjennä valinta</button>}
                </div>
                <div className="hand" aria-label="Oma käsi">
                  {hand.map((c, i) => (
                    <div key={ids[i]} className="hand-card" style={{ transform: `rotate(${angles[i] ?? 0}deg)` }}>
                      <CardView
                        card={c}
                        finnish={finnish}
                        fourColor={fourColor}
                        width={64}
                        selected={selected.includes(i)}
                        dimmed={isDimmed(c, moves, myTurn)}
                        onClick={() => toggle(i)}
                        onDoubleClick={() => {
                          const q = myTurn ? quickMove(c, moves) : null;
                          if (q) play(q);
                        }}
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
        <SidePanel session={session} game={base?.game ?? table?.gameType ?? ''} name={nameOf} tableId={tableId} />
      </div>
      {finished && showResult && <ResultDialog session={session} seats={seats} name={nameOf} onClose={() => setShowResult(false)} />}
    </div>
  );
}
