import { expect, test } from "@playwright/test";

const entries = (page: import("@playwright/test").Page) => page.locator(".entry:visible");

test("期間と出来事を年ごとに表示する（全 55 件）", async ({ page }) => {
  await page.goto("/history");
  await expect(page.locator(".entry")).toHaveCount(55);
  await expect(page.locator(".entry.is-period")).toHaveCount(25);
  await expect(page.locator(".entry.is-event")).toHaveCount(30);
  await expect(page.getByRole("heading", { level: 2, name: "2026" })).toBeVisible();
  // 1 か月を超える期間はレール（縦の線）になり、開始の行に始まる
  expect(await page.locator(".seg.is-start").count()).toBeGreaterThan(15);
});

test("JS なしでも全項目が見え、絞り込み UI は出ない", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/history?lane=award");
  await expect(entries(page)).toHaveCount(55);
  await expect(page.locator("[data-history-filters]")).toBeHidden();
  await context.close();
});

test("分類で絞り込み、URL に状態が残り、再読み込みで再現する", async ({ page }) => {
  await page.goto("/history");
  await expect(page.locator("[data-history-filters]")).toBeVisible();
  for (const name of ["制作", "企画運営・課外活動", "発信", "その他", "経歴"]) {
    await page.getByRole("checkbox", { name: new RegExp(`^${name}`) }).uncheck();
  }
  await expect(page).toHaveURL(/[?&]lane=award(&|$)/);
  await expect(entries(page)).toHaveCount(15);
  await expect(page.getByRole("status")).toHaveText("15 件を表示中");
  // 2023 年は受賞がないので年ごと隠れる
  await expect(page.locator(".yr[data-year='2023']")).toBeHidden();

  await page.reload();
  await expect(entries(page)).toHaveCount(15);
  await expect(page.getByRole("checkbox", { name: /^制作/ })).not.toBeChecked();

  await page.getByRole("button", { name: "すべて表示" }).click();
  await expect(entries(page)).toHaveCount(55);
  await expect(page).toHaveURL(/\/history$/);
});

test("About からの導線（?lane=award）が直接開ける", async ({ page }) => {
  await page.goto("/about");
  await page.getByRole("link", { name: "時系列で見る" }).click();
  await expect(page).toHaveURL(/\/history\?lane=award$/);
  await expect(entries(page)).toHaveCount(15);
});

test("詳細ページの「History で前後を見る」で該当項目を強調し、戻れる", async ({ page }) => {
  await page.goto("/works/screact");
  await page.getByRole("link", { name: "History で前後を見る" }).first().click();
  await expect(page).toHaveURL(/\/history\?focus=works%2Fscreact$/);
  await expect(page.locator("[data-history-focus]")).toContainText("Screact");
  // 期間 1 + 出来事 6（キックオフ、予選、本戦、技育博、決勝進出、決勝）
  await expect(page.locator(".entry.is-focused")).toHaveCount(7);
  await page.getByRole("button", { name: "強調を解除" }).click();
  await expect(page.locator(".is-focused")).toHaveCount(0);
  await expect(page).toHaveURL(/\/history$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/works\/screact$/);
});

test("項目にフォーカスすると同じ作品の項目が強調される", async ({ page }) => {
  await page.goto("/history");
  await page.locator(".entry.is-period a", { hasText: "Re:Cooplay" }).focus();
  // ポインターが関係のない場所へ動いても、フォーカスによる強調は残る
  await page.mouse.move(2, 2);
  // 期間（年表・チャート）と出来事
  await expect(page.locator('.entry.is-related[data-ref="works/recooplay"]')).toHaveCount(4);
  // レールと点も強調する
  expect(await page.locator('.seg.is-related[data-ref="works/recooplay"]').count()).toBeGreaterThan(
    0,
  );
});

test("期間の行から詳細へ移動できる", async ({ page }) => {
  await page.goto("/history");
  await page.locator(".entry.is-period a", { hasText: "Sleep Buster" }).click();
  await expect(page).toHaveURL(/\/works\/sleep-buster$/);
});

test("以前の ?range= を付けて開いても、全項目を表示する", async ({ page }) => {
  await page.goto("/history?range=2026");
  await expect(entries(page)).toHaveCount(55);
});
