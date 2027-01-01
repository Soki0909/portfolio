import { expect, test, type Page } from "@playwright/test";

const events = (page: Page) => page.locator(".ev:visible");

/**
 * その作品の出来事（events 件）と棒がすべて強調され、ほかは強調されない。
 * 継続中の作品の棒は年が変わると 1 本増えるので、棒の数は始まりの年から今年までの章の数と比べる
 */
async function expectRelated(page: Page, ref: string, events: number) {
  await expect(page.locator(`.ev.is-related[data-ref="${ref}"]`)).toHaveCount(events);
  const nowYear = Number(
    await page
      .locator(".year")
      .filter({ has: page.locator(".now") })
      .getAttribute("data-year"),
  );
  // どちらの作品も 2026 年に始まり、今も続いている
  const bars = nowYear - 2026 + 1;
  await expect(page.locator(`.bar-row.is-related[data-ref="${ref}"]`)).toHaveCount(bars);
  await expect(page.locator(".is-related")).toHaveCount(events + bars);
}

test("年ごとの章に、作品・活動の棒と出来事（全 36 件）を表示する", async ({ page }) => {
  await page.goto("/history");
  await expect(page.locator(".ev")).toHaveCount(36);
  await expect(page.getByRole("heading", { level: 2, name: "2026" })).toBeVisible();
  // 2026 年の章：作品と活動の見出しの下に棒が並び、受賞は棒の上のトロフィー
  const y2026 = page.locator("#y2026");
  await expect(y2026.getByRole("heading", { level: 3, name: "作品" })).toBeVisible();
  await expect(y2026.getByRole("heading", { level: 3, name: "活動" })).toBeVisible();
  const screact = y2026.locator('.bar-row[data-ref="works/screact"]');
  // 受賞は 4 件（技育展2026 の決勝進出は賞ではないので、トロフィーを付けない。#157）
  await expect(screact.locator(".mark.is-award")).toHaveCount(4);
  // 説明の凡例や件数は置かない
  await expect(page.getByText(/全 \d+ 件/)).toHaveCount(0);
});

test("JS なしでも全項目が見え、絞り込みのボタンは出ない", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(new URL("/history?show=award", test.info().project.use.baseURL).href);
  await expect(events(page)).toHaveCount(36);
  await expect(page.getByRole("button", { name: "絞り込む" })).toBeHidden();
  await context.close();
});

test("「絞り込む」のポップアップで分類と期間を選び、URL に残り、再読み込みで再現する", async ({
  page,
}) => {
  await page.goto("/history");
  await page.getByRole("button", { name: "絞り込む" }).click();
  const dialog = page.getByRole("dialog", { name: "絞り込む" });
  await expect(dialog).toBeVisible();
  await dialog.getByText("作品", { exact: true }).click();
  await dialog.getByText("活動", { exact: true }).click();
  await dialog.getByLabel("開始の年").selectOption("2026");
  await dialog.getByLabel("終わりの年").selectOption("2026");
  // 期間は開始と終わりの年だけで選ぶ（決まった期間のボタンは置かない）
  await expect(dialog.getByRole("button")).toHaveCount(2);
  await dialog.getByRole("button", { name: "表示する" }).click();
  await expect(dialog).toBeHidden();

  await expect(page).toHaveURL(/[?&]show=award/);
  await expect(page).toHaveURL(/[?&]from=2026&to=2026/);
  await expect(page.locator("[data-history-state]")).toHaveText("2026年／受賞・発表");
  await expect(page.locator("#y2025")).toBeHidden();
  await expect(page.locator("#y2026 .lane")).toHaveCount(2);
  await expect(page.locator("#y2026 .lane:visible")).toHaveCount(0);
  const n = await events(page).count();
  expect(n).toBeGreaterThan(5);
  for (const ev of await events(page).all())
    await expect(ev).toHaveAttribute("data-group", "award");

  await page.reload();
  await expect(events(page)).toHaveCount(n);

  await page.getByRole("button", { name: "絞り込む" }).click();
  await dialog.getByRole("button", { name: "すべて表示" }).click();
  await dialog.getByRole("button", { name: "表示する" }).click();
  await expect(events(page)).toHaveCount(36);
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.locator("[data-history-state]")).toHaveText("すべての期間／すべての分類");
});

