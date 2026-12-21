import { expect, test, type Page } from "@playwright/test";

/** ヘッダーのナビでページへ移る（スマホ幅ではメニューを開いてから押す） */
async function navTo(page: Page, name: string) {
  const button = page.locator(".menu-button");
  if (await button.isVisible()) await button.click();
  await page
    .getByRole("navigation", { name: "メイン" })
    .getByRole("link", { name: new RegExp(`^${name}( |$)`) })
    .click();
}

test("入口：Open のボタンを押すと Home へ", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Open/ }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("kume");
});

test("入口：ボタン以外を押しても遷移せず、配色も変えず、部品が飛び出す", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width * 0.15, vp.height * 0.85);
  await expect(page.locator("[data-fx] svg").first()).toBeAttached();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-fx] svg")).toHaveCount(0, { timeout: 4000 });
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
    await expect
      .poll(
        async () => {
          const { y } = await feet(page);
          return y > 120 && y < vh;
        },
        { timeout: 8000, message: "相棒の足元が画面の中に戻る" },
      )
      .toBe(true);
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
    await navTo(page, "History");
    await expect(page).toHaveURL(/\/history$/);
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/);
    await expect(c).toHaveAttribute("data-holding", "clock", { timeout: 6000 });
  });

  test("入口から Open で進むと、Home へ同じ位置で一緒に来る（#217）", async ({ page }) => {
    // 入口を離れる瞬間と、Home が表示に切り替わった瞬間の、相棒の画面上の位置を残す。
    // ヘッドレスのブラウザは /home を先読み（prerender）しないので、この試験は先読みしない経路を確かめる
    await page.addInitScript(() => {
      const at = () => {
        const r = document.querySelector("[data-companion]")!.getBoundingClientRect();
        return [r.left, r.top];
      };
      addEventListener("pageswap", () => sessionStorage.setItem("t-old", JSON.stringify(at())));
      addEventListener("pagereveal", () => sessionStorage.setItem("t-new", JSON.stringify(at())));
    });
    await page.goto("/");
    await expect(page.locator("[data-companion]")).toHaveClass(/is-on/);
    await page.waitForTimeout(3000);
    await page.getByRole("link", { name: /Open/ }).click();
    await expect(page).toHaveURL(/\/home$/);
    const [o, n] = await page.evaluate(() =>
      ["t-old", "t-new"].map((k) => JSON.parse(sessionStorage.getItem(k) ?? "null") as number[]),
    );
    expect(Math.abs(n![0]! - o![0]!)).toBeLessThan(2);
    expect(Math.abs(n![1]! - o![1]!)).toBeLessThan(2);
  });

  test("先読みした Home へ移ってすぐスクロールしても、描かれる位置が足場とずれない（#318）", async ({
    page,
  }) => {
    // ヘッドレスのブラウザは先読みしないので、先読みしたページが表示に切り替わるときの順番を真似る：
    // 読み込みは先読み中（document.prerendering）として進め、前のページが位置を残したあとで
    // prerenderingchange を送る（head の配色・キャラクターの切り替え → 相棒の位置 → 相棒の起動の順に受ける）
    await page.addInitScript(() => {
      sessionStorage.setItem("kume-buddy-debug", "1");
      const w = window as unknown as { __prerendering: boolean };
      w.__prerendering = true;
      Object.defineProperty(document, "prerendering", {
        configurable: true,
        get: () => w.__prerendering,
      });
    });
    await page.goto("/home");
    const c = page.locator("[data-companion]");
    await page.waitForTimeout(500);
    await expect(c).not.toHaveClass(/is-on/);
    await page.evaluate(() => {
      sessionStorage.setItem(
        "kume-buddy",
        JSON.stringify({
          vx: innerWidth / 2,
          vy: innerHeight * 0.4,
          face: 1,
          item: "box",
          t: Date.now(),
        }),
      );
      (window as unknown as { __prerendering: boolean }).__prerendering = false;
      document.dispatchEvent(new Event("prerenderingchange"));
    });
    await expect(c).toHaveClass(/is-on/);
    await page.mouse.move(200, 300);
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
    // 描かれた足もと（画面）と、相棒が覚えている足もと（文書）が一致する
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const el = document.querySelector<HTMLElement>("[data-companion]")!;
            const st = (
              window as unknown as { __buddy: { state: () => { x: number; y: number } } }
            ).__buddy.state();
            const r = el.getBoundingClientRect();
            return Math.round(
              Math.hypot(r.left + r.width / 2 + scrollX - st.x, r.bottom + scrollY - st.y),
            );
          }),
        { timeout: 6000, message: "描かれた足もとが相棒の位置と一致する" },
      )
      .toBeLessThan(2);
    await expect(c).not.toHaveCSS("position", "fixed");
  });

  /** ?buddy-debug の記録（「時刻 種類 {...}」の行）を種類と内容に分ける */
  const traceOf = async (page: Page) =>
    (
      await page.evaluate(() =>
        (window as unknown as { __buddy: { trace(): string } }).__buddy.trace(),
      )
    )
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [, kind = "", json = "{}"] = line.match(/^\d+ (\S+) ?(.*)$/) ?? [];
        return { kind, data: JSON.parse(json || "{}") as Record<string, number> };
      });

  /** 入口から Open で Home へ進み、相棒が現れる（前のページから跳び降り始める）まで待つ */
  const arriveHome = async (page: Page) => {
    await page.addInitScript(() => sessionStorage.setItem("kume-buddy-debug", "1"));
    await page.goto("/");
    await expect(page.locator("[data-companion]")).toHaveClass(/is-on/);
    await page.waitForTimeout(2500);
    await page.getByRole("link", { name: /Open/ }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.locator("[data-companion]")).toHaveClass(/is-on/, { timeout: 8000 });
  };

  test("着いて跳び降りている途中にスクロールしても、ほかの動きが割り込まない（#320）", async ({
    page,
  }) => {
    await arriveHome(page);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => scrollBy(0, 120));
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(2500);
    const t = await traceOf(page);
    const from = t.findIndex((e) => e.kind === "arrive");
    expect(from, "着いた記録がある").toBeGreaterThanOrEqual(0);
    const to = t.findIndex((e, i) => i > from && e.kind === "land");
    // 着いてから最初に着地するまでは、跳び降りる一つの動き（跳ぶ・跳び板で跳ぶ・落ちる）だけ
    const kinds = t.slice(from + 1, to).map((e) => e.kind);
    expect(["leap", "spring,leap", "fall"]).toContain(kinds.join(","));
  });

  test("着いて跳び降りている途中に掴むと、掴まれている状態になる（#321）", async ({ page }) => {
    await arriveHome(page);
    const c = page.locator("[data-companion]");
    // 動いている体をポインターで追うのは難しいので、宙にいるあいだに体へ直接ポインターの操作を送る
    await page.waitForFunction(
      () =>
        (window as unknown as { __buddy: { state(): { mode: string } } }).__buddy.state().mode ===
        "air",
      null,
      { timeout: 5000, polling: 16 },
    );
    await page.evaluate(() => {
      const hop = document.querySelector("[data-companion] [data-buddy-hop]")!;
      const r = hop.getBoundingClientRect();
      const at = (dx: number) => ({
        pointerId: 7,
        isPrimary: true,
        bubbles: true,
        clientX: r.left + r.width / 2 + dx,
        clientY: r.top + r.height / 2,
      });
      hop.dispatchEvent(new PointerEvent("pointerdown", at(0)));
      hop.dispatchEvent(new PointerEvent("pointermove", at(30)));
    });
    await expect(c).toHaveClass(/is-held/);
    // 掴んでいるあいだ、立っている扱いに戻らない
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(200);
      const mode = await page.evaluate(
        () =>
          (window as unknown as { __buddy: { state(): { mode: string } } }).__buddy.state().mode,
      );
      expect(mode).toBe("held");
    }
    await page.evaluate(() =>
      document
        .querySelector("[data-companion] [data-buddy-hop]")!
        .dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, bubbles: true })),
    );
    await expect(c).not.toHaveClass(/is-held/);
  });

  test("ほかのページから入口へ戻ると、ロゴが組み上がってから降りる（#322）", async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("kume-buddy-debug", "1"));
    await page.goto("/works");
    await expect(page.locator("[data-companion]")).toHaveClass(/is-on/);
    await page.waitForTimeout(2500);
    await page.locator("a.end-mark").click();
    await expect(page).toHaveURL(/\/$/);
    await page.waitForTimeout(5000);
    const t = await traceOf(page);
    const vh = page.viewportSize()!.height;
    // 組み上がる前の部品に降りると、部品が動いて足場を失い、画面の下まで落ちる
    const floor = t.filter((e) => e.kind === "land" && e.data.y! > vh - 10);
    expect(floor, "画面の下まで落ちていない").toHaveLength(0);
    // 降りた所から、すぐ落ちない（着地の次の動きが、着いた高さからの落下でない）
    const first = t.findIndex((e) => e.kind === "land");
    const next = t[first + 1];
    expect(next?.kind === "fall" && next.data.y === t[first]!.data.y).toBe(false);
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

  test("同じ高さで隣り合う足場の境目を越えたら、越えた先の足場に立っている（#324, #325）", async ({
    page,
  }) => {
    // 境目の少し先に立つと、幅の広い手前の足場を選び続け、先の足場へ乗り移る経路を歩き直していた
    let found = false;
    for (const path of ["/works/kyoin-assist", "/home", "/works", "/about"]) {
      await page.goto(`${path}?buddy-debug`);
      await expect(page.locator("[data-companion]")).toHaveClass(/is-on/);
      const r = await page.evaluate(() => {
        type S = { x1: number; x2: number; y: number; made?: boolean };
        const B = (
          window as unknown as {
            __buddy: {
              world(): { surfaces: S[] };
              supportAt(x: number, y: number): [number, number, number] | null;
            };
          }
        ).__buddy;
        const S = B.world().surfaces.filter((s) => !s.made);
        for (const a of S)
          for (const b of S)
            if (
              a !== b &&
              Math.abs(a.x2 - b.x1) < 0.01 &&
              a.y === b.y &&
              a.x2 - a.x1 > b.x2 - b.x1 &&
              b.x2 - b.x1 > 4
            )
              return { want: b.x1, got: B.supportAt(b.x1 + 0.5, b.y)?.[0] };
        return null;
      });
      if (!r) continue;
      found = true;
      expect(r.got).toBe(r.want);
      break;
    }
    expect(found, "境目のある足場が見つかる").toBe(true);
  });

  test("見えていない要素には足場を作らない：閉じた折りたたみの中身・透明な矢印（#382）", async ({
    page,
  }) => {
    type S = { x1: number; x2: number; y: number; made?: boolean; floor?: boolean };
    const surfaces = () =>
      page.evaluate(() =>
        (window as unknown as { __buddy: { world(): { surfaces: S[] } } }).__buddy
          .world()
          .surfaces.filter((s) => !s.made && !s.floor)
          .map((s) => ({ x1: s.x1, x2: s.x2, y: s.y })),
      );

    // About：閉じた「それより前の受賞・発表」の下から、次の見出しまでは何も描かれていない
    await page.goto("/about?buddy-debug");
    await expect(page.locator("[data-companion]")).toHaveClass(/is-on/);
    const details = page.locator("details:not([open])").first();
    await details.evaluate((d) => scrollTo(0, d.getBoundingClientRect().top + scrollY - 200));
    const gap = await details.evaluate((d) => {
      const top = d.querySelector("summary")!.getBoundingClientRect().bottom + scrollY;
      const next = d.closest("section")!.nextElementSibling!.getBoundingClientRect().top + scrollY;
      return [top + 1, next - 1] as const;
    });
    expect(gap[1] - gap[0]).toBeGreaterThan(20);
    const inGap = (await surfaces()).filter((s) => s.y > gap[0] && s.y < gap[1]);
    expect(inGap).toEqual([]);

    // Works：ポインターが乗るまで透明なカードの矢印
    await page.goto("/works?buddy-debug");
    await expect(page.locator("[data-companion]")).toHaveClass(/is-on/);
    await page
      .locator(".card .arrow")
      .first()
      .evaluate((a) => scrollTo(0, a.getBoundingClientRect().top + scrollY - innerHeight / 2));
    const arrows = await page.locator(".card .arrow").evaluateAll((list) =>
      list
        .map((a) => a.getBoundingClientRect())
        .filter((r) => r.bottom > 0 && r.top < innerHeight)
        .map((r) => ({
          x1: r.left + scrollX,
          x2: r.right + scrollX,
          y1: r.top + scrollY,
          y2: r.bottom + scrollY,
        })),
    );
    expect(arrows.length).toBeGreaterThan(0);
    const S = await surfaces();
    for (const a of arrows)
      expect(
        S.filter((s) => s.x1 >= a.x1 - 1 && s.x2 <= a.x2 + 1 && s.y >= a.y1 - 1 && s.y <= a.y2 + 1),
      ).toEqual([]);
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

  for (const path of ["/works", "/"]) {
    test(`足場のない端で放すと、瞬間移動せず足場を組んで戻る（${path}）`, async ({
      page,
    }, info) => {
      test.skip(info.project.name !== "desktop", "PC の幅で、左右の端に足場のない所がある");
      await page.goto(`${path}?buddy-debug`);
      const c = page.locator("[data-companion]");
      await expect(c).toHaveClass(/is-on/, { timeout: 6000 });
      const state = () =>
        page.evaluate(() =>
          (window as unknown as { __buddy: { state(): Record<string, unknown> } }).__buddy.state(),
        );
      await expect
        .poll(
          async () => {
            const s = await state();
            // 掴める所に立っている（/works は見出しの下。ヘッダーに隠れていない）
            return s.mode === "stand" && !s.running && (path === "/" || s.comfortable === true);
          },
          { timeout: 10000 },
        )
        .toBe(true);
      const b = (await c.locator(".body").boundingBox())!;
      const vp = page.viewportSize()!;
      await page.mouse.move(b.x + b.width / 2, b.y + 3);
      await page.mouse.down();
      await page.mouse.move(vp.width - 12, vp.height * 0.45, { steps: 16 });
      await expect(c).toHaveClass(/is-held/);
      await page.waitForTimeout(400);
      // 放してからの体の位置を毎フレーム記録する
      await page.evaluate(() => {
        const el = document.querySelector("[data-companion] .body")!;
        const xs: number[] = [];
        Object.assign(window, { __xs: xs });
        const rec = () => {
          xs.push(el.getBoundingClientRect().left);
          if (xs.length < 240) requestAnimationFrame(rec);
        };
        requestAnimationFrame(rec);
      });
      await page.mouse.up();
      await expect(page.locator(".buddy-bar")).toHaveCount(1, { timeout: 2000 });
      await page.waitForTimeout(2500);
      const xs = await page.evaluate(() => (window as unknown as { __xs: number[] }).__xs);
      const jump = Math.max(...xs.slice(1).map((v, i) => Math.abs(v - xs[i]!)));
      // 1 フレームで大きく横へ動かない（跳ぶ放物線の一コマより小さい）
      expect(jump).toBeLessThan(vp.width * 0.12);
      // 戻ったあとは足場のある範囲にいる
      expect(xs.at(-1)!).toBeLessThan(vp.width - 60);
      await expect(page.locator(".buddy-bar")).toHaveCount(0, { timeout: 3000 });
    });
  }

  // ロゴの下端の高さで E の右に放すと、足場のある範囲（E の右端）へ瞬間移動していた（#363）
  test("入口でロゴの横にそっと放すと、離した所に足場を組む（瞬間移動しない）", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "desktop", "PC の幅で、ロゴの横に足場のない所がある");
    await page.goto("/?buddy-debug");
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/, { timeout: 6000 });
    const state = () =>
      page.evaluate(() =>
        (window as unknown as { __buddy: { state(): Record<string, unknown> } }).__buddy.state(),
      );
    const logo = (await page.locator("[data-logo-wrap] svg").boundingBox())!;
    for (const [dx, fy] of [
      [12, 1],
      [40, 1],
      [-24, 1],
      [24, 0.5],
    ] as const) {
      await expect
        .poll(
          async () => {
            const s = await state();
            return s.mode === "stand" && !s.running && !s.busy;
          },
          { timeout: 10000 },
        )
        .toBe(true);
      const b = (await c.locator(".body").boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + 3);
      await page.mouse.down();
      const tx = dx > 0 ? logo.x + logo.width + dx : logo.x + dx;
      await page.mouse.move(tx, logo.y + logo.height * fy, { steps: 16 });
      await expect(c).toHaveClass(/is-held/);
      await page.waitForTimeout(400);
      const x0 = await page.evaluate(() => {
        const el = document.querySelector("[data-companion] .body")!;
        const xs: number[] = [];
        Object.assign(window, { __xs: xs });
        const rec = () => {
          xs.push(el.getBoundingClientRect().left);
          if (xs.length < 30) requestAnimationFrame(rec);
        };
        requestAnimationFrame(rec);
        return el.getBoundingClientRect().left;
      });
      await page.mouse.up();
      await expect(page.locator(".buddy-bar")).toHaveCount(1, { timeout: 2000 });
      await page.waitForTimeout(500);
      const xs = await page.evaluate(() => (window as unknown as { __xs: number[] }).__xs);
      // 足場の上で立ち止まっている（跳び始める前は横へ動かない）
      for (const v of xs.slice(0, 20)) expect(Math.abs(v - x0), `${dx},${fy}`).toBeLessThan(3);
      await expect(page.locator(".buddy-bar")).toHaveCount(0, { timeout: 4000 });
    }
  });

  test("勢いをつけて放すと投げられ、内容の外の余白まで飛ぶ", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "PC の幅で、内容の外に余白がある");
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/home?buddy-debug");
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/, { timeout: 6000 });
    const state = () =>
      page.evaluate(() =>
        (window as unknown as { __buddy: { state(): Record<string, unknown> } }).__buddy.state(),
      );
    await expect.poll(async () => (await state()).comfortable, { timeout: 10000 }).toBe(true);
    const b = (await c.locator(".body").boundingBox())!;
    // 掴んだポインターの id（投げる動きは、同じ id のイベントを続けて送る）
    await page.evaluate(() =>
      document.addEventListener(
        "pointerdown",
        (e) => Object.assign(window, { __pid: e.pointerId }),
        { capture: true, once: true },
      ),
    );
    await page.mouse.move(b.x + b.width / 2, b.y + 3);
    await page.mouse.down();
    await page.mouse.move(960, 480, { steps: 12 });
    await expect(c).toHaveClass(/is-held/);
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const el = document.querySelector("[data-companion] .body")!;
      const xs: number[] = [];
      Object.assign(window, { __xs: xs });
      const rec = () => {
        const r = el.getBoundingClientRect();
        xs.push(r.left + r.width / 2);
        if (xs.length < 120) requestAnimationFrame(rec);
      };
      requestAnimationFrame(rec);
    });
    // 右上へ速く動かしながら放す。テストの負荷で動きと放す間が空くと「止めてから放した」と
    // 判定されるので、動かす・放すを続けて送る
    await page.evaluate(() => {
      const hop = document.querySelector("[data-companion] [data-buddy-hop]")!;
      const pointerId = (window as unknown as { __pid: number }).__pid;
      const send = (type: string, x: number, y: number) =>
        hop.dispatchEvent(
          new PointerEvent(type, {
            pointerId,
            clientX: x,
            clientY: y,
            bubbles: true,
            isPrimary: true,
          }),
        );
      for (let k = 1; k <= 4; k++) send("pointermove", 960 + k * 8, 480 - k * 2);
      send("pointerup", 992, 472);
    });
    await page.mouse.up();
    await page.waitForTimeout(2200);
    const xs = await page.evaluate(() => (window as unknown as { __xs: number[] }).__xs);
    const hero = (await page.locator(".hero").boundingBox())!;
    const trace = await page.evaluate(() =>
      (window as unknown as { __buddy: { trace(): string } }).__buddy.trace(),
    );
    // 放したあとも右へ進み続け、内容の右端を越えて余白まで飛ぶ
    expect(Math.max(...xs), trace).toBeGreaterThan(hero.x + hero.width + 40);
    // 落ち着いたら目指す点に立つ
    await expect
      .poll(
        async () => {
          const s = await state();
          return s.mode === "stand" && !s.running && s.anchored && s.restFree;
        },
        { timeout: 10000 },
      )
      .toBe(true);
  });

  test("入口にもいて、画面を押しても見える", async ({ page }) => {
    await page.goto("/");
    const c = page.locator("[data-companion]");
    await expect(c).toHaveClass(/is-on/, { timeout: 4000 });
    await expect(c).toBeInViewport();
    const vp = page.viewportSize()!;
    await page.mouse.click(vp.width * 0.15, vp.height * 0.85);
    await expect(c).toBeInViewport();
  });

  test("場所の説明を喋っている途中でページを移っても、前のページの説明を持ち越さない（#240）", async ({
    page,
  }) => {
    // スマホ幅では、着いた直後によける反応（「ごめん、どくね」）が先に出て、着いたときの説明を言わない
    test.skip(test.info().project.name === "mobile", "着いたときの説明はデスクトップで確かめる");
    await page.goto("/works");
    const say = page.locator("[data-companion] [data-say]");
    // ページに着いたときの説明（反応の一言は持ち越すので、説明を喋っているときに移る）
    const arrive = await page.evaluate(
      () =>
        (
          JSON.parse(document.getElementById("companion-lines")!.textContent!) as {
            arrive: string[];
          }
        ).arrive,
    );
    await expect
      .poll(() => say.getAttribute("data-text"), { timeout: 6000 })
      .toMatch(new RegExp(`^(${arrive.join("|")})$`));
    const text = await say.getAttribute("data-text");
    // 新しいページで吹き出しに出た文字を記録する
    await page.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { __said: seen });
      new MutationObserver(() => {
        const t = document.querySelector("[data-companion] [data-say]")?.textContent;
        if (t) seen.push(t);
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    await navTo(page, "History");
    await expect(page).toHaveURL(/\/history$/);
    // 新しいページの一言は出る。前のページの説明は出ない
    await expect(say).toHaveClass(/is-on/, { timeout: 6000 });
    const said = await page.evaluate(() => (window as unknown as { __said: string[] }).__said);
    expect(said).not.toContain(text);
    expect(await say.getAttribute("data-text")).not.toBe(text);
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

  test("経路探索：凡例・しくみを開閉でき、バーは画面を塞がない", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("kume-buddy-viz", "1"));
    await page.goto("/about");
    const hud = page.locator(".buddy-viz-hud");
    await expect(hud).toBeVisible();
    // 常に出すのは細いバーだけ（画面の高さの 1 割以下）
    const bar = await hud.locator(".bar").boundingBox();
    const vh = page.viewportSize()!.height;
    expect(bar!.height).toBeLessThanOrEqual(vh * 0.1);
    await expect(hud.locator("[data-now]")).not.toBeEmpty();
    const legendBtn = hud.getByRole("button", { name: "凡例" });
    const howBtn = hud.getByRole("button", { name: "しくみ" });
    const legend = page.locator("#buddy-viz-legend");
    const how = page.locator("#buddy-viz-how");
    await expect(legend).toBeHidden();
    await legendBtn.click();
    await expect(legendBtn).toHaveAttribute("aria-expanded", "true");
    await expect(legend).toBeVisible();
    await expect(legend).toContainText("選んだ経路");
    // 開くのは 1 つだけ
    await howBtn.click();
    await expect(legend).toBeHidden();
    await expect(how).toBeVisible();
    await expect(how).toContainText("ダイクストラ法");
    // Escape で閉じ、押したボタンへフォーカスを戻す
    await page.keyboard.press("Escape");
    await expect(how).toBeHidden();
    await expect(howBtn).toBeFocused();
    // 内部の値：凡例の項目と値の行が増え、閲覧者ごとに覚える
    await howBtn.click();
    await how.getByText("内部の値も表示").click();
    await expect(hud.locator("[data-vals]")).toBeVisible();
    await page.reload();
    await expect(page.locator(".buddy-viz-hud [data-vals]")).toBeVisible();
  });

  test("経路探索：開いたまま幅を変えても、描く大きさと操作部が画面に合う", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("kume-buddy-viz", "1"));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/about");
    const hud = page.locator(".buddy-viz-hud");
    await expect(hud).toBeVisible();
    await hud.getByRole("button", { name: "凡例" }).click();
    // 横向きのスマホ（低い画面）も含め、PC の幅とスマホの幅（40rem）をまたいで行き来する
    for (const [width, height] of [
      [1024, 800],
      [639, 800],
      [390, 844],
      [844, 390],
      [1280, 800],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(() =>
          page.evaluate(() => {
            const c = document.querySelector<HTMLCanvasElement>("canvas.buddy-viz")!;
            const d = Math.min(2, devicePixelRatio || 1);
            // 描く大きさ（スクロールバーの分を除いた表示の大きさ）と、キャンバスの表示の大きさが一致する
            return (
              Math.abs(c.width / d - c.clientWidth) <= 1 &&
              Math.abs(c.height / d - c.clientHeight) <= 1
            );
          }),
        )
        .toBe(true);
      const bar = (await hud.locator(".bar").boundingBox())!;
      const sheet = (await page.locator("#buddy-viz-legend").boundingBox())!;
      const header = (await page.locator(".site-header").boundingBox())!;
      expect(bar.x).toBeGreaterThanOrEqual(0);
      expect(bar.x + bar.width).toBeLessThanOrEqual(width);
      expect(bar.y + bar.height).toBeLessThanOrEqual(height);
      // 凡例は画面の中に収まり、上のヘッダーに重ならない
      expect(sheet.x + sheet.width).toBeLessThanOrEqual(width);
      expect(sheet.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
    }
  });

  test("経路探索の読み込み中にオフにすると表示が開かない", async ({ page }) => {
    const module = "**/_astro/companion-viz.*.js";
    const { promise: resume, resolve } = Promise.withResolvers<void>();
    await page.route(module, async (route) => {
      await resume;
      await route.continue();
    });
    await page.goto("/works");
    const toggle = page.locator("[data-viz-toggle]");
    const requested = page.waitForRequest(module);
    try {
      await toggle.click();
      const request = await requested;
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      resolve();
      await page.evaluate(async (url) => void (await import(url)), request.url());
      await expect(page.locator("canvas.buddy-viz, .buddy-viz-hud")).toHaveCount(0);
    } finally {
      resolve();
    }
  });

  test("動きを減らす設定では出さず、見出しの静止版を見せる", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(new URL("/works", test.info().project.use.baseURL).href);
    await expect(page.locator("[data-companion]")).toBeHidden();
    await expect(page.locator(".page-header [data-buddy]")).toBeVisible();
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

test("フッターのロゴで入口へ戻ると、遷移のあとにロゴが組み上がる", async ({ page }) => {
  // 一度入口から進んでおく（2 回目以降の入口）
  await page.goto("/");
  await page.locator("[data-entrance-link]").click();
  await expect(page).toHaveURL(/\/home$/);
  await page.locator(".site-footer .end-mark").click();
  await expect(page).toHaveURL(/\/$/);
  // 遷移が終わった時点では、まだ組み上がっていない（遷移の途中で組み上がり終えていない。#183）
  const progress = await page.evaluate(async () => {
    const vt = await (window as unknown as { __pageReveal?: Promise<ViewTransition | null> })
      .__pageReveal;
    await vt?.finished;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const anims = document
      .querySelector("[data-logo-wrap] [data-kume]")!
      .getAnimations({ subtree: true });
    // 組み上がりの進み具合の平均（0 = ばらばら、1 = 組み上がった）
    const progress = anims.map((a) => a.effect?.getComputedTiming().progress ?? 1);
    return progress.reduce((x, y) => x + y, 0) / Math.max(1, progress.length);
  });
  expect(progress).toBeLessThan(0.5);
  // そのあと組み上がる
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.querySelector("[data-logo-wrap] [data-kume]")!.getAnimations({ subtree: true })
            .length,
      ),
    )
    .toBe(0);
});

