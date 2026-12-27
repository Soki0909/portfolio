/**
 * README の図。文言・代替テキスト・配置をここにまとめ、build.mjs が幅ごと・配色ごとの SVG を書く。
 */
import { readFileSync } from "node:fs";
import {
  Fig,
  THEMES,
  at,
  buddy,
  col,
  glyphBox,
  jump,
  line,
  logo,
  opposite,
  r,
  thing,
  track,
  widthOf,
} from "./lib.mjs";
import { HEADINGS, TOC } from "./headings.mjs";
import { PARTS, ROWS } from "./parts.mjs";

/* ---------- 題名：文字は同じまま、円の内側だけ配色が替わる ---------- */

function title(w, theme) {
  const small = w < 555;
  const W = small ? w * 0.115 : w * 0.079;
  const u = w / 53.7;
  const top = W * 0.95 + 4 * u;
  const f = new Fig(w, top + 12 * u, theme);
  const c = f.c;
  const inv = { ...c, fg: c.bg, bg: c.fg };
  const [cx, cy, R] = [0.86 * w, f.h * 1.12, 0.565 * w];
  // 文字の上を、k の縦棒から e まで歩いて戻る（字の上端が足場）
  const X = (g) => g * u;
  const hi = top - 4 * u;
  const t = track(
    W,
    [X(1.3), hi],
    [
      { stand: 3 },
      { jump: [X(7.1), top] },
      { stand: 1 },
      { jump: [X(11.2), top] },
      { stand: 0.6 },
      { jump: [X(18.6), top] },
      { stand: 1.2 },
      { jump: [X(22.5), top] },
      { walk: X(34.5) },
      { stand: 0.8 },
      { jump: [X(41), top] },
      { walk: X(46) },
      { stand: 3.5 },
      { walk: X(41) },
      { jump: [X(34.5), top] },
      { walk: X(22.5) },
      { jump: [X(18.6), top] },
      { stand: 0.6 },
      { jump: [X(11.2), top] },
      { stand: 0.4 },
      { jump: [X(7.1), top] },
      { stand: 0.4 },
      { jump: [X(1.3), hi] },
      { stand: 1 },
    ],
  );
  f.css.push(...t.css);
  f.defs.push(`<clipPath id="in"><circle cx="${r(cx)}" cy="${r(cy)}" r="${r(R)}"/></clipPath>`);
  f.add(
    `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(R)}" fill="${c.fg}"/>`,
    logo(0, top, u, c.fg),
    t.wrap(buddy(c, W)),
    `<g clip-path="url(#in)">`,
    logo(0, top, u, c.bg),
    // 円の内側では、キャラクターも同じ境目で色が替わる
    t.wrap(buddy(inv, W)),
    `</g>`,
  );
  return f;
}

/* ---------- 実際の画面：同じページのライトとダーク ---------- */

const shot = (name) =>
  `data:image/webp;base64,${readFileSync(new URL(`./captures/${name}.webp`, import.meta.url)).toString("base64")}`;
function screen(w, theme) {
  const phone = w < 400;
  const kind = phone ? "phone" : "desktop";
  const bar = 40;
  const h = Math.round(phone ? (w * 480) / 390 : w / 2);
  const f = new Fig(w, h + bar, theme);
  // サイトの画面なので、枠と円の外側は GitHub と反対の配色にする
  const outer = opposite(theme);
  const c = THEMES[outer];
  const img = (t) =>
    `<image x="1" y="${bar}" width="${w - 2}" height="${h - 1}" preserveAspectRatio="xMidYMin slice" href="${shot(`works-${kind}-${t}`)}"/>`;
  f.defs.push(
    `<clipPath id="in"><circle cx="${r(w * (phone ? 0.98 : 0.94))}" cy="${bar + (phone ? 30 : 16)}" r="${r(w * (phone ? 0.68 : 0.79))}"/></clipPath>`,
  );
  f.add(
    `<path d="M.5.5H${w - 0.5}V${bar}H.5z" fill="${c.surface}"/>`,
    f.site(() => f.text(16, 25.5, "9me.dev/works", { size: 15, role: "mono" })),
    img(outer),
    `<g clip-path="url(#in)">${img(theme)}</g>`,
    `<path d="M.5.5H${w - 0.5}V${h + bar - 0.5}H.5zM0 ${bar - 0.5}H${w}" fill="none" stroke="${c.rule}"/>`,
  );
  return f;
}

