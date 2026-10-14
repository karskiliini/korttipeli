import { useState } from 'react';
import type { GameInfo, TableSummary } from '@korttipeli/protocol';
import { filledSeats, gameLabel, hasFreeSeat, isSeated, statusText, summaryLines } from '../game/config.ts';
import { useI18n } from '../i18n/react.ts';
import { groupTables } from '../state/reducer.ts';
import { useAppState, useController } from '../state/useApp.ts';
import { Avatar } from './Avatar.tsx';
import { CreateTable } from './CreateTable.tsx';
import { BlockedUsers } from './BlockedUsers.tsx';
import { DeleteAccount } from './DeleteAccount.tsx';
import { LanguageSwitch } from './LanguageSwitch.tsx';
import { PushToggle } from './PushToggle.tsx';

function TableCard({ table, game }: { table: TableSummary; game: GameInfo | undefined }) {
  const app = useController();
  const { t, locale } = useI18n();
  const { user } = useAppState();
  const [hover, setHover] = useState(false);
  const mine = isSeated(table, user?.id);
  const canJoin = hasFreeSeat(table) && table.status === 'waiting';
  const seatsText = t('lobby.seats', { filled: filledSeats(table), total: table.seats.length });
  return (
    <article className="table-card" data-table-id={table.id} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
      <header>
        <h3>{gameLabel(game, table.gameName, locale)}</h3>
        {table.number !== undefined && <span className="muted">{t('lobby.tableNumber', { n: table.number })}</span>}
      </header>
      <div className="seat-dots" aria-label={seatsText}>
        {table.seats.map((s) =>
          s.user ? (
            <Avatar key={s.index} name={s.user.displayName} avatarId={s.user.avatarId} size={28} />
          ) : s.isBot ? (
            <Avatar key={s.index} name={t('lobby.bot')} avatarId={s.botAvatarId ?? null} size={28} className="bot" />
          ) : (
            <span key={s.index} className="dot free" title={t('lobby.freeSeat')} />
          ),
        )}
      </div>
      <div className="meta">
        <span className={`status ${table.status}`}>{statusText(table.status)}</span>
        <span>{seatsText}</span>
        <span title={t('lobby.spectatorsTitle')}>{t('lobby.spectators', { count: table.spectatorCount })}</span>
        {table.turnTimeoutSec > 0 && <span>{t('lobby.perTurn', { sec: table.turnTimeoutSec })}</span>}
      </div>
      <div className="actions">
        {mine ? (
          <button type="button" className="primary" onClick={() => app.openTable(table.id, true)}>{t('lobby.open')}</button>
        ) : canJoin ? (
          <button type="button" className="primary" onClick={() => void app.join(table.id)}>{t('lobby.join')}</button>
        ) : null}
        {!mine && <button type="button" onClick={() => void app.spectate(table.id)}>{t('lobby.watch')}</button>}
      </div>
      {hover && (
        <div className="popover" role="tooltip">
          <strong>{t('lobby.rules')}</strong>
          {summaryLines(table, game, locale).length === 0 ? (
            <p className="muted">{t('lobby.noExtraRules')}</p>
          ) : (
            <ul>
              {summaryLines(table, game, locale).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

export function Lobby() {
  const app = useController();
  const { t, locale } = useI18n();
  const { tables, games, user, connection } = useAppState();
  const [filter, setFilter] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const groups = groupTables(Object.values(tables), games, filter);
  const gameOf = (id: string): GameInfo | undefined => games.find((g) => g.id === id);

  return (
    <div className="lobby">
      <header className="topbar">
        <h1>{t('app.title')}</h1>
        <div className="who">
          {user && <Avatar name={user.displayName} avatarId={user.avatarId} size={32} />}
          <span>{user?.displayName}</span>
          <span className={`conn ${connection}`}>{connection === 'connected' ? t('conn.connected') : connection === 'connecting' ? t('conn.connecting') : t('conn.offline')}</span>
          <LanguageSwitch />
          <PushToggle />
          <button type="button" onClick={() => app.signOut()}>{t('lobby.signOut')}</button>
          <BlockedUsers />
          <DeleteAccount />
        </div>
      </header>
      <nav className="filters" aria-label={t('lobby.filterAria')}>
        <button type="button" className={filter === null ? 'chosen' : ''} onClick={() => setFilter(null)}>{t('lobby.all')}</button>
        {games.map((g) => (
          <button key={g.id} type="button" className={filter === g.id ? 'chosen' : ''} onClick={() => setFilter(g.id)}>{gameLabel(g, g.name, locale)}</button>
        ))}
      </nav>
      <main>
        <button type="button" className="create-card" onClick={() => setCreating(true)}>
          <strong>{t('lobby.createGame')}</strong>
          <span className="muted">{t('lobby.createGameHint')}</span>
        </button>
        {groups.length === 0 && <p className="muted empty">{t('lobby.noTables')}</p>}
        {groups.map((g) => (
          <section key={g.gameType}>
            <h2>{gameLabel(gameOf(g.gameType), g.gameName, locale)}</h2>
            <div className="grid">
              {g.tables.map((tb) => (
                <TableCard key={tb.id} table={tb} game={gameOf(tb.gameType)} />
              ))}
            </div>
          </section>
        ))}
      </main>
      {creating && <CreateTable initialGame={filter} onClose={() => setCreating(false)} />}
    </div>
  );
}
