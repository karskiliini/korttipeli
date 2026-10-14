import { useState } from 'react';
import type { CasinoResultDetails, DealSummary, UnitSummary } from '../../../engine/src/games/kasino.ts'; // vain tyypit (engine-indeksi ei vie pelimoduulien tyyppejä)
import { useI18n } from '../i18n/react.ts';
import { suitOf } from '../game/cards.ts';
import { CardView } from './CardView.tsx';

/** Lukee result.details-rakenteen (kasino/laistokasino); null jos jaoittaista yhteenvetoa ei ole. */
export function casinoDetails(details: Record<string, unknown> | undefined): CasinoResultDetails | null {
  const d = details as Partial<CasinoResultDetails> | undefined;
  if (!d || !Array.isArray(d.deals) || d.deals.length === 0) return null;
  return { lowerIsBetter: d.lowerIsBetter === true, deals: d.deals };
}

/**
 * Kasinon/laistokasinon tulosotsikko pelaajien nimillä (engine tuntee vain paikkanumerot): voittaja(t) tai laistossa
 * häviäjä(t) + pisteet; null = tasapeli tms., jolloin käytetään palvelimen tekstiä.
 */
export function casinoResultTitle(
  r: { winners: number[]; losers: number[]; scores?: number[] },
  d: CasinoResultDetails,
  name: (i: number) => string,
  t: (
    key: 'result.casinoWon' | 'result.casinoLost' | 'result.casinoWonPlural' | 'result.casinoLostPlural',
    params: { names: string; points: number },
  ) => string,
): string | null {
  const lost = d.lowerIsBetter;
  const seatsOf = lost ? r.losers : r.winners;
  if (seatsOf.length === 0 || r.losers.length === 0 || r.winners.length === 0) return null;
  const points = r.scores?.[seatsOf[0]];
  if (points === undefined) return null;
  const units = d.deals[d.deals.length - 1].units.filter((u) => u.seats.some((s) => seatsOf.includes(s)));
  const nameSeats = units.length > 0 ? units.flatMap((u) => u.seats) : seatsOf;
  const names = (units.length > 0 ? units.map((u) => u.seats.map(name).join(' + ')) : seatsOf.map(name)).join(', ');
  const plural = nameSeats.length > 1;
  const key = lost ? (plural ? 'result.casinoLostPlural' : 'result.casinoLost') : (plural ? 'result.casinoWonPlural' : 'result.casinoWon');
  return t(key, { names, points });
}

/** Jaon/kierroksen lopun summary tapahtumasta (dealScore / roundScore), muuten null. */
export function summaryOfEvent(ev: { type?: unknown; summary?: unknown }): DealSummary | null {
  if (ev.type !== 'dealScore' && ev.type !== 'roundScore') return null;
  const s = ev.summary as DealSummary | undefined;
  return s && Array.isArray(s.units) ? s : null;
}

const COUNTED = new Set(['cards', 'spades', 'aces', 'mokit']);

