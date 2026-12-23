import { useState } from 'react';
import type { PileView } from '@korttipeli/engine';
import { suitName, suitSymbol, symbolLabel } from '../game/cards.ts';
import { levelText, teamSeats, trickSlots } from '../game/tractor.ts';
import type { TractorTrump, TractorView } from '../game/tractor.ts';
import { tMsg } from '../i18n/index.ts';
import { useI18n } from '../i18n/react.ts';
import { AutoMoveBar } from './TableExtras.tsx';
import { CardView } from './CardView.tsx';

type Name = (seat: number) => string;
interface Deck { finnish: boolean; fourColor: boolean }

function useTrumpText(): (trump: TractorTrump | null) => string {
  const { t } = useI18n();
  return (trump) => (trump === null ? t('tractor.trumpOpen') : trump === 'NT' ? t('tractor.trumpNone') : `${suitSymbol(trump)} ${suitName(trump)}`);
}

/** Pohja: selkäkortti ja määrä. Aloittaja voi katsoa hautaamansa kortit napista. */
function Kitty({ pile, finnish, fourColor }: { pile: PileView } & Deck) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const label = `${tMsg(pile.labelMsg, pile.label)} · ${pile.count}`;
  const back = <span data-pile="kitty" className="tractor-kitty-back"><CardView card={null} fourColor={fourColor} size="mini" /></span>;
  if (pile.cards.length === 0) return <span className="tractor-chip tractor-kitty">{back}{label}</span>;
  return (
    <span className="tractor-chip tractor-kitty">
      {back}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('tractor.hideKitty') : t('tractor.showKitty')}</button>
      {open && <span className="tractor-kitty-cards">{pile.cards.map((c, i) => <CardView key={i} card={c} finnish={finnish} fourColor={fourColor} size="mini" />)}</span>}
    </span>
  );
}

/** Aina näkyvä tilarivi: jako, taso, valtti, joukkueiden tasot ja roolit, puolustajien pisteet ja pohja. */
export function TractorInfo({ view, kitty, name, mySeat, finnish, fourColor }: { view: TractorView; kitty: PileView | undefined; name: Name; mySeat: number | null } & Deck) {
  const { t } = useI18n();
  const trumpText = useTrumpText();
  const mine = mySeat === null ? 0 : mySeat % 2;
  return (
    <div className="tractor-info" role="group" aria-label={t('tractor.infoAria')}>
      <span className="tractor-chip">{t('tractor.hand', { n: view.handNo })}</span>
      <span className="tractor-chip strong" data-testid="tractor-level">{t('tractor.level', { level: levelText(view.level) })}</span>
      <span className={`tractor-chip strong trump-${view.trump ?? 'open'}`} data-testid="tractor-trump">{t('tractor.trump', { trump: trumpText(view.trump) })}</span>
      {[mine, 1 - mine].map((team) => (
        <span key={team} className={`tractor-chip team${view.declarerTeam === team ? ' declarer' : ''}`} data-testid={`tractor-team-${team}`}>
          <b>{teamSeats(team).map(name).join(' + ')}</b> {t('tractor.teamLevel', { level: levelText(view.levels[team]) })}
          {view.declarerTeam !== null && <> · {view.declarerTeam === team ? t('tractor.declarers') : t('tractor.attackers', { points: view.attackerPoints })}</>}
        </span>
      ))}
      {view.stage === 'declare' && (
        <span className="tractor-chip" data-testid="tractor-declaration">
          {view.declaration ? t('tractor.declared', { name: name(view.declaration.player), cards: view.declaration.cards.map(symbolLabel).join(' ') }) : t('tractor.noDeclaration')}
        </span>
      )}
      {kitty && <Kitty key={view.handNo} pile={kitty} finnish={finnish} fourColor={fourColor} />}
    </div>
  );
}

/** Käynnissä oleva tikki: jokaisen pelaajan kortit hänen puolellaan, limittäin niin että kaikki näkyvät. */
export function TractorTrick({ view, numPlayers, mySeat, name, hidden, finnish, fourColor }: { view: TractorView; numPlayers: number; mySeat: number | null; name: Name; hidden: ReadonlySet<string> | undefined } & Deck) {
  const { t } = useI18n();
  return (
    <div className="tractor-trick" data-pile="trick" aria-label={t('tractor.trick')}>
      {trickSlots(view.trickPlays, numPlayers, mySeat).map((s) => (
        <div key={s.player} className={`tractor-slot ${s.slot}`} data-spot={`trick-${s.player}`} role={s.cards.length > 0 ? 'group' : undefined} aria-label={s.cards.length > 0 ? name(s.player) : undefined} style={{ ['--gaps' as string]: Math.max(1, s.cards.length - 1) }}>
          {s.cards.map((c) => (
            <span key={c.uid} data-pcard={c.card} data-uid={c.uid} style={hidden?.has(c.uid) ? { visibility: 'hidden' } : undefined}>
              <CardView card={c.card} finnish={finnish} fourColor={fourColor} size="pile" />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Jaon tulos jakojen välissä: pisteet, pohja kertoimineen ja uudet tasot. */
export function TractorHandResult({ view, name, autoMove, finnish, fourColor }: { view: TractorView; name: Name; autoMove?: { ms: number; n: number } } & Deck) {
  const { t } = useI18n();
  const r = view.lastHand;
  if (!r) return null;
  const team = (i: number): string => teamSeats(i).map(name).join(' + ');
  return (
    <div className="tractor-result" role="status" data-testid="tractor-result">
      <h3>{t('tractor.handOver', { n: view.handNo })}</h3>
      <p><b>{r.levelsGained > 0 ? t('tractor.gained', { team: team(r.winnerTeam), count: r.levelsGained }) : t('tractor.tookLead', { team: team(r.winnerTeam) })}</b></p>
      <p>{t('tractor.attackerPoints', { points: r.attackerPoints })}{r.kittyPoints > 0 && r.multiplier > 0 ? ` · ${t('tractor.kittyPoints', { points: r.kittyPoints, multiplier: r.multiplier })}` : ''}</p>
      <p>{[0, 1].map((i) => `${team(i)}: ${t('tractor.teamLevel', { level: levelText(r.levels[i]) })}`).join(' · ')}</p>
      <div className="tractor-kitty-cards" aria-label={t('tractor.kitty')}>
        {r.kitty.map((c, i) => <CardView key={i} card={c} finnish={finnish} fourColor={fourColor} size="mini" />)}
      </div>
      {autoMove && <AutoMoveBar ms={autoMove.ms} n={autoMove.n} />}
    </div>
  );
}
