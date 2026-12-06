import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { frontmatter } from "../../scripts/pages.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const videos = ["works", "activities"].flatMap((dir) =>
  readdirSync(join(root, "src/content", dir))
    .filter((f) => f.endsWith(".md"))
    .flatMap((f) => {
      const data = frontmatter(readFileSync(join(root, "src/content", dir, f), "utf8")) as {
        videos?: { title: string; src: string; poster?: string }[];
      };
      return (data.videos ?? []).map((v) => ({ ...v, file: `${dir}/${f}` }));
    }),
);

test("動画とポスター画像のファイルがある。動画にはすべてポスターを付ける（#158）", () => {
  expect(videos.length).toBeGreaterThan(0);
  for (const v of videos) {
    expect(existsSync(join(root, "public", v.src)), `${v.file}: ${v.src}`).toBe(true);
    expect(v.poster, `${v.file}: ${v.title}`).toBeDefined();
    expect(existsSync(join(root, "public", v.poster!)), `${v.file}: ${v.poster}`).toBe(true);
  }
});
