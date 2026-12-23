import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { LabeledMove, PileView } from '@korttipeli/engine';
import { shownOf } from '../state/reducer.ts';
import type { ChatLine, TableSession } from '../state/reducer.ts';
import { eventLines, tractorBanner } from '../game/eventText.ts';
import { autoAcceptHint, showAutoAcceptHint, capturedSide, displayOrder, trickPileSeat, fanAngles, makeSeatDisplays, playerName, remainingMs, seatPosition, spreadScale, statusLine, timerProgress, timerText } from '../game/layout.ts';
import type { SeatDisplay } from '../game/layout.ts';
import { swipeAdd, swipeEnabled, swipeFinish } from '../game/swipe.ts';
import { toggleHandSelection, automaticCapture, casinoQuickMove, deckMove, fourChoice, hasCardMoves, isDimmed, isFourChoiceMove, moveButtons, pickUpMove, sortHandRedTwos, playableTableCards, quickPlayMove, takeOptions, tryRedKingMove, uniqueIds } from '../game/moves.ts';
import { EMPTY_OWNERS, advanceOwners, pileSeat } from '../game/trickPiles.ts';
import type { OwnerState } from '../game/trickPiles.ts';
import { THROW_AREA_EXTRA_H, THROW_AREA_W, THROW_VISIBLE, isThrowPile, pileThrows, playersOfCards, seatDirection } from '../game/throw.ts';
import type { PlacedThrow } from '../game/throw.ts';
import { DEAL_SUMMARY_DELAY_MS, frameHidden, shownCount, useFlights } from '../game/useFlights.ts';
import type { ZoneMap } from '../game/frame.ts';
import { FlightLayer } from './FlightLayer.tsx';
import { AceBanner, SevensBoard, useTimedBanner } from './SevensBoard.tsx';
import { GiveHint, GiveOverlay } from './GiveSign.tsx';
import { giveSignOf } from '../game/giveSign.ts';
import { DEFAULT_SUIT_ORDER, aceChoiceOf, sevensViewOf, sortHandBySuit } from '../game/sevens.ts';
import type { AceChoice } from '../game/sevens.ts';
import { useFlipHand, useSuitDrag } from '../game/useSuitDrag.ts';
import { suitKey } from '../game/cards.ts';
import { BURY_COUNT, followCount, groupStarts, handColumns, isFreeSelection, submitMove, tractorViewOf } from '../game/tractor.ts';
import { TractorHandResult, TractorInfo, TractorTrick } from './TractorTable.tsx';
import { usePileFan } from './PileFan.tsx';
import { casinoDoubleClickMove, mokitOf, mokkiMarkers } from '../game/casino.ts';
import { isInspectablePile, pileInspectEnabled } from '../game/pileFan.ts';
import { TakeOptions } from './TakeOptions.tsx';
import { AutoMoveBar, BurnBanner, CapturedPileStack, DeckStack, OpponentHand, SweepBanner, isCapturedPile } from './TableExtras.tsx';
import { isDeckPile } from '../game/deck.ts';
import { useDevCheck, useDevFrameCheck, useStepPlayer } from '../game/useStepPlayer.ts';
import { BurnStack } from './BurnStack.tsx';
import { playBurnSound } from '../game/sound.ts';
import { parseRedKingRejected, prefersReducedMotion, useRedKingAnim } from '../game/redking.ts';
import type { RedKingAnim } from '../game/redking.ts';
import { FINNISH_INDEX_KEY, FOUR_COLOR_KEY } from '../state/controller.ts';
import { useAppState, useController, useLocalFlag } from '../state/useApp.ts';
import { namedResultMsg } from '@korttipeli/engine';
import { tMsg } from '../i18n/index.ts';
import { useI18n } from '../i18n/react.ts';
import { gameLabel } from '../game/config.ts';
import { symbolLabel } from '../game/cards.ts';
import { Avatar } from './Avatar.tsx';
import { CardView } from './CardView.tsx';
import { ChatMessageMenu } from './ChatMessageMenu.tsx';
import { SpectatorList } from './SpectatorList.tsx';
import { RuleHelpSync, useRuleHelp } from './RuleHelp.tsx';
import { bubbleContent, characterReaction, eventsAfter, reactionClass, reactionsForEvents, reactionsForResult } from '../game/reactions.ts';
import type { Reaction, ReactionKind } from '../game/reactions.ts';
import type { GameEvent } from '@korttipeli/engine';
import type { DealSummary, UnitSummary } from '../../../engine/src/games/kasino.ts';
import { CasinoResultView, DealSummaryView, casinoDetails, casinoResultTitle, summaryOfEvent } from './CasinoSummary.tsx';

interface BurnHistoryGroup {
  cards: string[];
  burnCard: string | null;
}

interface BurnHistoryData {
  removedBeforeDeal: string[];
  burnHistory: BurnHistoryGroup[];
}

export function burnHistoryOf(details: unknown): BurnHistoryData | null {
  if (!details || typeof details !== 'object') return null;
  const d = details as Record<string, unknown>;
  const before = Array.isArray(d.removedBeforeDeal) ? d.removedBeforeDeal.filter((c): c is string => typeof c === 'string') : [];
  const groups = Array.isArray(d.burnHistory)
    ? d.burnHistory.flatMap((raw): BurnHistoryGroup[] => {
        if (!raw || typeof raw !== 'object') return [];
        const g = raw as Record<string, unknown>;
        const cards = Array.isArray(g.cards) ? g.cards.filter((c): c is string => typeof c === 'string') : [];
        const burnCard = typeof g.burnCard === 'string' ? g.burnCard : null;
        return cards.length > 0 ? [{ cards, burnCard }] : [];
      })
    : [];
  return before.length > 0 || groups.length > 0 ? { removedBeforeDeal: before, burnHistory: groups } : null;
}

/** Käsikortin indeksi elementistä (tai sen esivanhemmasta), jos se on käsikortti. */
function handIndexAt(el: Element | null): number | null {
  const n = el?.closest?.('[data-hand-idx]')?.getAttribute('data-hand-idx');
  return n === null || n === undefined ? null : Number(n);
}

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
// Vakaa nimifunktio paikkojen nimistä (avain = JSON [[index, nimi], ...]),
// jottei SidePanelin tapahtumarivejä lasketa joka renderöinnillä uudelleen
function useNameOf(seatNamesKey: string, t: ReturnType<typeof useI18n>['t']): (i: number) => string {
  return useMemo(() => {
    const names = new Map<number, string>(JSON.parse(seatNamesKey) as [number, string][]);
    return (i: number): string => names.get(i) ?? t('seat.name', { n: i + 1 });
  }, [seatNamesKey, t]);
}

function ReactionProp({ avatarId, kind }: { avatarId: string | null | undefined; kind: ReactionKind }) {
  const cr = characterReaction(avatarId, kind);
  const content = bubbleContent(cr);
  if (!content) return null;
  return <span className={`react-prop${cr.motion === 'rise' ? ' rise' : ''}`} aria-hidden="true">{content}</span>;
}

