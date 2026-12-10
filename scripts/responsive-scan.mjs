/**
 * 想定しうる画面幅（280〜3840px）すべてで、全ページの横のはみ出しを調べる（#221）。
 * 使い方：pnpm build → pnpm preview のあと  node scripts/responsive-scan.mjs [--base URL] [--widths a,b]
 * 調べること：画面の左右からはみ出す要素（相棒・その足場・置いてある物は除く。スクロールする箱の中も除く）と、
 * 中身が箱より 16px を超えて広い要素（overflow が visible のもの。大きな見出しの字の張り出しは除く）。
 */
import { chromium } from "@playwright/test";
import { collectPages } from "./pages.mjs";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const BASE = arg("base", "http://127.0.0.1:8787");
const WIDTHS = arg(
  "widths",
  "280,300,320,340,360,375,390,412,430,480,540,600,640,700,768,800,834,900,960,1024,1100,1180,1280,1366,1440,1536,1680,1920,2560,3840",
)
  .split(",")
  .map(Number);
const pages = collectPages(process.cwd()).allPages.concat(["/404"]);

const browser = await chromium.launch();
const problems = [];
for (const w of WIDTHS) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  for (const path of pages) {
    await page.goto(BASE + path, { waitUntil: "load" });
    const found = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const skip = (el) =>
        el.closest(
          "[data-companion], .buddy-bar, [data-loot], .buddy-spring, .visually-hidden, dialog:not([open]), [popover]:not(:popover-open)",
        );
      const inScroller = (el) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const o = getComputedStyle(p).overflowX;
          if (o !== "visible") return true;
        }
        return false;
      };
      const out = [];
      for (const el of document.querySelectorAll("body *")) {
        if (skip(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const name = `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""}`;
        if ((r.right > vw + 1 || r.left < -1) && !inScroller(el))
          out.push(`はみ出し ${name} ${Math.round(r.left)}〜${Math.round(r.right)}`);
        const cs = getComputedStyle(el);
        // 字の張り出し（大きな見出しの字形）や見出しの印は数えない。16px を超えて広いものだけ
        if (
          cs.overflowX === "visible" &&
          el.scrollWidth > el.clientWidth + 16 &&
          el.clientWidth > 0 &&
          cs.display !== "inline" &&
          !el.closest("h1, [data-buddy]") &&
          !inScroller(el)
        )
          out.push(`中身が箱より広い ${name} ${el.clientWidth}→${el.scrollWidth}`);
      }
      return [...new Set(out)].slice(0, 6);
    });
    if (found.length) problems.push(`${w}px ${path}\n    ${found.join("\n    ")}`);
  }
  await ctx.close();
  process.stdout.write(`${w} `);
}
await browser.close();
console.log(`\n${WIDTHS.length} 幅 × ${pages.length} ページ：問題 ${problems.length} 件`);
for (const p of problems) console.log(p);
