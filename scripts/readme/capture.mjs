/**
 * README の「実際の画面」を撮る。公開中のサイト（既定 https://9me.dev）を、ライト・ダークで撮って WebP にする。
 *   node scripts/readme/capture.mjs [--base http://127.0.0.1:8787] [--only hero|recording]
 * 撮り直すのはサイトの見た目が変わったときだけ。図版（SVG）は build.mjs が書き出す。
 *
 * - hero：PC の Home と、スマホの入口・Home。幅 2 段階（スマホ用と、それ以外）
 * - recording：経路探索の表示を有効にして About（--page で変更）をスクロールする録画（アニメーション WebP）と、止めた 1 コマ
 * 録画の WebP 化には ffmpeg（libwebp_anim）を使う。
 */
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const out = join(root, "docs/readme");
const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : def;
};
const base = arg("--base", "https://9me.dev");
const only = arg("--only", "");
const recPage = arg("--page", "/about");
const PALETTE = {
  light: { line: "#d1d9e0", bg: "#ffffff" },
  dark: { line: "#3d444d", bg: "#0d1117" },
};

const browser = await chromium.launch();

/** ページを開き、入口の演出やキャラクターが落ち着くまで待って撮る */
async function shot(theme, path, viewport, { scale = 2, wait = 3500 } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: theme });
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(wait);
  const png = await page.screenshot();
  await ctx.close();
  return png;
}

/** 画面の画像に、細い線の枠（角は直角。サイトと同じ）を付ける */
async function framed(png, theme, { radius = 0 } = {}) {
  const img = sharp(png);
  const { width, height } = await img.metadata();
  const b = 2;
  const W = width + b * 2;
  const H = height + b * 2;
  const mask = Buffer.from(
    `<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${Math.max(0, radius - b)}" fill="#fff"/></svg>`,
  );
  const inner = await img
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
  const frame = Buffer.from(
    `<svg width="${W}" height="${H}"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="${radius}" fill="${PALETTE[theme].bg}" stroke="${PALETTE[theme].line}" stroke-width="2"/></svg>`,
  );
  return sharp(frame)
    .composite([{ input: inner, left: b, top: b }])
    .png()
    .toBuffer();
}

async function hero() {
  for (const theme of ["light", "dark"]) {
    const desk = await framed(await shot(theme, "/home", { width: 1280, height: 760 }), theme);
    const phoneEntry = await framed(
      await shot(theme, "/", { width: 390, height: 780 }, { scale: 2 }),
      theme,
      { radius: 36 },
    );
    const phoneHome = await framed(
      await shot(theme, "/home", { width: 390, height: 780 }, { scale: 2 }),
      theme,
      { radius: 36 },
    );
    const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

    // PC 用：PC の Home の右下に、スマホの入口を重ねる（表示の幅 838px の 2 倍で作る）
    {
      const W = 1676;
      const dw = Math.round(W * 0.8);
      const d = await sharp(desk).resize({ width: dw }).png().toBuffer();
      const dh = (await sharp(d).metadata()).height;
      const pw = Math.round(W * 0.21);
      const p = await sharp(phoneEntry).resize({ width: pw }).png().toBuffer();
      const ph = (await sharp(p).metadata()).height;
      const H = Math.max(dh + 40, ph);
      await sharp({ create: { width: W, height: H, channels: 4, background: transparent } })
        .composite([
          { input: d, left: 0, top: 0 },
          { input: p, left: W - pw, top: H - ph },
        ])
        .webp({ quality: 82 })
        .toFile(join(out, `hero-compact-${theme}.webp`));
    }
    // スマホ用：入口と Home のスマホの画面を並べる（表示の幅 324px の 2 倍）
    {
      const W = 648;
      const gap = 24;
      const pw = (W - gap) / 2;
      const a = await sharp(phoneEntry).resize({ width: pw }).png().toBuffer();
      const b = await sharp(phoneHome).resize({ width: pw }).png().toBuffer();
      const H = (await sharp(a).metadata()).height;
      await sharp({ create: { width: W, height: H, channels: 4, background: transparent } })
        .composite([
          { input: a, left: 0, top: 0 },
          { input: b, left: pw + gap, top: 0 },
        ])
        .webp({ quality: 82 })
        .toFile(join(out, `hero-narrow-${theme}.webp`));
    }
    console.log(`hero（${theme}）`);
  }
}

