/**
 * さまざまな画面幅での表示。desktop / mobile の 2 プロジェクトの間と外側の幅を補う。
 * 実ブラウザでの目視確認の代わりに、はみ出し・主要要素の表示・History の範囲切り替えを機械的に確かめる。
 */
import { expect, test, type Page } from "@playwright/test";
import { basicPages } from "./helpers";

const widths = [320, 375, 768, 1024, 1440, 1920];
const pages = [...basicPages, "/works/recooplay", "/activities/hackit-2026"];

async function overflowOf(page: Page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const wide = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > doc.clientWidth + 1 || r.left < -1);
      })
      // 横スクロールを許した領域の中身は除く
      .filter((el) => !el.closest(".chart-scroll"))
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
      });
    }

    test("History の表示範囲を切り替えてもはみ出さない", async ({ page }) => {
      await page.goto("/history");
      const chart = page.locator("details.chart-wrap");
      if (!(await chart.evaluate((d: HTMLDetailsElement) => d.open))) {
        await chart.locator("summary").click();
      }
      for (const button of await page.locator("[data-history-ranges] button").all()) {
        await button.click();
        expect((await overflowOf(page)).overflow).toBeLessThanOrEqual(0);
      }
    });
  });
}
