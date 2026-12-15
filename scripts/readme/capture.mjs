/**
 * README の「実際の画面」を撮る。公開中のサイト（既定 https://9me.dev）を、ライト・ダークで撮って WebP にする。
 *   node scripts/readme/capture.mjs [--base http://127.0.0.1:8787] [--only hero|recording]
 * 撮り直すのはサイトの見た目が変わったときだけ。図版（SVG）は build.mjs が書き出す。
 *
 * - hero：PC の Home と、スマホの入口・Home。幅 2 段階（スマホ用と、それ以外）
 * どれもブラウザの窓（アドレスバーに URL）で包み、README の図（Markdown と同じ見た目の SVG）と区別する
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

const CHROME = {
  light: { bar: "#f6f8fa", line: "#d1d9e0", muted: "#59636e", page: "#ffffff" },
  dark: { bar: "#151b23", line: "#3d444d", muted: "#9198a1", page: "#0d1117" },
};

/**
 * 画面の画像を、ブラウザの窓（アドレスバーに URL）で包む。README の図（Markdown と同じ見た目の SVG）と
 * 取り違えないよう、実際のサイトを撮ったものだと一目で分かる形にする。
 * png はでき上がりの画素の幅にそろえてから渡す。u は表示の 1px が何画素か。
 * kind：desktop（上に丸 3 つとアドレスバー）、phone（角の丸い本体と、上にアドレスバー）
 */
async function browserFrame(png, theme, url, { kind = "desktop", u = 2 } = {}) {
  const c = CHROME[theme];
  const { width, height } = await sharp(png).metadata();
  const b = Math.round(1 * u);
  const bar = Math.round((kind === "phone" ? 36 : 32) * u);
  const R = Math.round((kind === "phone" ? 20 : 8) * u);
  const W = width + b * 2;
  const H = height + bar + b * 2;
  const f = (n) => Math.round(n * u * 100) / 100;
  let chrome = "";
  if (kind === "desktop") {
    for (let i = 0; i < 3; i++)
      chrome += `<circle cx="${f(16 + i * 15)}" cy="${f(16)}" r="${f(4.5)}" fill="${c.line}"/>`;
    const pw = Math.min(W * 0.5, f(320));
    chrome += `<rect x="${(W - pw) / 2}" y="${f(6)}" width="${pw}" height="${f(20)}" rx="${f(10)}" fill="${c.page}" stroke="${c.line}" stroke-width="${b}"/>`;
    chrome += `<text x="${W / 2}" y="${f(20)}" font-size="${f(11.5)}" text-anchor="middle" fill="${c.muted}" font-family="Segoe UI, Helvetica, Arial, sans-serif">${url}</text>`;
  } else {
    const m = f(10);
    chrome += `<rect x="${m}" y="${f(7)}" width="${W - m * 2}" height="${f(22)}" rx="${f(11)}" fill="${c.page}" stroke="${c.line}" stroke-width="${b}"/>`;
    chrome += `<text x="${W / 2}" y="${f(22)}" font-size="${f(11.5)}" text-anchor="middle" fill="${c.muted}" font-family="Segoe UI, Helvetica, Arial, sans-serif">${url}</text>`;
  }
  const frame = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<defs><clipPath id="o"><rect x="0" y="0" width="${W}" height="${H}" rx="${R}"/></clipPath></defs>
<g clip-path="url(#o)"><rect width="${W}" height="${H}" fill="${c.bar}"/>${chrome}<rect y="${bar + b - b}" width="${W}" height="${b}" fill="${c.line}"/></g>
<rect x="${b / 2}" y="${b / 2}" width="${W - b}" height="${H - b}" rx="${R}" fill="none" stroke="${c.line}" stroke-width="${b}"/>
</svg>`,
  );
  // 画面の下の角を、窓の角に合わせて丸める
  const mask = Buffer.from(
    `<svg width="${width}" height="${height}"><rect y="${-R}" width="${width}" height="${height + R}" rx="${Math.max(0, R - b)}" fill="#fff"/></svg>`,
  );
  const inner = await sharp(png)
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
  return sharp(frame)
    .composite([{ input: inner, left: b, top: bar + b }])
    .png()
    .toBuffer();
}

/** 画面の画像を幅 w の画素にする */
const fit = async (png, w) =>
  sharp(png)
    .resize({ width: Math.round(w) })
    .png()
    .toBuffer();

async function hero() {
  for (const theme of ["light", "dark"]) {
    const desk = await shot(theme, "/home", { width: 1280, height: 760 });
    const phoneEntry = await shot(theme, "/", { width: 390, height: 780 }, { scale: 2 });
    const phoneHome = await shot(theme, "/home", { width: 390, height: 780 }, { scale: 2 });
    const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

    // PC 用：PC の Home の右下に、スマホの入口を重ねる（表示の幅 838px の 2 倍で作る）
    {
      const W = 1676;
      const u = 2;
      const d = await browserFrame(await fit(desk, W * 0.8 - 2 * u), theme, "9me.dev/home", { u });
      const dh = (await sharp(d).metadata()).height;
      const pw = Math.round(W * 0.22);
      const p = await browserFrame(await fit(phoneEntry, pw - 2 * u), theme, "9me.dev", {
        kind: "phone",
        u,
      });
      const ph = (await sharp(p).metadata()).height;
      const H = Math.max(dh + 48 * u, ph);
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
      const u = 2;
      const gap = 16 * u;
      const pw = (W - gap) / 2;
      const a = await browserFrame(await fit(phoneEntry, pw - 2 * u), theme, "9me.dev", {
        kind: "phone",
        u,
      });
      const b = await browserFrame(await fit(phoneHome, pw - 2 * u), theme, "9me.dev/home", {
        kind: "phone",
        u,
      });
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
    u: 1,
    kind: "desktop",
    still: 0.85,
    quality: 72,
    scroll: [420, 520, -380],
  },
  {
    tier: "narrow",
    viewport: { width: 390, height: 600 },
    scale: 2,
    outW: 486,
    u: 1.5,
    kind: "phone",
    still: 3.4,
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
      const cache = new Map();
      const n = Math.floor(total * fps);
      for (let i = 0; i < n; i++) {
        const t = t0 + i / fps;
        while (k + 1 < frames.length && frames[k + 1].t <= t) k++;
        if (!cache.has(k))
          cache.set(
            k,
            await browserFrame(
              await fit(Buffer.from(frames[k].data, "base64"), rec.outW - 2 * Math.round(rec.u)),
              theme,
              `9me.dev${recPage}`,
              { kind: rec.kind, u: rec.u },
            ),
          );
        await sharp(cache.get(k)).toFile(join(dir, `f${String(i).padStart(4, "0")}.png`));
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
      // 動きを減らす設定のための 1 コマ（キャラクターと経路が見えている所。版ごとに rec.still 秒）
      const still = join(
        dir,
        `f${String(Math.min(n - 1, Math.round(rec.still * fps))).padStart(4, "0")}.png`,
      );
      await sharp(still)
        .webp({ quality: 84 })
        .toFile(join(out, `recording-${rec.tier}-still-${theme}.webp`));
      rmSync(dir, { recursive: true, force: true });
      console.log(`recording（${rec.tier}・${theme}、${frames.length} コマ → ${n} コマ）`);
    }
}

if (!only || only === "hero") await hero();
if (!only || only === "recording") await recording();
await browser.close();
