/**
 * 目視確認用のスクリーンショットを撮る。
 *
 *   pnpm screenshots                      # 既定のページ × 既定の幅（pnpm preview で起動済みのサーバー）
 *   pnpm screenshots --pages /home,/works --widths 375,1280
 *   pnpm screenshots --base https://portfolio.9me.workers.dev
 *
 * screenshots/full/   ページ全体（幅ごと）
 * screenshots/sheets/ ページ全体を画面の高さで区切って並べた一覧。縮小しても読めるよう、1 枚を確認の単位にする
 *
 * ブラウザは毎回新しいコンテキスト（Cookie なし）で開く。
 */
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

const { values } = parseArgs({
  options: {
    base: { type: "string", default: "http://127.0.0.1:8787" },
    pages: { type: "string" },
    widths: { type: "string", default: "375,768,1280" },
    out: { type: "string", default: "screenshots" },
  },
});

// `?open` を付けると、閉じた details（スマホの期間チャートなど）を開いてから撮る
const DEFAULT_PAGES = [
  "/",
  "/home",
  "/works",
  "/works/recooplay",
  "/works/screact",
  "/activities",
  "/activities/hackit-2026",
  "/about",
  "/articles",
  "/history",
  "/history?range=2026&open",
  "/no-such-page",
];

const pages = values.pages ? values.pages.split(",") : DEFAULT_PAGES;
const widths = values.widths.split(",").map(Number);
const VIEW_H = 900;
const SHEET_W = 2000;
const ROWS_PER_SHEET = 2;
const out = resolve(values.out);

try {
  await fetch(values.base);
} catch {
  console.error(
    `${values.base} に接続できません。pnpm build のあと pnpm preview で起動してください。`,
  );
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "full"), { recursive: true });
mkdirSync(join(out, "sheets"), { recursive: true });

const slug = (p) =>
  (p.replace(/[/?&=]+/g, "_").replace(/^_|_$/g, "") || "index").replace(/_open$/, "-open");

const browser = await chromium.launch();
const sheetCtx = await browser.newContext({ viewport: { width: SHEET_W, height: 800 } });
const sheetPage = await sheetCtx.newPage();
const written = [];

for (const width of widths) {
  for (const entry of pages) {
    const open = /[?&]open\b/.test(entry);
    const path = entry.replace(/[?&]open\b/, "").replace(/\?$/, "");
    const ctx = await browser.newContext({
      viewport: { width, height: VIEW_H },
      isMobile: width < 768,
      hasTouch: width < 768,
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    await page.goto(new URL(path, values.base).href, { waitUntil: "networkidle" });
    if (open)
      await page.evaluate(() =>
        document.querySelectorAll("details").forEach((d) => (d.open = true)),
      );
    await page.evaluate(() => document.fonts.ready);
    // 画面に入ってから現れる要素（data-reveal）を、読者がスクロールしたときと同じ状態にする
    await page.evaluate(async () => {
      const step = Math.max(200, innerHeight * 0.6);
      for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      scrollTo(0, 0);
    });
    await page.waitForTimeout(1600);
    await page.evaluate(() =>
      // 繰り返す動き（入口の合図の明滅など）は終わらないので待たない
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {})),
      ),
    );
    const file = join(out, "full", `${slug(entry)}@${width}.png`);
    await page.screenshot({ path: file, fullPage: true });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await ctx.close();

    // 画面の高さごとに区切り、横に並べる（区切りの境目が分かるよう番号を付ける）
    // 1 枚は 2 段まで。縦に長いページは複数枚に分け、縮小で文字が読めなくなるのを防ぐ
    const perRow = Math.max(1, Math.floor(SHEET_W / (width + 16)));
    const perSheet = perRow * ROWS_PER_SHEET;
    const tiles = Math.ceil(height / VIEW_H);
    const sheets = Math.ceil(tiles / perSheet);
    const src = `data:image/png;base64,${readFileSync(file).toString("base64")}`;
    for (let n = 0; n < sheets; n++) {
      const cells = Array.from({ length: Math.min(perSheet, tiles - n * perSheet) }, (_, k) => {
        const i = n * perSheet + k;
        const h = Math.min(VIEW_H, height - i * VIEW_H);
        return `<figure><figcaption>${i + 1}/${tiles}</figcaption><div style="width:${width}px;height:${h}px;background-position:0 ${-i * VIEW_H}px"></div></figure>`;
      }).join("");
      await sheetPage.setContent(`<!doctype html><style>
        body{margin:0;padding:8px;font:14px system-ui;background:#888}
        h1{font-size:16px;margin:0 0 8px;color:#fff}
        .grid{display:grid;grid-template-columns:repeat(${perRow},${width}px);gap:16px;align-items:start}
        figure{margin:0} figcaption{color:#fff} figure div{outline:1px solid #000;background:url(${src}) no-repeat}
      </style><h1>${entry} @ ${width}px（${height}px）${sheets > 1 ? ` ${n + 1}/${sheets}` : ""}</h1><div class="grid">${cells}</div>`);
      const suffix = sheets > 1 ? `-${n + 1}` : "";
      const sheet = join(out, "sheets", `${slug(entry)}@${width}${suffix}.png`);
      await sheetPage.screenshot({ path: sheet, fullPage: true });
      written.push(sheet);
    }
  }
}

await browser.close();
console.log(`${written.length} 枚の一覧を ${join(out, "sheets")} に保存しました。`);
