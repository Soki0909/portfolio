import { expect, test } from "@playwright/test";

test("入口：Open のボタンを押すと Home へ", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Open/ }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("久米 蒼輝");
});

test("入口：ボタン以外を押しても遷移せず、円が広がって白黒が反転し、部品が飛び出す", async ({
  page,
}) => {
  await page.goto("/");
  const vp = page.viewportSize()!;
  const ink = page.locator("[data-ink]");
  await page.mouse.click(vp.width * 0.15, vp.height * 0.85);
  await expect(page.locator("[data-fx] svg").first()).toBeAttached();
  await expect(page.locator(".wave")).toHaveCount(1);
  // 円が広がり切ると反転した状態になり、円の層は消える
  await expect(ink).toHaveClass(/is-on/, { timeout: 3000 });
  await expect(page.locator(".wave")).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-fx] svg")).toHaveCount(0, { timeout: 4000 });
  // もう一度押すと白に戻る
  await page.mouse.click(vp.width * 0.85, vp.height * 0.15);
  await expect(ink).not.toHaveClass(/is-on/, { timeout: 3000 });
});

test("入口：反転した状態で開くと、白に戻してから Home へ", async ({ page }) => {
  await page.goto("/");
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width * 0.15, vp.height * 0.85);
  await expect(page.locator("[data-ink]")).toHaveClass(/is-on/, { timeout: 3000 });
  await page.getByRole("link", { name: /Open/ }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test.describe("相棒", () => {
  /** 相棒の足もとの、画面上の位置 */
  const feet = (page: import("@playwright/test").Page) =>
    page.locator("[data-companion]").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.bottom };
    });

  test("見出しの目印から現れ、装飾として扱われる", async ({ page }) => {
    // 現れた瞬間の足もとを記録する（そのあとすぐ、画面の中ほどへ動き出すことがある）
    await page.addInitScript(() => {
      new MutationObserver((_, ob) => {
        const el = document.querySelector("[data-companion]");
        if (!el?.classList.contains("is-on")) return;
        (window as unknown as { __spawn: number }).__spawn = el.getBoundingClientRect().bottom;
        ob.disconnect();
      }).observe(document, { attributes: true, subtree: true, attributeFilter: ["class"] });
    });
    await page.goto("/works");
    const c = page.locator("[data-companion]");
    await expect(c).toHaveAttribute("aria-hidden", "true");
    await expect(c).toHaveClass(/is-on/);
    await expect(c).toHaveAttribute("data-holding", "box");
    // 見出しの最後の文字の上（静止版の目印）に現れる
    const mark = (await page.locator(".page-header [data-buddy]").boundingBox())!;
    const spawn = await page.evaluate(() => (window as unknown as { __spawn: number }).__spawn);
    expect(Math.abs(spawn - (mark.y + mark.height))).toBeLessThan(3);
  });

  test("スクロールすると画面の中へついてくる", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator("[data-companion]")).toHaveClass(/is-on/);
    await page.evaluate(() => scrollTo(0, 1800));
    const vh = page.viewportSize()!.height;
    await expect.poll(async () => (await feet(page)).y, { timeout: 8000 }).toBeGreaterThan(120);
    expect((await feet(page)).y).toBeLessThan(vh);
  });

  test("押すと反応し、リンクの中にいても移動しない", async ({ page }) => {
    await page.goto("/works");
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/);
    await page.waitForTimeout(1200);
    await c.locator(".body").click({ force: true });
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/\/works$/);
  });

  test("ページを移ると一緒に来て、そのページの物に持ち替える", async ({ page }) => {
    await page.goto("/works");
    await expect(page.locator("[data-companion]")).toHaveClass(/is-on/);
    await page.waitForTimeout(1200);
    await page.locator(".site-header").getByRole("link", { name: "History" }).click();
    await expect(page).toHaveURL(/\/history$/);
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/);
    await expect(c).toHaveAttribute("data-holding", "clock", { timeout: 6000 });
  });

  test("着くと一言いい、Home では区切りごとに持ち替える", async ({ page }) => {
    await page.goto("/home");
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/);
    await expect(c.locator("[data-say]")).toHaveClass(/is-on/, { timeout: 4000 });
    await expect(c.locator("[data-say]")).not.toBeEmpty();
    // 代表作品の区切りへ：箱に持ち替える
    await page.locator("#featured").evaluate((h) => {
      const sec = h.closest("section")!;
      scrollTo(0, sec.getBoundingClientRect().top + scrollY - innerHeight * 0.25);
    });
    await expect(c).toHaveAttribute("data-holding", "box", { timeout: 8000 });
  });

  test("掴んで運べ、放すと落ちて目指す点へ戻る。リンクは押されない", async ({ page }) => {
    await page.goto("/works?buddy-debug");
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/);
    const state = () =>
      page.evaluate(() =>
        (window as unknown as { __buddy: { state(): Record<string, unknown> } }).__buddy.state(),
      );
    await expect.poll(async () => (await state()).comfortable, { timeout: 8000 }).toBe(true);
    const b = (await c.locator(".body").boundingBox())!;
    const vp = page.viewportSize()!;
    await page.mouse.move(b.x + b.width / 2, b.y + 3);
    await page.mouse.down();
    await page.mouse.move(vp.width * 0.7, vp.height * 0.3, { steps: 10 });
    await expect(c).toHaveClass(/is-held/);
    await page.mouse.up();
    await expect(c).not.toHaveClass(/is-held/);
    await expect(page).toHaveURL(/\/works\?buddy-debug$/);
    // 落ちたあと、目指す点に立って落ち着く
    await expect
      .poll(
        async () => {
          const s = await state();
          return s.mode === "stand" && !s.running && s.anchored && s.restFree;
        },
        { timeout: 8000 },
      )
      .toBe(true);
  });

  test("入口にもいて、押して反転しても見える", async ({ page }) => {
    await page.goto("/");
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/, { timeout: 4000 });
    await expect(c).toBeInViewport();
    const vp = page.viewportSize()!;
    await page.mouse.click(vp.width * 0.15, vp.height * 0.85);
    await expect(page.locator("[data-ink]")).toHaveClass(/is-on/, { timeout: 3000 });
    // 反転した画面でも見えるよう、差の合成で描く
    await expect(c).toHaveCSS("mix-blend-mode", "difference");
  });

  test("喋っている途中でページを移っても、一言が途切れない", async ({ page }) => {
    await page.goto("/works");
    const say = page.locator("[data-companion] [data-say]");
    await expect(say).toHaveClass(/is-on/, { timeout: 5000 });
    const text = await say.getAttribute("data-text");
    // 新しいページで吹き出しに出た文字を記録する（言い終えたあと、次の一言に替わることがあるため）
    await page.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { __said: seen });
      new MutationObserver(() => {
        const t = document.querySelector("[data-companion] [data-say]")?.textContent;
        if (t) seen.push(t);
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    await page.locator(".site-header").getByRole("link", { name: "History" }).click();
    await expect(page).toHaveURL(/\/history$/);
    // 新しいページでも同じ一言の続きが出て、最後まで出し切る
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __said: string[] }).__said), {
        timeout: 6000,
      })
      .toContain(text!);
  });

  test("ページの下の切り替えで経路探索を表示でき、次のページでも続く", async ({ page }) => {
    await page.goto("/works");
    const toggle = page.locator("[data-viz-toggle]");
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("canvas.buddy-viz")).toHaveCount(1);
    const hud = page.locator(".buddy-viz-hud");
    await expect(hud).toBeVisible();
    await expect(hud).toContainText("経路");
    // 閲覧者ごとに覚える
    await page.goto("/about");
    await expect(page.locator("canvas.buddy-viz")).toHaveCount(1);
    // 閉じると消え、切り替えも戻る
    await hud.getByRole("button", { name: "経路探索の表示を閉じる" }).click();
    await expect(page.locator("canvas.buddy-viz")).toHaveCount(0);
    await expect(page.locator("[data-viz-toggle]")).toHaveAttribute("aria-pressed", "false");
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

  test("動きを減らす設定では出さず、見出しの静止版を見せる", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(new URL("/works", test.info().project.use.baseURL).href);
    await expect(page.locator("[data-companion]")).toBeHidden();
    await expect(page.locator(".page-header [data-buddy]")).toBeVisible();
    // 作品のキャラクターは、画像の下の床に立っている
    await page.goto(new URL("/works/recooplay", test.info().project.use.baseURL).href);
    await expect(page.locator("[data-guest] [data-guest-body]")).toBeVisible();
    await expect(page.locator("[data-guest-layer]")).toHaveCount(0);
    await ctx.close();
  });
});