/** 録画の上に付けるアドレスバー。録画と別の図にして、幅が変わっても文字を縮めない */
function recBar(w, theme) {
  const f = new Fig(w, 40, theme, { fluid: true });
  const c = THEMES[opposite(theme)];
  return f.add(
    `<rect x=".75" y=".75" width="100%" height="50" fill="${c.surface}"/>`,
    f.site(() => f.text(16, 25.5, "9me.dev/about", { size: 15, role: "mono" })),
    `<path d="M0 .75H2000M.75 0V40M0 39.5H2000" stroke="${c.rule}" stroke-width="1.5"/>`,
    col(100, `<path d="M-.75 0V40" stroke="${c.rule}" stroke-width="1.5"/>`),
  );
}

/* ---------- ページ構成：1 行が 1 ページ。行ごとに実際のページへのリンク ---------- */

export const PAGES = [
  {
    id: "entrance",
    name: "入口",
    path: "/",
    depth: 0,
    desc: "Open で本編へ。|ほかの場所を|押すと、|ロゴと同じ|部品が|飛び出す",
  },
  {
    id: "home",
    name: "Home",
    path: "/home",
    depth: 1,
    item: "cup",
    desc: "代表作品・|主な実績・|最近の|出来事",
  },
  {
    id: "works",
    name: "Works",
    path: "/works",
    depth: 2,
    item: "box",
    desc: "作品の一覧と|詳細。|担当・|成果・|使用技術・|開発の歩み",
  },
  {
    id: "activities",
    name: "Activities",
    path: "/activities",
    depth: 2,
    item: "flag",
    desc: "イベント運営などの|活動",
  },
  {
    id: "history",
    name: "History",
    path: "/history",
    depth: 2,
    item: "clock",
    desc: "作品と|活動を|年ごとの|時系列で|横断する",
  },
  {
    id: "articles",
    name: "Articles",
    path: "/articles",
    depth: 2,
    item: "paper",
    desc: "記事と|発表",
  },
  {
    id: "about",
    name: "About",
    path: "/about",
    depth: 2,
    desc: "プロフィール、|技術と|使った作品の対応",
  },
];
function wrap(phrases, size, max) {
  const lines = [""];
  for (const p of phrases.split("|")) {
    if (lines.at(-1) && widthOf(lines.at(-1) + p, size, "body") > max) lines.push("");
    lines[lines.length - 1] += p;
  }
  return lines;
}
const pageRow = (p, i) => (w, theme) => {
  const oneLine = w >= 809;
  const step = w < 555 ? 20 : 28;
  const x = p.depth * step;
  const lines = oneLine ? [p.desc.replaceAll("|", "")] : wrap(p.desc, 15, w - x - 4);
  const base = 45;
  const h = oneLine ? 64 : base + 12 + lines.length * 22 + 7;
  const f = new Fig(w, h, theme, { fluid: true });
  const c = f.c;
  const size = 25;
  const end = x + widthOf(p.name, size);
  f.add(
    f.text(x, base, p.name, { size }),
    `<svg x="100%" overflow="visible">${f.text(-1, base, p.path, { size: 14, role: "mono", fill: "muted", anchor: "end" })}</svg>`,
    ...lines.map((l, k) =>
      f.text(oneLine ? 250 : x, oneLine ? base : base + 25 + k * 22, l, { size: 15, role: "body" }),
    ),
    `<line x1="${x}" x2="100%" y1="${h - 0.5}" y2="${h - 0.5}" stroke="${p.depth < 2 ? c.fg : c.rule}"/>`,
  );
  // 持ち物は、サイトと同じく最後の文字の上に置いてある
  const g = glyphBox(p.name.at(-1), size);
  const gx = end - widthOf(p.name.at(-1), size) + (g.left + g.right) / 2;
  if (p.item) f.add(at(gx, base - g.top - 3.5, thing(c, p.item, p.item === "flag" ? 38 : 48)));
  if (p.id === "about")
    // 眼鏡は体にかけるものなので、About だけは本人が立つ
    f.add(at(gx, base - g.top, buddy(c, 40, { item: "glasses" })));
  // 親の行から下りてくる線
  if (p.depth) {
    const px = (p.depth - 1) * step + 5.5;
    const last = i === PAGES.length - 1;
    f.add(
      `<path d="M${px} 0V${last ? base - 8.5 : h}M${px} ${base - 8.5}H${x - 7}" fill="none" stroke="${c.rule}"/>`,
    );
  }
  return f;
};

