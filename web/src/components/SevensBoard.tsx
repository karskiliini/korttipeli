import { useEffect, useRef, useState } from 'react';
import { SEVENS_SUITS } from '../game/sevens.ts';
import type { SevensRow, SevensSuit, SevensView } from '../game/sevens.ts';
import { suitSymbol } from '../game/cards.ts';
import { useI18n } from '../i18n/react.ts';
import { CardView } from './CardView.tsx';

/** Kääntyvä kortti: kuvapuoli -> selkäpuoli (`closed`), kun puoli suljetaan. Kääntö animoidaan vain muutoksessa. */
function FlipCard({ card, closed, finnish, fourColor }: { card: string; closed: boolean; finnish: boolean; fourColor: boolean }) {
  return (
    <span className={`seven-flip${closed ? ' closed' : ''}`} data-closed={closed ? '' : undefined}>
      <span className="seven-face seven-front"><CardView card={card} finnish={finnish} fourColor={fourColor} size="pile" /></span>
      <span className="seven-face seven-back"><CardView card={null} fourColor={fourColor} size="pile" /></span>
    </span>
  );
}

/**
 * Seiskan toinen puoli (ylä- tai alapino): vain viimeisin lyöty kortti näkyy päällimmäisenä. Lentävä kortti piilotetaan,
 * kunnes se on perillä (alla näkyy edellinen). Suljettu puoli kääntyy nurin vasta kun sen viimeinen kortti on laskeutunut.
 */
function Side({ side, cards, closed, hidden, finnish, fourColor }: { side: 'low' | 'high'; cards: readonly string[]; closed: boolean; hidden: ReadonlySet<string> | undefined; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  const landing = hidden !== undefined && cards.some((c) => hidden.has(c));
  const top = cards.length > 0 ? cards[cards.length - 1] : null;
  const under = cards.length > 1 ? cards[cards.length - 2] : null;
  const topHidden = top !== null && hidden?.has(top) === true;
  // Suljettu puoli on nurin vasta, kun mikään SEN OMA kortti ei ole enää matkalla. Pakat ovat itsenäisiä: toiseen pakkaan
  // saapuva kortti (esim. A alapakkaan) ei saa avata eikä kaataa uudelleen jo nurin käännettyä toista pakkaa.
  const shownClosed = closed && !landing;
  return (
    <div className={`sevens-side ${side}${cards.length > 1 ? ' deep' : ''}${shownClosed ? ' closed' : ''}`} data-side={side} data-count={cards.length} data-closed={shownClosed ? '' : undefined} aria-label={closed ? t('sevens.sideClosed') : undefined}>
      {top === null && <span className="sevens-empty" />}
      {under !== null && <span className="sevens-card under"><FlipCard card={under} closed={shownClosed} finnish={finnish} fourColor={fourColor} /></span>}
      {top !== null && (
        <span className="sevens-card top" data-pcard={top} style={topHidden ? { visibility: 'hidden' } : undefined}>
          <FlipCard card={top} closed={shownClosed} finnish={finnish} fourColor={fourColor} />
        </span>
      )}
    </div>
  );
}

function Column({ suit, row, hidden, finnish, fourColor }: { suit: SevensSuit; row: SevensRow; hidden: ReadonlySet<string> | undefined; finnish: boolean; fourColor: boolean }) {
  const sevenHidden = row.seven !== null && hidden?.has(row.seven) === true;
  return (
    <div className="sevens-col" data-pile={`row-${suit}`} data-suit={suit} data-open={row.open ? '' : undefined}>
      <Side side="high" cards={row.highCards} closed={row.highClosed} hidden={hidden} finnish={finnish} fourColor={fourColor} />
      <div className="sevens-seven">
        {row.seven ? (
          <span className="sevens-card top" data-pcard={row.seven} style={sevenHidden ? { visibility: 'hidden' } : undefined}>
            <CardView card={row.seven} finnish={finnish} fourColor={fourColor} size="pile" />
          </span>
        ) : (
          <span className="sevens-empty seven-slot" aria-hidden="true">{suitSymbol(suit)}</span>
        )}
      </div>
      <Side side="low" cards={row.lowCards} closed={row.lowClosed} hidden={hidden} finnish={finnish} fourColor={fourColor} />
    </div>
  );
}

/** Ässän arvon pysyvä merkintä ja ilmoitus (SPEC: ilmoitus + pysyvä merkintä pöydällä). */
function AceMarker({ view }: { view: SevensView }) {
  const { t } = useI18n();
  const text = view.aceValue === 14 ? t('sevens.ace14') : view.aceValue === 1 ? t('sevens.ace1') : t('sevens.aceOpen');
  return <div className="sevens-ace" data-testid="ace-marker" data-ace={view.aceValue ?? 'open'}>{text}</div>;
}

/** Ilmoitus ässän valinnasta (tilapäinen). */
export function AceBanner({ text, n }: { text: string; n: number }) {
  return <div className="sevens-ace-banner" key={n} role="status" data-testid="ace-banner">{text}</div>;
}

/** Risti-seiskan pöytä: seiskat vaakarivissä, saman maan 8–K seiskan yläpuolella ja 6–A alapuolella (vain päällimmäinen näkyy). */
export function SevensBoard({ view, hidden, finnish, fourColor }: { view: SevensView; hidden: ReadonlyMap<string, ReadonlySet<string>>; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  return (
    <div className="sevens-board" aria-label={t('sevens.board')} data-testid="sevens-board">
      <AceMarker view={view} />
      <div className="sevens-cols">
        {SEVENS_SUITS.map((s) => (
          <Column key={s} suit={s} row={view.rows[s]} hidden={hidden.get(`row-${s}`)} finnish={finnish} fourColor={fourColor} />
        ))}
      </div>
    </div>
  );
}

/** Pieni apuri: näyttää ilmoituksen `ms` ajan ja palauttaa sen tilan (ei käytössä jos text null). */
export function useTimedBanner(): [{ text: string; n: number } | null, (text: string) => void] {
  const [banner, setBanner] = useState<{ text: string; n: number } | null>(null);
  const counter = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = (text: string): void => {
    const n = ++counter.current;
    setBanner({ text, n });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setBanner((cur) => (cur && cur.n === n ? null : cur)), 3800);
  };
  return [banner, show];
}