test("入口：JS なしでもボタンで Home へ", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(new URL("/", test.info().project.use.baseURL).href);
  await page.getByRole("link", { name: /Open/ }).click();
  await expect(page).toHaveURL(/\/home$/);
  await ctx.close();
});

test("入口：Enter キーで Home へ", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/home$/);
});

test("共通ナビで各ページへ移動し、現在地が示される", async ({ page }) => {
  await page.goto("/home");
  for (const [name, path] of [
    ["Works", "/works"],
    ["Activities", "/activities"],
    ["About", "/about"],
    ["Articles", "/articles"],
    ["History", "/history"],
  ] as const) {
    await page.getByRole("navigation", { name: "メイン" }).getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(
      page.getByRole("navigation", { name: "メイン" }).getByRole("link", { name }),
    ).toHaveAttribute("aria-current", "page");
  }
  await page.getByRole("link", { name: "久米 蒼輝" }).first().click();
  await expect(page).toHaveURL(/\/home$/);
});

test("Home → 作品詳細 → 戻る", async ({ page }) => {
  await page.goto("/home");
  await page.getByRole("link", { name: "Screact" }).first().click();
  await expect(page).toHaveURL(/\/works\/screact$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Screact");
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
});

test("作品一覧 → 詳細 → 関連する活動 → 戻る導線で一覧へ", async ({ page }) => {
  await page.goto("/works");
  await page.getByRole("link", { name: "横川AI（劇中システム）" }).click();
  await expect(page).toHaveURL(/\/works\/yokogawa-ai$/);
  await page
    .getByRole("region", { name: "関連" })
    .getByRole("link", { name: "7号館からの脱出" })
    .click();
  await expect(page).toHaveURL(/\/activities\/escape-from-building-7$/);
  await page.getByRole("navigation", { name: "一覧へ戻る" }).getByRole("link").click();
  await expect(page).toHaveURL(/\/activities$/);
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/works\/yokogawa-ai$/);
});

