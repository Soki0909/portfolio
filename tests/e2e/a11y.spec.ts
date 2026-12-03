import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = [
  "/",
  "/home",
  "/works",
  "/works/screact",
  "/works/manim-videos",
  "/activities",
  "/activities/teacher-education",
  "/about",
  "/articles",
  "/history",
  "/no-such-page",
];

for (const path of pages) {
  test(`アクセシビリティ（axe）: ${path}`, async ({ page }) => {
    await page.goto(path);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const summary = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}件`);
    expect(summary).toEqual([]);
  });
}

test("キーボードだけで本文へ移動できる（スキップリンク）", async ({ page }) => {
  await page.goto("/home");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "本文へ移動" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});
