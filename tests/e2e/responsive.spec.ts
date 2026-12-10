/**
 * さまざまな画面幅での表示。desktop / mobile の 2 プロジェクトの間と外側の幅を補う。
 * 実ブラウザでの目視確認の代わりに、はみ出し・主要要素の表示・History の絞り込みを機械的に確かめる。
 */
import { expect, test, type Page } from "@playwright/test";
import { samplePages } from "./helpers";

// 280px（折りたたみスマホの外画面）から。すべての幅・ページは scripts/responsive-scan.mjs（#221）
const widths = [280, 320, 375, 768, 1024, 1440, 1920];
// 代表のページ（一覧と、詳細ページの部品をひととおり通るもの。scripts/pages.mjs）
const pages = samplePages;

async function overflowOf(page: Page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    // html の overflow-x: clip（相棒が画面の端からのぞくため）で横のスクロールは出ないので、
    // 画面の外へ出る要素そのものを数える（相棒とその足場・置いてある物は除く）
    const wide = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => {
        if (el.closest("[data-companion], .buddy-bar, [data-loot], .buddy-spring")) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > doc.clientWidth + 1 || r.left < -1);
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`);
    return { overflow: doc.scrollWidth - doc.clientWidth, wide };
  });
}

// 幅はテスト内で指定するので、プロジェクトの違いで重複させない
test.skip(({ isMobile }) => isMobile, "幅ごとの検証は desktop プロジェクトで行う");

for (const width of widths) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const path of pages) {
      test(`${path} が横にはみ出さない`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator("h1")).toBeVisible();
        const { overflow, wide } = await overflowOf(page);
        expect(overflow, `横方向のはみ出し(px)：${wide.join(", ")}`).toBeLessThanOrEqual(0);
        expect(wide, "画面の外へ出る要素").toEqual([]);
      });
    }

    test("History の絞り込みのポップアップがはみ出さない", async ({ page }) => {
      await page.goto("/history?show=award");
      await page.getByRole("button", { name: "絞り込む" }).click();
      const box = await page.getByRole("dialog", { name: "絞り込む" }).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect((await overflowOf(page)).overflow).toBeLessThanOrEqual(0);
    });
  });
}

// 横向きのスマホ・低い画面・超横長でも、はみ出さず、入口のボタンが画面に収まる
const shapes = [
  { width: 844, height: 390 },
  { width: 667, height: 375 },
  { width: 1024, height: 600 },
  { width: 2560, height: 1080 },
];
for (const vp of shapes) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test("入口のロゴとボタンが画面に収まる", async ({ page }) => {
      await page.goto("/");
      const open = await page.getByRole("link", { name: /Open/ }).boundingBox();
      expect(open).not.toBeNull();
      expect(open!.y + open!.height).toBeLessThanOrEqual(vp.height);
      expect((await overflowOf(page)).overflow).toBeLessThanOrEqual(0);
    });

    for (const path of ["/home", "/history", "/works"]) {
      test(`${path} が横にはみ出さず、本文は最大幅に収まる`, async ({ page }) => {
        await page.goto(path);
        expect((await overflowOf(page)).overflow).toBeLessThanOrEqual(0);
        const main = await page.locator("main .container").first().boundingBox();
        expect(main!.width).toBeLessThanOrEqual(72 * 16 + 2 * 40 + 1);
      });
    }
  });
}
