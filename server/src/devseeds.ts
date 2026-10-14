// VAIN KEHITYS/DEMO: ympäristömuuttuja KP_DEV_SEEDS="peli:siemen[,peli:siemen]" kiinnittää pelityypin siemenen
// (siemen = 64 heksamerkkiä; ristikontran punaisen kurkon demo: "ristikontra:0000000000000000000000000000000000000000000000000000000000000045", paikka 0 saa ♦K+♥K), jotta demotilanteet toistuvat. Oletuksena pois päältä; NODE_ENV=production ohittaa aina.

export function devSeedsFromEnv(env: Record<string, string | undefined>): Record<string, string> | undefined {
  if (env.NODE_ENV === 'production') return undefined;
  const raw = env.KP_DEV_SEEDS?.trim();
  if (!raw) return undefined;
  const out: Record<string, string> = {};
  for (const part of raw.split(',')) {
    const i = part.indexOf(':');
    if (i <= 0 || i === part.length - 1) continue;
    const seed = part.slice(i + 1).trim();
    if (/^[0-9a-f]{64}$/i.test(seed)) out[part.slice(0, i).trim()] = seed; // moottori vaatii 64 heksamerkkiä
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
