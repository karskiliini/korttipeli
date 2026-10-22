import { useState } from 'react';
import { gameName, presetName, summarizeConfig } from '@korttipeli/engine';
import type { GameInfo } from '@korttipeli/protocol';
import { configFor, currentPreset, defaultSeats, lockedSeats, CUSTOM_PRESET, DEFAULT_PRESET, TIMEOUTS } from '../game/config.ts';
import type { ConfigValues } from '../game/config.ts';
import { useI18n } from '../i18n/react.ts';
import { pileInspectEnabled } from '../game/pileFan.ts';
import { useAppState, useController } from '../state/useApp.ts';
import { RuleEditor } from './RuleEditor.tsx';

/** "Perusta peli" -dialogi: peli, esiasetus, säännöt skeemasta, paikat, näkyvyys, vuoroaikaraja. */
export function CreateTable(props: { initialGame: string | null; onClose: () => void }) {
  const app = useController();
  const { t, locale } = useI18n();
  const { games, connection } = useAppState();
  const [gameId, setGameId] = useState('');
  const [values, setValues] = useState<ConfigValues>({});
  const [seats, setSeats] = useState(4);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [timeout, setTimeoutSec] = useState(0);
  const [fillWithBots, setFillWithBots] = useState(true);
  const [pileInspect, setPileInspect] = useState(false);
  const [busy, setBusy] = useState(false);

  const game: GameInfo | undefined = games.find((g) => g.id === gameId);

  const pick = (g: GameInfo): void => {
    setGameId(g.id);
    setValues(configFor(g, null));
    setSeats(defaultSeats(g, null));
    setPileInspect(pileInspectEnabled(null, g, g.id));
  };

  // VAIN KEHITYS: `?devScenario=paskahousu-burn10` perustaa pöydän valmiiksi pelatusta skenaariosta (pelin tunnus nimen alusta).
  const devScenario = import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('devScenario') : null;
  const scenarioGame = devScenario ? devScenario.split('-')[0] : null;
  // Valitaan oletuspeli heti kun pelilista on ladattu (tilan säätö renderöinnin aikana)
  if (!game && games.length > 0) pick(games.find((g) => g.id === (scenarioGame ?? props.initialGame)) ?? games[0]);

  // Asetukset voivat lukita paikkamäärän (kasino + 8 syrjään): näytetään ja lähetetään lukittu arvo.
  const locked = game ? lockedSeats(game, values) : null;
  const effectiveSeats = locked ?? seats;

  const submit = async (): Promise<void> => {
    if (!game) return;
    setBusy(true);
    const id = await app.createTable({ gameType: game.id, variantConfig: values, seats: effectiveSeats, visibility, turnTimeoutSec: timeout, fillWithBots, pileInspect, ...(devScenario ? { devScenario } : {}) });
    setBusy(false);
    if (id) props.onClose();
  };

  const preset = game ? currentPreset(game, values) : DEFAULT_PRESET;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('create.title')}>
      <div className="modal">
        <h2>{t('create.title')}</h2>
        {games.length === 0 ? (
          <p className="muted">{t('create.loading')}</p>
        ) : (
          <>
            <div className="form-row">
              <label htmlFor="ct-game">{t('create.game')}</label>
              <select id="ct-game" value={gameId} onChange={(e) => { const g = games.find((x) => x.id === e.target.value); if (g) pick(g); }}>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>{gameName(g, locale)}</option>
                ))}
              </select>
            </div>
            {game && (
              <>
                {game.presets.length > 0 && (
                  <div className="form-row">
                    <label htmlFor="ct-preset">{t('create.preset')}</label>
                    <select
                      id="ct-preset"
                      value={preset}
                      onChange={(e) => {
                        if (e.target.value === CUSTOM_PRESET) return;
                        const id = e.target.value === DEFAULT_PRESET ? null : e.target.value;
                        setValues(configFor(game, id));
                        setSeats(defaultSeats(game, id));
                      }}
                    >
                      {preset === CUSTOM_PRESET && <option value={CUSTOM_PRESET}>{t('create.presetCustom')}</option>}
                      <option value={DEFAULT_PRESET}>{t('create.presetDefaults')}</option>
                      {game.presets.map((p) => (
                        <option key={p.id} value={p.id}>{presetName(p, locale)}</option>
                      ))}
                    </select>
                  </div>
                )}
                {Object.keys(game.configSchema.properties).length > 0 && (
                  <fieldset>
                    <legend>{t('create.rules')}</legend>
                    <RuleEditor schema={game.configSchema} values={values} onChange={(v) => {
                      // Pareittain-asetus vaatii 4 paikkaa.
                      if (v.partnership === true && values.partnership !== true && game.minPlayers <= 4 && game.maxPlayers >= 4) setSeats(4);
                      // Kasinon 8 syrjään pantua korttia vain kaksinpelissä.
                      if (game.id === 'kasino' && v.removeEightCards === true && values.removeEightCards !== true) setSeats(2);
                      setValues(v);
                    }} />
                  </fieldset>
                )}
                <fieldset>
                  <legend>{t('create.table')}</legend>
                  <div className="form-row">
                    <label htmlFor="ct-seats">{t('create.seats')}</label>
                    {game.minPlayers < game.maxPlayers ? (
                      <select id="ct-seats" value={effectiveSeats} disabled={locked !== null} onChange={(e) => setSeats(Number(e.target.value))}>
                        {Array.from({ length: game.maxPlayers - game.minPlayers + 1 }, (_, i) => game.minPlayers + i).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    ) : (
                      <span>{game.minPlayers}</span>
                    )}
                  </div>
                  <div className="form-row">
                    <label htmlFor="ct-vis">{t('create.visibility')}</label>
                    <select id="ct-vis" value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}>
                      <option value="public">{t('create.public')}</option>
                      <option value="private">{t('create.private')}</option>
                    </select>
                  </div>
                  <div className="form-row">
                    <label htmlFor="ct-timeout">{t('create.timeout')}</label>
                    <select id="ct-timeout" value={timeout} onChange={(e) => setTimeoutSec(Number(e.target.value))}>
                      {TIMEOUTS.map((o) => (
                        <option key={o.sec} value={o.sec}>{t(o.labelKey)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-row">
                    <label htmlFor="ct-bots">{t('create.fillBots')}</label>
                    <input id="ct-bots" type="checkbox" checked={fillWithBots} onChange={(e) => setFillWithBots(e.target.checked)} />
                  </div>
                  <div className="form-row">
                    <label htmlFor="ct-inspect">{t('create.pileInspect')}</label>
                    <input id="ct-inspect" type="checkbox" checked={pileInspect} onChange={(e) => setPileInspect(e.target.checked)} />
                  </div>
                </fieldset>
                <fieldset>
                  <legend>{t('create.summary')}</legend>
                  <ul className="summary">
                    {summarizeConfig(game.configSchema, values, locale).map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </fieldset>
              </>
            )}
          </>
        )}
        <div className="modal-actions">
          <button type="button" onClick={props.onClose}>{t('common.cancel')}</button>
          <button type="button" className="primary" disabled={!game || busy || connection !== 'connected'} onClick={() => void submit()}>
            {t('create.submit')}
          </button>
        </div>
      </div>
    </div>
  );
}
