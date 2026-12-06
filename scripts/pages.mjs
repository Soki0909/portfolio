/**
 * サイトのページの一覧と、表示の確認に使う代表のページ。
 * src/pages とコンテンツ（src/content、src/data/media.json）から作る。特定の作品 ID を書かないので、
 * 作品・活動・ページを足したり消したりしても、E2E・スクリーンショット・検証がそのまま追従する。
 * （tests/e2e と scripts/screenshots.mjs が使う）
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

/** Markdown の frontmatter（先頭の --- と --- のあいだ）を YAML として読む。なければ空 */
export function frontmatter(text) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(text);
  const data = m ? parse(m[1]) : null;
  return data && typeof data === "object" ? data : {};
}

/**
 * root（リポジトリの場所）のページの一覧を作る。
 * @param {string} root
 */
export function collectPages(root) {
  const at = (...p) => join(root, ...p);

  /** 一覧ページ（src/pages の直下。index は入口 /、404 は除く） */
  const basicPages = readdirSync(at("src/pages"))
    .filter((f) => f.endsWith(".astro") && f !== "404.astro")
    .map((f) => (f === "index.astro" ? "/" : `/${f.slice(0, -6)}`))
    .sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b)));

  const ids = (dir) =>
    readdirSync(at("src/content", dir))
      .filter((f) => f.endsWith(".md"))
      .map((f) => f.slice(0, -3))
      .sort();
  const workIds = ids("works");
  const activityIds = ids("activities");

  /** 全ページ（入口・一覧・作品と活動の詳細） */
  const allPages = [
    ...basicPages,
    ...workIds.map((id) => `/works/${id}`),
    ...activityIds.map((id) => `/activities/${id}`),
  ];

  const media = JSON.parse(readFileSync(at("src/data/media.json"), "utf8"));
  const images = (dir, id) => media[`${dir}/${id}`]?.images?.length ?? 0;
  // 動画は frontmatter の videos（スキーマ：src/content.config.ts）。YAML の書き方によらず、1 件以上あるもの
  const hasVideos = (dir, id) => {
    const { videos } = frontmatter(readFileSync(at("src/content", dir, `${id}.md`), "utf8"));
    return Array.isArray(videos) && videos.length > 0;
  };

  /**
   * 詳細ページの代表：画像がいちばん多いもの・動画があるもの・画像がないもの（作品と活動それぞれ）。
   * 詳細ページの部品（画像の一覧・動画・画像なしの組版）をひととおり通る
   */
  const detailSamples = (dir, list) => {
    const out = [];
    const most = [...list].sort((a, b) => images(dir, b) - images(dir, a))[0];
    if (most) out.push(most);
    const video = list.find((id) => hasVideos(dir, id));
    if (video) out.push(video);
    const plain = list.find((id) => images(dir, id) === 0);
    if (plain) out.push(plain);
    return [...new Set(out)].map((id) => `/${dir}/${id}`);
  };

  /** 表示の確認（スクリーンショット・a11y・幅ごとの表示）に使うページ */
  const samplePages = [
    ...basicPages,
    ...detailSamples("works", workIds),
    ...detailSamples("activities", activityIds),
    "/no-such-page",
  ];

  return { basicPages, allPages, samplePages };
}

export const { basicPages, allPages, samplePages } = collectPages(
  fileURLToPath(new URL("..", import.meta.url)),
);
