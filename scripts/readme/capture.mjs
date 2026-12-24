/**
 * README に載せる実際の画面を撮り直す。サイトの見た目や動きを変えたときだけ実行する。
 *   node scripts/readme/capture.mjs [--base https://9me.dev] [--only home|works|route]
 *
 * - home：Home と入口。docs/readme/home-*.webp
 * - works：Works のライト・ダーク。scripts/readme/captures/（build.mjs が図に埋め込む）
 * - route：経路探索の表示を出して About をスクロールする録画（アニメーション WebP）と、
 *   動きを減らす設定のための 1 コマ。docs/readme/route-rec-*.webp。ffmpeg（libwebp_anim）を使う
 *
 * docs/readme/ のファイル名の light・dark は、GitHub の配色。README の要素と見分けられるように、
 * 中の画面は反対の配色にする（works は build.mjs が反対にして埋め込む）。
 * README に本名を載せないので、録画は About の「考え方」の節から始める（自己紹介の節は映さない）。
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { Fig, THEMES as COLORS, opposite } from "./lib.mjs";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const base = arg("base", "https://9me.dev");
const only = arg("only", "");
const captures = fileURLToPath(new URL("./captures/", import.meta.url));
const docs = fileURLToPath(new URL("../../docs/readme/", import.meta.url));
mkdirSync(captures, { recursive: true });

const browser = await chromium.launch();
const THEMES = ["light", "dark"];

async function open(path, { width, height, theme, scale = 2, still = true }) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    colorScheme: theme,
    // キャラクターは見出しの上の決まった位置に立つ（動きを減らす設定）。明暗で同じ場面になる
    reducedMotion: still ? "reduce" : "no-preference",
  });
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(still ? 800 : 3000);
  return page;
}

/* ---------- Works ---------- */

async function works() {
  for (const [name, width, height, px] of [
    ["phone", 390, 480, 648],
    ["desktop", 1280, 640, 1400],
  ])
    for (const theme of THEMES) {
      const page = await open("/works", { width, height, theme });
      await sharp(await page.screenshot())
        .resize({ width: px })
        .webp({ quality: 78 })
        .toFile(`${captures}works-${name}-${theme}.webp`);
      await page.close();
    }
}

/* ---------- Home と入口：アドレスバーの付いた枠に入れて並べる ---------- */

const BAR = 40;
/** 画面 1 つ。x・y・w は表示の px、h は画面の高さ */
async function framed(f, { x, y, w, h, png, url }) {
  const c = f.c;
  const src = await sharp(png)
    .resize({ width: Math.round(w * 2) })
    .png()
    .toBuffer();
  f.add(
    `<g transform="translate(${x} ${y})"><path d="M0 0H${w}V${h + BAR}H0z" fill="${c.surface}"/>`,
    f.text(14, 25.5, url, { size: 15, role: "mono" }),
    `<svg y="${BAR}" width="${w}" height="${h}"><image width="${w}" href="data:image/png;base64,${src.toString("base64")}"/></svg>`,
    `<path d="M.75.75H${w - 0.75}V${h + BAR - 0.75}H.75zM0 ${BAR - 0.5}H${w}" fill="none" stroke="${c.rule}" stroke-width="1.5"/></g>`,
  );
}
async function home() {
  for (const theme of THEMES) {
    const shots = {};
    for (const [key, path, width, height] of [
      ["desk", "/home", 1280, 800],
      ["phone", "/home", 390, 780],
      ["entry", "/", 390, 780],
    ]) {
      const page = await open(path, { width, height, theme });
      shots[key] = await page.screenshot();
      await page.close();
    }
    for (const [tier, w] of [
      ["-narrow", 324],
      ["-mid", 620],
      ["", 838],
    ]) {
      let f;
      if (w === 324) {
        // スマホ：入口と Home のスマホの画面を並べる
        const pw = 154;
        const ph = 288;
        f = new Fig(w, ph + BAR, theme);
        await framed(f, { x: 0, y: 0, w: pw, h: ph, png: shots.entry, url: "9me.dev" });
        await framed(f, { x: w - pw, y: 0, w: pw, h: ph, png: shots.phone, url: "9me.dev/home" });
      } else {
        // PC の Home の右下に、スマホの入口を重ねる
        const dw = Math.round(w * 0.84);
        const dh = Math.round((dw * 800) / 1280);
        const pw = Math.round(w * 0.2);
        const ph = Math.round(pw * 1.75);
        const H = dh + BAR + 28;
        f = new Fig(w, H, theme);
        await framed(f, { x: 0, y: 0, w: dw, h: dh, png: shots.desk, url: "9me.dev/home" });
        await framed(f, {
          x: w - pw,
          y: H - ph - BAR,
          w: pw,
          h: ph,
          png: shots.entry,
          url: "9me.dev",
        });
      }
      const page = await browser.newPage({
        viewport: { width: w, height: Math.ceil(f.h) },
        deviceScaleFactor: 2,
      });
      await page.setContent(`<style>body{margin:0}svg{display:block}</style>${await f.svg()}`);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await sharp(await page.screenshot({ omitBackground: true }))
        .webp({ quality: 82 })
        .toFile(`${docs}home${tier}-${opposite(theme)}.webp`);
      await page.close();
    }
  }
}

