/**
 * 情報設計の要件（#31）：短時間で人物像と成果が分かる・本人の担当が分かる・直接リンクへ行ける・自然に深掘りできる。
 */
import { expect, test } from "@playwright/test";

test.describe("Home", () => {
  test("冒頭で名前と主な実績が同時に見え、実績から作品へ進める", async ({ page }) => {
    await page.goto("/home");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("久米 蒼輝");
    const highlights = page.getByRole("region", { name: "主な実績" });
    await expect(highlights).toBeInViewport();
    await expect(highlights.getByRole("listitem")).toHaveCount(3);
    await highlights.getByRole("link", { name: "Screact" }).click();
    await expect(page).toHaveURL(/\/works\/screact$/);
  });

  test("代表作品のカードに担当と直接リンクがあり、カードのリンクと別に動く", async ({ page }) => {
    await page.goto("/home");
    const featured = page.getByRole("region", { name: "代表作品" });
    const card = featured.locator('article[data-ref="works/recooplay"]');
    await expect(card.getByText("担当")).toBeVisible();
    const video = card.getByRole("link", { name: /紹介動画/ });
    await expect(video).toHaveAttribute("target", "_blank");
    // 直接リンクはカード全体のリンクに覆われず、押せる（外部サイトへは実際に移動しない）
    await video.click({ trial: true });
    const onTop = await video.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("a") === el;
    });
    expect(onTop).toBe(true);
    // カードの本文を押すと詳細へ（本文の上はカード全体を覆うリンクなので、座標でクリックする）
    await card.locator(".summary").click({ force: true });
    await expect(page).toHaveURL(/\/works\/recooplay$/);
  });

  test("記事と発表を並べる", async ({ page }) => {
    await page.goto("/home");
    const region = page.getByRole("region", { name: "記事・発表" });
    await expect(region.getByRole("listitem")).toHaveCount(2);
  });
});

test.describe("Works", () => {
  test("各作品に開発形態、チーム開発には担当が出る", async ({ page }) => {
    await page.goto("/works");
    const omoi = page.locator('article[data-ref="works/omoi"]');
    await expect(omoi).toContainText("チーム開発");
    await expect(omoi).toContainText("PM、AI処理の実装");
    const pdf = page.locator('article[data-ref="works/pdf-to-markdown"]');
    await expect(pdf).toContainText("個人開発");
    await expect(pdf.getByText("担当")).toHaveCount(0);
  });
});

test.describe("詳細", () => {
  test("冒頭に成果・担当・主リンクがまとまっている", async ({ page }) => {
    await page.goto("/works/recooplay");
    const primary = page.locator(".actions .button.primary");
    await expect(primary).toHaveText(/紹介動画/);
    await expect(primary).toBeInViewport();
    await expect(page.locator("dl.facts")).toContainText("審査委員特別賞");
    await expect(page.locator("dl.facts")).toContainText("発案、全体設計");
  });

  test("出来事が2件以上なら開発の歩みを出し、1件なら出さない", async ({ page }) => {
    await page.goto("/works/screact");
    await expect(page.getByRole("heading", { name: "開発の歩み" })).toBeVisible();
    await page.goto("/works/encounter");
    await expect(page.getByRole("heading", { name: "開発の歩み" })).toHaveCount(0);
  });

  test("状態（現在）と分類を冒頭に示す", async ({ page }) => {
    await page.goto("/works/4dx-home");
    await expect(page.locator("dl.facts")).toContainText("保守・運用中");
    await expect(page.locator(".kind")).toHaveText("作品｜代表作品");
    await page.goto("/works/piano-app");
    await expect(page.locator(".kind")).toHaveText("作品｜授業での制作");
  });

  test("関連がない作品からはほかの作品へ進める", async ({ page }) => {
    await page.goto("/works/omoi");
    const others = page.getByRole("region", { name: "ほかの作品" });
    await expect(others.locator("article")).toHaveCount(2);
    await others.locator("article h3 a").first().click();
    await expect(page).toHaveURL(/\/works\/(?!omoi)[a-z0-9-]+$/);
  });

  test("リンクのない種類（公開リポジトリなし）は主リンクを作らない", async ({ page }) => {
    await page.goto("/works/screact");
    await expect(page.locator(".actions")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /大会情報/ })).toBeVisible();
  });
});

test("About：技術の分類から実際に使った作品へ進める", async ({ page }) => {
  await page.goto("/about#skills");
  const row = page.locator("#skills").locator("xpath=ancestor::section").locator("dl > div", {
    hasText: "サーバー・通信",
  });
  await expect(row.getByText("使った作品")).toBeVisible();
  await row.getByRole("link", { name: "4DX@HOME" }).click();
  await expect(page).toHaveURL(/\/works\/4dx-home$/);
});

test("Articles：記事と発表を種類ごとに並べる", async ({ page }) => {
  await page.goto("/articles");
  await expect(page.getByRole("heading", { level: 2, name: "記事" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "発表" })).toBeVisible();
});
