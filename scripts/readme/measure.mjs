/**
 * README の図に使う字の幅を、GitHub と同じフォント指定でブラウザに測らせ、metrics.json に書き出す。
 *   node scripts/readme/measure.mjs
 *
 * 図は等倍で表示し、文字を本文と同じ大きさで描く。折り返し・枠の大きさ・キャラクターの足場の位置は、
 * この表の字の幅から決める。build.mjs はブラウザを使わず、この表だけを読む（CI でも同じ結果になる）。
 * 図に新しい字を足したら、このスクリプトを実行し直す（足りない字があると build.mjs が知らせる）。
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { FONT_MONO, FONT_SANS } from "./fonts.mjs";

const here = dirname(fileURLToPath(import.meta.url));

// 測る字：ASCII の印字できる字と、図の原稿（scripts/readme/*.mjs）とキャラクターの台詞（src/data/companion.ts）に出てくるすべての字
const chars = new Set();
for (let c = 0x20; c < 0x7f; c++) chars.add(String.fromCharCode(c));
const sources = [
  ...readdirSync(here)
    .filter((n) => n.endsWith(".mjs"))
    .map((n) => join(here, n)),
  join(here, "../../src/data/companion.ts"),
];
for (const f of sources)
  for (const ch of readFileSync(f, "utf8")) if (ch.codePointAt(0) >= 0x20) chars.add(ch);
const list = [...chars].sort();

const browser = await chromium.launch();
const page = await browser.newPage({ locale: "ja-JP" });
await page.setContent(`<!doctype html><html lang="en"><body></body></html>`);
const fonts = {
  sans400: `400 100px ${FONT_SANS}`,
  sans600: `600 100px ${FONT_SANS}`,
  mono: `400 100px ${FONT_MONO}`,
};
const out = await page.evaluate(
  ([list, fonts]) => {
    const ctx = document.createElement("canvas").getContext("2d");
    const res = {};
    for (const [key, font] of Object.entries(fonts)) {
      ctx.font = font;
      res[key] = Object.fromEntries(
        list.map((ch) => [ch, Math.round(ctx.measureText(ch).width * 100) / 10000]),
      );
    }
    return res;
  },
  [list, fonts],
);
await browser.close();

writeFileSync(join(here, "metrics.json"), `${JSON.stringify(out, null, 0)}\n`);
console.log(`${list.length} 字の幅を scripts/readme/metrics.json に書き出した`);
