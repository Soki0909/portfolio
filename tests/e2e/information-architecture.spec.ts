/**
 * 情報設計の要件（#31）：短時間で人物像と成果が分かる・本人の担当が分かる・直接リンクへ行ける・自然に深掘りできる。
 */
import { expect, test } from "@playwright/test";

test.describe("Home", () => {
  test("冒頭で所属と主な実績が同時に見え、実績から作品へ進める", async ({ page }) => {
    await page.goto("/home");
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("kume");
    await expect(page.getByText("金沢工業大学 情報工学科4年")).toBeInViewport();
    const highlights = page.getByRole("region", { name: "主な実績" });
    await expect(highlights).toBeInViewport();
    await expect(highlights.getByRole("listitem")).toHaveCount(3);
    await highlights.getByRole("link", { name: "Screact" }).click();
    await expect(page).toHaveURL(/\/works\/screact$/);
  });

  test("代表作品のカードは概要と時期だけを示し、担当・外部リンクは詳細に任せる", async ({
    page,
  }) => {
    await page.goto("/home");
    const featured = page.getByRole("region", { name: "代表作品" });
    const card = featured.locator('article[data-ref="works/recooplay"]');
    await expect(card).toContainText("2026年10月〜・チーム開発");
    await expect(card.getByText("担当")).toHaveCount(0);
    await expect(card.locator("a[target=_blank]")).toHaveCount(0);
    // カードの本文を押すと詳細へ（本文の上はカード全体を覆うリンクなので、座標でクリックする）
    await card.locator(".summary").click({ force: true });
    await expect(page).toHaveURL(/\/works\/recooplay$/);
  });

  test("外部サービスはアイコンのリンクで、名前は読み上げで分かる", async ({ page }) => {
    await page.goto("/home");
    const github = page.locator(".hero").getByRole("link", { name: /GitHub/ });
    await expect(github).toHaveAttribute("target", "_blank");
    await expect(github.locator("svg")).toBeVisible();
    await expect(page.locator(".hero")).not.toContainText("大学院");
  });

  test("記事と発表を並べる", async ({ page }) => {
    await page.goto("/home");
    const region = page.getByRole("region", { name: "記事・発表" });
    await expect(region.getByRole("listitem")).toHaveCount(2);
  });
});

test.describe("Works", () => {
  test("各作品に時期と開発形態の札があり、担当は一覧に出さない", async ({ page }) => {
    await page.goto("/works");
    const omoi = page.locator('article[data-ref="works/omoi"]');
    await expect(omoi.locator(".stamp")).toContainText("2026年8〜9月・チーム開発");
    await expect(omoi).not.toContainText("PM、AI処理の実装");
    const pdf = page.locator('article[data-ref="works/pdf-to-markdown"]');
    await expect(pdf.locator(".stamp")).toContainText("個人開発");
  });
});

test.describe("詳細", () => {
  test("冒頭に成果・担当・主リンクがまとまっている", async ({ page }) => {
    await page.goto("/works/recooplay");
    const primary = page.locator(".actions .button.primary");
    await expect(primary).toHaveText(/紹介動画/);
    await expect(primary).toBeInViewport();
    await expect(page.getByRole("region", { name: "成果" })).toContainText("審査委員特別賞");
    await expect(page.locator("dl.facts")).toContainText("発案、全体設計");
  });

  test("出来事が2件以上なら開発の歩みを出し、1件なら出さない", async ({ page }) => {
    await page.goto("/works/screact");
    await expect(page.getByRole("heading", { name: "開発の歩み" })).toBeVisible();
    await page.goto("/works/encounter");
    await expect(page.getByRole("heading", { name: "開発の歩み" })).toHaveCount(0);
  });

  test("状態（現在）を冒頭に示し、作品名や分類を繰り返さない", async ({ page }) => {
    await page.goto("/works/4dx-home");
    await expect(page.locator("dl.facts")).toContainText("保守・運用中");
    const main = page.locator("main");
    await expect(main.getByText("4DX@HOME", { exact: true })).toHaveCount(1);
    await expect(main.getByText("作品｜代表作品")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "一覧へ戻る" })).toContainText("Works");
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