/** 録画の版。PC などの画面の幅向け（compact 以上）と、スマホ向け（narrow。スマホの画面を 2 倍の画素で） */
const REC = [
  {
    tier: "compact",
    viewport: { width: 960, height: 600 },
    scale: 1,
    outW: 838,
    quality: 72,
    scroll: [420, 520, -380],
  },
  {
    tier: "narrow",
    viewport: { width: 390, height: 600 },
    scale: 2,
    outW: 486,
    quality: 62,
    scroll: [520, 640, -460],
  },
];

async function recording() {
  for (const rec of REC)
    for (const theme of ["light", "dark"]) {
      const dir = mkdtempSync(join(tmpdir(), "readme-rec-"));
      const { viewport } = rec;
      const ctx = await browser.newContext({
        viewport,
        deviceScaleFactor: rec.scale,
        colorScheme: theme,
      });
      const page = await ctx.newPage();
      await page.goto(base + recPage, { waitUntil: "networkidle" });
      await page.waitForTimeout(3000);
      await page.locator("[data-viz-toggle]").click({ force: true });
      // 録画は「考え方」の節から始める（自己紹介の文は README に載せない）
      await page.evaluate(() => {
        const h = document.getElementById("approach");
        window.scrollTo(0, h ? h.getBoundingClientRect().top + window.scrollY - 76 : 0);
      });
      await page.waitForTimeout(1800);
      // 画面の更新を JPEG のコマとして受け取る（Playwright の録画より画質がよい）。時刻はコマごとに残る
      const cdp = await ctx.newCDPSession(page);
      const frames = [];
      cdp.on("Page.screencastFrame", async (f) => {
        frames.push({ t: f.metadata.timestamp, data: f.data });
        await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", {
        format: "jpeg",
        quality: 92,
        maxWidth: 960,
        maxHeight: 600,
        everyNthFrame: 1,
      });
      await page.waitForTimeout(600);
      // 読み進めるようにスクロールし、キャラクターが経路をたどって追いつくのを待つ
      for (const [dy, pause] of rec.scroll.map((dy, i) => [dy, [2600, 2800, 2600][i]])) {
        const steps = 14;
        for (let i = 0; i < steps; i++) {
          await page.mouse.wheel(0, dy / steps);
          await page.waitForTimeout(28);
        }
        await page.waitForTimeout(pause);
      }
      const tEnd = Date.now() / 1000;
      await cdp.send("Page.stopScreencast");
      await ctx.close();
      // コマを等間隔（12fps）に並べ直す。各時刻に、その時点で最新のコマを使う
      const fps = 12;
      const t0 = frames[0].t;
      const total = Math.min(tEnd, frames.at(-1).t + 2.5) - t0;
      let k = 0;
      const n = Math.floor(total * fps);
      for (let i = 0; i < n; i++) {
        const t = t0 + i / fps;
        while (k + 1 < frames.length && frames[k + 1].t <= t) k++;
        await sharp(Buffer.from(frames[k].data, "base64"))
          .png()
          .toFile(join(dir, `f${String(i).padStart(4, "0")}.png`));
      }
      const webp = join(out, `recording-${rec.tier}-${theme}.webp`);
      execFileSync("ffmpeg", [
        "-y",
        "-loglevel",
        "error",
        "-framerate",
        String(fps),
        "-i",
        join(dir, "f%04d.png"),
        "-vf",
        `scale=${rec.outW}:-1:flags=lanczos`,
        "-c:v",
        "libwebp_anim",
        "-quality",
        String(rec.quality),
        "-compression_level",
        "6",
        "-loop",
        "0",
        webp,
      ]);
      // 動きを減らす設定のための 1 コマ（最初のスクロールのあと、キャラクターが落ち着いた所）
      const still = join(
        dir,
        `f${String(Math.min(n - 1, Math.round(3.4 * fps))).padStart(4, "0")}.png`,
      );
      await sharp(still)
        .resize({ width: rec.outW })
        .webp({ quality: 84 })
        .toFile(join(out, `recording-${rec.tier}-still-${theme}.webp`));
      rmSync(dir, { recursive: true, force: true });
      console.log(`recording（${rec.tier}・${theme}、${frames.length} コマ → ${n} コマ）`);
    }
}

if (!only || only === "hero") await hero();
if (!only || only === "recording") await recording();
await browser.close();
