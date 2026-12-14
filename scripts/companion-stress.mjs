/**
 * 相棒（scripts/companion.ts）が「ついて来られなくなる」ことがないかを、全ページ・複数の画面幅で確かめる。
 * 使い方：pnpm build → pnpm preview のあと  node scripts/companion-stress.mjs [--base URL] [--widths 375,1280] [--pages /a,/b] [--quick]
 *
 * 毎回の操作のあとに「落ち着いたか」を判定する：
 *   数秒以内に、立っていて（移動中でない）、体が画面の中（ヘッダーの下〜画面の下端）にあり、
 *   目指す点に立ち、上の文字に重なっていないこと。
 * あわせて、読み進めるようにスクロールしているあいだ、相棒が画面に見えていた割合を測る。
 */
import { chromium } from "@playwright/test";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const BASE = arg("base", "http://127.0.0.1:8787");
const WIDTHS = arg("widths", "375,1280").split(",").map(Number);
const QUICK = process.argv.includes("--quick");
// ページをまたぐ操作（巡回・戻る進む・目次・絞り込み）だけ／それ以外だけを実行する
const TOUR_ONLY = process.argv.includes("--tour-only");
const NO_TOUR = process.argv.includes("--no-tour");
const SETTLE_MS = 6000;

// dist の HTML からページの一覧を作る（入口は /）
const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") ? [p] : [];
  });
const allPages = walk("dist")
  .map(
    (f) =>
      "/" +
      relative("dist", f)
        .replace(/\\/g, "/")
        .replace(/\.html$/, ""),
  )
  .map((p) => (p === "/index" ? "/" : p))
  .sort();
const PAGES = arg("pages", "") ? arg("pages").split(",") : allPages;

const failures = [];
const stats = [];
const heights = { 375: 760, 1280: 800 };

/** 相棒の今の様子（画面座標） */
const look = (page) =>
  page.evaluate(() => {
    const el = document.querySelector("[data-companion]");
    const st = window.__buddy?.state();
    if (!el || !st) return null;
    const r = el.getBoundingClientRect();
    const head = document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0;
    const W = r.width;
    return {
      ...st,
      feet: r.bottom,
      cx: r.left + W / 2,
      W,
      head,
      vh: innerHeight,
      vw: document.documentElement.clientWidth,
      visible:
        r.bottom > head + W * 0.35 &&
        r.bottom - W * 0.6 < innerHeight &&
        r.left + W / 2 > 0 &&
        r.left + W / 2 < document.documentElement.clientWidth,
    };
  });

/** 落ち着くまで待つ。落ち着かなければ失敗として記録する */
async function settled(page, label) {
  const t0 = Date.now();
  let s = null;
  while (Date.now() - t0 < SETTLE_MS) {
    s = await look(page).catch(() => null);
    const ok = (q) =>
      q && q.mode === "stand" && !q.running && q.visible && q.anchored && q.restFree;
    if (ok(s) && !s.busy) {
      // 少し待っても落ち着いたままか
      await page.waitForTimeout(250);
      if (ok(await look(page).catch(() => null))) return Date.now() - t0;
    }
    await page.waitForTimeout(100);
  }
  const trace = await page.evaluate(() => window.__buddy?.trace?.()).catch(() => "");
  failures.push({ label, url: page.url(), state: s, trace });
  return -1;
}

/** 読み進めるようにスクロールしながら、相棒が見えていた割合を測る */
async function readAlong(page, label, step, n, gap) {
  let seen = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    await page.mouse.wheel(0, step);
    for (let k = 0; k < 2; k++) {
      await page.waitForTimeout(gap / 2);
      const s = await look(page).catch(() => null);
      if (s) {
        total++;
        if (s.visible) seen++;
      }
    }
  }
  stats.push({ label, ratio: total ? seen / total : 1 });
}

