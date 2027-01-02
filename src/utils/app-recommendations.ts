export interface RecommendationCurrentApp {
  app_id?: string | number;
  id?: string | number;
  pkg_name?: string;
}

export const selectRecommendedApps = <T extends Record<string, any>>(
  raw: unknown,
  current: RecommendationCurrentApp | null | undefined,
  limit = 8
): T[] => {
  const source = Array.isArray(raw) ? raw : [];
  const max = Math.max(0, Math.floor(limit));
  if (!max) return [];

  const currentId = String(current?.app_id ?? current?.id ?? '').trim();
  const currentPkg = String(current?.pkg_name ?? '').trim();
  const seen = new Set<string>();
  const result: T[] = [];

  for (const entry of source) {
    if (!entry || typeof entry !== 'object') continue;
    const app = (entry as any).info || entry;
    if (!app || typeof app !== 'object') continue;

    const appId = String(app.app_id ?? app.id ?? '').trim();
    const pkg = String(app.pkg_name ?? '').trim();
    if (currentId && appId === currentId) continue;
    if (currentPkg && pkg === currentPkg) continue;

    const key = pkg || appId;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    result.push(app as T);
    if (result.length >= max) break;
  }

  return result;
};
