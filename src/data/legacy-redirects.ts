/**
 * 旧サイト（Soki0909.github.io）からの URL 移行表（v4 sitemap「URL移行」「v4 統合先」）。
 * ここから dist/_redirects を生成する（integrations/redirects.ts）。未知の ID は 404 にする。
 */

/** 固定のパス */
export const legacyPathRedirects: Record<string, string> = {
  "/profile": "/about",
  "/skills": "/about#skills",
  "/experience": "/activities",
  "/vision": "/about",
  "/contact": "/about",
  "/gallery": "/works/manim-videos",
  // 旧 /docs/:id のうち ID が変わったもの
  "/docs/ai-booth": "/activities/teacher-education",
  "/docs/chrome-extension": "/works/chrome-extensions",
};

/**
 * 統合・移動した ID → 新しい URL。
 * /docs/:id、/works/:id、/activities/:id、/activity/:id のいずれの形でも転送する。
 */
export const mergedIds: Record<string, string> = {
  "admission-support": "/activities/teacher-education",
  "shugaku-kiso-b": "/activities/teacher-education",
  "teaching-practice": "/activities/teacher-education",
  "math-study": "/about#academics",
  "media-learning": "/about#academics",
  "sakamoto-lab": "/about#academics",
  "audio-mixing": "/works/matlab-edm",
  // 2026-12：Android版を4DX@HOMEに統合、学習・試作の記録を授業の演習と個人開発に分割
  "4d-at-home-android": "/works/4dx-home",
  "learning-records": "/works/class-exercises",
  // 2026-12：アプリ名の変更に合わせて id を変更
  "mizuhiki-koubou": "/works/yuizome",
};

/** 旧サイトのハッシュ（入口ページのスクリプトで転送） */
export const legacyHashRedirects: Record<string, string> = {
  "#works": "/works",
  "#gallery": "/works/manim-videos",
  "#writings": "/articles",
};

/** 旧 URL で作品・活動の個別ページを指していた接頭辞 */
export const legacyItemPrefixes = ["/docs", "/works", "/activities", "/activity"] as const;