test("詳細の直接アクセスでは入口を経由しない", async ({ page }) => {
  await page.goto("/activities/hackit-2026");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hackit 2026の企画運営");
  await expect(page.getByRole("navigation", { name: "メイン" })).toBeVisible();
});

test("About のアンカーへ直接移動できる", async ({ page }) => {
  for (const id of ["awards", "skills", "academics", "links", "education"]) {
    await page.goto(`/about#${id}`);
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
});

test("Manim の動画は詳細ページ内で再生できる（自動では読み込まない）", async ({ page }) => {
  await page.goto("/works/manim-videos");
  const videos = page.locator("video");
  await expect(videos).toHaveCount(12);
  await expect(videos.first()).toHaveAttribute("preload", "none");
  const res = await page.request.head((await videos.first().getAttribute("src"))!);
  expect(res.status()).toBe(200);
});

test("外部リンクは新しいタブで開く", async ({ page }) => {
  await page.goto("/works/recooplay");
  const link = page.getByRole("link", { name: /GitHub: jphacks\/kz_2613/ });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
});

test("タッチで押して戻っても、行の背景やリンクの反応が残らない", async ({ page }) => {
  test.skip(!test.info().project.use.hasTouch, "タッチ端末だけの確認");
  await page.goto("/works");
  const row = page.locator(".card.row").first();
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  if (!box) throw new Error("行が見つからない");
  await page.touchscreen.tap(box.x + 8, box.y + 8);
  await page.waitForURL(/\/works\/.+/);
  await page.goBack();
  await page.waitForURL(/\/works$/);
  await page.waitForTimeout(800);
  const state = await page
    .locator(".card.row")
    .first()
    .evaluate((el) => ({
      hover: matchMedia("(hover: hover)").matches,
      background: getComputedStyle(el, "::before").transform,
      underline: getComputedStyle(el.querySelector(".title-text")!).backgroundSize,
    }));
  expect(state.hover).toBe(false);
  expect(state.background).not.toBe("none");
  expect(state.background).not.toBe("matrix(1, 0, 0, 1, 0, 0)");
  expect(state.underline.startsWith("0")).toBe(true);
});
