import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import data from "../../src/data/media.json";

/** 画像の対応表が、実在する作品・活動と画像ファイルを指していること */
describe("作品・活動の画像", () => {
  const entries = Object.entries(
    data as Record<
      string,
      { source: string; images: { file: string; alt: string; fit?: string; position?: string }[] }
    >,
  );

  it.each(entries)("%s", (ref, entry) => {
    const [collection, slug] = ref.split("/");
    expect(["works", "activities"]).toContain(collection);
    expect(existsSync(`src/content/${collection}/${slug}.md`)).toBe(true);
    expect(entry.source.length).toBeGreaterThan(0);
    expect(entry.images.length).toBeGreaterThan(0);
    // 画像はサムネイル 1 枚とほか 3 枚の、合わせて 4 枚まで（#125・#127）
    expect(entry.images.length).toBeLessThanOrEqual(4);
    for (const img of entry.images) {
      expect(existsSync(`src/assets/items/${img.file}`)).toBe(true);
      expect(img.alt.trim().length).toBeGreaterThan(0);
      if (img.fit !== undefined) expect(["cover", "contain"]).toContain(img.fit);
    }
  });
});