function Seat(props: { seat: SeatDisplay; slot: number; deadline: string | null; totalMs: number; now: number; left: number; top: number; scale: number; fourColor: boolean; captured?: PileView; capturedRk?: RedKingAnim; capturedMarkers?: (string | null)[]; capturedSettling?: boolean; finnish?: boolean; reaction?: { kind: ReactionKind; n: number }; rejection?: RedKingAnim; pulse?: number }) {
  const { seat, slot, deadline, totalMs, now, left, top, scale, fourColor, captured, capturedRk, capturedMarkers, capturedSettling, finnish, reaction, rejection, pulse } = props;
  const { t } = useI18n();
  const rem = seat.isActive ? remainingMs(deadline, now) : null;
  const progress = rem !== null ? timerProgress(rem, totalMs) : 1;
  const cls = ['seat', seat.isActive ? 'active' : '', seat.isMe ? 'me' : '', seat.isFree ? 'free' : '', !seat.connected ? 'offline' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls} style={{ left: `${left}%`, top: `${top}%`, transform: `translate(-50%, -50%) scale(${scale})` }} data-seat={seat.index} data-slot={slot} data-active={seat.isActive}>
      <div className="seat-react">
      <div key={`av-${reaction?.n ?? 0}`} className={`seat-avatar ${reactionClass(reaction?.kind, seat.avatarId)}`} style={{ ['--progress' as string]: progress }}>
        {seat.isFree ? <div className="avatar avatar-fallback free-slot" style={{ width: 52, height: 52 }}>?</div> : <Avatar name={seat.name} avatarId={seat.avatarId} size={52} className={seat.isActive ? 'idle-sway' : ''} />}
        {rem !== null && <span className="timer-text">{timerText(rem)}</span>}
        {pulse !== undefined && <span key={`pulse-${pulse}`} className="seat-pulse" data-testid="seat-pulse" aria-hidden="true" />}
      </div>
      {reaction && !seat.isFree && <ReactionProp key={`prop-${reaction.n}`} avatarId={seat.avatarId} kind={reaction.kind} />}
      </div>
      {rejection && rejection.phase === 'reject' && (
        <div className="rk-reject" key={`rk-${rejection.n}`} role="status">
          {!seat.isMe && <span className="rk-ghost"><CardView card={rejection.card} fourColor={fourColor} size="mini" /></span>}
          <span className="rk-banner"><span aria-hidden="true">✖ </span>{t('rk.rejected')}</span>
        </div>
      )}
      <div className="seat-name">{seat.name}</div>
      <div className="seat-badges">
        {seat.isBot && <span className="badge">{t('seat.badge.bot')}</span>}
        {seat.autopilot && <span className="badge warn">{t('seat.badge.autopilot')}</span>}
        {!seat.connected && <span className="badge warn">{t('seat.badge.away')}</span>}
        {seat.isActive && <span className="badge turn">{t('seat.badge.turn')}</span>}
      </div>
      {!seat.isMe && seat.handCount > 0 && (
        <OpponentHand count={seat.handCount} fourColor={fourColor} title={t('seat.cards', { count: seat.handCount })} />
      )}
      {(seat.scoreText !== null || seat.infoLines.length > 0) && (
        <div className="seat-infos">
          {seat.scoreText !== null && <div className="seat-score">{t('seat.score', { score: seat.scoreText })}</div>}
          {seat.infoLines.map((l) => (
            <div key={l} className="seat-info">{l}</div>
          ))}
        </div>
      )}
      {captured && <CapturedPileStack pile={captured} fourColor={fourColor} finnish={finnish} rk={capturedRk} markers={capturedMarkers} settling={capturedSettling} side={capturedSide(left, slot)} />}
    </div>
  );
}

/** Pinon näkyvä korttimäärä pelinaikaisessa pino-näkymässä (päällimmäiset); `all` näyttää kaikki. */
const PILE_VIEW_LIMIT = 8;

function Pile({ pile, finnish, fourColor, pick, rk, take, hidden, burnMark, all, spread, hideCount, throws, onPickUp, onDeck, deckLabel, inspect, autoMove }: { pile: PileView; finnish: boolean; fourColor: boolean; rk?: { anim: RedKingAnim; flip: boolean }; pick?: { playable: Set<string>; selected: number[]; toggle: (i: number) => void }; take?: Set<string>; /** Piilotettavat kortit uid:llä (saapuva lentokopio on päällä). */ hidden?: ReadonlySet<string>; /** Kaadon korostus (B): korostettavat uid:t, muut himmenevät. */ burnMark?: ReadonlySet<string>; all?: boolean; spread?: boolean; hideCount?: boolean; throws?: (shown: readonly string[], first: number) => PlacedThrow[]; onPickUp?: () => void; onDeck?: () => void; deckLabel?: string; inspect?: boolean; autoMove?: { ms: number; n: number } }) {
  const { t } = useI18n();
  const cardsRef = useRef<HTMLDivElement>(null);
  const { handlers: fanHandlers, fan } = usePileFan({ enabled: !!inspect, cards: pile.cards, target: cardsRef, render: (c) => <CardView card={c} finnish={finnish} fourColor={fourColor} size="pile" /> });
  // Ottopakka (selkäpuoli ylös): kerrospino ilman korttimäärää. Näkyvät kortit (ramina: valttikortti) piirretään kuten ennen.
  if (isDeckPile(pile.id) && pile.cards.length === 0) {
    return (
      <div className="pile" data-pile={pile.id}>
        <DeckStack count={pile.count} fourColor={fourColor} onActivate={onDeck} activateLabel={deckLabel ?? t('deck.try')} />
        <div className="pile-label">{tMsg(pile.labelMsg, pile.label)}</div>
        {autoMove && <AutoMoveBar ms={autoMove.ms} n={autoMove.n} />}
      </div>
    );
  }
  // Heitetyt kortit (lyöntipakka/pelipakka/tikki): näkyvissä päällimmäiset THROW_VISIBLE korttia hajalleen heitettyinä.
  const thrown = !!throws && !spread;
  const shown = thrown ? pile.cards.slice(-THROW_VISIBLE) : all ? pile.cards : pile.cards.slice(-PILE_VIEW_LIMIT);
  // Yli 8 kortin pino tiivistyy samaan leveyteen kuin 8 kortin pino, jotta kaikki kortit mahtuvat.
  const compact = !spread && !thrown && shown.length > PILE_VIEW_LIMIT;
  const placed = throws && thrown ? throws(shown, pile.cards.length - shown.length) : null;
  // Kortin avain ja piilotus ovat uid (`koodi#n`, n = esiintymä pinossa): kortti säilyy samana DOM-solmuna, kun pino kasvaa (3.4).
  const uids = uniqueIds(pile.cards);
  const firstIdx = pile.cards.length - shown.length;
  const stepVar = compact ? `calc(var(--pile-step) * ${PILE_VIEW_LIMIT - 1} / ${shown.length - 1})` : undefined;
  return (
    <div className={`pile${rk && !rk.flip ? ' rk-glow' : ''}`} data-pile={pile.id}>
      <div
        ref={cardsRef}
        {...fanHandlers}
        className={`pile-cards${shown.length === 0 && pile.count === 0 ? ' empty' : ''}${spread ? ' spread' : ''}${thrown ? ' thrown' : ''}${onPickUp ? ' pickable' : ''}`}
        {...(onPickUp ? { role: 'button', tabIndex: 0, 'aria-label': t('pile.pickUp'), title: t('pile.pickUp'), onClick: onPickUp, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPickUp(); } } } : {})}
        style={spread ? { ['--spread-scale' as string]: spreadScale(shown.length) } : thrown && shown.length > 0 ? { width: `calc(var(--card-pile) * ${THROW_AREA_W.toFixed(3)})`, height: `calc(var(--card-pile) * ${(1.4 + THROW_AREA_EXTRA_H).toFixed(3)})` } : { ...(stepVar ? { ['--pile-step' as string]: stepVar } : {}), width: `calc(var(--card-pile) + ${Math.max(0, shown.length - 1)} * var(--pile-step))` }}>
        {shown.length === 0 && pile.count === 0 && <div className="pile-empty" />}
        {shown.length === 0 && pile.count > 0 && <CardView card={null} fourColor={fourColor} size="pile" />}
        {shown.map((c, i) => (
          <span key={uids[firstIdx + i]} data-pcard={c} data-uid={uids[firstIdx + i]} className={[take ? (take.has(c) ? 'take-hi' : 'take-dim') : '', burnMark ? (burnMark.has(uids[firstIdx + i]) ? 'burn-hi' : 'burn-dim') : ''].filter(Boolean).join(' ') || undefined} {...(placed?.[i] ? { 'data-rot': placed[i].rot.toFixed(2) } : {})} style={{ left: placed ? 'calc(50% - var(--card-pile) / 2)' : `calc(${i} * var(--pile-step))`, ...(placed ? { top: `calc(var(--card-pile) * ${(THROW_AREA_EXTRA_H / 2).toFixed(3)})` } : {}), ...(placed?.[i] ? { transform: `translate(calc(var(--card-pile) * ${placed[i].dx.toFixed(3)}), calc(var(--card-pile) * ${placed[i].dy.toFixed(3)})) rotate(${placed[i].rot.toFixed(2)}deg)` } : {}), ...(hidden?.has(uids[firstIdx + i]) ? { visibility: 'hidden' as const } : {}) }}>
            {pick && pick.playable.has(c) ? (
              <CardView card={c} finnish={finnish} fourColor={fourColor} size="pile" selected={pick.selected.includes(i)} onClick={() => pick.toggle(i)} />
            ) : (
              <CardView card={c} finnish={finnish} fourColor={fourColor} size="pile" />
            )}
          </span>
        ))}
        {rk?.flip && rk.anim.revealedCard && rk.anim.phase !== 'reject' && (
          <div className={`rk-flip rk-${rk.anim.phase}`} key={`flip-${rk.anim.n}`} data-testid="rk-revealed" aria-label={t('rk.revealedAria', { card: symbolLabel(rk.anim.revealedCard) })}>
            <CardView card={rk.anim.revealedCard} finnish={finnish} fourColor={fourColor} size="pile" />
          </div>
        )}
      </div>
      <div className="pile-label">{tMsg(pile.labelMsg, pile.label)}{isDeckPile(pile.id) || hideCount ? '' : ` · ${pile.count}`}</div>
      {autoMove && <AutoMoveBar ms={autoMove.ms} n={autoMove.n} />}
      {fan}
    </div>
  );
}

