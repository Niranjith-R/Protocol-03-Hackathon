/**
 * Resolves a public root-relative path (e.g. `/assets/...` or `/mediapipe/...`)
 * against Vite's configured `BASE_URL` so subpath deployments (like GitHub Pages)
 * load assets reliably without hardcoded root slashes.
 */
export function withBaseUrl(path: string): string {
  if (!path) return path;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;

  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  if (normalizedBase !== '/' && path.startsWith(normalizedBase)) {
    return path;
  }
  return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}
