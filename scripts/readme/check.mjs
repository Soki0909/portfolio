/**
 * README の図の確認（スキルの検査では見ないところ）。
 * - 明暗の差：GitHub のライト・ダーク・ダーク（淡）の背景と、図の面の上で比を計算する
 * - 文字の収まり：本文の書体を幅の広いもの（Noto Sans JP）に替えて描き、はみ出しと重なりを調べる
 *   node scripts/readme/check.mjs
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { FIGURES } from "./figures.mjs";
import { THEMES } from "./lib.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
let bad = 0;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c) => {
  const [r, g, b] = c.map((v) =>
    (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (a, b, t) => rgb(a).map((v, i) => v * t + rgb(b)[i] * (1 - t));
const PAGES = { light: ["#ffffff"], dark: ["#0d1117", "#212830"] };
for (const [theme, c] of Object.entries(THEMES)) {
  const on = (name, fg, bg, min) => {
    const v = ratio(rgb(fg), bg);
    if (v < min) bad++;
    console.log(`${v < min ? "NG" : "ok"} ${theme} ${name} ${v.toFixed(2)}（${min} 以上）`);
  };
  for (const page of PAGES[theme]) {
    on(`文字 / ${page}`, c.fg, rgb(page), 4.5);
    on(`補助の文字 / ${page}`, c.muted, rgb(page), 4.5);
    on(`線 / ${page}`, c.rule, rgb(page), 3);
    on(`経路 / ${page}`, c.path, rgb(page), 3);
    on(`行き先 / ${page}`, c.goal, rgb(page), 3);
    on(`範囲の端 / ${page}`, c.predict, rgb(page), 3);
    on(`文字 / 範囲（${page}）`, c.fg, mix(c.predict, page, 0.13), 4.5);
    on(`行き先 / 範囲（${page}）`, c.goal, mix(c.predict, page, 0.13), 3);
  }
  on("反転した面の文字", c.bg, rgb(c.fg), 4.5);
  on("画面の枠の文字", c.fg, rgb(c.surface), 4.5);
}

const wide = readFileSync(
  `${root}node_modules/@expo-google-fonts/noto-sans-jp/400Regular/NotoSansJP_400Regular.ttf`,
).toString("base64");
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1000, height: 700 },
  reducedMotion: "reduce",
});
await page.setContent(
  `<style>@font-face{font-family:Wide;src:url(data:font/ttf;base64,${wide})}body{margin:0}</style><div id="a"></div><p style="font-family:Wide">あ</p>`,
);
const dir = `${root}docs/readme/`;
let n = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith("-light.svg"))) {
  const name = Object.keys(FIGURES)
    .filter((k) => FIGURES[k].draw && file.startsWith(`${k}-`))
    .at(-1);
  const tier = file.slice(name.length + 1, -"-light.svg".length + 0) || "";
  const w = FIGURES[name].tiers[tier.replace(/^-/, "")] || undefined;
  const svg = readFileSync(dir + file, "utf8").replace(
    /svg\{font-family:/,
    "svg{font-family:Wide,",
  );
  const issues = await page.evaluate(
    async ({ svg, w }) => {
      const a = document.getElementById("a");
      a.style.width = w ? `${w}px` : "";
      a.innerHTML = svg;
      await document.fonts.ready;
      await new Promise((ok) => setTimeout(ok, 30));
      await document.fonts.ready;
      const box = a.firstElementChild.getBoundingClientRect();
      // キャラクターの ♪ などは、同じ所に時間をずらして出るので数えない
      const t = [...a.querySelectorAll("text:not(.b-emote)")].map((e) => [
        e.textContent,
        e.getBoundingClientRect(),
      ]);
      const out = [];
      // 行の箱の下 2 割は字形の外なので、下のはみ出しには数えない
      t.forEach(([s, b], i) => {
        if (
          b.left < box.left - 1 ||
          b.right > box.right + 1 ||
          b.bottom - b.height * 0.2 > box.bottom + 2
        )
          out.push(`はみ出し「${s}」`);
        for (const [s2, b2] of t.slice(i + 1)) {
          // 行の箱は字形より上下に大きいので、上下は 3 割ずつ内側で比べる
          const cut = (r) => [r.top + r.height * 0.3, r.bottom - r.height * 0.3];
          const [p, q] = [cut(b), cut(b2)];
          if (b.left < b2.right - 1 && b2.left < b.right - 1 && p[0] < q[1] && q[0] < p[1])
            out.push(`重なり「${s}」「${s2}」`);
        }
      });
      return out;
    },
    { svg, w },
  );
  n++;
  for (const i of issues) {
    bad++;
    console.log(`NG ${file} ${i}`);
  }
}
await browser.close();
console.log(`文字の収まり：${n} 枚を確認。問題 ${bad} 件`);
process.exitCode = bad ? 1 : 0;
