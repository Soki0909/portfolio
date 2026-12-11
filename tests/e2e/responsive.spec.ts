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

// ヘッダー（#266）：どの幅でも 1 行に収まり、右端の操作（キャラクター・配色・メニュー）の絵の中心がそろう
const headerWidths = [
  280, 320, 360, 375, 390, 414, 480, 600, 640, 680, 720, 767, 768, 800, 1024, 1280, 1440, 1920,
];
for (const width of headerWidths) {
  test(`ヘッダー ${width}px：1 行に収まり、右端の操作の中心がそろう`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/works");
    const m = await page.evaluate(() => {
      const hdr = document.querySelector<HTMLElement>(".site-header .inner")!;
      const shown = (e: Element | null | undefined) =>
        e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
      const glyph = (sel: string) =>
        [...hdr.querySelectorAll(sel)].find((g) => getComputedStyle(g).display !== "none");
      const parts = [
        hdr.querySelector(".brand-logo"),
        glyph("[data-character-button] svg > g"),
        glyph("[data-theme-button] svg > g"),
        hdr.querySelector(".menu-button .lines"),
        hdr.querySelector(".menu-button .open-word"),
        ...hdr.querySelectorAll(".bar a"),
      ].filter(shown) as Element[];
      const rects = parts.map((e) => e.getBoundingClientRect());
      return {
        height: hdr.getBoundingClientRect().height,
        centers: rects.map((r) => (r.top + r.bottom) / 2),
        right: Math.max(...rects.map((r) => r.right)),
        left: Math.min(...rects.map((r) => r.left)),
      };
    });
    expect(m.height, "ヘッダーの高さ（1 行）").toBeLessThanOrEqual(66);
    const spread = Math.max(...m.centers) - Math.min(...m.centers);
    expect(spread, "部品の上下の中心のずれ(px)").toBeLessThanOrEqual(1);
    expect(m.left).toBeGreaterThanOrEqual(0);
    expect(m.right).toBeLessThanOrEqual(width);
  });
}
