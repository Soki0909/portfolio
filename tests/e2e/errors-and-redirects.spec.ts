import { expect, test } from "@playwright/test";

test("存在しないページは 404 と復帰導線を返す", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "ページが見つかりませんでした",
  );
  // フッターと同じ名前・順番で並べる（#194）
  const links = page.locator("main").getByRole("link");
  await expect(links).toHaveText(["Home", "Works", "Activities", "History", "Articles", "About"]);
  await links.first().click();
  await expect(page).toHaveURL(/\/home$/);
});

test("未知の作品 ID・公開保留の ID は 404", async ({ request }) => {
  for (const path of [
    "/works/no-such-work",
    "/works/iot-toy",
    "/docs/unknown",
    "/activity/video-contest",
  ]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(404);
  }
});

const redirects: [string, string][] = [
  ["/profile", "/about"],
  ["/skills", "/about#skills"],
  ["/experience", "/activities"],
  ["/contact", "/about"],
  ["/gallery", "/works/manim-videos"],
  ["/docs/screact", "/works/screact"],
  ["/docs/hackit-2026", "/activities/hackit-2026"],
  ["/docs/ai-booth", "/activities/teacher-education"],
  ["/works/4d-at-home-android", "/works/4dx-home"],
  ["/works/learning-records", "/works/class-exercises"],
  ["/works/mizuhiki-koubou", "/works/yuizome"],
  ["/docs/chrome-extension", "/works/chrome-extensions"],
  ["/activity/robocup-home", "/activities/robocup-home"],
  ["/works/hackit-2026", "/activities/hackit-2026"],
  ["/activities/audio-mixing", "/works/matlab-edm"],
  ["/activities/math-study", "/about#academics"],
  ["/docs/teaching-practice", "/activities/teacher-education"],
];

for (const [from, to] of redirects) {
  test(`旧 URL ${from} → ${to}`, async ({ request }) => {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(
      new URL(res.headers()["location"]!, "http://x").pathname +
        (to.includes("#") ? "#" + to.split("#")[1] : ""),
    ).toBe(to);
  });
}

test("旧ハッシュ URL は入口で転送される", async ({ page }) => {
  await page.goto("/#gallery");
  await expect(page).toHaveURL(/\/works\/manim-videos$/);
  await page.goto("/#writings");
  await expect(page).toHaveURL(/\/articles$/);
});

test("末尾スラッシュは正規化される", async ({ page }) => {
  await page.goto("/works/");
  await expect(page).toHaveURL(/\/works$/);
});