function ResultDialog({ session, seats, name, onClose, onRematch, onLeave, finnish, fourColor }: { session: TableSession; seats: SeatDisplay[]; name: (i: number) => string; onClose: () => void; onRematch: (() => void) | null; onLeave: (() => void) | null; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  const r = session.result;
  if (!r) return null;
  const casino = casinoDetails(r.details);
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
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('result.aria')}>
      <div className={`modal result${casino ? ' wide' : ''}`}>
        <h2>{t('result.title')}</h2>
        <p>{(casino && casinoResultTitle(r, casino, name, t)) ?? tMsg(namedResultMsg(r.summaryMsg, name) ?? r.summaryMsg, r.summary)}</p>
        <div className="result-faces" aria-hidden="true">
          {r.winners.map((i) => face(i, 'win'))}
          {r.losers.map((i) => face(i, 'lose'))}
        </div>
        {r.winners.length > 0 && <p>{t('result.winners', { names: r.winners.map(name).join(', ') })}</p>}
        {r.losers.length > 0 && <p>{t('result.losers', { names: r.losers.map(name).join(', ') })}</p>}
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
        {casino && <CasinoResultView details={casino} unitName={(u) => unitLabel(u, name)} finnish={finnish} fourColor={fourColor} />}
        <div className="modal-actions">
          {onLeave && <button type="button" onClick={onLeave}>{t('table.leave')}</button>}
          <button type="button" onClick={onClose}>{t('result.watchTable')}</button>
          {onRematch && <button type="button" className="primary" onClick={onRematch}>{t('table.rematch')}</button>}
        </div>
      </div>
    </div>
  );
}

function BurnHistoryDialog({ data, onClose, finnish, fourColor }: { data: BurnHistoryData; onClose: () => void; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  const cards = (list: string[], burnCard: string | null) => (
    <div className="burn-history-cards">
      {list.map((card, i) => {
        const burner = burnCard !== null && i === list.length - 1 && card === burnCard;
        return (
          <span key={`${card}#${i}`} className={burner ? 'burn-history-card burner' : 'burn-history-card'}>
            <CardView card={card} finnish={finnish} fourColor={fourColor} size="mini" />
            {burner && <span>{t('burnHistory.burnCard')}</span>}
          </span>
        );
      })}
    </div>
  );
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('burnHistory.title')}>
      <div className="modal burn-history">
        <h2>{t('burnHistory.title')}</h2>
        {data.removedBeforeDeal.length > 0 && (
          <section>
            <h3>{t('burnHistory.beforeDeal')}</h3>
            {cards(data.removedBeforeDeal, null)}
          </section>
        )}
        {data.burnHistory.map((group, i) => (
          <section key={i}>
            <h3>{t('burnHistory.group', { n: i + 1 })}</h3>
            {cards(group.cards, group.burnCard)}
          </section>
        ))}
        <div className="modal-actions"><button type="button" onClick={onClose}>{t('common.close')}</button></div>
      </div>
    </div>
  );
}

function unitLabel(u: UnitSummary, name: (i: number) => string): string {
  return u.seats.map(name).join(' + ');
}

