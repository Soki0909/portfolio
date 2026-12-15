/**
 * README の図版を書き出し、README.md の図の <picture> を組み直す。
 *   node scripts/readme/build.mjs          書き出す
 *   node scripts/readme/build.mjs --check  書き出した結果と README が最新かを確かめる（変更があれば失敗）
 *
 * README.md の中の <!-- figure:名前 --> 〜 <!-- /figure --> の間を、図の <picture> で置き換える。
 * 文章は README.md に直接書く。図の中身（文字・配置・動き）は heads.mjs と figures.mjs で直す。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HEADS, heading, title } from "./heads.mjs";
import { FIGURES } from "./figures.mjs";
import { TIERS, pictureMarkup } from "./lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = join(root, "docs/readme");
const rel = "docs/readme";
const check = process.argv.includes("--check");

/** 書き出すファイル（パス → 中身）と、README に入れる図の <picture> */
const files = new Map();
const blocks = new Map();
const themes = ["light", "dark"];

files.set("hide.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"/>\n`);

// 作品名の見出し：スマホ（2 行）と、それ以外（1 行）
for (const theme of themes) {
  files.set(`title-narrow-${theme}.svg`, title("narrow", theme).svg);
  files.set(`title-compact-${theme}.svg`, title("compact", theme).svg);
}
blocks.set(
  "title",
  pictureMarkup(`${rel}/title`, "久米 蒼輝のポートフォリオ", ["narrow", "compact"], {
    width: null,
  }).replace(/<img /g, '<img align="absbottom" '),
);

// 節の見出し：どの画面の幅でも原寸。ライトとダークだけ
for (const h of HEADS) {
  for (const theme of themes) files.set(`head-${h.key}-${theme}.svg`, heading(h, theme).svg);
  blocks.set(
    `head-${h.key}`,
    `<a id="${h.key}"></a><picture><source media="(prefers-color-scheme: dark)" srcset="${rel}/head-${h.key}-dark.svg"><img src="${rel}/head-${h.key}-light.svg" align="absbottom" alt="${h.title}"></picture>`,
  );
}

// 図：ライト・ダーク × 画面の幅の 4 段階
for (const f of FIGURES) {
  const tiers = f.tiers ?? TIERS.map((t) => t.key);
  for (const t of TIERS.filter((x) => tiers.includes(x.key)))
    for (const theme of themes) files.set(`${f.key}${t.suffix}-${theme}.svg`, f.draw(t, theme).svg);
  let markup = pictureMarkup(`${rel}/${f.key}`, f.alt, tiers);
  if (f.href) markup = `<a href="${f.href}">${markup}</a>`;
  blocks.set(f.key, markup);
}

// 実際の画面（scripts/readme/capture.mjs が撮る WebP）。スマホ用とそれ以外の 2 段階
blocks.set(
  "hero",
  pictureMarkup(
    `${rel}/hero`,
    "サイトの画面。PC の Home（ロゴ、所属、眼鏡のイラスト、主な実績の一覧）と、スマートフォンの入口（ロゴの上にキャラクター）",
    ["narrow", "compact"],
    { ext: "webp" },
  ),
);
// 経路探索の録画。スマホ用とそれ以外の 2 段階。動きを減らす設定では、止めた 1 コマを出す
const hide = `${rel}/hide.svg`;
const recAlt =
  "サイトの録画。経路探索の表示を有効にして About をスクロールすると、文章の各行や罫線の上に測った足場の線が引かれ、キャラクターが経路をたどって画面の中ほどへ移動する";
const recPicture = (tier, still, hideMedia, alt) =>
  `<picture><source media="${hideMedia}" srcset="${hide}" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="${rel}/recording-${tier}${still}-dark.webp"><img src="${rel}/recording-${tier}${still}-light.webp" width="100%" alt="${alt}"></picture>`;
blocks.set(
  "recording",
  [
    recPicture("narrow", "", "(prefers-reduced-motion: reduce), (min-width: 481px)", recAlt),
    recPicture(
      "narrow",
      "-still",
      "(prefers-reduced-motion: no-preference), (min-width: 481px)",
      "",
    ),
    recPicture("compact", "", "(prefers-reduced-motion: reduce), (max-width: 480px)", ""),
    recPicture(
      "compact",
      "-still",
      "(prefers-reduced-motion: no-preference), (max-width: 480px)",
      "",
    ),
  ].join(""),
);

// README の図を組み直す
const readmePath = join(root, "README.md");
const readme = readFileSync(readmePath, "utf8");
const used = new Set();
const next = readme.replace(
  /(<h[12]>)?(<!-- figure:([\w-]+) -->)[\s\S]*?(<!-- \/figure -->)/g,
  (all, heading, open, name, close) => {
    if (!blocks.has(name)) throw new Error(`README.md の図「${name}」は作っていない`);
    used.add(name);
    // 見出しの中の図は詰めて書き、単独の図は Prettier と同じく開始の印の後に空行を入れる
    return `${heading ?? ""}${open}\n${heading ? "" : "\n"}${blocks.get(name)}\n${close}`;
  },
);
const unused = [...blocks.keys()].filter((k) => !used.has(k));
if (unused.length) console.warn(`README.md で使っていない図：${unused.join(", ")}`);

let stale = [];
if (check) {
  for (const [name, body] of files) {
    const p = join(outDir, name);
    if (!existsSync(p) || readFileSync(p, "utf8") !== body) stale.push(`${rel}/${name}`);
  }
  const extra = existsSync(outDir)
    ? readdirSync(outDir).filter((n) => n.endsWith(".svg") && !files.has(n))
    : [];
  stale.push(...extra.map((n) => `${rel}/${n}（使っていない）`));
  if (next !== readme) stale.push("README.md");
  if (stale.length) {
    console.error(
      `README の図版が最新ではない。node scripts/readme/build.mjs を実行する：\n${stale.join("\n")}`,
    );
    process.exit(1);
  }
  console.log(`README の図版は最新（${files.size} ファイル）`);
} else {
  mkdirSync(outDir, { recursive: true });
  for (const [name, body] of files) writeFileSync(join(outDir, name), body);
  writeFileSync(readmePath, next);
  console.log(`${files.size} ファイルを ${rel}/ に書き出した`);
}
