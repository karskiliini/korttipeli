import { useState } from 'react';
import { colorFor, initials } from '../game/avatars.ts';

/** Yrittää ladata /avatars/<id>.svg; muuten nimikirjaimet värillisessä pallossa. */
export function Avatar(props: { name: string; avatarId?: string | null; size?: number; className?: string }) {
  const { name, avatarId, size = 44, className } = props;
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (avatarId && !failed) {
    return (
      <img
        className={`avatar ${className ?? ''}`}
        style={style}
        src={`/avatars/${encodeURIComponent(avatarId)}.svg`}
        alt={name}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className={`avatar avatar-fallback ${className ?? ''}`} style={{ ...style, background: colorFor(name, avatarId) }} aria-label={name}>
      {initials(name)}
    </div>
  );
}