/** Jaon lopun yhteenveto pelin aikana (ei estä pelaamista); sulkeutuu käyttäjän toimesta tai korvautuu seuraavalla. */
function DealPanel({ summary, lowerIsBetter, name, onClose, finnish, fourColor }: { summary: DealSummary; lowerIsBetter: boolean; name: (i: number) => string; onClose: () => void; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  return (
    <div className="deal-panel" role="dialog" aria-label={t('cs.panelAria')}>
      <div className="deal-panel-head">
        <h3>{t(lowerIsBetter ? 'cs.roundOver' : 'cs.dealOver', { n: summary.dealNo })}</h3>
        <button type="button" onClick={onClose}>{t('cs.close')}</button>
      </div>
      <DealSummaryView summary={summary} unitName={(u) => unitLabel(u, name)} lowerIsBetter={lowerIsBetter} finnish={finnish} fourColor={fourColor} />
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
  const { t, locale } = useI18n();
  const { user, blocked } = useAppState();
  const [text, setText] = useState('');
  const logRef = useRef<HTMLUListElement>(null);
  // locale riippuvuutena (vaikka sitä ei lueta suoraan): loki muotoillaan uudelleen kielen vaihtuessa.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lines = useMemo(() => eventLines(game, session.events, name, 60), [game, session.events, name, locale]);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines, session.chat.length]);
  return (
    <aside className="side">
      <h3>{t('table.log')}</h3>
      <ul className="log" ref={logRef} aria-label={t('table.logAria')}>
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      <SpectatorList tableId={tableId} spectators={session.spectators} canBan={session.mySeat !== null && !session.spectating} />
      <h3>{t('table.chat')}</h3>
      <ul className="chat" aria-label={t('table.chat')}>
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
        <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder={t('table.messagePlaceholder')} aria-label={t('table.messageAria')} />
        <button type="submit" disabled={text.trim() === ''}>{t('common.send')}</button>
      </form>
    </aside>
  );
}

export function TableScreen({ tableId }: { tableId: string }) {
  const app = useController();
  const { t, locale } = useI18n();
  const state = useAppState();
  const live = state.sessions[tableId];
  // Pöytä renderöidään jonon näyttämästä vaiheesta, ei uusimmasta palvelintilasta (animaatiojono.md 3.1).
  /* eslint-disable react-hooks/exhaustive-deps -- shown riippuu vain jonosta ja uusimmasta tilasta, ei esim. chatista */
  const shown = useMemo(() => (live ? shownOf(live) : null), [live?.queue, live?.events, live?.view, live?.turn, live?.seq]);
  /* eslint-enable react-hooks/exhaustive-deps */
  const session = live && shown ? { ...live, view: shown.view, turn: shown.turn, events: shown.events, seq: shown.seq, result: shown.idle ? live.result : null } : live;
  const [finnish, setFinnish] = useLocalFlag(FINNISH_INDEX_KEY);
  const [fourColor, setFourColor] = useLocalFlag(FOUR_COLOR_KEY);
  const [selected, setSelected] = useState<number[]>([]);
  const [showResult, setShowResult] = useState(true);
  const [showBurnHistory, setShowBurnHistory] = useState(false);
  const [dismissedDeal, setDismissedDeal] = useState<number | null>(null);
  const [readyDeal, setReadyDeal] = useState<number | null>(() => {
    for (let i = (session?.events.length ?? 0) - 1; i >= 0; i--) {
      const d = summaryOfEvent(session!.events[i])?.dealNo;
      if (d !== undefined) return d;
    }
    return null;
  });
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Risti-seiska: käden maajärjestys (näkymäasetus, pysyy jaon ajan) ja ässävalinnan dialogi.
  const [groupOrder, setGroupOrder] = useState<string[]>([...DEFAULT_SUIT_ORDER]);
  const [aceDialog, setAceDialog] = useState<AceChoice | null>(null);
  const [aceBanner, showAceBanner] = useTimedBanner();
  const handRef = useRef<HTMLDivElement>(null);
  const dragClickBlock = useRef(false);
  const blockDragClick = useCallback((): void => {
    dragClickBlock.current = true;
    setTimeout(() => { dragClickBlock.current = false; }, 0);
  }, []);
  // Uusi peli alkaa seq 0:sta: edellisen pelin sulkemiset nollataan.
  const seqNow = session?.seq ?? 0;
  const [prevSeqNow, setPrevSeqNow] = useState(seqNow);
  if (prevSeqNow !== seqNow) {
    setPrevSeqNow(seqNow);
    if (seqNow < prevSeqNow) {
      setDismissedDeal(null);
      setReadyDeal(null);
      setShowResult(true);
      setGroupOrder([...DEFAULT_SUIT_ORDER]);
    }
  }
  const [selectedTable, setSelectedTable] = useState<number[]>([]);
  const [previewTake, setPreviewTake] = useState<string[] | null>(null);
  const [hoverCard, setHoverCard] = useState<number | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hoverOn = (i: number): void => {
    clearTimeout(hoverTimer.current);
    setHoverCard(i);
  };
  // Viive: osoitin ehtii siirtyä käsikortilta pöydän päällä oleviin nappeihin.
  const hoverOff = (): void => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHoverCard(null), 350);
  };
  useEffect(() => () => clearTimeout(hoverTimer.current), []);
  const rootRef = useRef<HTMLDivElement>(null);
  // Yläpalkin todellinen korkeus CSS-muuttujaan: jaon paneeli (position: fixed) alkaa sen alta riippumatta rivityksestä.
  useEffect(() => {
    const root = rootRef.current;
    const bar = root?.querySelector('.topbar');
    if (!root || !bar) return;
    const sync = (): void => { root.style.setProperty('--topbar-h', `${bar.getBoundingClientRect().height}px`); };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);

  const table = session?.table ?? state.tables[tableId] ?? null;
  const view = session?.view ?? null;
  const base = view;
  const spectator = !session || session.spectating || base?.viewer === 'spectator' || (session.mySeat === null && base !== null);
  const mySeat = base && typeof base.viewer === 'number' ? base.viewer : spectator ? null : (session?.mySeat ?? null);
  const rawHand: string[] = base && mySeat !== null && table?.status !== 'waiting' ? (base.players[mySeat]?.hand ?? []) : [];
  // Paskahousu: punaiset kakkoset (pienimmät) vasempaan laitaan; legacy-pöydässä (redTwoOrdinary=false) vanha järjestys.
  const redTwoOrdinary = (base?.game ?? table?.gameType) === 'paskahousu' && table?.variantConfig?.redTwoOrdinary !== false;
  const sevens = sevensViewOf(base);
  const tractor = tractorViewOf(base);
  const suitDrag = useSuitDrag({ enabled: !!sevens && !spectator, handRef, order: groupOrder, setOrder: setGroupOrder, blockClick: blockDragClick });
  const hand = sevens ? sortHandBySuit(rawHand, suitDrag.preview ?? groupOrder, sevens.aceValue) : sortHandRedTwos(rawHand, redTwoOrdinary);
  useFlipHand(handRef, hand.join(), suitDrag.suit, !!sevens);
  const moves: LabeledMove[] = view?.legalMoves ?? [];
  // Uuden pelin odotustilassa (table.rematch, paikkoja vapaana) vanha päättynyt näkymä ei ole enää "päättynyt peli".
  const finished = base?.phase === 'finished' && table?.status !== 'waiting';
  // activeSeats = kaikki siirtokelpoiset (valepaskassa myös epäilijät); turnSeats = vuoropaikat (korostus, vuoroaika).
  const activeSeats = session && session.turn.activeSeats.length > 0 ? session.turn.activeSeats : (base?.activePlayers ?? []);
  const turnSeats = session?.turn.turnSeats ?? activeSeats;
  // Syötteen portti (3.5): vain kun jono on levossa ja näytetty tila on uusin.
  const canAct = !spectator && !finished && mySeat !== null && activeSeats.includes(mySeat) && (shown?.idle ?? true);
  const myTurn = canAct && turnSeats.includes(mySeat);
  const waiting = table?.status === 'waiting' || !base;

  // Valinta nollataan kun käsi muuttuu
  const selectionKey = `${hand.join(',')}|${session?.seq}`;
  const [prevSelectionKey, setPrevSelectionKey] = useState(selectionKey);
  if (prevSelectionKey !== selectionKey) {
    setPrevSelectionKey(selectionKey);
    setSelected([]);
    setSelectedTable([]);
    setPreviewTake(null);
  }
  // Jo valmiina avattu tulos näytetään heti; katselun aikana päättyvä peli vasta animaatioiden ja pöytäviiveen jälkeen.
  const [resultReady, setResultReady] = useState(finished);
  const [previousFinished, setPreviousFinished] = useState(finished);
  if (finished !== previousFinished) {
    setPreviousFinished(finished);
    if (finished) {
      setShowResult(true);
      setResultReady(false);
    } else if (!finished) setResultReady(false);
  }

  const seatsAll = makeSeatDisplays({ table, base, activeSeats: turnSeats, mySeat, playing: !finished && !waiting });
  // Tractorin joukkueet, tasot ja roolit ovat aina näkyvässä tilarivissä, joten niitä ei toisteta paikkojen vieressä.
  const seatsRaw = tractor ? seatsAll.map((s) => ({ ...s, infoLines: [] })) : seatsAll;
  const nameOf = useNameOf(JSON.stringify(seatsRaw.map((s) => [s.index, s.name])), t);

  const deadline = session?.turn.deadline ?? null;
  const now = useNow(deadline !== null);
  const totalMs = (table?.turnTimeoutSec ?? 0) * 1000;

  // Reaktiot: uusista tapahtumista ja pelin päättymisestä (ei toisteta historiaa pöydän avautuessa).
  const [reactions, setReactions] = useState<Record<number, { kind: ReactionKind; n: number }>>({});
  const reactionN = useRef(0);
  const lastEvent = useRef<GameEvent | null | undefined>(undefined);
  const { anim: rk, start: startRk } = useRedKingAnim();
  const events = session?.events;
  // Jaon yhteenvetopaneeli odottaa animaatioiden loppua (+ tauko); pöydän avautuessa jo ollut yhteenveto näytetään heti.
  let latestDealNo: number | null = null;
  for (let i = (events?.length ?? 0) - 1; i >= 0 && latestDealNo === null; i--) latestDealNo = summaryOfEvent(events![i])?.dealNo ?? null;
  const result = session?.result ?? null;
  const reactionTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const fire = (list: Reaction[]): void => {
    if (list.length === 0) return;
    setReactions((cur) => {
      const next = { ...cur };
      for (const r of list) next[r.seat] = { kind: r.kind, n: ++reactionN.current };
      return next;
    });
  };
  useEffect(() => {
    if (result) fire(reactionsForResult(result));
  }, [result]);
  useEffect(() => {
    if (Object.keys(reactions).length === 0) return;
    const id = setTimeout(() => setReactions({}), 1600);
    return () => clearTimeout(id);
  }, [reactions]);

  const { flights, done: flightDone, land: flightLand, pulses, hidden, pending, burn, reveal, sweep, settleIn, busy } = useFlights({ root: rootRef, game: base?.game ?? table?.gameType ?? '', events, view: base, mySeat, seq: session?.seq, epoch: live?.queue.epoch ?? 0, catchUp: live?.queue.catchUp ?? false, quiet: !live?.queue.current });
  const burnHi = useMemo(() => new Set(burn?.plan.highlight ?? []), [burn?.plan]);
  useStepPlayer({ app, tableId, queue: live?.queue, busy });
  useDevFrameCheck({ tableId, root: rootRef });
  useDevCheck({ app, tableId, root: rootRef, view: base, mySeat, seq: shown?.seq ?? 0, idle: (shown?.idle ?? false) && table?.status !== 'waiting' && !spectator, busy });

  const epochSeen = useRef(live?.queue.epoch ?? 0);
  const epochNow = live?.queue.epoch ?? 0;
  const quietNow = !live?.queue.current;
  useEffect(() => {
    if (!events) return;
    if (epochSeen.current !== epochNow) {
      // Pikakelaus: ohitetut tapahtumat eivät laukaise reaktioita.
      epochSeen.current = epochNow;
      if (quietNow) {
        lastEvent.current = events[events.length - 1] ?? null;
        return;
      }
    }
    if (lastEvent.current === undefined) {
      lastEvent.current = events[events.length - 1] ?? null; // pöydän avautuessa ei toisteta historiaa
      return;
    }
    const prev = lastEvent.current;
    lastEvent.current = events[events.length - 1] ?? null;
    const fresh = eventsAfter(events, prev ?? null);
    // Avatar reagoi vasta kun lyöty kortti on laskeutunut (jonossa olevat lennot valmiit; SPEC 22.10., F22).
    const reactions = reactionsForEvents(fresh);
    const wait = settleIn();
    if (wait > 0 && reactions.length > 0) {
      const id = setTimeout(() => { reactionTimers.current.delete(id); fire(reactions); }, wait);
      reactionTimers.current.add(id);
    } else fire(reactions);
    const banner = tractor ? fresh.flatMap((ev) => tractorBanner(ev, nameOf) ?? []).pop() : undefined;
    if (banner) showAceBanner(banner);
    for (const ev of fresh) {
      if (ev.type !== 'aceEnd' || typeof ev.player !== 'number') continue;
      const text = t(ev.value === 14 ? 'sevens.aceAnnounce14' : 'sevens.aceAnnounce1', { name: nameOf(ev.player) });
      const show = (): void => showAceBanner(text);
      if (wait > 0) {
        const id = setTimeout(() => { reactionTimers.current.delete(id); show(); }, wait);
        reactionTimers.current.add(id);
      } else show();
    }
    const rejected = fresh.flatMap((e) => parseRedKingRejected(e) ?? []);
    if (rejected.length > 0) startRk(rejected[rejected.length - 1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);
  useEffect(() => {
    const timers = reactionTimers.current;
    return () => { for (const id of timers) clearTimeout(id); };
  }, []);

  const [ownerState, setOwnerState] = useState<OwnerState>(EMPTY_OWNERS);
  const ownerNext = advanceOwners(ownerState, { game: base?.game ?? '', events, view: base });
  if (ownerNext !== ownerState) setOwnerState(ownerNext);
  const pileOwners = ownerNext.owners;

  // Vastustajan viuhka kasvaa vasta, kun lentävät kortit ovat perillä.
  const seats = pending.size === 0 ? seatsRaw : seatsRaw.map((x) => (pending.has(`seat:${x.index}`) ? { ...x, handCount: shownCount(x.handCount, pending, `seat:${x.index}`) } : x));

  useEffect(() => {
    if (!finished || resultReady || busy || !(shown?.idle ?? true)) return;
    const id = setTimeout(() => setResultReady(true), 3000);
    return () => clearTimeout(id);
  }, [finished, resultReady, busy, shown?.idle]);

  useEffect(() => {
    if (latestDealNo === null || readyDeal === latestDealNo || flights.length > 0 || sweep !== null) return;
    const dealNo = latestDealNo;
    const id = setTimeout(() => setReadyDeal(dealNo), prefersReducedMotion() ? 0 : DEAL_SUMMARY_DELAY_MS);
    return () => clearTimeout(id);
  }, [latestDealNo, readyDeal, flights.length, sweep]);

  // "Kaato!" ja ääni alkavat kaatosarjan vaiheessa B (lyöty kortti on jo laskeutunut).
  const burnN = burn && burn.phase !== 'play' ? burn.n : undefined;
  useEffect(() => {
    if (burnN !== undefined) playBurnSound();
  }, [burnN]);

  const help = useRuleHelp({ finnish, setFinnish, fourColor, setFourColor });

  // Liukuvalinta: pointerdown kortilla aloittaa, liu'utus viereisten samanarvoisten yli kerää, pointerup lyö/valitsee.
  // Vain jos liukuma kattaa >= 2 korttia; yhden kortin "liukuma" on tavallinen klikkaus (valinta/tuplaklikkaus ennallaan).
  // Tractorissa liukuma löisi parin heti, vaikka pelaaja olisi vasta kokoamassa yhdistelmää: valinta tehdään kortti kerrallaan.
  const swipeOn = !tractor && swipeEnabled(myTurn, (base?.game ?? table?.gameType) === 'kasino' || (base?.game ?? table?.gameType) === 'laistokasino', moves);
  const [swipeRaw, setSwipe] = useState<number[] | null>(null);
  // Jos vuoro/siirrot muuttuvat kesken liukuman (swipeOn false), liukuma ei näy eikä toteudu.
  const swipe = swipeOn ? swipeRaw : null;
  const swipeRef = useRef<number[] | null>(null);
  const swipeCtx = useRef({ on: swipeOn, hand, moves, play: (_m: LabeledMove): void => {}, keep: (_i: number[]): void => {}, explain: (_cards: string[]): void => {} });
  const swipeClickBlock = useRef(false);
  useEffect(() => {
    swipeCtx.current = { on: swipeOn, hand, moves, play: (m) => {
        // Sama kuin play() alempana (määritelty vasta hookien jälkeen).
        setSelected([]);
        setSelectedTable([]);
        setPreviewTake(null);
        setHoverCard(null);
        void app.sendMove(m, tableId);
      }, keep: (idx) => setSelected(idx), explain: help.explain };
  });
  const swipeSet = (v: number[] | null): void => {
    swipeRef.current = v;
    setSwipe(v);
  };
  const swipeActive = swipeRaw !== null;
  useEffect(() => {
    if (!swipeActive) return;
    const end = (cancel: boolean): void => {
      const path = swipeRef.current;
      swipeRef.current = null;
      setSwipe(null);
      if (!path || cancel) return;
      const { on, hand: h, moves: mv, play: doPlay, keep, explain } = swipeCtx.current;
      if (!on) return;
      const r = swipeFinish(path, h, mv);
      if (r.kind === 'single') return;
      // Liukuman jälkeinen click (jos selain sellaisen lähettää) ohitetaan.
      swipeClickBlock.current = true;
      setTimeout(() => { swipeClickBlock.current = false; }, 0);
      if (r.kind === 'play') doPlay(r.move);
      else {
        keep(r.indices);
        explain(r.indices.map((i) => h[i]));
      }
    };
    const up = (): void => end(false);
    const cancel = (): void => end(true);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, [swipeActive]);

  if (!session) return null;

  // Kasino/laisto: viimeisin jaon/kierroksen yhteenveto tapahtumista (näytetään kunnes suljetaan tai pelin tulos korvaa).
  let dealSummary: DealSummary | null = null;
  for (let i = (events?.length ?? 0) - 1; i >= 0 && !dealSummary; i--) dealSummary = summaryOfEvent(events![i]);
  const showDealPanel = !!dealSummary && !finished && dismissedDeal !== dealSummary.dealNo && readyDeal === dealSummary.dealNo;

  const selectedCards = selected.flatMap((i) => (i < hand.length ? [hand[i]] : []));
  // Omat avoimet pöytäkortit (ruotsalainen paskahousu): valittavissa omalla vuorolla, jos jokin pöytäkorttisiirto on laillinen.
  const myTablePile = mySeat !== null ? base?.piles.find((p) => p.id === `table-${mySeat}`) : undefined;
  const tableCardsShown = myTablePile ? myTablePile.cards : [];
  const selectedTableCards = selectedTable.flatMap((i) => (i < tableCardsShown.length ? [tableCardsShown[i]] : []));
  const freeSelection = isFreeSelection(tractor);
  // Tractorin ilmoitukset (enintään muutama) näkyvät heti ilman kortin valintaa: muuten pelkkä Passaa näyttäisi ainoalta siirrolta.
  const allButtons = tractor?.stage === 'declare' && selectedCards.length === 0 ? moves : moveButtons(moves, selectedCards, selectedTableCards);
  const buttons = canAct && !(freeSelection && selectedCards.length > 0) ? allButtons.filter((m) => !isFourChoiceMove(m)) : [];
  // Tractor: mikä tahansa valinta voidaan lähettää, vaikka se ei olisi legalMoves-otoksessa; palvelin ratkaisee ja selittää.
  const tractorSubmit = tractor && myTurn ? submitMove(tractor, moves, selectedCards) : null;
  const submitTractor = (): void => {
    if (!tractorSubmit) return;
    if ('known' in tractorSubmit) play(tractorSubmit.known);
    else help.attempt(tractorSubmit.attempt);
  };
  const tractorGaps = tractor ? groupStarts(hand, tractor.level, tractor.trump) : null;
  const tractorCols = tractor ? handColumns(hand.length) : null;
  // Risti-seiska: kortilla kaksi ässävaihtoehtoa (ace low/high) -> yksi nappi, joka avaa valintadialogin.
  const aceChoice = myTurn && selectedCards.length === 1 ? aceChoiceOf(moves, selectedCards[0]) : null;
  // Kasino/laistokasino: useat ottokombinaatiot omina nappeinaan pöydän päällä (loput siirrot siirtopalkissa).
  // Hover/fokus käsikortin päällä näyttää sen vaihtoehdot heti ilman valintaklikkausta.
  const isKasino = base?.game === 'kasino' || base?.game === 'laistokasino';
  const hoveredCard = hoverCard !== null && selectedCards.length === 0 && hoverCard < hand.length ? hand[hoverCard] : null;
  const optionCard = selectedCards.length === 1 ? selectedCards[0] : hoveredCard;
  const optionMoves = myTurn && isKasino && optionCard ? moveButtons(moves, [optionCard]) : [];
  const takeChoices = optionMoves.length > 0 ? takeOptions(optionMoves) : null;
  const directCapture = optionMoves.length > 0 ? automaticCapture(optionMoves) : null;
  const barButtons = selectedCards.length === 1
    ? takeChoices
      ? buttons.filter((m) => !takeChoices.captures.includes(m) && m !== takeChoices.trail)
      : directCapture
        ? buttons.filter((m) => m !== directCapture)
        : buttons
    : buttons;
  const defaultTake = takeChoices?.captures.length === 1 ? takeChoices.captures[0] : undefined;
  const highlightedTake = previewTake ?? (defaultTake ? ((defaultTake.move as { take?: string[] }).take ?? null) : null);
  const takeHighlight = highlightedTake && highlightedTake.length > 0 ? new Set(highlightedTake) : undefined;
  const ids = uniqueIds(hand);
  const pickUp = canAct ? pickUpMove(moves) : null;
  const deckTry = canAct ? deckMove(moves) : null;
  const autoShow = canAct && !finished && !!session.turn.autoMoveAt;
  // Neljä samaa -napit vasta kun lyöntilento on perillä (Reduce Motion: ei lentoja -> heti).
  const four = canAct && !busy ? fourChoice(moves) : null;
  const toggleOrTry = (i: number): void => {
    if (swipeClickBlock.current || dragClickBlock.current) return;
    // Kielletty punainen kurko: kortin napsautus lähettää tryRedKing-yrityksen (ei erillistä painiketta).
    const tryMove = myTurn ? tryRedKingMove(hand[i], moves) : null;
    if (tryMove) play(tryMove);
    else {
      toggle(i);
      // Himmennetty kortti ei käy: palvelin kertoo säännön (hylkäysanimaatio + popup).
      if (!tractor && myTurn && isDimmed(hand[i], moves, myTurn)) help.explain([hand[i]]);
    }
  };
  const toggle = (i: number): void => setSelected((cur) => toggleHandSelection(cur, i, isKasino, hand, myTurn && !freeSelection ? moves : undefined));
  const toggleTable = (i: number): void => setSelectedTable((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((a, b) => a - b)));
  const play = (m: LabeledMove): void => {
    setSelected([]);
    setSelectedTable([]);
    setPreviewTake(null);
    setHoverCard(null);
    void app.sendMove(m, tableId);
  };
  const count = seats.length;
  const order = displayOrder(count, mySeat);
  // Risti-seiska, antopeli: antamisen merkki (käsi + nuoli muille, korostus antajalle) kunnes kortti on annettu.
  const giveSign = !waiting && !finished ? giveSignOf(base, mySeat) : null;
  const scale = count > 6 ? 0.85 : 1;
  const angles = tractor ? [] : fanAngles(hand.length);
  // Poistu on aina käytettävissä; kesken pelin (istuvalle pelaajalle) vahvistus, koska botti ottaa paikan.
  const playingNow = !spectator && !finished && !waiting && table?.status === 'playing';
  const onLeave = (): void => {
    if (playingNow) setConfirmLeave(true);
    else void app.leave(tableId);
  };
  const canRematch = !spectator && mySeat !== null && finished && table?.status === 'finished';
  const iAmHost = !!table && table.createdBy === state.user?.id;
  const tableGameName = table ? gameLabel(state.games.find((g) => g.id === table.gameType), table.gameName, locale) : '';


  const helpCtx = {
    tableId,
    gameId: base?.game ?? table?.gameType ?? '',
    game: state.games.find((g) => g.id === (base?.game ?? table?.gameType)),
    table,
    gameName: tableGameName,
    moves,
    myTurn,
  };

  const throwSeats = playersOfCards(events);
  const inspectOn = pileInspectEnabled(table, state.games.find((g) => g.id === (base?.game ?? table?.gameType)), base?.game ?? table?.gameType ?? '');
  // Kaatosarjassa pino näkyy sellaisenaan (lyöty kortti mukana) kokoamisen alkuun asti ja on sen jälkeen tyhjä (nippu on lentokerroksessa).
  const displayPile = (rawPile: PileView): PileView => {
    if (burn && rawPile.id === 'pile') {
      if (burn.phase === 'gather') return { ...rawPile, cards: [], count: 0 };
      const known = burn.pile.every((c) => c.card !== null);
      return { ...rawPile, cards: known ? burn.pile.map((c) => c.card as string) : [], count: burn.pile.length };
    }
    if (reveal && rawPile.id === 'pile') return { ...rawPile, cards: reveal.cards, count: reveal.count ?? reveal.cards.length };
    // Kohdepino kasvaa vasta, kun kortit ovat laskeutuneet.
    return pending.has(rawPile.id) ? { ...rawPile, count: shownCount(rawPile.count, pending, rawPile.id) } : rawPile;
  };
  // Piilotettavat saapuvat kortit (uid) näytetyistä vyöhykkeistä: yksi totuuden lähde composeFrame (frame.ts).
  const frameZones: ZoneMap = {};
  for (const rawPile of base?.piles ?? []) {
    const dp = displayPile(rawPile);
    frameZones[rawPile.id] = { cards: dp.cards.filter((c): c is string => typeof c === 'string'), count: dp.count };
  }
  frameZones.hand = { cards: hand, count: hand.length };
  const hiddenUid = frameHidden(frameZones, flights);
  const capturedBySeat = new Map<number, PileView>();
  // Otto-/tikkipino on sen pelaajan luona, joka otti yksikölle ensimmäisen oton/tikin (pysyy jaon ajan); ennen sitä oletuspaikalla.
  for (const pile of base?.piles ?? []) {
    if (!base) break;
    if (isCapturedPile(pile.id) && (!isKasino || finished)) continue;
    const seat = pileSeat(base.game, pile.id, base.numPlayers, mySeat, pileOwners);
    if (seat !== null) capturedBySeat.set(seat, displayPile(pile));
  }
  const partnership = table?.variantConfig?.partnership === true;
  const markerUnits = isKasino && base && !finished ? mokkiMarkers(events, mokitOf(base, partnership), partnership) : null;
  const markersOfPile = (pileId: string): (string | null)[] | undefined => {
    const m = /^taken-(\d+)$/.exec(pileId);
    return markerUnits && m ? markerUnits[Number(m[1])] : undefined;
  };
  const trickSeatOf = (pileId: string): number | null => (base ? trickPileSeat(base.game, pileId, base.numPlayers, mySeat) : null);
  const burnHistory = finished && base?.game === 'paskahousu' ? burnHistoryOf(session.result?.details) : null;
  // Poisto-/kaatopinoa ei näytetä pöydällä lainkaan (käyttäjän päätös 22.10.); pelin päätyttyä sen voi avata tekstinapista.
  const burnHistoryButton = burnHistory ? (
    <button key="removed" type="button" className="removed-inspect" onClick={() => setShowBurnHistory(true)}>{t('burnHistory.open')}</button>
  ) : null;

  return (
    <div className={`table-screen${tractor ? ' tractor' : ''}`} ref={rootRef}>
      <header className="topbar">
        <button type="button" onClick={() => app.closeTable(tableId)}>{t('table.back')}</button>
        <h2>{table ? (table.number !== undefined ? t('table.titleNumbered', { game: tableGameName, n: table.number }) : tableGameName) : t('table.title')}</h2>
        <span className="muted">{spectator ? t('table.spectating') : ''}</span>
        <button type="button" onClick={onLeave}>{spectator ? t('table.stopWatching') : t('table.leave')}</button>
        <div className="topbar-opts">{help.rulesButton}{help.optionsButton}</div>
      </header>
      <div className="table-body">
        <section className="stage">
          {tractor && <TractorInfo view={tractor} kitty={base?.piles.filter((p) => p.id === 'kitty').map(displayPile)[0]} name={nameOf} mySeat={mySeat} finnish={finnish} fourColor={fourColor} />}
          <div className="felt" data-seats={count} aria-label={t('table.felt')}>
            <div className="felt-content">
              <div className="felt-center">
              {waiting ? (
                <div className="waiting">
                  <p>{table ? t('table.waitingPlayersCount', { filled: table.seats.filter((s) => s.user || s.isBot).length, total: table.seats.length }) : t('table.waitingPlayers')}</p>
                  {iAmHost && !spectator && (
                    <div className="actions">
                      <button type="button" onClick={() => void app.addBot(tableId)}>{t('table.addBot')}</button>
                      <button type="button" className="primary" onClick={() => void app.startTable(tableId)}>{t('table.startFill')}</button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {canRematch && !(showResult) && (
                    <div className="actions rematch-actions">
                      <button type="button" className="primary" onClick={() => void app.rematch(tableId)}>{t('table.rematch')}</button>
                    </div>
                  )}
                  <div className="piles">
                    {sevens && <SevensBoard view={sevens} hidden={hidden} finnish={finnish} fourColor={fourColor} />}
                    {tractor && base && tractor.stage !== 'handOver' && !finished && <TractorTrick view={tractor} numPlayers={base.numPlayers} mySeat={mySeat} name={nameOf} hidden={hiddenUid.trick} finnish={finnish} fourColor={fourColor} />}
                    {tractor && (tractor.stage === 'handOver' || finished) && !busy && <TractorHandResult view={tractor} name={nameOf} autoMove={session.autoMove ?? undefined} finnish={finnish} fourColor={fourColor} />}
                    {base?.piles.filter((rawPile) => !tractor && !(sevens && rawPile.id.startsWith('row-')) && !(base.game === 'paskahousu' && rawPile.id === 'removed') && (finished || !isKasino || !isCapturedPile(rawPile.id)) && trickSeatOf(rawPile.id) === null).map((rawPile) => {
                      // Kaato: kaatokortit pidetään pinon päällä näkyvissä BURN_HOLD_MS ajan.
                      const p = displayPile(rawPile);
                      const pileEl = (
                      <Pile
                        key={p.id}
                        pile={p}
                        onPickUp={myTurn && p.id === 'pile' && pickUp ? () => play(pickUp) : undefined}
                        onDeck={myTurn && isDeckPile(p.id) && deckTry ? () => play(deckTry) : undefined}
                        autoMove={autoShow && session.autoMove && ((p.id === 'pile' && pickUp) || (isDeckPile(p.id) && deckTry && !pickUp)) ? session.autoMove : undefined}
                        deckLabel={deckTry?.labelMsg ? tMsg(deckTry.labelMsg, deckTry.label) : deckTry?.move.type === 'draw' ? t('deck.draw') : undefined}
                        finnish={finnish}
                        fourColor={fourColor}
                        rk={rk && ((rk.revealedTeam !== null && p.id === `won${rk.revealedTeam}`) || (rk.revealedTeam === null && p.id === 'trick')) ? { anim: rk, flip: rk.revealedTeam !== null } : undefined}
                        pick={myTurn && p.id === myTablePile?.id ? { playable: playableTableCards(moves), selected: selectedTable, toggle: toggleTable } : undefined}
                        take={p.id === 'table' || p.id.startsWith('build-') ? takeHighlight : undefined}
                        hidden={hiddenUid[p.id]}
                        burnMark={burn && burn.phase === 'show' && p.id === 'pile' ? burnHi : undefined}
                        throws={base && isThrowPile(base.game, p.id) ? (shown, first) => pileThrows(shown, first, (c) => throwSeats.get(c) ?? null, (seat) => seatDirection(seat, count, mySeat)) : undefined}
                        inspect={inspectOn && isInspectablePile(base?.game ?? '', p.id, p.cards.length)}
                        spread={isKasino && p.id === 'table'}
                        all={finished || p.id === myTablePile?.id || (isKasino && (p.id === 'table' || p.id.startsWith('build-')))}
                      />
                      );
                      // Paskahousu: poisto-/kaatopino on pieni pino nostopakan vieressä pöydän keskialueella (ei minkään paikan päällä).
                      return pileEl;
                    })}
                    {burnHistoryButton}
                    {burn && burn.phase === 'show' && <BurnBanner n={burn.n} />}
                    {sweep !== null && <SweepBanner n={sweep} />}
                  </div>
                  {base && (base.status || base.statusMsg) && <div className="status-line">{statusLine(base, mySeat, (i) => playerName(seats, i))}</div>}
                  {!spectator && showAutoAcceptHint(moves) && <div className="status-line muted" data-testid="auto-accept-hint">{autoAcceptHint()}</div>}
                </>
              )}
              </div>
            </div>
            {seats.map((s) => {
              const slot = order.indexOf(s.index);
              const pos = seatPosition(slot < 0 ? 0 : slot, count);
              return <Seat key={s.index} seat={s} slot={slot} deadline={deadline} totalMs={totalMs} now={now} left={pos.left} top={pos.top} scale={scale} fourColor={fourColor} captured={capturedBySeat.get(s.index)} capturedRk={rk && rk.revealedTeam !== null && capturedBySeat.get(s.index)?.id === `won${rk.revealedTeam}` ? rk : undefined} capturedMarkers={markersOfPile(capturedBySeat.get(s.index)?.id ?? '')} capturedSettling={pending.has(capturedBySeat.get(s.index)?.id ?? '')} finnish={finnish} reaction={reactions[s.index]} rejection={rk?.player === s.index ? rk : undefined} pulse={pulses[s.index]} />;
            })}
            {giveSign && <GiveOverlay sign={giveSign} giverPos={seatPosition(Math.max(0, order.indexOf(giveSign.giver)), count)} receiverPos={seatPosition(Math.max(0, order.indexOf(giveSign.receiver)), count)} />}
            {aceBanner && <AceBanner text={aceBanner.text} n={aceBanner.n} />}
            {takeChoices && <TakeOptions choices={takeChoices} finnish={finnish} fourColor={fourColor} onPreview={setPreviewTake} onPlay={play} onEnter={() => hoverCard !== null && hoverOn(hoverCard)} onLeave={hoverOff} />}
          </div>
          {session.message && <p className="error" role="alert">{session.message}</p>}
          <div className="controls">
            {spectator ? (
              <p className="muted">{t('table.spectatorNote')}</p>
            ) : (
              <>
                <div className="move-bar" aria-label={t('table.moves')}>
                  {canAct && barButtons.filter((m) => m !== deckTry && !(aceChoice && (m === aceChoice.low || m === aceChoice.high))).map((m, i) => (
                    <button key={i} type="button" className="primary move" onClick={() => play(m)}>{tMsg(m.labelMsg, m.label)}</button>
                  ))}
                  {aceChoice && <button type="button" className="primary move" onClick={() => setAceDialog(aceChoice)}>{t('sevens.chooseAce')}</button>}
                  {four && (
                    <span className="four-choice" role="group" aria-label={t('four.aria')}>
                      {four.burn && <button type="button" className="primary move" onClick={() => play(four.burn!)}>{t('four.burn')}</button>}
                      {four.keep && <button type="button" className="move" onClick={() => play(four.keep!)}>{t('four.keep')}</button>}
                    </span>
                  )}
                  {tractor && tractorSubmit && (
                    <>
                      <button type="button" className="primary move" data-testid="tractor-submit" onClick={submitTractor}>
                        {tractor.stage === 'bury' ? t('tractor.bury', { n: selectedCards.length, total: BURY_COUNT }) : selectedCards.length > 4 ? t('tractor.playCount', { n: selectedCards.length }) : t('tractor.play', { cards: selectedCards.map(symbolLabel).join(' ') })}
                      </button>
                      <button type="button" onClick={() => setSelected([])}>{t('tractor.clear')}</button>
                    </>
                  )}
                  {tractor && freeSelection && myTurn && !tractorSubmit && (
                    <span className="muted">{tractor.stage === 'bury' ? t('tractor.selectBury', { total: BURY_COUNT }) : followCount(tractor) !== null ? t('tractor.selectFollow', { n: followCount(tractor) ?? 0 }) : t('tractor.selectLead')}</span>
                  )}
                  {myTurn && buttons.length === 0 && !freeSelection && (
                    <span className="muted">{selectedCards.length + selectedTableCards.length > 0 ? t('table.noMoveForSelection') : hasCardMoves(moves) && !giveSign ? t('table.selectCards') : ''}</span>
                  )}
                  {!myTurn && !finished && !waiting && <span className="muted">{t('table.waitingOther')}</span>}
                  {myTurn && !tractor && buttons.length === 0 && selectedCards.length > 1 && <button type="button" onClick={() => help.explain(selectedCards)}>{t('table.whyNot')}</button>}
                </div>
                {giveSign && <GiveHint sign={giveSign} nameOf={nameOf} />}
                <div
                  className="hand"
                  ref={handRef}
                  data-give={giveSign?.role === 'giver' && canAct ? '' : undefined}
                  aria-label={t('table.hand')}
                  data-swipe={swipeOn ? '' : undefined}
                  data-groups={sevens ? '' : undefined}
                  data-rows={tractorCols ? '' : undefined}
                  style={tractorCols ? { ['--cols-wide' as string]: tractorCols.wide, ['--cols-narrow' as string]: tractorCols.narrow } : undefined}
                  onPointerUp={suitDrag.handlers.onPointerUp}
                  onPointerCancel={suitDrag.handlers.onPointerCancel}
                  onPointerDown={(e) => {
                    suitDrag.handlers.onPointerDown(e);
                    if (!swipeOn || (e.button ?? 0) !== 0) return;
                    const i = handIndexAt(e.target as Element | null);
                    if (i !== null && i < hand.length) swipeSet([i]);
                  }}
                  onPointerMove={(e) => {
                    suitDrag.handlers.onPointerMove(e);
                    const cur = swipeRef.current;
                    if (!cur) return;
                    // Kosketuksessa osoitin on kaapattu aloituskortille -> kortti haetaan koordinaateista.
                    const el = typeof document.elementFromPoint === 'function' && e.clientX !== undefined ? document.elementFromPoint(e.clientX, e.clientY) : null;
                    const i = handIndexAt(el ?? (e.target as Element | null));
                    if (i === null) return;
                    const next = swipeAdd(cur, i, hand, moves);
                    if (next.length !== cur.length) swipeSet(next);
                  }}
                >
                  {hand.map((c, i) => (
                    <div data-hand-idx={i} key={`${ids[i]}${rk && rk.phase === 'reject' && rk.player === mySeat && rk.card === c ? `-rk${rk.n}` : ''}${help.rejected?.card === c ? `-rl${help.rejected.n}` : ''}`} data-suit={suitKey(c)} data-card-id={ids[i]} className={`hand-card${suitDrag.suit === suitKey(c) ? ' dragging' : ''}${tractorGaps?.[i] ? ' group-start' : ''}${rk && rk.phase === 'reject' && rk.player === mySeat && rk.card === c ? ' rk-try' : ''}${help.rejected?.card === c ? ' rule-try' : ''}`} style={{ transform: sevens ? `translateX(var(--drag-x, 0px)) rotate(${angles[i] ?? 0}deg)` : `rotate(${angles[i] ?? 0}deg)`, ...(hiddenUid.hand?.has(ids[i]) ? { visibility: 'hidden' as const } : {}) }} onMouseEnter={() => hoverOn(i)} onMouseLeave={hoverOff} onFocus={() => hoverOn(i)} onBlur={hoverOff}>
                      <CardView
                        card={c}
                        finnish={finnish}
                        fourColor={fourColor}
                        size="hand"
                        selected={swipe && swipe.length > 1 ? swipe.includes(i) : selected.includes(i)}
                        dimmed={help.dimOn && tractor?.stage !== 'declare' && isDimmed(c, moves, myTurn)}
                        onClick={() => toggleOrTry(i)}
                        onDoubleClick={() => {
                          // Casino pöytää; laisto tekee ainoan pakollisen oton. Usea ottovaihtoehto vaatii valinnan.
                          // Muut pelit: pikalyönti = valitut samanarvoiset kortit + tämä kortti kerralla (jos laillinen siirto on).
                          // Tractor: valinta kootaan napsauttamalla, joten kaksoisnapsautus lyö vain yksittäisen kortin.
                          if (tractor && selected.some((x) => x !== i)) return;
                          const idxs = selected.includes(i) ? selected : [...selected, i];
                          const ace = myTurn ? aceChoiceOf(moves, c) : null;
                          if (ace) { setAceDialog(ace); return; }
                          const q = !myTurn ? null : isKasino ? ((base && mySeat !== null ? casinoDoubleClickMove({ game: base.game as 'kasino' | 'laistokasino', card: c, view: base, mySeat, variant: table?.variantConfig, moves }) : null) ?? casinoQuickMove(c, moves)) : quickPlayMove(idxs.map((x) => hand[x]), moves);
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
      <RuleHelpSync help={help} ctx={helpCtx} />
      {help.overlays(helpCtx)}
      <FlightLayer flights={flights} done={flightDone} land={flightLand} finnish={finnish} fourColor={fourColor} />
      {burn && <BurnStack burn={burn} finnish={finnish} fourColor={fourColor} />}
      {showDealPanel && dealSummary && (
        <DealPanel summary={dealSummary} lowerIsBetter={base?.game === 'laistokasino'} name={nameOf} onClose={() => setDismissedDeal(dealSummary.dealNo)} finnish={finnish} fourColor={fourColor} />
      )}
      {finished && resultReady && showResult && (
        <ResultDialog
          session={session}
          seats={seats}
          name={nameOf}
          onClose={() => setShowResult(false)}
          onRematch={canRematch ? () => void app.rematch(tableId) : null}
          onLeave={spectator ? null : onLeave}
          finnish={finnish}
          fourColor={fourColor}
        />
      )}
      {showBurnHistory && burnHistory && <BurnHistoryDialog data={burnHistory} onClose={() => setShowBurnHistory(false)} finnish={finnish} fourColor={fourColor} />}
      {aceDialog && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('sevens.aceDialog')}>
          <div className="modal">
            <h2>{t('sevens.aceDialog')}</h2>
            <p>{t('sevens.aceDialogBody')}</p>
            <div className="modal-actions">
              <button type="button" onClick={() => setAceDialog(null)}>{t('common.cancel')}</button>
              <button type="button" className="primary" onClick={() => { const m = aceDialog.low; setAceDialog(null); play(m); }}>{t('sevens.ace1')}</button>
              <button type="button" className="primary" onClick={() => { const m = aceDialog.high; setAceDialog(null); play(m); }}>{t('sevens.ace14')}</button>
            </div>
          </div>
        </div>
      )}
      {confirmLeave && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-desc">
          <div className="modal">
            <h2 id="leave-title">{t('table.leaveConfirmTitle')}</h2>
            <p id="leave-desc">{t('table.leaveConfirmBody')}</p>
            <div className="modal-actions">
              <button type="button" onClick={() => setConfirmLeave(false)}>{t('common.cancel')}</button>
              <button type="button" className="danger" onClick={() => (setConfirmLeave(false), void app.leave(tableId))}>{t('table.leaveConfirm')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
