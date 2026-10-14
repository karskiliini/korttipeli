import { useState } from 'react';
import type { GameInfo, TableSummary } from '@korttipeli/protocol';
import { assignBotAvatars } from '../game/avatars.ts';
import { filledSeats, hasFreeSeat, isSeated, statusText, summaryLines } from '../game/config.ts';
import { groupTables } from '../state/reducer.ts';
import { useAppState, useController } from '../state/useApp.ts';
import { Avatar } from './Avatar.tsx';
import { CreateTable } from './CreateTable.tsx';
import { PushToggle } from './PushToggle.tsx';

function TableCard({ table, game }: { table: TableSummary; game: GameInfo | undefined }) {
  const app = useController();
  const { user } = useAppState();
  const [hover, setHover] = useState(false);
  const mine = isSeated(table, user?.id);
  const botAvatars = assignBotAvatars(table.id, table.seats.map((s) => ({ index: s.index, isBot: s.isBot, avatarId: s.user?.avatarId ?? null })));
  const canJoin = hasFreeSeat(table) && table.status === 'waiting';
  return (
    <article className="table-card" data-table-id={table.id} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
      <header>
        <h3>{table.gameName}</h3>
        {table.number !== undefined && <span className="muted">Pöytä {table.number}</span>}
      </header>
      <div className="seat-dots" aria-label={`${filledSeats(table)}/${table.seats.length} paikkaa`}>
        {table.seats.map((s) =>
          s.user ? (
            <Avatar key={s.index} name={s.user.displayName} avatarId={s.user.avatarId} size={28} />
          ) : s.isBot ? (
            <Avatar key={s.index} name="Botti" avatarId={botAvatars.get(s.index) ?? null} size={28} className="bot" />
          ) : (
            <span key={s.index} className="dot free" title="Vapaa paikka" />
          ),
        )}
      </div>
      <div className="meta">
        <span className={`status ${table.status}`}>{statusText(table.status)}</span>
        <span>{filledSeats(table)}/{table.seats.length} paikkaa</span>
        <span title="Katsojat">{table.spectatorCount} katsojaa</span>
        {table.turnTimeoutSec > 0 && <span>{table.turnTimeoutSec} s/vuoro</span>}
      </div>
      <div className="actions">
        {mine ? (
          <button type="button" className="primary" onClick={() => app.openTable(table.id, true)}>Avaa</button>
        ) : canJoin ? (
          <button type="button" className="primary" onClick={() => void app.join(table.id)}>Liity</button>
        ) : null}
        {!mine && <button type="button" onClick={() => void app.spectate(table.id)}>Seuraa</button>}
      </div>
      {hover && (
        <div className="popover" role="tooltip">
          <strong>Säännöt</strong>
          {summaryLines(table, game).length === 0 ? (
            <p className="muted">Ei lisäsääntöjä.</p>
          ) : (
            <ul>
              {summaryLines(table, game).map((l) => (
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
  const { tables, games, user, connection } = useAppState();
  const [filter, setFilter] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const groups = groupTables(Object.values(tables), games, filter);
  const gameOf = (id: string): GameInfo | undefined => games.find((g) => g.id === id);

  return (
    <div className="lobby">
      <header className="topbar">
        <h1>Korttipelit</h1>
        <div className="who">
          {user && <Avatar name={user.displayName} avatarId={user.avatarId} size={32} />}
          <span>{user?.displayName}</span>
          <span className={`conn ${connection}`}>{connection === 'connected' ? 'Yhdistetty' : connection === 'connecting' ? 'Yhdistetään…' : 'Ei yhteyttä'}</span>
          <PushToggle />
          <button type="button" onClick={() => app.signOut()}>Kirjaudu ulos</button>
        </div>
      </header>
      <nav className="filters" aria-label="Pelisuodatin">
        <button type="button" className={filter === null ? 'chosen' : ''} onClick={() => setFilter(null)}>Kaikki</button>
        {games.map((g) => (
          <button key={g.id} type="button" className={filter === g.id ? 'chosen' : ''} onClick={() => setFilter(g.id)}>{g.name}</button>
        ))}
      </nav>
      <main>
        <button type="button" className="create-card" onClick={() => setCreating(true)}>
          <strong>Perusta peli</strong>
          <span className="muted">Valitse peli ja säännöt</span>
        </button>
        {groups.length === 0 && <p className="muted empty">Ei avoimia pöytiä. Perusta ensimmäinen!</p>}
        {groups.map((g) => (
          <section key={g.gameType}>
            <h2>{g.gameName}</h2>
            <div className="grid">
              {g.tables.map((t) => (
                <TableCard key={t.id} table={t} game={gameOf(t.gameType)} />
              ))}
            </div>
          </section>
        ))}
      </main>
      {creating && <CreateTable initialGame={filter} onClose={() => setCreating(false)} />}
    </div>
  );
}
