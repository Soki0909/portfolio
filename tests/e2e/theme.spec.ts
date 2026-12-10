import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** 配色（#172・#210）：ワンタップの切り替え、保存、OS への追従、入口での切り替えの引き継ぎ */

const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK = "rgb(18, 18, 18)";
const LIGHT = "rgb(255, 255, 255)";
const button = (page: Page) => page.locator("[data-theme-button]:visible").first();
const stored = (page: Page) => page.evaluate(() => localStorage.getItem("kume-theme"));

test("既定では OS の配色に従い、描画の前から暗い", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/home");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  expect(await bg(page)).toBe(DARK);
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  await page.emulateMedia({ colorScheme: "light" });
  expect(await bg(page)).toBe(LIGHT);
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
});

test("押すたびにダークとライトが替わり、ページを移っても再読み込みしても続く", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/home");
  await expect(page.locator("[popover]#theme-menu")).toHaveCount(0);
  await button(page).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(() => bg(page)).toBe(DARK);
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  expect(await stored(page)).toBe("dark");
  // OS の配色が変わっても、選んだ配色のまま
  await page.emulateMedia({ colorScheme: "dark" });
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
  // もう一度押すと、OS と同じ配色になるので保存を消し、OS に従う状態に戻る
  await button(page).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await expect.poll(() => bg(page)).toBe(LIGHT);
  expect(await stored(page)).toBeNull();
});

test("押した位置から円が広がって切り替わる", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.goto("/home");
  const supported = await page.evaluate(() => "startViewTransition" in document);
  test.skip(!supported, "View Transitions のないブラウザ");
  await page.evaluate(() => {
    (window as unknown as { __clip: string[] }).__clip = [];
    const orig = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (typeof options === "object" && options?.pseudoElement === "::view-transition-new(root)") {
        (window as unknown as { __clip: string[] }).__clip.push(JSON.stringify(keyframes));
      }
      return orig.call(this, keyframes, options);
    };
  });
  const box = (await button(page).boundingBox())!;
  await button(page).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __clip: string[] }).__clip.length))
    .toBe(1);
  const clip = await page.evaluate(() => (window as unknown as { __clip: string[] }).__clip[0]!);
  expect(clip).toContain(`circle(0px at ${box.x + box.width / 2}px ${box.y + box.height / 2}px)`);
  await expect.poll(() => bg(page)).toBe(DARK);
});

test("保存が使えなくても、切り替えた配色がそのページに当たる", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("blocked");
      },
    });
  });
  await page.goto("/about");
  await button(page).click();
  await expect.poll(() => bg(page)).toBe(DARK);
});

test("入口で画面を押して暗くすると、Open で進んだ本編もダークのまま", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width * 0.15, vp.height * 0.85);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(() => bg(page)).toBe(DARK);
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: /Open/ }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect.poll(() => bg(page)).toBe(DARK);
  // 入口のボタンでも切り替えられ、もう一度押すと戻る
  await page.goto("/");
  await button(page).click();
  await expect.poll(() => bg(page)).toBe(LIGHT);
});

for (const path of ["/home", "/history", "/works/4dx-home", "/"]) {
  test(`ダークでもアクセシビリティの問題がない（axe）: ${path}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto(path);
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}
