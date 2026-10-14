import { useState } from 'react';
import { AVATARS } from '../game/avatars.ts';
import { AVATAR_KEY, NAME_KEY } from '../state/controller.ts';
import { useAppState, useController } from '../state/useApp.ts';
import { sendEmailCode, supabaseConfigFromEnv, verifyEmailCode } from '../net/supabase.ts';
import type { SupabaseConfig } from '../net/supabase.ts';
import { useI18n } from '../i18n/react.ts';
import { Avatar } from './Avatar.tsx';
import { LanguageSwitch } from './LanguageSwitch.tsx';

interface LoginProps {
  /** Supabase-asetukset; oletus Vite-ympäristöstä. null = sähköpostikirjautuminen piilossa. */
  supabase?: SupabaseConfig | null;
  fetchFn?: typeof fetch;
}

function EmailLogin({ cfg, fetchFn }: { cfg: SupabaseConfig; fetchFn: typeof fetch }) {
  const app = useController();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('err.loginFailed'));
    }
    setBusy(false);
  };

  return (
    <form
      className="email-login"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          if (!sent) {
            await sendEmailCode(cfg, email.trim(), fetchFn);
            setSent(true);
          } else {
            const token = await verifyEmailCode(cfg, email.trim(), code.trim(), fetchFn);
            await app.signInExternal({ provider: 'supabase', token });
          }
        });
      }}
    >
      <h2>{t('login.email.title')}</h2>
      <label htmlFor="login-email">{t('login.email.label')}</label>
      <input id="login-email" type="email" value={email} disabled={sent} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      {sent && (
        <>
          <label htmlFor="login-code">{t('login.email.code')}</label>
          <input id="login-code" value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={10} autoFocus onChange={(e) => setCode(e.target.value)} />
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" disabled={busy || email.trim() === '' || (sent && code.trim() === '')}>
        {sent ? t('login.email.signInWithCode') : t('login.email.sendCode')}
      </button>
      {sent && (
        <button type="button" disabled={busy} onClick={() => { setSent(false); setCode(''); setError(null); }}>
          {t('login.email.changeAddress')}
        </button>
      )}
    </form>
  );
}

export function Login({ supabase = supabaseConfigFromEnv(), fetchFn = (...a) => fetch(...a) }: LoginProps = {}) {
  const app = useController();
  const { t } = useI18n();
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
        <div className="login-lang"><LanguageSwitch /></div>
        <h1>{t('app.title')}</h1>
        <p className="muted">{t('app.tagline')}</p>
        <label htmlFor="login-name">{t('login.name')}</label>
        <input id="login-name" value={name} maxLength={24} autoFocus onChange={(e) => setName(e.target.value)} placeholder={t('login.namePlaceholder')} />
        <div className="label">{t('login.character')}</div>
        <div className="avatar-picker" role="radiogroup" aria-label={t('login.character')}>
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
        <button type="submit" className="primary" disabled={busy || name.trim() === ''}>{t('login.guest')}</button>
      </form>
      {supabase && <EmailLogin cfg={supabase} fetchFn={fetchFn} />}
    </main>
  );
}
