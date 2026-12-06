import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { allPages, collectPages, frontmatter, samplePages } from "../../scripts/pages.mjs";

let root: string;
const put = (rel: string, text: string) => {
  const path = join(root, ...rel.split("/"));
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};
const md = (front: string, body = "本文") => `---\ntitle: x\n${front}---\n\n${body}\n`;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "pages-"));
  for (const p of ["index", "home", "works", "404"]) put(`src/pages/${p}.astro`, "");
  put(
    "src/data/media.json",
    JSON.stringify({
      "works/many": { images: [{}, {}, {}] },
      "works/one": { images: [{}] },
      "works/novideo": { images: [{}] },
      "works/video": { images: [{}] },
      "activities/act": { images: [{}] },
    }),
  );
  put("src/content/works/many.md", md(""));
  put("src/content/works/one.md", md(""));
  put("src/content/works/plain.md", md(""));
  put("src/content/activities/act.md", md(""));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("代表ページの選び方", () => {
  test("画像がいちばん多いもの・画像がないものを選び、一覧はコンテンツに追従する", () => {
    const pages = collectPages(root);
    expect(pages.basicPages).toEqual(["/", "/home", "/works"]);
    expect(pages.allPages).toEqual([
      "/",
      "/home",
      "/works",
      "/works/many",
      "/works/one",
      "/works/plain",
      "/activities/act",
    ]);
    expect(pages.samplePages).toEqual([
      "/",
      "/home",
      "/works",
      "/works/many",
      "/works/plain",
      "/activities/act",
      "/no-such-page",
    ]);
  });

  test.each([
    ["フロー形式", "videos: [{ title: 動画, src: /a.mp4 }]\n"],
    ["ブロック形式", "videos:\n  - title: 動画\n    src: /a.mp4\n"],
    ["ブロックの中にフロー", 'videos:\n  - { title: "動画", src: /a.mp4 }\n'],
    ["インデントなしのブロック", "videos:\n- title: 動画\n  src: /a.mp4\n"],
  ])("%sの videos がある詳細を選ぶ", (_, front) => {
    put("src/content/works/video.md", md(front));
    const { allPages: all, samplePages: samples } = collectPages(root);
    expect(all).toContain("/works/video");
    expect(samples).toContain("/works/video");
  });

  test.each([
    ["空の配列", "videos: []\n", "本文"],
    ["本文の例示", "", "```yaml\nvideos:\n  - { title: 例, src: /a.mp4 }\n```"],
    ["別の項目の中", "notes: |\n  videos:\n    - x\n", "本文"],
  ])("%sは動画として扱わない", (_, front, body) => {
    put("src/content/works/novideo.md", md(front, body));
    expect(collectPages(root).samplePages).not.toContain("/works/novideo");
  });

  test("CRLF と BOM の frontmatter も読む", () => {
    expect(frontmatter("﻿---\r\nvideos: [{ src: /a.mp4 }]\r\n---\r\n本文")).toEqual({
      videos: [{ src: "/a.mp4" }],
    });
    expect(frontmatter("本文だけ")).toEqual({});
  });
});

describe("このリポジトリ", () => {
  test("代表ページは全ページに含まれ、動画のある詳細を含む", () => {
    for (const p of samplePages.filter((p) => p !== "/no-such-page")) expect(allPages).toContain(p);
    expect(samplePages).toContain("/works/manim-videos");
  });
});
