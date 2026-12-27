/**
 * README.md の図の <picture> を、書き出したファイルと設定（代替テキスト・リンク）から組む。
 * <!-- github-readme-svg:名前 --> 〜 <!-- /github-readme-svg --> の間を置き換える。
 *
 * 幅の版と配色は別々の <source> に分ける（配色を固定した読者には GitHub が media を書き換えるため）。
 * 見せない版は hide.svg で消す。範囲は画面の幅で、本文欄が 324・400・555・809px になる所で切り替わる。
 */
const INF = 100000;
const TIERS = [
  { suffix: "-narrow", views: [[0, 389]] },
  { suffix: "-phone", views: [[390, 480]] },
  {
    suffix: "-compact",
    views: [
      [481, 667],
      [768, 931],
    ],
  },
  {
    suffix: "-mid",
    views: [
      [668, 767],
      [932, 1265],
    ],
  },
  { suffix: "", views: [[1266, INF]] },
];
const HIDE = "docs/readme/hide.svg";

const media = (list) =>
  list
    .map(([a, b]) =>
      a <= 0
        ? `(max-width: ${b}px)`
        : b >= INF
          ? `(min-width: ${a}px)`
          : `(min-width: ${a}px) and (max-width: ${b}px)`,
    )
    .join(", ");
/** 範囲の外側 */
function outside(views) {
  const out = [];
  let from = 0;
  for (const [a, b] of [...views].sort((p, q) => p[0] - q[0])) {
    if (a > from) out.push([from, a - 1]);
    from = Math.max(from, b + 1);
  }
  if (from < INF) out.push([from, INF]);
  return out;
}
const escAttr = (s) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** 1 つの図。files は「docs/readme/ のファイル名 → 中身（SVG）か null（画像）」 */
export function picture(name, { alt = "", href, borrow }, files) {
  const file = (suffix, theme, still = "") =>
    [".svg", ".webp"].map((e) => `${name}${suffix}${still}-${theme}${e}`).find((f) => files.has(f));
  const own = TIERS.map((t) => (file(t.suffix, "light") ? t.suffix : undefined));
  const groups = [];
  TIERS.forEach((t, i) => {
    // その幅の版がなければ、近い小さい版、なければ近い大きい版を使う
    const suffix =
      own[i] ??
      own.slice(0, i).findLast((s) => s !== undefined) ??
      own.slice(i).find((s) => s !== undefined);
    if (suffix === undefined) throw new Error(`図のファイルがない：${name}`);
    const light = file(suffix, "light");
    const head = files.get(light)?.match(/<svg\b[^>]*>/)?.[0] ?? "";
    const fluid = /\swidth="100%"/.test(head) && !/viewBox/.test(head);
    const width =
      fluid || (own[i] === undefined ? borrow === "stretch" : i < TIERS.length - 1) ? "100%" : null;
    const height = fluid ? head.match(/\sheight="([^"]+)"/)[1] : null;
    const last = groups.at(-1);
    if (last && last.light === light && last.width === width) last.views.push(...t.views);
    else
      groups.push({
        light,
        dark: file(suffix, "dark"),
        still: [file(suffix, "light", "-still"), file(suffix, "dark", "-still")],
        width,
        height,
        views: [...t.views],
      });
  });
  const out = [];
  // 代替テキストは 1 つの版にだけ付ける（隠した版も読み上げられるため）。画像が読めないときに
  // PC の幅でも文字が出るように、いちばん広い版に付ける
  let named = false;
  const add = (g, light, dark, motion) => {
    const main = !named && g === groups.at(-1);
    named ||= main;
    const conds = [motion && `(prefers-reduced-motion: ${motion})`, media(outside(g.views))]
      .filter(Boolean)
      .join(", ");
    const p =
      `<picture>${conds && `<source media="${conds}" srcset="${HIDE}" width="0" height="0">`}` +
      `<source media="(prefers-color-scheme: dark)" srcset="docs/readme/${dark}">` +
      `<img src="docs/readme/${light}"${g.width ? ` width="${g.width}"` : ""}${g.height ? ` height="${g.height}"` : ""}` +
      ` align="absbottom" alt="${main ? escAttr(alt) : ""}"></picture>`;
    out.push(href ? `<a href="${href}">${p}</a>` : p);
  };
  for (const g of groups) {
    if (g.still[0]) {
      add(g, g.light, g.dark, "reduce");
      add(g, ...g.still, "no-preference");
    } else add(g, g.light, g.dark);
  }
  return out.join("");
}

export const fill = (readme, figures, files) =>
  readme.replace(
    /<!-- github-readme-svg:([\w-]+) -->[\s\S]*?<!-- \/github-readme-svg -->/g,
    (_, name) => {
      if (!figures[name]) throw new Error(`README にある図が figures.mjs にない：${name}`);
      return `<!-- github-readme-svg:${name} -->\n${picture(name, figures[name], files)}\n<!-- /github-readme-svg -->`;
    },
  );
