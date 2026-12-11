/**
 * リンクを共有したときの画像（OGP）。1200×630 の PNG を integrations/og-images.ts がビルド後に作る。
 * 画像のある作品・活動は 1 枚目（サムネイル）を使い、ほかのページはサイト共通の画像を使う。
 */
import media from "../data/media.json";

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_SITE = "/og/site.png";

/** 作品・活動の参照（works/<id>）から、共有用の画像のパスを返す。画像がなければサイト共通 */
export function ogImageOf(ref: string): string {
  const entry = (media as Record<string, { images?: { file: string }[] }>)[ref];
  return entry?.images?.length ? `/og/${ref}.png` : OG_SITE;
}

/** 共有用の画像を作る作品・活動（参照と 1 枚目の画像ファイル） */
export function ogSources(): { ref: string; file: string }[] {
  return Object.entries(media as Record<string, { images?: { file: string }[] }>)
    .filter(([, v]) => v.images?.length)
    .map(([ref, v]) => ({ ref, file: v.images![0]!.file }));
}

/**
 * 公開 URL のパス。ビルド（build.format: "file"）では Astro.url.pathname が /home.html・/index.html になるが、
 * 配信は拡張子なし（/home、入口は /）なので、canonical と og:url はそちらに合わせる（#229）。
 */
export function publicPath(pathname: string): string {
  const p = pathname.replace(/\.html$/, "").replace(/\/index$/, "/");
  return p === "" ? "/" : p;
}