test("「2025年から」のように期間の始まりだけを選べる", async ({ page }) => {
  await page.goto("/history");
  await page.getByRole("button", { name: "絞り込む" }).click();
  const dialog = page.getByRole("dialog", { name: "絞り込む" });
  await dialog.getByLabel("開始の年").selectOption("2025");
  await dialog.getByRole("button", { name: "表示する" }).click();
  await expect(page.locator("[data-history-state]")).toHaveText("2025年から／すべての分類");
  await expect(page.locator("#y2024")).toBeHidden();
  await expect(page.locator("#y2025")).toBeVisible();
  await expect(page.locator("#y2027")).toBeVisible();
});

test("About からの導線（受賞・発表）と、以前の ?lane= の URL が開ける", async ({ page }) => {
  await page.goto("/about");
  await page
    .locator("section[aria-labelledby=awards]")
    .getByRole("link", { name: "時系列で見る" })
    .click();
  await expect(page).toHaveURL(/\/history\?show=award$/);
  await expect(page.locator("[data-history-state]")).toHaveText("すべての期間／受賞・発表");
  await page.goto("/history?lane=award");
  await expect(page.locator("[data-history-state]")).toHaveText("すべての期間／受賞・発表");
});

test("詳細ページの「時系列で前後を見る」で該当項目を強調し、戻れる", async ({ page }) => {
  await page.goto("/works/screact");
  await page.getByRole("link", { name: "時系列で前後を見る" }).first().click();
  await expect(page).toHaveURL(/\/history\?focus=works%2Fscreact$/);
  await expect(page.locator("[data-history-focus]")).toContainText("Screact");
  // 出来事 6（キックオフ、予選、本戦、技育博、決勝進出、決勝）と、年ごとの棒
  await expectRelated(page, "works/screact", 6);
  await page.getByRole("button", { name: "強調を解除" }).click();
  await expect(page.locator(".is-related")).toHaveCount(0);
  await expect(page).toHaveURL(/\/history$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/works\/screact$/);
});

test("棒にフォーカスすると同じ作品の棒と出来事が強調される", async ({ page }) => {
  await page.goto("/history");
  await page.locator("#y2026 .bar-title", { hasText: "Re:Cooplay" }).focus();
  await page.mouse.move(2, 2);
  await expectRelated(page, "works/recooplay", 4);
});

test("棒にカーソルを合わせても、ほかの棒と出来事は薄くならない", async ({ page }) => {
  test.skip(!!test.info().project.use.hasTouch, "ポインターのある端末だけの確認");
  await page.goto("/history");
  const target = page.locator("#y2026 .bar-row", { hasText: "Re:Cooplay" }).first();
  await target.scrollIntoViewIfNeeded();
  await target.locator(".bar-title").hover();
  await expect(target).toHaveClass(/is-related/);
  const others = page.locator("#y2026 .bar-row:not(.is-related), #y2026 .ev:not(.is-related)");
  await expect(others.first()).toBeVisible();
  const faded = await others.evaluateAll(
    (els) => els.filter((el) => Number(getComputedStyle(el).opacity) < 1).length,
  );
  expect(faded).toBe(0);
  // 強調した棒には地の色が付く
  const bg = await target.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe("rgba(0, 0, 0, 0)");
});

test("出来事の行を押すと強調が固定され、もう一度押すと解除される", async ({ page }) => {
  await page.goto("/history");
  const ev = page.locator('#y2026 .ev[data-ref="works/omoi"]').first();
  await ev.locator(".ev-date").click();
  await expect(page.locator('.is-related[data-ref="works/omoi"]').first()).toBeVisible();
  await expect(page.locator(".bar-row.is-related")).toHaveCount(1);
  await ev.locator(".ev-date").click();
  await expect(page.locator(".is-related")).toHaveCount(0);
});

