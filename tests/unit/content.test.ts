/**
 * 原稿の件数と参照の整合性。公開範囲（作品19・活動6・出来事30）から外れたら失敗する。
 * Astro のビルドとは独立に、ファイルを直接読む。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";

const root = fileURLToPath(new URL("../../src/content", import.meta.url));
const frontmatter = (file: string) => {
  const text = readFileSync(file, "utf8");
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!m) throw new Error(`frontmatter がありません: ${file}`);
  return parse(m[1]!) as { related?: string[]; group: string; history?: { lane?: string } };
};
const ids = (dir: string) =>
  readdirSync(join(root, dir))
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.replace(/\.md$/, ""));

const works = ids("works");
const activities = ids("activities");
const refs = new Set([
  ...works.map((id) => `works/${id}`),
  ...activities.map((id) => `activities/${id}`),
]);
const events = parse(readFileSync(join(root, "events.yaml"), "utf8")) as {
  id: string;
  ref?: string;
}[];
const articles = parse(readFileSync(join(root, "articles.yaml"), "utf8")) as {
  related?: string[];
}[];

describe("v4 の公開範囲", () => {
  test("件数", () => {
    expect(works).toHaveLength(23);
    expect(activities).toHaveLength(6);
    expect(events).toHaveLength(37);
  });
  test("公開保留の原稿を含まない", () => {
    const pending = [
      "iot-toy",
      "math-navigation",
      "roland-experience",
      "video-contest",
      "generative-ai-conference",
    ];
    for (const id of pending) expect([...works, ...activities]).not.toContain(id);
  });
  test("統合済みの旧 ID を含まない", () => {
    const merged = [
      "admission-support",
      "shugaku-kiso-b",
      "teaching-practice",
      "math-study",
      "media-learning",
      "sakamoto-lab",
      "audio-mixing",
      "4d-at-home-android",
      "learning-records",
      "mizuhiki-koubou",
    ];
    for (const id of merged) expect([...works, ...activities]).not.toContain(id);
  });
});

describe("参照の整合性", () => {
  test("作品・活動の related", () => {
    for (const [dir, list] of [
      ["works", works],
      ["activities", activities],
    ] as const) {
      for (const id of list) {
        for (const r of frontmatter(join(root, dir, `${id}.md`)).related ?? []) {
          expect(refs, `${dir}/${id} → ${r}`).toContain(r);
        }
      }
    }
  });
  test("出来事の ref と ID の重複", () => {
    for (const e of events) if (e.ref) expect(refs, `events/${e.id}`).toContain(e.ref);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  });
  test("記事の related", () => {
    for (const a of articles) for (const r of a.related ?? []) expect(refs).toContain(r);
  });
});

describe("主な実績の大会名と賞", () => {
  test("分けて組むときも、つなげると出来事の名前と同じ（文言を変えない）", () => {
    const split = (
      events as unknown as { title: string; contest?: string; prize?: string }[]
    ).filter((e) => e.contest !== undefined || e.prize !== undefined);
    expect(split.length).toBeGreaterThan(0);
    for (const e of split) expect(`${e.contest} ${e.prize}`).toBe(e.title);
  });
});
