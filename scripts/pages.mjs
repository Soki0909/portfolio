/**
 * サイトのページの一覧と、表示の確認に使う代表のページ。
 * src/pages とコンテンツ（src/content、src/data/media.json）から作る。特定の作品 ID を書かないので、
 * 作品・活動・ページを足したり消したりしても、E2E・スクリーンショット・検証がそのまま追従する。
 * （tests/e2e と scripts/screenshots.mjs が使う）
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

/** 一覧ページ（src/pages の直下。index は入口 /、404 は除く） */
export const basicPages = readdirSync(root("src/pages"))
  .filter((f) => f.endsWith(".astro") && f !== "404.astro")
  .map((f) => (f === "index.astro" ? "/" : `/${f.slice(0, -6)}`))
  .sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b)));

const ids = (dir) =>
  readdirSync(root(`src/content/${dir}`))
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3))
    .sort();
export const workIds = ids("works");
export const activityIds = ids("activities");

/** 全ページ（入口・一覧・作品と活動の詳細） */
export const allPages = [
  ...basicPages,
  ...workIds.map((id) => `/works/${id}`),
  ...activityIds.map((id) => `/activities/${id}`),
];

const media = JSON.parse(readFileSync(root("src/data/media.json"), "utf8"));
const images = (dir, id) => media[`${dir}/${id}`]?.images?.length ?? 0;
const hasVideos = (dir, id) =>
  /^videos:\s*\n\s+-/m.test(readFileSync(root(`src/content/${dir}/${id}.md`), "utf8"));

/**
 * 詳細ページの代表：画像がいちばん多いもの・動画があるもの・画像がないもの（作品と活動それぞれ）。
 * 詳細ページの部品（画像の一覧・動画・画像なしの組版）をひととおり通る
 */
function detailSamples(dir, list) {
  const out = [];
  const most = [...list].sort((a, b) => images(dir, b) - images(dir, a))[0];
  if (most) out.push(most);
  const video = list.find((id) => hasVideos(dir, id));
  if (video) out.push(video);
  const plain = list.find((id) => images(dir, id) === 0);
  if (plain) out.push(plain);
  return [...new Set(out)].map((id) => `/${dir}/${id}`);
}

/** 表示の確認（スクリーンショット・a11y・幅ごとの表示）に使うページ */
export const samplePages = [
  ...basicPages,
  ...detailSamples("works", workIds),
  ...detailSamples("activities", activityIds),
  "/no-such-page",
];