test("入口：Enter キーで Home へ", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/home$/);
});

test("共通ナビで各ページへ移動し、現在地が示される。ロゴは Home へ戻る", async ({ page }) => {
  await page.goto("/about");
  const button = page.locator(".menu-button");
  const mobile = await button.isVisible();
  if (mobile) await button.click();
  const main = page.getByRole("navigation", { name: "メイン" });
  // スマホのメニューでは、英語の名前に日本語の副題が付く
  await expect(main.getByRole("link")).toHaveText([
    /^\s*Works/,
    /^\s*Activities/,
    /^\s*History/,
    /^\s*Articles/,
    /^\s*About/,
  ]);
  if (mobile) {
    await expect(page.locator("#site-menu").getByRole("link", { name: "GitHub" })).toBeVisible();
    await expect(
      page.locator("#site-menu").getByRole("link", { name: /最初のページへ/ }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(main).toBeHidden();
    // 開いたまま Tab でメニューの外へ出ると閉じる（後ろのページへ隠れたまま進まない。#192）
    await button.click();
    await page.locator("#site-menu .to-entrance").focus();
    await page.keyboard.press("Tab");
    await expect(main).toBeHidden();
  }
  for (const [name, path] of [
    ["Works", "/works"],
    ["Activities", "/activities"],
    ["History", "/history"],
    ["Articles", "/articles"],
    ["About", "/about"],
  ] as const) {
    await navTo(page, name);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    if (mobile) await button.click();
    await expect(
      page
        .getByRole("navigation", { name: "メイン" })
        .getByRole("link", { name: new RegExp(`^${name}( |$)`) }),
    ).toHaveAttribute("aria-current", "page");
    if (mobile) await page.keyboard.press("Escape");
  }
  await page.getByRole("link", { name: "kume（Home）" }).click();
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
  await expect(page.locator(".site-header .brand")).toBeVisible();
});

test("About のアンカーへ直接移動できる", async ({ page }) => {
  for (const id of ["awards", "skills", "academics", "likes", "education"]) {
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

test("YouTube の紹介動画は、押すまで読み込まず、押すとページ内で再生する", async ({ page }) => {
  const youtube: string[] = [];
  page.on("request", (r) => /youtube/.test(r.url()) && youtube.push(r.url()));
  // 外へは出さない（押したあとの読み込みは止めて、iframe ができたことだけを見る）
  await page.route(/youtube/, (route) => route.abort());
  await page.goto("/works/recooplay");
  const video = page.locator("figure.yt");
  await expect(video).toHaveCount(1);
  expect(youtube).toEqual([]);
  const before = await video.boundingBox();
  await video.getByRole("link", { name: /再生/ }).click();
  const frame = video.locator("iframe");
  await expect(frame).toHaveAttribute(
    "src",
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/FlAFLxX7QEQ/,
  );
  // 押す前のサムネイルと同じ幅・16:9 のまま再生する（縮んでほかの要素が動かない）
  const after = await video.boundingBox();
  const box = await frame.boundingBox();
  expect(after!.height).toBeCloseTo(before!.height, 0);
  expect(box!.width).toBeCloseTo(before!.width, 0);
  expect(box!.width / box!.height).toBeCloseTo(16 / 9, 1);
});

test("詳細ページはスマホ幅で、画像を題名より先に出す", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile", "スマホ幅だけの確認");
  await page.goto("/works/screact");
  const cover = await page.locator(".visual-col").boundingBox();
  const title = await page.getByRole("heading", { level: 1 }).boundingBox();
  expect(cover!.y).toBeLessThan(title!.y);
});

test("PC 幅の詳細ページで、画面に留まる画像は開いたときの位置から動かず、ヘッダーに隠れない", async ({
  page,
}) => {
  test.skip(test.info().project.name !== "desktop", "PC 幅だけの確認");
  await page.goto("/works/4dx-home");
  const header = (await page.locator(".site-header").boundingBox())!;
  const cover = page.locator(".visual-col");
  const start = (await cover.boundingBox())!.y;
  expect(start).toBeGreaterThanOrEqual(header.y + header.height);
  for (const y of [40, 200, 600]) {
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await expect
      .poll(async () => Math.round((await cover.boundingBox())!.y))
      .toBe(Math.round(start));
  }
});

test("詳細ページの冒頭は、ヘッダーと一覧へ戻る導線のあいだを空けすぎない", async ({ page }) => {
  await page.goto("/works/omoi");
  const header = await page.locator(".site-header").boundingBox();
  const back = await page.locator("nav.back a").boundingBox();
  expect(back!.y - (header!.y + header!.height)).toBeLessThan(40);
});

test("外部リンクは新しいタブで開く", async ({ page }) => {
  await page.goto("/works/recooplay");
  const link = page.locator("[data-spot=actions]").getByRole("link", { name: /^GitHub/ });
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

test("詳細の画像を押すと、ページの上で大きく見られ、前後へ移って閉じられる（#197）", async ({
  page,
}) => {
  await page.goto("/works/4dx-home");
  const links = page.locator("[data-gallery] a");
  await links.first().click();
  const viewer = page.getByRole("dialog", { name: "画像を大きく表示" });
  await expect(viewer).toBeVisible();
  await expect(page).toHaveURL(/\/works\/4dx-home$/);
  await expect(viewer.locator("img")).toHaveAttribute("alt", /EffectStation/);
  await expect(viewer.locator("figcaption")).toHaveText("2 / 4");
  await expect(viewer.locator("img")).toHaveJSProperty("complete", true);
  await page.keyboard.press("ArrowRight");
  await expect(viewer.locator("img")).toHaveAttribute("alt", /ActionDrive/);
  await viewer.getByRole("button", { name: "閉じる" }).click();
  await expect(viewer).toBeHidden();
  await expect(links.nth(1)).toBeFocused();
});

test("冒頭の画像も拡大でき、暗い所を押すと閉じる（#205）", async ({ page }) => {
  await page.goto("/works/4dx-home");
  await page.locator("[data-detail-cover] a[data-viewer-src]").click();
  const viewer = page.getByRole("dialog", { name: "画像を大きく表示" });
  await expect(viewer).toBeVisible();
  await expect(viewer.locator("[data-viewer-count]")).toHaveText("1 / 4");
  // 画面の左上の隅（画像・ボタンのない暗い所）を押す
  await page.mouse.click(4, 4);
  await expect(viewer).toBeHidden();
  await expect(page).toHaveURL(/\/works\/4dx-home$/);
});

test("キーボードの最初の Tab で「本文へ移動」がヘッダーより前に見える（#191）", async ({
  page,
}) => {
  await page.goto("/works");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "本文へ移動" });
  await expect(skip).toBeFocused();
  const box = (await skip.boundingBox())!;
  const top = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.closest(".skip-link") !== null,
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  expect(top).toBe(true);
});

test("印刷では、画面に入っていない見出しや一覧も見える（#190）", async ({ page }) => {
  await page.goto("/works/screact");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "開発の歩み" })).toBeVisible();
  const hidden = await page.evaluate(
    () =>
      [...document.querySelectorAll("main [data-reveal]")].filter(
        (el) => getComputedStyle(el).opacity !== "1",
      ).length,
  );
  expect(hidden).toBe(0);
});

test("スマホ幅のメニューを開いても、配色とメニューのボタンが動かない（#212）", async ({ page }) => {
  await page.goto("/home");
  const menu = page.locator(".menu-button");
  test.skip(!(await menu.isVisible()), "メニューボタンはスマホ幅だけ");
  const theme = page.locator("[data-theme-button]:visible").first();
  const before = [(await theme.boundingBox())!.x, (await menu.boundingBox())!.x];
  await menu.click();
  await expect(page.locator("#site-menu")).toBeVisible();
  expect([(await theme.boundingBox())!.x, (await menu.boundingBox())!.x]).toEqual(before);
});