function UnitPile({ unit, label, toward, finnish, fourColor }: { unit: UnitSummary; label: string; toward: 1 | -1; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  const points = new Set(unit.pointCards);
  return (
    <section className="cs-unit" data-unit={unit.unit}>
      <h4>{label} <span className="muted">({t('cs.cardCount', { count: unit.pile.length })})</span></h4>
      <div className="cs-pile" role="list" aria-label={t('cs.pileAria', { name: label })}>
        {unit.pile.map((c, i) => {
          const isPoint = points.has(c);
          const isSpade = suitOf(c) === 'S';
          const cls = ['cs-card', isPoint ? 'point' : '', isSpade ? 'spade' : ''].filter(Boolean).join(' ');
          return (
            <span key={`${c}#${i}`} role="listitem" className={cls} data-card={c} data-point={isPoint ? 'true' : undefined} data-spade={isSpade ? 'true' : undefined} style={isPoint ? { transform: `translateY(${toward * 10}px)` } : undefined}>
              <CardView card={c} finnish={finnish} fourColor={fourColor} size="mini" />
            </span>
          );
        })}
      </div>
    </section>
  );
}

/** Pakan ulkopuoliset kortit (syrjään pantu pino, kortit joita kukaan ei saanut): jotta jaon kortit täsmäävät 52:een (44 + 8). */
function ExtraCards({ kind, cards, finnish, fourColor }: { kind: 'removed' | 'dead'; cards: string[]; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  const label = kind === 'removed' ? t('cs.removed') : t('cs.dead');
  return (
    <section className="cs-extra" data-extra={kind}>
      <h4>{label} <span className="muted">({t('cs.cardCount', { count: cards.length })})</span></h4>
      <div className="cs-pile" role="list" aria-label={label}>
        {cards.map((c, i) => (
          <span key={`${c}#${i}`} role="listitem" className="cs-card" data-card={c}>
            <CardView card={c} finnish={finnish} fourColor={fourColor} size="mini" />
          </span>
        ))}
      </div>
    </section>
  );
}

/** Yhden jaon yhteenveto: koko kääntöpakka per yksikkö + pisteerittely. */
export function DealSummaryView({ summary, unitName, lowerIsBetter, finnish, fourColor }: { summary: DealSummary; unitName: (u: UnitSummary) => string; lowerIsBetter: boolean; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  const units = summary.units;
  const rows = units[0]?.breakdown ?? [];
  return (
    <div className="cs-deal" data-deal={summary.dealNo}>
      {lowerIsBetter && <p className="cs-note">{t('cs.lowerWins')}</p>}
      {!summary.complete && <p className="cs-note">{t('cs.incomplete')}</p>}
      <div className="cs-piles">
        {units.map((u, i) => (
          <UnitPile key={u.unit} unit={u} label={unitName(u)} toward={i < units.length / 2 ? 1 : -1} finnish={finnish} fourColor={fourColor} />
        ))}
      </div>
      {summary.removed?.length > 0 && <ExtraCards kind="removed" cards={summary.removed} finnish={finnish} fourColor={fourColor} />}
      {summary.dead?.length > 0 && <ExtraCards kind="dead" cards={summary.dead} finnish={finnish} fourColor={fourColor} />}
      <p className="cs-legend"><span className="cs-key point" /> {t('cs.legendPoint')} <span className="cs-key spade" /> {t('cs.legendSpade')}</p>
      <table className="cs-table">
        <thead>
          <tr>
            <th scope="col">{t('cs.item')}</th>
            {units.map((u) => <th scope="col" key={u.unit}>{unitName(u)}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} data-row={r.key}>
              <th scope="row">{t(`cs.row.${r.key}`)}</th>
              {units.map((u) => {
                const it = u.breakdown.find((b) => b.key === r.key);
                return (
                  <td key={u.unit}>
                    {it?.count !== undefined && COUNTED.has(r.key) && <span className="muted">{it.count} × </span>}
                    <b>{it ? it.points : 0}</b>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr data-row="total"><th scope="row">{t('cs.total')}</th>{units.map((u) => <td key={u.unit}><b>{u.total}</b></td>)}</tr>
          <tr data-row="cumulative"><th scope="row">{t('cs.cumulative')}</th>{units.map((u) => <td key={u.unit}><b>{u.cumulative}</b></td>)}</tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Pelin lopun näkymä: viimeinen jako oletuksena, aiemmat välilehdillä. */
export function CasinoResultView({ details, unitName, finnish, fourColor }: { details: CasinoResultDetails; unitName: (u: UnitSummary) => string; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  const deals = details.deals;
  const [picked, setPicked] = useState<number | null>(null);
  const idx = picked !== null && picked < deals.length ? picked : deals.length - 1;
  const word = details.lowerIsBetter ? 'cs.round' : 'cs.deal';
  return (
    <div className="cs-result">
      {deals.length > 1 && (
        <div role="tablist" className="cs-tabs" aria-label={t('cs.tabsAria')}>
          {deals.map((d, i) => (
            <button key={d.dealNo} type="button" role="tab" aria-selected={i === idx} className={i === idx ? 'active' : ''} onClick={() => setPicked(i)}>
              {t(word, { n: d.dealNo })}
            </button>
          ))}
        </div>
      )}
      <DealSummaryView summary={deals[idx]} unitName={unitName} lowerIsBetter={details.lowerIsBetter} finnish={finnish} fourColor={fourColor} />
    </div>
  );
}
