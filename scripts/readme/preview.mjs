/**
 * 手元の README を、github.com の本文欄に差し込んで撮る（push せずに、GitHub での見え方を確かめる）。
 *   node scripts/readme/preview.mjs --widths 390,1280 --themes light,dark --wait 1.5 --out <フォルダ>
 * 画面の外の SVG は動きが止まるので、全部の図を同じ時刻で撮るには --height 9000 のように縦に長くする。
 *
 * README は GitHub の API（gh api markdown）で HTML にし、図は手元の docs/readme/ から読み込ませる。
 * --wait は表示してから撮るまでの秒数（図の動きを止めて撮るなら --reduced-motion）。
 * --clip は本文欄の上端からの範囲（"0,1200" のように px）。
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? def : process.argv[i + 1];
};
const widths = arg("widths", "390,1280").split(",").map(Number);
const themes = arg("themes", "light,dark").split(",");
const wait = Number(arg("wait", "1.5"));
const out = arg("out", join(root, "screenshots/readme"));
const reduced = process.argv.includes("--reduced-motion");
const clip = arg("clip", null)?.split(",").map(Number);

let html = execFileSync(
  "gh",
  [
    "api",
    "markdown",
    "-f",
    "mode=gfm",
    "-f",
    "context=Soki0909/portfolio",
    "-F",
    "text=@README.md",
  ],
  { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
);
// 図を手元のファイルに差し替える（data URL）
const cache = new Map();
const dataUrl = (p) => {
  if (!cache.has(p)) {
    const buf = readFileSync(join(root, p));
    const type = p.endsWith(".svg") ? "image/svg+xml" : "image/webp";
    cache.set(p, `data:${type};base64,${buf.toString("base64")}`);
  }
  return cache.get(p);
};
// API の gfm モードは、コメントと同じく段落の中の改行を <br> にする。github.com のファイル表示では
// 改行は空白なので、改行から生まれた <br> を外す（README に書いた <br> は残る）。
// markdown モードは画像を <a> で包み、<a> の中の <picture> が崩れるので使わない
html = html.replace(/<br>\n/g, "\n");
html = html.replace(/(src|srcset)="([^"]*docs\/readme\/[^"]+)"/g, (all, attr, url) => {
  const p = url.slice(url.indexOf("docs/readme/"));
  return `${attr}="${dataUrl(p)}"`;
});

mkdirSync(out, { recursive: true });
const browser = await chromium.launch(reduced ? { args: ["--force-prefers-reduced-motion"] } : {});
for (const theme of themes) {
  for (const w of widths) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: Number(arg("height", "900")) },
      colorScheme: theme,
      locale: "ja-JP",
      // ページの media（<source> の選択）にはこちらが効き、SVG の中にはブラウザの引数が効く
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    const page = await ctx.newPage();
    await page.goto("https://github.com/Soki0909/portfolio", { waitUntil: "load", timeout: 60000 });
    await page.evaluate((h) => {
      const art = document.querySelector("article.markdown-body");
      art.innerHTML = h;
    }, html);
    await page.waitForFunction(() =>
      [...document.querySelectorAll("article.markdown-body img")].every((i) => i.complete),
    );
    await page.waitForTimeout(wait * 1000);
    const art = page.locator("article.markdown-body").first();
    const path = join(out, `${theme}-${String(w).padStart(4, "0")}.png`);
    if (clip) {
      const box = await art.boundingBox();
      await page.screenshot({
        path,
        fullPage: true,
        clip: { x: box.x, y: box.y + clip[0], width: box.width, height: clip[1] - clip[0] },
      });
    } else await art.screenshot({ path });
    console.log(path);
    await ctx.close();
  }
}
await browser.close();