async function run() {
  const browser = await chromium.launch();
  const errors = [];
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: heights[w] ?? 800 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`${page.url()} ${e.message}`));
    await page.goto(`${BASE}/home?buddy-debug`);
    await settled(page, `${w} 初回`);
    for (const path of TOUR_ONLY ? [] : PAGES) {
      const L = (s) => `${w} ${path} ${s}`;
      await page.goto(BASE + path);
      await page.mouse.move(w / 2, (heights[w] ?? 800) / 2);
      // 入口では、ロゴが組み上がってから降りる（#322）。落ち着くまでの時間は組み上がってから数える
      if (path === "/")
        await page
          .locator("[data-logo-wrap] [data-kume][data-built]")
          .waitFor({ state: "attached", timeout: 5000 })
          .catch(() => {});
      await settled(page, L("表示"));
      // 1. ゆっくり読み進める（下へ）→ 戻る（上へ）
      await readAlong(page, L("読み進める↓"), 90, QUICK ? 10 : 24, 140);
      await settled(page, L("読み進めたあと"));
      await readAlong(page, L("読み戻る↑"), -90, QUICK ? 8 : 16, 140);
      await settled(page, L("読み戻ったあと"));
      if (QUICK) continue;
      // 2. 速いスクロール
      for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 1200);
      await settled(page, L("速く↓"));
      for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -1200);
      await settled(page, L("速く↑"));
      // 3. 端へ一気に
      await page.keyboard.press("End");
      await settled(page, L("End"));
      await page.keyboard.press("Home");
      await settled(page, L("Home"));
      // 4. 移動中にさらにスクロール（往復）
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(0, i % 2 ? -500 : 700);
        await page.waitForTimeout(90);
      }
      await settled(page, L("往復"));
      // 5. 任意の位置へ
      const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      for (const f of [0.73, 0.21, 0.98, 0.5]) {
        await page.evaluate((y) => scrollTo(0, y), Math.round(H * f));
        await settled(page, L(`位置 ${f}`));
      }
      // 6. 動いている最中に画面の大きさを変える
      await page.mouse.wheel(0, 800);
      await page.waitForTimeout(120);
      await page.setViewportSize({ width: w === 375 ? 1024 : 600, height: 700 });
      await settled(page, L("画面の大きさを変える"));
      await page.setViewportSize({ width: w, height: heights[w] ?? 800 });
      await settled(page, L("画面の大きさを戻す"));
      // 7. 文字の大きさが変わる（足もとが動く）
      await page.evaluate(() => (document.documentElement.style.fontSize = "125%"));
      await settled(page, L("文字を大きく"));
      await page.evaluate(() => (document.documentElement.style.fontSize = ""));
      await settled(page, L("文字を戻す"));
      // 8. 足もとの要素が消える
      await page.evaluate(() => {
        const el = document.querySelector("[data-companion]").getBoundingClientRect();
        document.querySelector("[data-companion]").style.visibility = "hidden";
        const under = document.elementFromPoint(el.left + el.width / 2, el.bottom + 3);
        document.querySelector("[data-companion]").style.visibility = "";
        if (under && under !== document.body && !under.closest("header, footer"))
          under.style.display = "none";
      });
      await settled(page, L("足もとが消える"));
      // 9. 移動中に何度も押す。相棒が動いて押す前に位置がずれ、下のリンクを押すことはある（正しい動き）。
      //    押し始めが相棒の上だったのにページが移ったときだけを不具合とする（記録は移動後も残るよう sessionStorage に）
      await page.evaluate(() => {
        sessionStorage.removeItem("stress-down");
        addEventListener(
          "pointerdown",
          (e) =>
            sessionStorage.setItem(
              "stress-down",
              e.target.closest?.("[data-companion]") ? "buddy" : "other",
            ),
          { capture: true },
        );
      });
      for (let i = 0; i < 5; i++) {
        const b = await page.locator("[data-companion] .body").boundingBox();
        if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        await page.waitForTimeout(30);
        if (!page.url().endsWith(path)) break;
        await page.mouse.wheel(0, 300);
        await page.waitForTimeout(60);
      }
      if (!page.url().endsWith(path)) {
        await page.waitForLoadState();
        const down = await page.evaluate(() => sessionStorage.getItem("stress-down"));
        if (down === "buddy")
          failures.push({ label: L("相棒を押してページが移った"), url: page.url() });
        else console.log(`  （参考）${L(`押す前に相棒が動き、下のリンクを押した（${down}）`)}`);
        await page.goto(BASE + path);
      }
      await settled(page, L("押しながら"));
      // 10. 掴んで運び、放す（投げる・画面の端や外・ヘッダーの上へ）。放したら目指す点へ戻る
      const vh = heights[w] ?? 800;
      for (const [k, [tx, ty, fling]] of [
        [w * 0.8, vh * 0.3, false],
        [w * 0.1, vh * 0.85, true],
        [w * 0.5, 10, false],
        [w - 2, vh * 0.5, true],
        [w * 0.3, vh - 2, false],
      ].entries()) {
        const b = await page.locator("[data-companion] .body").boundingBox();
        if (!b) continue;
        await page.mouse.move(b.x + b.width / 2, b.y + 3);
        await page.mouse.down();
        await page.mouse.move(tx, ty, { steps: fling ? 3 : 10 });
        if (!fling) await page.waitForTimeout(200);
        if (k === 2) await page.mouse.wheel(0, 400);
        await page.mouse.up();
        if (!page.url().endsWith(path)) {
          failures.push({ label: L("掴んで放したらページが移った"), url: page.url() });
          await page.goto(BASE + path);
        }
        await settled(page, L(`掴んで運ぶ ${k + 1}`));
      }
      if (path === "/") {
        // 入口：画面を押して反転させる（相棒は反応するが、動けなくならない）
        for (const [fx, fy] of [
          [0.15, 0.85],
          [0.85, 0.15],
          [0.5, 0.9],
        ]) {
          await page.mouse.click(w * fx, vh * fy);
          await page.waitForTimeout(150);
        }
        await settled(page, L("入口を押す"));
      }
      // 11. 再読み込み（スクロール位置が戻る）
      await page.evaluate(() =>
        scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.6),
      );
      await page.reload();
      await settled(page, L("再読み込み"));
    }

    // ページをまたぐ：ナビを順に（ときどき移動の最中に）押す、戻る・進む
    if (!QUICK && !NO_TOUR) {
      await page.goto(`${BASE}/home`);
      await settled(page, `${w} 巡回の始まり`);
      const order = ["Works", "Activities", "About", "Articles", "History", "Works", "About"];
      for (const [i, name] of order.entries()) {
        await page.mouse.wheel(0, 400 + i * 150);
        await page.waitForTimeout([0, 80, 300, 700][i % 4]);
        const link = page.locator(".site-header").getByRole("link", { name, exact: true });
        if (await link.isVisible()) await link.click();
        else await page.goto(`${BASE}/${name.toLowerCase()}`);
        await settled(page, `${w} 巡回 → ${name}`);
      }
      for (let i = 0; i < 3; i++) {
        await page.goBack();
        await settled(page, `${w} 戻る ${i + 1}`);
      }
      for (let i = 0; i < 2; i++) {
        await page.goForward();
        await settled(page, `${w} 進む ${i + 1}`);
      }
      // ページ内の場所へ一気に移る（About の区切りへのリンク）
      await page.goto(`${BASE}/about`);
      await settled(page, `${w} About`);
      for (const id of ["awards", "skills", "education", "academics", "likes"]) {
        await page.evaluate((id) => (location.hash = id), id);
        await settled(page, `${w} About #${id}`);
        await page.keyboard.press("Home");
      }
      // History の絞り込み（足もとの内容が入れ替わる）
      await page.goto(`${BASE}/history`);
      await settled(page, `${w} History`);
      await page.mouse.wheel(0, 900);
      await settled(page, `${w} History 下へ`);
      await page.getByRole("button", { name: "絞り込む" }).click();
      const dlg = page.getByRole("dialog", { name: "絞り込む" });
      await dlg.getByText("受賞", { exact: false }).first().click();
      await dlg.getByRole("button", { name: "表示する" }).click();
      await settled(page, `${w} 絞り込み`);
      // 詳細ページから一覧へ、カードを押して詳細へ
      await page.goto(`${BASE}/works`);
      await settled(page, `${w} Works`);
      await page.locator("[data-card] a").first().click();
      await settled(page, `${w} カード → 詳細`);
      await page.goBack();
      await settled(page, `${w} 詳細 → 戻る`);
    }
    await ctx.close();
  }
  await browser.close();

  const low = stats.filter((s) => s.ratio < 0.9);
  const avg = stats.reduce((a, s) => a + s.ratio, 0) / (stats.length || 1);
  console.log(`ページ ${PAGES.length} 件 × 幅 ${WIDTHS.join("/")}`);
  if (stats.length)
    console.log(
      `読み進めるあいだ見えていた割合：平均 ${(avg * 100).toFixed(1)}%、最小 ${(Math.min(...stats.map((s) => s.ratio)) * 100).toFixed(0)}%`,
    );
  for (const s of low)
    console.log(`  見えていた割合が低い：${s.label} ${(s.ratio * 100).toFixed(0)}%`);
  console.log(`落ち着かなかった：${failures.length} 件`);
  for (const f of failures) {
    console.log(`  ✘ ${f.label} ${f.url} ${JSON.stringify(f.state)}`);
    if (f.trace) console.log(f.trace.replace(/^/gm, "      "));
  }
  console.log(`ページのエラー：${errors.length} 件`);
  for (const e of errors) console.log(`  ! ${e}`);
  process.exit(failures.length || errors.length ? 1 : 0);
}
run();
