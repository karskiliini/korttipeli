// Paikkamerkkiavatarit (SPEC §4); sama lista kuin iOS:n Avatar.swift. Oikeat kuvat haetaan /avatars/<id>.svg.

export interface Avatar {
  id: string;
  name: string;
  color: string;
}

export const AVATARS: readonly Avatar[] = [
  { id: 'napoleon', name: 'Napoleon', color: '#1F4E9C' },
  { id: 'kleopatra', name: 'Kleopatra', color: '#B8860B' },
  { id: 'sibelius', name: 'Sibelius', color: '#2E7D6B' },
  { id: 'einstein', name: 'Einstein', color: '#7A4FB5' },
  { id: 'da-vinci', name: 'Da Vinci', color: '#C0562B' },
  { id: 'mozart', name: 'Mozart', color: '#B03A6B' },
  { id: 'canth', name: 'Minna Canth', color: '#8A3B3B' },
  { id: 'curie', name: 'Marie Curie', color: '#3B7A8A' },
  { id: 'elisabet', name: 'Elisabet', color: '#6B5B95' },
  { id: 'kivi', name: 'Aleksis Kivi', color: '#5B7A3B' },
  { id: 'shakespeare', name: 'Shakespeare', color: '#8A6B3B' },
  { id: 'tesla', name: 'Tesla', color: '#3B5B8A' },
  { id: 'mannerheim', name: 'Mannerheim', color: '#4A5D6B' },
];

export function findAvatar(id: string | null | undefined): Avatar | undefined {
  return AVATARS.find((a) => a.id === id);
}

/** Nimikirjaimet (enintään kaksi), esim. "Da Vinci" -> "DV", "Testi" -> "T". */
export function initials(name: string): string {
  const parts = name.split(/[ -]/).filter(Boolean).slice(0, 2);
  const s = parts.map((p) => [...p][0].toUpperCase()).join('');
  return s || '?';
}

/** Vakaa väri nimestä (jos avataria ei tunneta, esim. botti tai vieras). */
export function colorFor(name: string, avatarId: string | null | undefined): string {
  const known = findAvatar(avatarId);
  if (known) return known.color;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 45% 40%)`;
}
