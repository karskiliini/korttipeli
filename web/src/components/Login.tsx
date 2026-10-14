import { useState } from 'react';
import { AVATARS } from '../game/avatars.ts';
import { AVATAR_KEY, NAME_KEY } from '../state/controller.ts';
import { useAppState, useController } from '../state/useApp.ts';
import { Avatar } from './Avatar.tsx';

export function Login() {
  const app = useController();
  const { errorMessage } = useAppState();
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [avatar, setAvatar] = useState(() => localStorage.getItem(AVATAR_KEY) ?? AVATARS[0].id);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBusy(true);
    await app.signInAsGuest(name, avatar);
    setBusy(false);
  };

  return (
    <main className="login">
      <form onSubmit={(e) => void submit(e)}>
        <h1>Korttipelit</h1>
        <p className="muted">Suomalaiset korttipelit verkossa. Kirjaudu vieraana.</p>
        <label htmlFor="login-name">Nimi</label>
        <input id="login-name" value={name} maxLength={24} autoFocus onChange={(e) => setName(e.target.value)} placeholder="Nimimerkki" />
        <div className="label">Hahmo</div>
        <div className="avatar-picker" role="radiogroup" aria-label="Hahmo">
          {AVATARS.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={avatar === a.id}
              className={avatar === a.id ? 'chosen' : ''}
              onClick={() => setAvatar(a.id)}
            >
              <Avatar name={a.name} avatarId={a.id} size={56} />
              <span>{a.name}</span>
            </button>
          ))}
        </div>
        {errorMessage && <p className="error" role="alert">{errorMessage}</p>}
        <button type="submit" className="primary" disabled={busy || name.trim() === ''}>Kirjaudu vieraana</button>
      </form>
    </main>
  );
}
