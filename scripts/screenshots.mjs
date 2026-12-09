/**
 * 目視確認用のスクリーンショットを撮る。
 *
 *   pnpm screenshots                      # 既定のページ × 既定の幅（pnpm preview で起動済みのサーバー）
 *   pnpm screenshots --pages /home,/works --widths 375,1280
 *   pnpm screenshots --base https://portfolio.9me.workers.dev
 *   pnpm screenshots --scheme dark       # OS の配色をダークにして撮る（#172）
 *
 * screenshots/full/   ページ全体（幅ごと）
 * screenshots/sheets/ ページ全体を画面の高さで区切って並べた一覧。縮小しても読めるよう、1 枚を確認の単位にする
 * --out で出力先を変えられる。再生成で消すのは、このツールが前回書いたファイルだけ（scripts/screenshot-output.mjs）。
 *
 * ブラウザは毎回新しいコンテキスト（Cookie なし）で開く。
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { samplePages } from "./pages.mjs";
import { openOutput } from "./screenshot-output.mjs";

const { values } = parseArgs({
  options: {
    base: { type: "string", default: "http://127.0.0.1:8787" },
    pages: { type: "string" },
    widths: { type: "string", default: "375,768,1280" },
    out: { type: "string", default: "screenshots" },
    scheme: { type: "string", default: "light" },
  },
});

// `?open` を付けると、閉じた details を開いてから撮る（--pages で指定するとき）
// 代表のページ（一覧と、詳細ページの部品をひととおり通るもの。scripts/pages.mjs）
const DEFAULT_PAGES = samplePages;

const pages = values.pages ? values.pages.split(",") : DEFAULT_PAGES;
const widths = values.widths.split(",").map(Number);
const VIEW_H = 900;
const SHEET_W = 2000;
const ROWS_PER_SHEET = 2;
const out = resolve(values.out);
const DEFAULT_OUT = resolve("screenshots");

try {
  await fetch(values.base);
} catch {
  console.error(
    `${values.base} に接続できません。pnpm build のあと pnpm preview で起動してください。`,
  );
  process.exit(1);
}

const slug = (p) =>
  (p.replace(/[/?&=]+/g, "_").replace(/^_|_$/g, "") || "index").replace(/_open$/, "-open");

// 出力先のフォルダーごとは消さない。前回このツールが書いたファイルだけを消し、利用者のファイルは残す
const output = openOutput(out, { legacy: out === DEFAULT_OUT });
const conflicts = output.conflicts(
  widths.flatMap((width) =>
    pages.flatMap((entry) => [
      { dir: "full", base: `${slug(entry)}@${width}` },
      { dir: "sheets", base: `${slug(entry)}@${width}`, split: true },
    ]),
  ),
);
if (conflicts.length > 0) {
  console.error(
    [
      `${out} に、このツールが書いていない同じ名前のファイルがあります。上書きしないよう中止しました。`,
      ...conflicts.map((f) => `  - ${f}`),
      "移動するか、--out で別の出力先を指定してください。",
    ].join("\n"),
  );
  process.exit(1);
}
if (output.adopted > 0)
  console.log(
    `記録のない前回の出力 ${output.adopted} 枚を、このツールが書いたものとして扱います。`,
  );
const removed = output.clean();
if (removed > 0) console.log(`前回の出力 ${removed} 枚を消しました。`);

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
      colorScheme: values.scheme === "dark" ? "dark" : "light",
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
    output.record(`full/${slug(entry)}@${width}.png`);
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
      const name = `${slug(entry)}@${width}${suffix}.png`;
      const sheet = join(out, "sheets", name);
      await sheetPage.screenshot({ path: sheet, fullPage: true });
      output.record(`sheets/${name}`);
      written.push(sheet);
    }
  }
}

await browser.close();
console.log(`${written.length} 枚の一覧を ${join(out, "sheets")} に保存しました。`);
