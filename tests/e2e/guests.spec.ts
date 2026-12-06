import { expect, test } from "@playwright/test";
import { guestsEnabled } from "../../src/data/companion";

/*
 * 作品のキャラクター（わんぴー・YouRay。components/PageGuest.astro・scripts/guest.ts）。
 * 公開を止めているあいだ（data/companion.ts の guestsEnabled が false）は飛ばす。
 */
test.describe("作品のキャラクター", () => {
  test.skip(!guestsEnabled, "作品のキャラクターは公開を止めている");

  const feet = (page: import("@playwright/test").Page) =>
    page.locator("[data-companion]").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.bottom };
    });

  for (const [path, name, hello, about, poke] of <const>[
    [
      "/works/recooplay",
      "Re:Cooplay",
      "わんぴーだよ。Re:Cooplay を案内するね",
      "スマホが、自分の担当の操作だけのコントローラーになるよ",
      /呼んだ？|案内するよ|下も見ていこう/,
    ],
    [
      "/works/screact",
      "Screact",
      "YouRayだよ。Screact を案内するね",
      "斜めから撮っても、指先の位置が分かるんだって",
      /ふわっ|さわっても、すり抜けるよ|……見てるよ/,
    ],
  ]) {
    test(`${name} では作品のキャラクターがページに入った時点からいて、作品を紹介し、読み進める場所を案内する`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page.locator("[data-guest]")).toHaveAttribute("aria-hidden", "true");
      // 床で出会う段階はなく、すぐに画面の中にいる（床は出さない）
      const body = page.locator("[data-guest-layer] [data-guest-body]");
      await expect(body).toHaveCount(1, { timeout: 5000 });
      await expect(body).toBeInViewport();
      await expect(page.locator("[data-guest]")).toBeHidden();
      // 初めて会ったときは、相棒の紹介を待ってから、自己紹介と作品の紹介をする
      const say = page.locator("[data-guest-say]");
      await expect(say).toHaveText(hello, { timeout: 10000 });
      // 「作品について」を読み始めると、その近くで案内する
      await page.evaluate(() => {
        const r = document.getElementById("作品について")!.getBoundingClientRect();
        scrollTo(0, scrollY + r.top - innerHeight * 0.35);
      });
      await expect(say).toHaveText(about, { timeout: 15000 });
      const near = await page.evaluate(() => {
        const g = document.querySelector("[data-guest-body]")!.getBoundingClientRect();
        return g.top >= 0 && g.bottom <= innerHeight;
      });
      expect(near).toBe(true);
      // 押すと一言（相棒が前を通っていても、キャラクターを押したことにする）
      const svg = page.locator("[data-guest-body] svg");
      await svg.dispatchEvent("pointerdown", { pointerId: 1, isPrimary: true });
      await svg.dispatchEvent("pointerup", { pointerId: 1, isPrimary: true });
      await expect(say).toHaveText(poke);
    });
  }

  for (const [path, who, first, reply] of <const>[
    ["/works/screact", "YouRay", "わっ、YouRay", "ふわ……ここ、どこ？"],
    ["/works/recooplay", "相棒", "わっ、わんぴー", "連れてこられちゃった"],
  ]) {
    test(`${who}を掴んで相手のそばに降ろすと、相棒と作品のキャラクターが会話する（${path}）`, async ({
      page,
    }) => {
      test.skip(test.info().project.name !== "desktop", "相棒がはじめから出ている幅で確かめる");
      // 自己紹介は済んでいることにする（会話は説明のあと）
      await page.addInitScript(() => {
        for (const k of ["recooplay", "screact"])
          sessionStorage.setItem(`kume-guest-${k}-hello`, "1");
      });
      await page.goto(`${path}?buddy-debug`);
      const c = page.locator("[data-companion]");
      await expect(c).toHaveClass(/is-on/);
      const state = () =>
        page.evaluate(() =>
          (window as unknown as { __buddy: { state(): Record<string, unknown> } }).__buddy.state(),
        );
      await expect.poll(async () => (await state()).comfortable, { timeout: 8000 }).toBe(true);
      const g = page.locator("[data-guest-layer] [data-guest-body]");
      await expect
        .poll(() => g.evaluate((e) => !e.hasAttribute("data-moving")), { timeout: 8000 })
        .toBe(true);
      const bf = await feet(page);
      const gb = (await g.boundingBox())!;
      if (who === "YouRay") {
        // YouRay を、相棒の右隣に足もとがそろうように運び、勢いをつけずに放す
        await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
        await page.mouse.down();
        await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2 + 20, { steps: 3 });
        await expect(g).toHaveAttribute("data-held", "");
        await page.mouse.move(bf.x + 60, bf.y - gb.height * 0.75, { steps: 10 });
        await page.waitForTimeout(400);
        await page.mouse.up();
      } else {
        // 相棒を、わんぴーの左隣の少し上へ運び、勢いをつけずに放す（下の足場に降りる）
        const b = (await c.locator(".body").boundingBox())!;
        await page.mouse.move(b.x + b.width / 2, b.y + 3);
        await page.mouse.down();
        await page.mouse.move(b.x + b.width / 2, b.y + 30, { steps: 3 });
        await expect(c).toHaveClass(/is-held/);
        await page.mouse.move(gb.x - 40, gb.y - 10, { steps: 10 });
        await page.waitForTimeout(400);
        await page.mouse.up();
      }
      // 相棒が話しかけ、キャラクターが答える
      await expect(c.locator("[data-say]")).toHaveText(first, { timeout: 8000 });
      await expect(page.locator("[data-guest-say]")).toHaveText(reply, { timeout: 8000 });
    });
  }

  test("作品のキャラクターがいるページでは、相棒は説明を任せて補助に回る", async ({ page }) => {
    await page.goto("/works/recooplay");
    // しばらくのあいだ、相棒とキャラクターの吹き出しを見張る
    const seen = await page.evaluate(async () => {
      const buddy: string[] = [];
      let both = 0;
      for (let i = 0; i < 60; i++) {
        const b = document.querySelector<HTMLElement>("[data-companion] [data-say].is-on");
        const g = document.querySelector("[data-guest-say].is-on");
        if (b?.dataset.text && !buddy.includes(b.dataset.text)) buddy.push(b.dataset.text);
        if (b && g) both++;
        await new Promise((r) => setTimeout(r, 150));
      }
      return { buddy, both };
    });
    // 場所ごとの説明やいつもの到着の一言は言わず、キャラクターを紹介する
    for (const t of seen.buddy)
      expect(t).not.toMatch(/くわしく見ていこう|ここから実物を見に行けるよ|どんなものか/);
    if (test.info().project.name === "desktop")
      expect(seen.buddy.join("/")).toMatch(/わんぴーが案内してくれるよ|わんぴーにまかせよう/);
    // 話すときは交代で（吹き出しが同時に出たままにならない）
    expect(seen.both).toBeLessThanOrEqual(1);
  });

  for (const path of ["/works/recooplay", "/works/screact"]) {
    test(`作品のキャラクターは相棒とは別の点に立ち止まって動き回る（${path}）`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page.locator("[data-guest-layer] [data-guest-body]")).toHaveCount(1, {
        timeout: 5000,
      });
      // 読み進めると、画面の中の点へ移って立ち止まる。その点は相棒の立つ所と重ならず、
      // 相棒もキャラクターの点（claims）には立ち止まらない
      await page.mouse.wheel(0, 700);
      const state = () =>
        page.evaluate(() => {
          const g = document.querySelector("[data-guest-layer] [data-guest-body]")!;
          const r = g.getBoundingClientRect();
          const b = document.querySelector("[data-companion]")!.getBoundingClientRect();
          const bx = b.left + b.width / 2 + scrollX;
          const by = b.bottom + scrollY;
          const onClaim = [...(window.__kumeBuddyBus?.claims.values() ?? [])].some(
            (c) => Math.abs(bx - c.x) < c.w / 2 && by > c.y - c.h && by <= c.y + 1,
          );
          return {
            moving: g.hasAttribute("data-moving"),
            inView: r.top >= 0 && r.bottom <= innerHeight,
            overlap: !(
              r.right <= b.left ||
              b.right <= r.left ||
              r.bottom <= b.top ||
              b.bottom <= r.top
            ),
            onClaim,
            wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          };
        });
      const settled = async () => {
        const s = await state();
        return !s.moving && s.inView && !s.overlap && !s.onClaim && !s.wide;
      };
      await expect.poll(settled, { timeout: 12000 }).toBe(true);
      // 少し待っても、重なったり逃げ合ったりしていない
      await page.waitForTimeout(1500);
      const s = await state();
      expect(JSON.stringify({ overlap: s.overlap, onClaim: s.onClaim, wide: s.wide })).toBe(
        JSON.stringify({ overlap: false, onClaim: false, wide: false }),
      );
    });
  }

  for (const [path, name] of <const>[
    ["/works/recooplay", "わんぴー"],
    ["/works/screact", "YouRay"],
  ]) {
    test(`${name}は掴んで投げられ、止まると画面の中の点に戻る`, async ({ page }) => {
      await page.goto(path);
      const body = page.locator("[data-guest-layer] [data-guest-body]");
      // 立ち止まっているところを、動かして掴む
      await expect(body).toHaveCount(1, { timeout: 5000 });
      await expect
        .poll(() => body.evaluate((g) => !g.hasAttribute("data-moving")), { timeout: 8000 })
        .toBe(true);
      const b = (await body.boundingBox())!;
      const vw = page.viewportSize()!.width;
      const vh = page.viewportSize()!.height;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2 + (b.x > vw / 2 ? -40 : 40), b.y + 30, { steps: 4 });
      await expect(body).toHaveAttribute("data-held", "");
      // 画面の中ほどへ運ぶと、ついてくる
      await page.mouse.move(vw * 0.4, vh * 0.5, { steps: 8 });
      await expect
        .poll(async () => {
          const r = (await body.boundingBox())!;
          return Math.abs(r.x + r.width / 2 - vw * 0.4);
        })
        .toBeLessThan(20);
      // 放すと掴むのをやめ、やがて画面の中の立ち止まる点（claims に書いた点）に足を着けて止まる
      await page.mouse.move(vw * 0.55, vh * 0.42, { steps: 2 });
      await page.mouse.up();
      await expect(body).not.toHaveAttribute("data-held", "");
      const where = () =>
        page.evaluate(() => {
          const g = document.querySelector("[data-guest-body]")!;
          const r = g.getBoundingClientRect();
          const c = [...(window.__kumeBuddyBus?.claims.values() ?? [])][0];
          const fx = r.left + r.width / 2 + scrollX;
          const fy = r.bottom + scrollY;
          const atClaim = !!c && Math.abs(c.x - fx) < 2 && Math.abs(c.y - fy) < 2;
          const ok =
            !g.hasAttribute("data-moving") &&
            !g.hasAttribute("data-held") &&
            atClaim &&
            r.top >= 0 &&
            r.bottom <= innerHeight &&
            document.documentElement.scrollWidth <= document.documentElement.clientWidth;
          return ok ? `${Math.round(fx)},${Math.round(fy)}` : "";
        });
      // 着地・漂ったあと、点へ移り終えて止まる（勢いなく放すと、その場で一度止まってから点へ移ることがある）。
      // 止まった所で、少し待っても同じ所にいる
      await expect
        .poll(
          async () => {
            const at = await where();
            await page.waitForTimeout(1200);
            return at !== "" && (await where()) === at;
          },
          { timeout: 15000 },
        )
        .toBe(true);
    });
  }

  test("作品のキャラクターは、スクロールしても止まるのを待たずに画面の中へついてくる", async ({
    page,
  }) => {
    await page.goto("/works/recooplay");
    const body = page.locator("[data-guest-layer] [data-guest-body]");
    await expect(body).toHaveCount(1, { timeout: 5000 });
    await page.waitForTimeout(1500);
    // 読み進めるあいだ、ほとんどの時間は画面に見えている
    let seen = 0;
    const n = 16;
    for (let i = 0; i < n; i++) {
      await page.mouse.move(20, 300);
      await page.mouse.wheel(0, 90);
      await page.waitForTimeout(140);
      const r = (await body.boundingBox())!;
      const vh = page.viewportSize()!.height;
      if (r.y + r.height > 0 && r.y < vh) seen++;
    }
    expect(seen / n).toBeGreaterThan(0.8);
  });

  test("動きを減らす設定では、画像の下の床に立っている", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(new URL("/works/recooplay", test.info().project.use.baseURL).href);
    await expect(page.locator("[data-guest] [data-guest-body]")).toBeVisible();
    await expect(page.locator("[data-guest-layer]")).toHaveCount(0);
    await ctx.close();
  });
});