/* ---------- 結び：円が広がりきった画面。サイトの入口と同じ Open ---------- */

function open(w, theme) {
  const small = w < 555;
  const f = new Fig(w, small ? 176 : 196, theme);
  const c = f.c;
  const inv = { ...c, fg: c.bg, bg: c.fg };
  const u = small ? 4.4 : w < 800 ? 6 : 7.4;
  const pad = small ? 22 : 40;
  const top = small ? 56 : 82;
  f.add(`<rect width="${w}" height="${f.h}" fill="${c.fg}"/>`, logo(pad, top, u, c.bg));
  const bw = small ? 128 : 150;
  const bh = 46;
  const bx = w - pad - bw;
  const by = small ? top + 10 * u + 14 - (w < 400 ? 0 : 44) : top + 10 * u - bh;
  f.add(
    `<rect x="${r(bx + 0.75)}" y="${r(by + 0.75)}" width="${bw - 1.5}" height="${bh - 1.5}" fill="none" stroke="${c.bg}" stroke-width="1.5"/>`,
    `<rect x="${r(bx + 24)}" y="${r(by + 18)}" width="10" height="10" fill="${c.bg}"/>`,
    f.text(bx + 48, by + 28.5, "OPEN", { size: 15.5, role: "mono", fill: "bg", tracking: 3 }),
    at(bx + bw - 26, by, buddy(inv, small ? 46 : 54, { wave: true, eyes: "happy" })),
  );
  // 締めも 1 つの節として、前を見出しと同じくらい空ける
  const space = small ? 72 : 96;
  f.out = [at(0, space, f.out.join(""))];
  f.h += space;
  return f;
}

/* ---------- 一覧 ---------- */

const T4 = { narrow: 324, compact: 460, mid: 620, "": 838 };
/** README-text.md での、画面の説明 */
const caption = (kind, alt) => `> ${kind}：${alt}。`;
const HOME =
  "9me.dev の実際の画面。PC で開いた Home（ロゴ、所属、眼鏡のイラスト、主な実績の一覧）と、スマートフォンで開いた入口（ロゴと OPEN のボタン）";
const ROUTE =
  "9me.dev の録画。経路探索の表示を出して About をスクロールすると、目標帯が画面の中ほどに示され、キャラクターが青い線の経路に沿って、文字や罫線の上を行き先まで跳び移る";
const SCREEN =
  "実際の Works のページ（9me.dev/works）。円の内側と外側でライトとダークが入れ替わっているが、文章・見出し・配置は同じ";
const pageAlt = (p) => `${p.name}（${p.path}）：${p.desc.replaceAll("|", "")}`;
export const FIGURES = {
  ...PARTS,
  ...TOC(ROWS),
  title: {
    draw: title,
    tiers: { narrow: 324, "": 838 },
    alt: "kume のポートフォリオ",
    text: "kume のポートフォリオ",
    borrow: "stretch",
  },
  ...Object.fromEntries(
    Object.entries(HEADINGS).map(([k, h]) => [
      k,
      { draw: h.draw, tiers: ROWS, alt: h.text, text: h.text },
    ]),
  ),
  // 撮った画面（capture.mjs）。ファイルは docs/readme/ にある
  home: {
    alt: HOME,
    text: caption("画像", HOME.replace("Home", "[Home](https://9me.dev/home)")),
    borrow: "stretch",
    href: "https://9me.dev/home",
  },
  "rec-bar": {
    draw: recBar,
    tiers: { "": 324 },
    decorative: true,
    text: "", // アドレスは録画の説明に書く
  },
  "route-rec": {
    alt: ROUTE,
    text: caption("録画（9me.dev/about）", ROUTE),
    borrow: "stretch",
  },
  screen: {
    draw: screen,
    tiers: T4,
    alt: SCREEN,
    text: caption("画像", SCREEN),
  },
  ...Object.fromEntries(
    PAGES.map((p, i) => [
      `page-${p.id}`,
      {
        draw: pageRow(p, i),
        tiers: ROWS,
        alt: pageAlt(p),
        text: `${"  ".repeat(p.depth)}- [${p.name}](https://9me.dev${p.path})（\`${p.path}\`）：${p.desc.replaceAll("|", "")}`,
        href: `https://9me.dev${p.path}`,
      },
    ]),
  ),
  open: {
    draw: open,
    tiers: T4,
    alt: "9me.dev を開く",
    text: "[9me.dev を開く](https://9me.dev)",
    href: "https://9me.dev",
  },
};
