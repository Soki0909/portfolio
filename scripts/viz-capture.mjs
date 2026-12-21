/**
 * 経路探索の表示（scripts/companion-viz.ts）を撮る（#372）。改善の前後を比べ、動きの途中を見るため。
 * 使い方：pnpm build → pnpm preview のあと
 *   node scripts/viz-capture.mjs [--base URL] [--out DIR] [--pages /about,/works] [--widths 390,1280]
 *     [--themes light,dark] [--frames 8] [--panel]
 * 場面ごとに 1 枚ずつ（開いた直後・ゆっくり下へ・速く下へ・急に止めた直後・上へ戻す・止まって 2.5 秒）と、
 * 速く下へスクロールする途中のコマ（--frames 枚、150ms おき）を撮り、場面ごとに 1 枚の一覧画像へ並べる。
 * スマホ幅（〜600px）は iPhone 相当（タッチ・3 倍の解像度）で開く。
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const BASE = arg("base", "http://127.0.0.1:8787");
const OUT = arg("out", "screenshots/viz");
const PAGES = arg("pages", "/about,/works").split(",");
const WIDTHS = arg("widths", "390,1280").split(",").map(Number);
const THEMES = arg("themes", "light,dark").split(",");
const FRAMES = Number(arg("frames", "8"));
/** 操作部（凡例・しくみ・内部の値）だけを撮る */
const PANEL = process.argv.includes("--panel");
mkdirSync(OUT, { recursive: true });

const sheet = async (files, cols, file) => {
  const metas = await Promise.all(files.map((f) => sharp(f).metadata()));
  const w = Math.round(metas[0].width / 2);
  const h = Math.round(metas[0].height / 2);
  const rows = Math.ceil(files.length / cols);
  const tiles = await Promise.all(files.map((f) => sharp(f).resize(w, h).toBuffer()));
  await sharp({
    create: {
      width: cols * w + (cols - 1) * 8,
      height: rows * h + (rows - 1) * 8,
      channels: 3,
      background: "#888",
    },
  })
    .composite(
      tiles.map((input, i) => ({
        input,
        left: (i % cols) * (w + 8),
        top: Math.floor(i / cols) * (h + 8),
      })),
    )
    .png()
    .toFile(file);
};

const browser = await chromium.launch();
for (const width of WIDTHS)
  for (const theme of THEMES)
    for (const path of PAGES) {
      const mobile = width < 600;
      const ctx = await browser.newContext({
        viewport: { width, height: mobile ? 844 : 820 },
        deviceScaleFactor: mobile ? 2 : 1,
        isMobile: mobile,
        hasTouch: mobile,
      });
      await ctx.addInitScript((t) => {
        localStorage.setItem("kume-buddy-viz", "1");
        localStorage.setItem("kume-theme", t);
      }, theme);
      const page = await ctx.newPage();
      const name = `${path.replace(/\//g, "_") || "_root"}-${width}-${theme}`;
      const shots = [];
      const shot = async (label) => {
        const f = join(OUT, `${name}-${shots.length}-${label}.png`);
        await page.screenshot({ path: f });
        shots.push(f);
      };
      const scroll = async (dy, ms) => {
        const n = Math.max(1, Math.round(ms / 16));
        for (let i = 0; i < n; i++) {
          await page.evaluate((d) => scrollBy(0, d), dy / n);
          await page.waitForTimeout(16);
        }
      };
      await page.goto(BASE + path);
      await page.waitForTimeout(3500);
      if (PANEL) {
        // 操作部：凡例・しくみ・内部の値
        const hud = page.locator(".buddy-viz-hud");
        await hud.getByRole("button", { name: "凡例" }).click();
        await page.waitForTimeout(400);
        await shot("legend");
        await hud.getByRole("button", { name: "しくみ" }).click();
        await page.waitForTimeout(400);
        await shot("how");
        await hud.getByText("内部の値も表示").click();
        await hud.getByRole("button", { name: "しくみ" }).click();
        await page.waitForTimeout(400);
        await scroll(400, 800);
        await page.waitForTimeout(1200);
        await shot("detail");
        await hud.getByRole("button", { name: "凡例" }).click();
        await page.waitForTimeout(400);
        await shot("detail-legend");
        await sheet(shots, 4, join(OUT, `panel-${name}.png`));
        await ctx.close();
        console.log(name);
        continue;
      }
      await shot("open");
      await scroll(500, 2000);
      await shot("slow");
      await page.waitForTimeout(1500);
      // 速く下へ：途中のコマ
      const frames = [];
      for (let i = 0; i < FRAMES; i++) {
        await scroll(260, 150);
        const f = join(OUT, `${name}-fast-${i}.png`);
        await page.screenshot({ path: f });
        frames.push(f);
      }
      await shot("stop");
      await page.waitForTimeout(600);
      await shot("stop+0.6s");
      await scroll(-700, 700);
      await shot("reverse");
      await page.waitForTimeout(2500);
      await shot("rest");
      await sheet(shots, 3, join(OUT, `sheet-${name}.png`));
      await sheet(frames, 4, join(OUT, `sheet-${name}-fast.png`));
      await ctx.close();
      console.log(name);
    }
await browser.close();
