import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** 配色（#172）：自動・ライト・ダークの選択、保存、OS への追従、入口の反転との独立 */

const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK = "rgb(18, 18, 18)";
const LIGHT = "rgb(255, 255, 255)";

const choose = async (page: Page, label: string) => {
  await page.locator("[data-theme-button]:visible").first().click();
  await page
    .getByRole("button", { name: label, exact: false })
    .filter({ visible: true })
    .first()
    .click();
};

test("自動では OS の配色に従い、描画の前から暗い", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/home");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  expect(await bg(page)).toBe(DARK);
  await page.emulateMedia({ colorScheme: "light" });
  expect(await bg(page)).toBe(LIGHT);
});

test("ダークを選ぶと、ページを移っても再読み込みしても続き、自動に戻せる", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/home");
  await choose(page, "ダーク");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await bg(page)).toBe(DARK);
  await expect(page.locator("[data-theme-button]:visible").first()).toHaveAttribute(
    "aria-label",
    "配色：ダーク",
  );
  // OS の配色が変わっても、選んだ配色のまま
  await page.emulateMedia({ colorScheme: "light" });
  expect(await bg(page)).toBe(DARK);
  await page.goto("/works");
  expect(await bg(page)).toBe(DARK);
  await page.reload();
  expect(await bg(page)).toBe(DARK);
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute(
    "content",
    "#121212",
  );
  await choose(page, "自動");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  expect(await bg(page)).toBe(LIGHT);
});

test("保存が使えなくても、選んだ配色がそのページに当たる", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("blocked");
      },
    });
  });
  await page.goto("/about");
  await choose(page, "ダーク");
  expect(await bg(page)).toBe(DARK);
});

test("入口で配色を切り替えても、反転は起きず、Open で選んだ配色の本編へ進む", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await choose(page, "ダーク");
  await expect(page.locator("[data-ink]")).not.toHaveClass(/is-on/);
  expect(await bg(page)).toBe(DARK);
  await page.getByRole("link", { name: /Open/ }).click();
  await expect(page).toHaveURL(/\/home$/);
  expect(await bg(page)).toBe(DARK);
});

for (const path of ["/home", "/history", "/works/4dx-home", "/"]) {
  test(`ダークでもアクセシビリティの問題がない（axe）: ${path}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto(path);
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}