test("棒の名前から詳細へ移動できる", async ({ page }) => {
  await page.goto("/history");
  await page.locator(".bar-title", { hasText: "Sleep Buster" }).click();
  await expect(page).toHaveURL(/\/works\/sleep-buster$/);
});

test("棒そのものを押しても詳細へ移動できる（押せる範囲は行全体。#235）", async ({ page }) => {
  await page.goto("/history");
  const row = page.locator(".bar-row", {
    has: page.locator(".bar-title", { hasText: "Sleep Buster" }),
  });
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  await row.scrollIntoViewIfNeeded();
  // 棒は画面に入ると伸びて現れる
  await expect
    .poll(async () => (await row.locator(".fill").boundingBox())?.width ?? 0)
    .toBeGreaterThan(8);
  const box = (await row.locator(".fill").boundingBox())!;
  // 伸びている途中でも位置が変わらない左端の近くを押す
  await page.mouse.click(box.x + 4, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/works\/sleep-buster$/);
});

test("以前の ?range= を付けて開いても、全項目を表示する", async ({ page }) => {
  await page.goto("/history?range=2026");
  await expect(events(page)).toHaveCount(36);
});

test("範囲外や数でない期間の URL は無視して、すべての期間を表示する（#193）", async ({ page }) => {
  await page.goto("/history?show=xyz&from=abc&to=1999");
  await expect(events(page)).toHaveCount(36);
  await expect(page.locator("[data-history-state]")).toHaveText("すべての期間／すべての分類");
});

test("分類を 1 つも選ばないと「表示する」は押せない（#193）", async ({ page }) => {
  await page.goto("/history");
  await page.locator("[data-history-open]").click();
  const dialog = page.locator("[data-history-dialog]");
  for (const box of await dialog.locator('input[name="show"]').all())
    await box.uncheck({ force: true });
  await expect(dialog.getByRole("button", { name: "表示する" })).toBeDisabled();
  await dialog.locator('input[name="show"]').first().check({ force: true });
  await expect(dialog.getByRole("button", { name: "表示する" })).toBeEnabled();
});

test("継続中の棒は NOW の線を越えない（#193）", async ({ page }) => {
  await page.goto("/history");
  const year = page.locator(".year").filter({ has: page.locator(".now") });
  const now = await year.locator(".now").boundingBox();
  for (const fill of await year.locator(".is-ongoing .fill").all()) {
    const box = await fill.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(now!.x + 1);
  }
});

test("年始・年の途中・年末のどの日でも、継続中の棒は NOW を越えず、札は画面に収まる", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [280, 375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/history");
    // ビルドした日に左右されないよう、今日の位置を差し替えて確かめる
    for (const day of [1, 2, 15, 31, 180, 365]) {
      const r = await page
        .locator(".chart")
        .filter({ has: page.locator(".now") })
        .evaluate(
          (chart: HTMLElement, at: string) => {
            chart.style.setProperty("--now", at);
            const rows = [
              ...chart.querySelectorAll<HTMLElement>(".bar-row.from-before.is-ongoing"),
            ];
            for (const row of rows) row.style.setProperty("--to", at);
            const label = chart.querySelector(".now-label")!.getBoundingClientRect();
            const box = chart.getBoundingClientRect();
            return {
              now: chart.querySelector(".now")!.getBoundingClientRect().left,
              ends: rows.map((row) => row.querySelector(".fill")!.getBoundingClientRect().right),
              label: [label.left - box.left, box.right - label.right],
            };
          },
          `${(day / 365) * 100}%`,
        );
      const where = `${width}px・${day} 日目`;
      for (const end of r.ends) expect(end, where).toBeLessThanOrEqual(r.now + 1);
      expect(Math.min(...r.label), where).toBeGreaterThanOrEqual(-1);
    }
  }
});