/* ---------- 経路探索の録画 ---------- */

const FPS = 12;
/** 版。スクロールは [量, そのあと待つ時間（ミリ秒）] */
const REC = [
  {
    tier: "compact",
    width: 960,
    height: 560,
    scale: 1,
    px: 838,
    quality: 70,
    scroll: [
      [420, 1900],
      [520, 2900],
      [-380, 1900],
    ],
  },
  {
    tier: "narrow",
    width: 390,
    height: 540,
    scale: 2,
    px: 520,
    quality: 60,
    scroll: [
      [420, 1800],
      [520, 2000],
      [-400, 2100],
    ],
  },
];
/** 経路の色の画素の数。止めた 1 コマには、選んだ経路がいちばんよく見えている所を使う */
async function pathPixels(png, theme) {
  const c = [1, 3, 5].map((i) => parseInt(COLORS[theme].path.slice(i, i + 2), 16));
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (let i = 0; i < data.length; i += info.channels)
    if (c.every((v, k) => Math.abs(data[i + k] - v) < 24)) n++;
  return n;
}
async function route() {
  for (const rec of REC)
    for (const theme of THEMES) {
      const dir = mkdtempSync(join(tmpdir(), "readme-rec-"));
      const page = await open("/about", { ...rec, theme, still: false });
      await page.locator("[data-viz-toggle]").click({ force: true });
      await page.mouse.move(rec.width - 20, rec.height * 0.3);
      await page.evaluate(() => {
        const h = document.getElementById("approach");
        if (!h) throw new Error("About に「考え方」の節（#approach）がない");
        scrollTo(0, h.getBoundingClientRect().top + scrollY - 76);
      });
      await page.waitForTimeout(2600);
      // 画面の更新を 1 コマずつ受け取る。時刻はコマごとに残る
      const cdp = await page.context().newCDPSession(page);
      const frames = [];
      cdp.on("Page.screencastFrame", async (f) => {
        frames.push({ t: f.metadata.timestamp, data: f.data });
        await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, everyNthFrame: 1 });
      await page.waitForTimeout(500);
      for (const [dy, pause] of rec.scroll) {
        for (let i = 0; i < 14; i++) {
          await page.mouse.wheel(0, dy / 14);
          await page.waitForTimeout(28);
        }
        await page.waitForTimeout(pause);
      }
      const end = Date.now() / 1000;
      await cdp.send("Page.stopScreencast");
      await page.close();
      // 等間隔に並べ直す。各時刻に、その時点でいちばん新しいコマを使う
      const t0 = frames[0].t;
      const n = Math.floor((end - t0) * FPS);
      const file = (i) => join(dir, `f${String(i).padStart(4, "0")}.png`);
      // 上はアドレスバーの図（rec-bar）につながるので、枠は左右と下だけ
      const h = Math.round((rec.px * rec.height) / rec.width);
      const b = rec.px / (rec.tier === "narrow" ? 324 : 838);
      const frame = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${rec.px}" height="${h}"><path d="M${b * 0.75} 0V${h - b * 0.75}H${rec.px - b * 0.75}V0" fill="none" stroke="${COLORS[theme].rule}" stroke-width="${b * 1.5}"/></svg>`,
      );
      let k = 0;
      let best = [-1, 0];
      for (let i = 0; i < n; i++) {
        while (k + 1 < frames.length && frames[k + 1].t <= t0 + i / FPS) k++;
        await sharp(Buffer.from(frames[k].data, "base64"))
          .resize(rec.px, h)
          .composite([{ input: frame }])
          .toFile(file(i));
        const seen = await pathPixels(file(i), theme);
        if (seen > best[0]) best = [seen, i];
      }
      const out = `${docs}route-rec-${rec.tier}`;
      execFileSync("ffmpeg", [
        ...["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "f%04d.png")],
        ...["-c:v", "libwebp_anim", "-quality", String(rec.quality), "-compression_level", "6"],
        ...["-loop", "0", `${out}-${opposite(theme)}.webp`],
      ]);
      await sharp(file(best[1]))
        .webp({ quality: 84 })
        .toFile(`${out}-still-${opposite(theme)}.webp`);
      if (process.env.KEEP_FRAMES) console.log(dir);
      else rmSync(dir, { recursive: true, force: true });
      console.log(`${rec.tier} ${theme}：${frames.length} コマ → ${n} コマ`);
    }
}

for (const [name, run] of Object.entries({ works, home, route }))
  if (!only || only === name) await run();
await browser.close();
