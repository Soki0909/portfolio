/**
 * README の図版を書き出し、README.md の図の <picture> を組み直す。
 *   node scripts/readme/build.mjs          書き出す
 *   node scripts/readme/build.mjs --check  書き出した結果と README が最新かを確かめる（変更があれば失敗）
 *
 * README.md の中の <!-- figure:名前 --> 〜 <!-- /figure --> の間を、図の <picture> で置き換える。
 * 文章は README.md に直接書く。図の中身（文字・配置・動き）は heads.mjs と figures.mjs で直す。
 * 字の幅は metrics.json（measure.mjs が測る）から読む。足りない字があれば失敗する。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FIGURES } from "./figures.mjs";
import { HEADS, TITLE, heading, title } from "./heads.mjs";
import { TIERS, esc, hideMediaForTiers, missingChars, pictureMarkup } from "./lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = join(root, "docs/readme");
const rel = "docs/readme";
const check = process.argv.includes("--check");

/** 書き出すファイル（名前 → 中身）と、README に入れる図の <picture> */
const files = new Map();
const blocks = new Map();
const themes = ["light", "dark"];

files.set("hide.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"/>\n`);

/**
 * 版ごとに描き、中身が同じになった隣り合う版を 1 枚にまとめる。
 * 返り値は <picture> の組（{ suffix, tiers }）。組が 1 つなら名前に幅を付けない
 */
function render(key, draw) {
  const out = [];
  for (const t of TIERS) {
    const d = draw(t, "light");
    const light = d.svg;
    const last = out.at(-1);
    if (last && last.light === light) last.tiers.push(t.key);
    else
      out.push({
        t,
        tiers: [t.key],
        light,
        dark: draw(t, "dark").svg,
        fluid: !!d.fluid,
        h: Math.ceil(d.h),
      });
  }
  for (const g of out) {
    g.suffix = out.length === 1 ? "" : g.t.suffix;
    files.set(`${key}${g.suffix}-light.svg`, g.light);
    files.set(`${key}${g.suffix}-dark.svg`, g.dark);
  }
  return out;
}

// 作品名の見出し
blocks.set(
  "title",
  pictureMarkup(
    `${rel}/title`,
    TITLE,
    render("title", (t, theme) => title(t, theme)),
  ),
);

// 節の見出し：どの画面の幅でも等倍。ライトとダークだけ
for (const h of HEADS) {
  for (const theme of themes) files.set(`head-${h.key}-${theme}.svg`, heading(h, theme).svg);
  blocks.set(
    `head-${h.key}`,
    `<a id="${h.key}"></a><picture><source media="(prefers-color-scheme: dark)" srcset="${rel}/head-${h.key}-dark.svg"><img src="${rel}/head-${h.key}-light.svg" align="absbottom" alt="${h.title}"></picture>`,
  );
}

// 図
const linked = (href, markup) => (href ? `<a href="${href}">${markup}</a>` : markup);
for (const f of FIGURES) {
  const groups = render(f.key, f.draw);
  blocks.set(f.key, linked(f.href, pictureMarkup(`${rel}/${f.key}`, f.alt, groups)));
}
// リンクの行は 1 つの段落に改行で並べる（本文の行と同じ 24px の行になる）
const join_ = (prefix) =>
  FIGURES.filter((f) => f.key.startsWith(prefix))
    .map((f) => blocks.get(f.key))
    .join("<br>\n");
blocks.set("links", join_("link-"));
blocks.set("docs", join_("doc-"));

// 実際の画面（scripts/readme/capture.mjs が撮る WebP）。本文欄の幅に合わせて縮める。
// スマホ用（本文欄 400px 未満）とそれ以外の 2 段階
const narrowTiers = TIERS.filter((t) => t.w < 400).map((t) => t.key);
const wideTiers = TIERS.filter((t) => t.w >= 400).map((t) => t.key);
blocks.set(
  "hero",
  pictureMarkup(
    `${rel}/hero`,
    "9me.dev の画面。PC のブラウザで開いた Home（ロゴ、所属、眼鏡のイラスト、主な実績の一覧）と、スマートフォンで開いた入口（ロゴの上にキャラクター）",
    [
      { suffix: "-narrow", tiers: narrowTiers },
      { suffix: "-compact", tiers: wideTiers },
    ],
    { ext: "webp", align: null, width: "100%" },
  ),
);
// 経路探索の録画。動きを減らす設定では、止めた 1 コマを出す
const hide = `${rel}/hide.svg`;
const recAlt =
  "9me.dev の録画。経路探索の表示を有効にして About をスクロールすると、文章の各行や罫線の上に測った足場の線が引かれ、キャラクターが経路をたどって画面の中ほどへ移動する";
const recPicture = (tier, still, hideMedia, alt) =>
  `<picture><source media="${hideMedia}" srcset="${hide}" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="${rel}/recording-${tier}${still}-dark.webp"><img src="${rel}/recording-${tier}${still}-light.webp" width="100%" alt="${esc(alt)}"></picture>`;
blocks.set(
  "recording",
  [
    recPicture(
      "narrow",
      "",
      `(prefers-reduced-motion: reduce), ${hideMediaForTiers(narrowTiers)}`,
      recAlt,
    ),
    recPicture(
      "narrow",
      "-still",
      `(prefers-reduced-motion: no-preference), ${hideMediaForTiers(narrowTiers)}`,
      "",
    ),
    recPicture(
      "compact",
      "",
      `(prefers-reduced-motion: reduce), ${hideMediaForTiers(wideTiers)}`,
      "",
    ),
    recPicture(
      "compact",
      "-still",
      `(prefers-reduced-motion: no-preference), ${hideMediaForTiers(wideTiers)}`,
      "",
    ),
  ].join(""),
);

if (missingChars.size) {
  console.error(
    `metrics.json にない字がある。node scripts/readme/measure.mjs を実行する：${[...missingChars].join("")}`,
  );
  process.exit(1);
}

// README の図を組み直す
const readmePath = join(root, "README.md");
const readme = readFileSync(readmePath, "utf8");
const used = new Set();
const next = readme.replace(
  /(<h[12]>)?(<!-- figure:([\w-]+) -->)[\s\S]*?(<!-- \/figure -->)/g,
  (all, headingTag, open, name, close) => {
    if (!blocks.has(name)) throw new Error(`README.md の図「${name}」は作っていない`);
    used.add(name);
    // 見出しの中の図は詰めて書き、単独の図は Prettier と同じく開始の印の後に空行を入れる
    return `${headingTag ?? ""}${open}\n${headingTag ? "" : "\n"}${blocks.get(name)}\n${close}`;
  },
);
const parts = new Set(FIGURES.filter((f) => /^(link|doc)-/.test(f.key)).map((f) => f.key));
const unused = [...blocks.keys()].filter((k) => !used.has(k) && !parts.has(k));
if (unused.length) console.warn(`README.md で使っていない図：${unused.join(", ")}`);

const stale = [];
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
  // 使わなくなった SVG を消す
  for (const n of readdirSync(outDir))
    if (n.endsWith(".svg") && !files.has(n)) rmSync(join(outDir, n));
  for (const [name, body] of files) writeFileSync(join(outDir, name), body);
  writeFileSync(readmePath, next);
  console.log(`${files.size} ファイルを ${rel}/ に書き出した`);
}
