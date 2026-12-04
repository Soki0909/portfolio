import { expect, test } from "@playwright/test";

const entries = (page: import("@playwright/test").Page) => page.locator(".entry:visible");

test("期間と出来事を年ごとに表示する（全 55 件）", async ({ page }) => {
  await page.goto("/history");
  await expect(page.locator(".entry")).toHaveCount(55);
  await expect(page.locator(".entry.is-period")).toHaveCount(25);
  await expect(page.locator(".entry.is-event")).toHaveCount(30);
  await expect(page.getByRole("heading", { level: 2, name: "2026" })).toBeVisible();
  await expect(page.locator(".chart .bar")).toHaveCount(25);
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
  await expect(page.locator("section.year[data-year='2023']")).toBeHidden();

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
  await expect(page.locator('.row.is-related[data-ref="works/recooplay"]')).toHaveCount(1);
});

test("期間チャートの点を押すと出来事を表示し、もう一度押すと閉じる", async ({ page, isMobile }) => {
  await page.goto("/history");
  if (isMobile) await page.getByText("期間チャート", { exact: true }).click();
  const info = page.locator("[data-history-mark-info]");
  await expect(info).toBeHidden();
  // 2023年4月の入学（ホバーできないスマホでも押して読める）
  const mark = page.locator('.mark[data-key="event:college"]');
  await mark.click();
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await expect(info).toContainText("金沢工業大学 工学部 情報工学科に入学");
  await mark.click();
  await expect(info).toBeHidden();
});

test("期間チャートの行から詳細へ移動できる", async ({ page, isMobile }) => {
  await page.goto("/history");
  if (isMobile) await page.getByText("期間チャート", { exact: true }).click();
  await page.locator(".chart a.row-label", { hasText: "Sleep Buster" }).click();
  await expect(page).toHaveURL(/\/works\/sleep-buster$/);
});

test("期間チャートの表示範囲を切り替え、URL に保持する", async ({ page, isMobile }) => {
  await page.goto("/history");
  if (isMobile) await page.getByText("期間チャート", { exact: true }).click();
  const rows = page.locator(".chart .row[data-s]");
  await expect(rows.locator("visible=true")).toHaveCount(25);
  await page.getByRole("button", { name: "2026年", exact: true }).click();
  await expect(page).toHaveURL(/[?&]range=2026(&|$)/);
  await expect(page.getByRole("button", { name: "2026年", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // 2026 年と重ならない期間（RoboCup@Home など）は隠れる
  await expect(page.locator('.row[data-ref="activities/robocup-home"]')).toBeHidden();
  await expect(page.locator('.row[data-ref="works/screact"]')).toBeVisible();
  // 1年の表示では月の目盛りを出す
  await expect(page.locator("[data-history-chart-body]")).toHaveAttribute("data-zoom", "year");
  // 2026年6月（軸の起点 2023年1月から 41 か月）
  await expect(page.locator('.tick.is-month[data-p="41"]')).toHaveCSS("display", "block");
  // 表示範囲より前の目盛り（2025年12月）は出さない
  await expect(page.locator('.tick[data-p="35"]')).toBeHidden();

  // 複数年の表示では、年の数字に1月の数字を重ねない
  await page.getByRole("button", { name: "2025年〜", exact: true }).click();
  await expect(page.locator("[data-history-chart-body]")).toHaveAttribute("data-zoom", "multi");
  await expect(page.locator('.tick[data-p="24"] .tick-jan')).toBeHidden();
  await page.getByRole("button", { name: "2026年", exact: true }).click();

  await page.reload();
  if (isMobile) await page.getByText("期間チャート", { exact: true }).click();
  await expect(page.locator('.row[data-ref="activities/robocup-home"]')).toBeHidden();
  await page.getByRole("button", { name: "全期間", exact: true }).click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(rows.locator("visible=true")).toHaveCount(25);
});

test("JS なしでは範囲の切り替えを出さず、全期間を表示する", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/history?range=2026");
  await expect(page.locator("[data-history-ranges]")).toBeHidden();
  await expect(page.locator('.row[data-ref="activities/robocup-home"]')).toBeVisible();
  await context.close();
});
