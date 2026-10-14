import { useEffect, useState } from 'react';
import { summarizeConfig } from '@korttipeli/engine';
import type { GameInfo } from '@korttipeli/protocol';
import { configFor, currentPreset, CUSTOM_PRESET, DEFAULT_PRESET, TIMEOUTS } from '../game/config.ts';
import type { ConfigValues } from '../game/config.ts';
import { useAppState, useController } from '../state/useApp.ts';
import { RuleEditor } from './RuleEditor.tsx';

/** "Perusta peli" -dialogi: peli, esiasetus, säännöt skeemasta, paikat, näkyvyys, vuoroaikaraja. */
export function CreateTable(props: { initialGame: string | null; onClose: () => void }) {
  const app = useController();
  const { games, connection } = useAppState();
  const [gameId, setGameId] = useState('');
  const [values, setValues] = useState<ConfigValues>({});
  const [seats, setSeats] = useState(4);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [timeout, setTimeoutSec] = useState(0);
  const [fillWithBots, setFillWithBots] = useState(true);
  const [busy, setBusy] = useState(false);

  const game: GameInfo | undefined = games.find((g) => g.id === gameId);

  const pick = (g: GameInfo): void => {
    setGameId(g.id);
    setValues(configFor(g, null));
    setSeats(Math.min(g.maxPlayers, Math.max(g.minPlayers, Math.min(4, g.maxPlayers))));
  };

  useEffect(() => {
    if (!game && games.length > 0) pick(games.find((g) => g.id === props.initialGame) ?? games[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games]);

  const submit = async (): Promise<void> => {
    if (!game) return;
    setBusy(true);
    const id = await app.createTable({ gameType: game.id, variantConfig: values, seats, visibility, turnTimeoutSec: timeout, fillWithBots });
    setBusy(false);
    if (id) props.onClose();
  };

  const preset = game ? currentPreset(game, values) : DEFAULT_PRESET;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Perusta peli">
      <div className="modal">
        <h2>Perusta peli</h2>
        {games.length === 0 ? (
          <p className="muted">Ladataan pelejä…</p>
        ) : (
          <>
            <div className="form-row">
              <label htmlFor="ct-game">Peli</label>
              <select id="ct-game" value={gameId} onChange={(e) => { const g = games.find((x) => x.id === e.target.value); if (g) pick(g); }}>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
            {game && (
              <>
                {game.presets.length > 0 && (
                  <div className="form-row">
                    <label htmlFor="ct-preset">Esiasetus</label>
                    <select
                      id="ct-preset"
                      value={preset}
                      onChange={(e) => e.target.value !== CUSTOM_PRESET && setValues(configFor(game, e.target.value === DEFAULT_PRESET ? null : e.target.value))}
                    >
                      {preset === CUSTOM_PRESET && <option value={CUSTOM_PRESET}>Mukautettu</option>}
                      <option value={DEFAULT_PRESET}>Oletukset</option>
                      {game.presets.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                {Object.keys(game.configSchema.properties).length > 0 && (
                  <fieldset>
                    <legend>Säännöt</legend>
                    <RuleEditor schema={game.configSchema} values={values} onChange={setValues} />
                  </fieldset>
                )}
                <fieldset>
                  <legend>Pöytä</legend>
                  <div className="form-row">
                    <label htmlFor="ct-seats">Paikkoja</label>
                    {game.minPlayers < game.maxPlayers ? (
                      <select id="ct-seats" value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
                        {Array.from({ length: game.maxPlayers - game.minPlayers + 1 }, (_, i) => game.minPlayers + i).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    ) : (
                      <span>{game.minPlayers}</span>
                    )}
                  </div>
                  <div className="form-row">
                    <label htmlFor="ct-vis">Näkyvyys</label>
                    <select id="ct-vis" value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}>
                      <option value="public">Julkinen</option>
                      <option value="private">Yksityinen</option>
                    </select>
                  </div>
                  <div className="form-row">
                    <label htmlFor="ct-timeout">Vuoroaikaraja</label>
                    <select id="ct-timeout" value={timeout} onChange={(e) => setTimeoutSec(Number(e.target.value))}>
                      {TIMEOUTS.map((t) => (
                        <option key={t.sec} value={t.sec}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-row">
                    <label htmlFor="ct-bots">Täytä boteilla</label>
                    <input id="ct-bots" type="checkbox" checked={fillWithBots} onChange={(e) => setFillWithBots(e.target.checked)} />
                  </div>
                </fieldset>
                <fieldset>
                  <legend>Yhteenveto</legend>
                  <ul className="summary">
                    {summarizeConfig(game.configSchema, values).map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </fieldset>
              </>
            )}
          </>
        )}
        <div className="modal-actions">
          <button type="button" onClick={props.onClose}>Peruuta</button>
          <button type="button" className="primary" disabled={!game || busy || connection !== 'connected'} onClick={() => void submit()}>
            Perusta pöytä
          </button>
        </div>
      </div>
    </div>
  );
}
