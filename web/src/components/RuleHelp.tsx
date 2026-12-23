import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BaseMove, LabeledMove } from '@korttipeli/engine';
import type { GameInfo, TableSummary } from '@korttipeli/protocol';
import { useI18n } from '../i18n/react.ts';
import { attemptMove, DIM_OFF_KEY, RULE_POPUPS_OFF_KEY } from '../game/ruleHints.ts';
import { useController, useLocalFlag } from '../state/useApp.ts';
import { OptionsDrawer } from './OptionsDrawer.tsx';
import type { OptionsDrawerProps } from './OptionsDrawer.tsx';
import { RulePopup } from './RulePopup.tsx';
import type { RuleNotice } from './RulePopup.tsx';
import { RulesGuide } from './RulesGuide.tsx';

/** Pöytäkohtainen konteksti, jonka TableScreen laskee vasta varhaisen paluun jälkeen (koukku kutsutaan ennen sitä). */
export interface RuleHelpContext {
  tableId: string;
  gameId: string;
  game: GameInfo | undefined;
  table: TableSummary | undefined;
  gameName: string;
  moves: readonly LabeledMove[];
  myTurn: boolean;
}

export interface RuleHelpInput {
  finnish: boolean;
  setFinnish: (v: boolean) => void;
  fourColor: boolean;
  setFourColor: (v: boolean) => void;
}

export interface RuleHelp {
  /** Yrittää kortteja (laitonta siirtoa) palvelimella: hylkäysanimaatio + sääntö-popup (jos päällä). */
  explain: (cards: string[]) => void;
  /** Pelaajan nimenomainen siirtoyritys: palvelin ratkaisee, ja hylkäyksen sääntö näytetään aina (myös popupit pois päältä). */
  attempt: (move: BaseMove) => void;
  /** Viimeisin hylätty kortti ja juokseva numero (animaation uudelleenkäynnistykseen). */
  rejected: { card: string; n: number } | null;
  popupsOn: boolean;
  /** Pelaamattomien korttien tummennus päällä (Options-kytkin, oletus päällä). */
  dimOn: boolean;
  optionsButton: ReactNode;
  /** Aina näkyvä "Säännöt"-nappi: avaa sääntöoppaan kesken pelin (peli jatkuu). */
  rulesButton: ReactNode;
  /** Päivittää kontekstin (kutsutaan <RuleHelpSync>-komponentista joka renderöinnillä). */
  setCtx: (ctx: RuleHelpContext) => void;
  overlays: (ctx: RuleHelpContext) => ReactNode;
}

/** Sääntöapu: sääntö-popup, Options-sivulaatikko ja sääntöopas yhtenä koukkuna (TableScreen käyttää vain tämän tuloksia). */
export function useRuleHelp(input: RuleHelpInput): RuleHelp {
  const app = useController();
  const { t } = useI18n();
  const [off, setOff] = useLocalFlag(RULE_POPUPS_OFF_KEY);
  const [dimOff, setDimOff] = useLocalFlag(DIM_OFF_KEY);
  const [notice, setNotice] = useState<RuleNotice | null>(null);
  const [rejected, setRejected] = useState<{ card: string; n: number } | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [guide, setGuide] = useState(false);
  const counter = useRef(0);
  const ctx = useRef<RuleHelpContext | null>(null);

  const explain = useCallback(
    (cards: string[]): void => {
      const c = ctx.current;
      if (!c || !c.myTurn) return;
      const { tableId, moves } = c;
      const move = attemptMove(moves, cards, c.gameId);
      if (!move) return;
      const n = ++counter.current;
      void app.explainIllegal(move, tableId).then((msg) => {
        if (!msg) return;
        setRejected({ card: cards[cards.length - 1], n });
        if (!off) setNotice({ n, msg });
      });
    },
    [app, off],
  );
  const attempt = useCallback(
    (move: BaseMove): void => {
      const c = ctx.current;
      if (!c || !c.myTurn) return;
      const n = ++counter.current;
      setNotice(null);
      void app.tryMove(move, c.tableId).then((msg) => {
        if (msg) setNotice({ n, msg, forced: true });
      });
    },
    [app],
  );
  const closeNotice = useCallback(() => setNotice(null), []);
  const disable = useCallback(() => {
    setOff(true);
    setNotice(null);
  }, [setOff]);

  const drawerProps: OptionsDrawerProps = {
    finnish: input.finnish,
    setFinnish: input.setFinnish,
    fourColor: input.fourColor,
    setFourColor: input.setFourColor,
    rulePopups: !off,
    setRulePopups: (v) => setOff(!v),
    dimUnplayable: !dimOff,
    setDimUnplayable: (v) => setDimOff(!v),
    onOpenRules: () => {
      setDrawer(false);
      setGuide(true);
    },
    onClose: () => setDrawer(false),
  };
  return {
    explain,
    attempt,
    rejected,
    popupsOn: !off,
    dimOn: !dimOff,
    setCtx: (c) => {
      ctx.current = c;
    },
    rulesButton: (
      <button type="button" className="rules-btn" onClick={() => setGuide(true)} aria-haspopup="dialog">{t('table.rules')}</button>
    ),
    optionsButton: (
      <button type="button" className="options-btn" onClick={() => setDrawer(true)} aria-haspopup="dialog">{t('options.button')}</button>
    ),
    overlays: (c) => (
      <>
        {notice && (!off || notice.forced) && <RulePopup key={notice.n} notice={notice} onClose={closeNotice} onDisable={disable} />}
        {drawer && <OptionsDrawer {...drawerProps} />}
        {guide && <RulesGuide gameId={c.gameId} game={c.game} table={c.table} gameName={c.gameName} onClose={() => setGuide(false)} />}
      </>
    ),
  };
}

/** Synkronoi pöytäkonteksti koukulle (efektissä, jotta renderöinti pysyy puhtaana). */
export function RuleHelpSync({ help, ctx }: { help: RuleHelp; ctx: RuleHelpContext }) {
  useEffect(() => {
    help.setCtx(ctx);
  });
  return null;
}
