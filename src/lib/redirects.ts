import { legacyItemPrefixes, legacyPathRedirects, mergedIds } from "../data/legacy-redirects";

export interface RedirectRule {
  from: string;
  to: string;
}

/**
 * 旧 URL → 新 URL の転送規則。
 * - 固定パス（/profile 等）
 * - /docs/:id・/activity/:id・種別違い（/works/{活動ID} 等）→ 正しい種別の URL
 * - 統合済み ID → 統合先
 * 現在の正しい URL 自身は含めない（ループ防止）。未知 ID は含めず 404 にする。
 */
export function buildRedirectRules(ids: { works: string[]; activities: string[] }): RedirectRule[] {
  const rules = new Map<string, string>();
  const add = (from: string, to: string) => {
    if (from !== to.split("#")[0] && !rules.has(from)) rules.set(from, to);
  };

  for (const [from, to] of Object.entries(legacyPathRedirects)) add(from, to);

  const current = [
    ...ids.works.map((id) => ({ id, to: `/works/${id}` })),
    ...ids.activities.map((id) => ({ id, to: `/activities/${id}` })),
  ];
  for (const { id, to } of current) {
    for (const prefix of legacyItemPrefixes) add(`${prefix}/${id}`, to);
  }
  for (const [id, to] of Object.entries(mergedIds)) {
    for (const prefix of legacyItemPrefixes) add(`${prefix}/${id}`, to);
  }

  return [...rules].map(([from, to]) => ({ from, to }));
}
