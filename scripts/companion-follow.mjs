/**
 * 相棒がゆっくりのスクロールについて来られるかを測る（#217）。
 * 使い方：pnpm build → pnpm preview のあと  node scripts/companion-follow.mjs [--base URL] [--pages /a,/b] [--widths 375,1280]
 * 場面：ホイールで少しずつ（120px を 1.2 秒おき）・一定の速さ（毎秒 250px）・少しだけ動かして止める（200px を 1 回）。
 * 測る値：画面（ヘッダーの下〜下端）に体が見えていた割合、行き過ぎて戻った回数
 * （自分で画面の 15% 以上下りて、3 秒以内に 10% 以上戻る）、50ms を超える処理の数。
 */
import { chromium } from "@playwright/test";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const BASE = arg("base", "http://127.0.0.1:8787");
const PAGES = arg("pages", "/home,/about,/works/4dx-home,/history").split(",");
const WIDTHS = arg("widths", "375,1280").split(",").map(Number);

const sample = (page) =>
  page.evaluate(() => {
    const el = document.querySelector("[data-companion]");
    const r = el.getBoundingClientRect();
    const head = document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0;
    return {
      top: r.top,
      bottom: r.bottom,
      head,
      h: innerHeight,
      doc: r.bottom + scrollY,
      t: performance.now(),
      intent: window.__buddy?.state().intent,
      sy: scrollY,
    };
  });

const b = await chromium.launch();
const rows = [];
for (const w of WIDTHS)
  for (const path of PAGES) {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 600 ? 760 : 800 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__long = 0;
      new PerformanceObserver((l) => (window.__long += l.getEntries().length)).observe({
        type: "longtask",
        buffered: false,
      });
    });
    await page.goto(BASE + path + "?buddy-debug");
    await page.mouse.move(w / 2, 300);
    await page.waitForTimeout(3500);
    const scenes = {
      wheel: async () => {
        for (let i = 0; i < 10; i++) {
          await page.mouse.wheel(0, 120);
          await page.waitForTimeout(1200);
        }
      },
      steady: async () => {
        for (let i = 0; i < 60; i++) {
          await page.evaluate(() => scrollBy(0, 12.5));
          await page.waitForTimeout(50);
        }
        await page.waitForTimeout(1500);
      },
      nudge: async () => {
        for (let k = 0; k < 4; k++) {
          await page.mouse.wheel(0, 200);
          await page.waitForTimeout(2500);
        }
      },
      up: async () => {
        for (let i = 0; i < 8; i++) {
          await page.mouse.wheel(0, -120);
          await page.waitForTimeout(1200);
        }
      },
    };
    for (const [name, act] of Object.entries(scenes)) {
      await page.evaluate(() => (window.__long = 0));
      const pts = [];
      let on = true;
      const rec = (async () => {
        while (on) {
          pts.push(await sample(page).catch(() => null));
          await page.waitForTimeout(50);
        }
      })();
      await act();
      on = false;
      await rec;
      const ok = pts.filter(Boolean);
      const vis = ok.filter((p) => p.bottom > p.head && p.top < p.h).length / ok.length;
      // 行き過ぎて戻る：自分の動き（ページ上の位置）で、画面の 15% 以上下りたあと 3 秒以内に 10% 以上上がる
      let over = 0;
      for (let i = 0; i < ok.length; i++) {
        let lo = ok[i].doc;
        for (let j = i + 1; j < ok.length && ok[j].t - ok[i].t < 3000; j++) {
          lo = Math.max(lo, ok[j].doc);
          if (lo - ok[i].doc > ok[i].h * 0.15 && lo - ok[j].doc > ok[i].h * 0.1) {
            over++;
            if (process.argv.includes("--why")) {
              const seq = ok
                .slice(Math.max(0, i - 10), j + 1)
                .map(
                  (p) => `${Math.round(p.doc)}:${Math.round(p.sy)}:${(p.intent ?? "").slice(0, 6)}`,
                )
                .filter((s, k, a) => s !== a[k - 1]);
              console.log(
                w,
                path,
                name,
                Math.round(ok[i].doc),
                "→",
                Math.round(lo),
                "→",
                Math.round(ok[j].doc),
                seq.join(" / "),
              );
            }
            i = j;
            break;
          }
        }
      }
      rows.push({
        w,
        path,
        name,
        vis: Math.round(vis * 100),
        over,
        long: await page.evaluate(() => window.__long),
      });
    }
    await ctx.close();
  }
await b.close();
console.table(rows);
const avg = rows.reduce((a, r) => a + r.vis, 0) / rows.length;
console.log(
  `平均の見えていた割合 ${avg.toFixed(1)}%、行き過ぎて戻った回数 ${rows.reduce((a, r) => a + r.over, 0)}、長い処理 ${rows.reduce((a, r) => a + r.long, 0)}`,
);
