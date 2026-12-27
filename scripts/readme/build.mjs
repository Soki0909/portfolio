/**
 * README の図を作る：docs/readme/*.svg、README.md の図の <picture>、文字だけの README-text.md、
 * github-readme-svg.config.json。
 *   pnpm readme         書き出す
 *   pnpm readme:check   書き出した結果が最新かを確かめる（違いがあれば失敗。CI で走る）
 * SVG と <picture> は手で直さず、figures.mjs などを変えて作り直す。
 * 実際の画面（*.webp）は capture.mjs が撮る。ここでは作らない。
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { format } from "prettier";
import { FIGURES } from "./figures.mjs";
import { fill } from "./picture.mjs";
import { missingWords, textEdition } from "./text.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const dir = `${root}docs/readme/`;
const check = process.argv.includes("--check");
mkdirSync(dir, { recursive: true });

/** docs/readme/ のファイル → 中身。画像（撮ったもの）は null */
const files = new Map([
  ["hide.svg", '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"></svg>\n'],
]);
for (const f of readdirSync(dir)) if (f.endsWith(".webp")) files.set(f, null);
for (const [name, fig] of Object.entries(FIGURES))
  if (fig.draw)
    for (const [tier, w] of Object.entries(fig.tiers))
      for (const theme of ["light", "dark"])
        files.set(`${name}${tier && `-${tier}`}-${theme}.svg`, await fig.draw(w, theme).svg());

const figures = Object.fromEntries(
  Object.entries(FIGURES).map(([k, { alt, href, borrow, decorative }]) => [
    k,
    {
      ...(decorative ? { decorative } : { alt }),
      ...(href && { href }),
      ...(borrow && { borrow }),
    },
  ]),
);
const lf = (s) => s.replace(/\r\n/g, "\n");
const readme = lf(readFileSync(`${root}README.md`, "utf8"));
const text = await format(textEdition(readme, FIGURES), { parser: "markdown", printWidth: 100 });
const missing = missingWords(text, FIGURES, files);
if (missing.length)
  throw new Error(`図の文字が README-text.md にない（図の text に足す）：${missing.join("、")}`);
const want = new Map([
  ["README.md", fill(readme, figures, files)],
  ["README-text.md", text],
  [
    "github-readme-svg.config.json",
    await format(
      JSON.stringify({
        page: "repo",
        textLinks: false,
        assets: "docs/readme",
        tiers: [
          { id: "narrow", from: 0, drawn: 324, suffix: "-narrow" },
          // 390px 以上のスマホ（本文欄 324px）。from はスクロールバーの 15px を引いた値
          { id: "phone", from: 309, drawn: 324, suffix: "-phone" },
          { id: "compact", from: 400, drawn: 460, suffix: "-compact" },
          { id: "mid", from: 555, drawn: 620, suffix: "-mid" },
          { id: "wide", from: 809, drawn: 838, suffix: "" },
        ],
        figures,
      }),
      { parser: "json", printWidth: 100 },
    ),
  ],
]);
for (const [f, body] of files) if (body !== null) want.set(`docs/readme/${f}`, body);

const extra = readdirSync(dir).filter((f) => f.endsWith(".svg") && !files.has(f));
if (check) {
  const read = (f) => {
    try {
      return lf(readFileSync(root + f, "utf8"));
    } catch {
      return null;
    }
  };
  const stale = [...want].filter(([f, body]) => read(f) !== body).map(([f]) => f);
  for (const f of [...stale, ...extra.map((e) => `docs/readme/${e}（使っていない）`)])
    console.error(`最新ではない：${f}`);
  if (stale.length + extra.length) {
    console.error("pnpm readme で作り直してください");
    process.exit(1);
  }
  console.log(`README の図は最新（${files.size} ファイル）`);
} else {
  for (const f of extra) rmSync(dir + f);
  for (const [f, body] of want) writeFileSync(root + f, body);
  const kb = [...files.values()].reduce((n, s) => n + (s?.length ?? 0), 0) / 1024;
  console.log(`SVG ${Math.round(kb)} KB`);
}
