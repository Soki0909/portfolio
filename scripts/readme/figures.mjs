/**
 * README の図。文言・代替テキスト・配置をここにまとめ、build.mjs が幅ごと・配色ごとの SVG を書く。
 */
import { readFileSync } from "node:fs";
import {
  Fig,
  LOGO_W,
  THEMES,
  at,
  buddy,
  col,
  glyphBox,
  jump,
  line,
  logo,
  r,
  thing,
  track,
  widthOf,
} from "./lib.mjs";
import { search } from "./route.mjs";
import { HEADINGS, TOC } from "./headings.mjs";
import { PARTS } from "./parts.mjs";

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
  const c = f.c;
  const other = theme === "light" ? "dark" : "light";
  const img = (t) =>
    `<image x="1" y="${bar}" width="${w - 2}" height="${h - 1}" preserveAspectRatio="xMidYMin slice" href="${shot(`works-${kind}-${t}`)}"/>`;
  f.defs.push(
    `<clipPath id="in"><circle cx="${r(w * (phone ? 0.98 : 0.94))}" cy="${bar + (phone ? 30 : 16)}" r="${r(w * (phone ? 0.68 : 0.79))}"/></clipPath>`,
  );
  f.add(
    `<path d="M.5.5H${w - 0.5}V${bar}H.5z" fill="${c.surface}"/>`,
    f.text(16, 25.5, "9me.dev/works", { size: 15, role: "mono" }),
    img(theme),
    `<g clip-path="url(#in)">${img(other)}</g>`,
    `<path d="M.5.5H${w - 0.5}V${h + bar - 0.5}H.5zM0 ${bar - 0.5}H${w}" fill="none" stroke="${c.rule}"/>`,
  );
  return f;
}

/** 録画の上に付けるアドレスバー。録画と別の図にして、幅が変わっても文字を縮めない */
function recBar(w, theme) {
  const f = new Fig(w, 40, theme, { fluid: true });
  const c = f.c;
  return f.add(
    `<rect x=".75" y=".75" width="100%" height="50" fill="${c.surface}"/>`,
    f.text(16, 25.5, "9me.dev/about", { size: 15, role: "mono" }),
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

/* ---------- キャラクターの経路：図の中の文字を足場にして、実際に解いた結果を描く ---------- */

const ROUTE = {
  // [文字, 大きさ, x, 基準線の y]
  wide: {
    w: 838,
    h: 330,
    W: 48,
    words: [
      ["Works", 62, 0, 84],
      ["作品", 24, 208, 128],
      ["Activities", 38, 330, 96],
      ["活動", 24, 296, 196],
      ["History", 62, 560, 226],
      ["これまでの歩み", 24, 90, 232],
      ["Articles", 38, 690, 142],
      ["About", 62, 646, 306],
      ["記事・発表", 24, 500, 290],
    ],
    start: 0,
    goal: [230, 280],
  },
  mid: {
    w: 620,
    h: 330,
    W: 46,
    words: [
      ["Works", 52, 0, 78],
      ["作品", 22, 172, 124],
      ["Activities", 32, 262, 92],
      ["活動", 22, 236, 190],
      ["History", 50, 356, 206],
      ["これまでの歩み", 22, 40, 226],
      ["Articles", 30, 500, 150],
      ["About", 52, 464, 296],
      ["記事・発表", 22, 306, 284],
    ],
    start: 0,
    goal: [225, 280],
  },
  compact: {
    w: 460,
    h: 394,
    W: 46,
    words: [
      ["Works", 50, 0, 78],
      ["作品", 22, 168, 126],
      ["Activities", 32, 254, 96],
      ["これまでの歩み", 22, 0, 190],
      ["History", 50, 214, 226],
      ["記事・発表", 22, 60, 280],
      ["About", 50, 310, 356],
      ["Articles", 30, 130, 356],
    ],
    start: 0,
    goal: [298, 345],
  },
  narrow: {
    w: 324,
    h: 400,
    W: 44,
    words: [
      ["Works", 46, 0, 74],
      ["作品", 22, 160, 120],
      ["Activities", 28, 184, 78],
      ["これまでの歩み", 22, 0, 176],
      ["活動", 22, 268, 196],
      ["History", 46, 0, 236],
      ["Articles", 28, 0, 372],
      ["About", 46, 184, 350],
    ],
    start: 0,
    goal: [285, 335],
  },
};
// 跳び上がったときに頭が切れないよう、全体を下げる
for (const L of Object.values(ROUTE)) {
  const lift = 26;
  L.h += lift;
  L.words = L.words.map(([t, size, x, y]) => [t, size, x, y + lift]);
  L.goal = L.goal.map((y) => y + lift);
}
function surfaces(words) {
  return words.map(([s, size, x, y]) => {
    const top = Math.max(...[...s].map((ch) => glyphBox(ch, size).top));
    return { x1: x, x2: x + widthOf(s, size), y: y - top, word: s };
  });
}
const solve = (L) => {
  const S = surfaces(L.words);
  const band = { y1: L.goal[0], y2: L.goal[1] };
  const x0 = S[L.start].x2 - L.W * 0.25;
  return { S, band, x0, ...search(S, L.start, x0, band, L.W) };
};
const curve = (W, a, b) => {
  const { pts } = jump(W, ...a, ...b, 16);
  return pts.map(([, x, y], i) => `${i ? "L" : "M"}${r(x)} ${r(y)}`).join("");
};
const tierOf = (w) => (w >= 800 ? "wide" : w >= 600 ? "mid" : w >= 400 ? "compact" : "narrow");
function route(w, theme) {
  const L = ROUTE[tierOf(w)];
  const s = solve(L);
  const { S, W } = { S: s.S, W: L.W };
  const c = THEMES[theme];
  const keys = [
    ["ground", "調べた足場"],
    ["tree", "調べた跳び方"],
    ["path", "選んだ経路"],
    ["goal", "行き先"],
    ["band", "目指す範囲"],
  ];
  // 凡例の折り返し
  const cells = [];
  let [kx, ky] = [0, 0];
  for (const [k, label] of keys) {
    const cw = 38 + widthOf(label, 15) + 22;
    if (kx + cw - 22 > L.w) [kx, ky] = [0, ky + 26];
    cells.push([k, label, kx, ky]);
    kx += cw;
  }
  const f = new Fig(L.w, L.h + 34 + ky + 12, theme);
  // 目指す範囲
  f.add(
    `<rect y="${s.band.y1}" width="${L.w}" height="${s.band.y2 - s.band.y1}" fill="${c.predict}" opacity=".13"/>`,
    line(L.w - 1.5, s.band.y1, L.w - 1.5, s.band.y2, c.predict, 3),
  );
  // 足場：調べたものは経路の色で、ほかは薄く
  S.forEach((p, i) => {
    const on = s.explored.includes(i);
    f.add(line(p.x1, p.y - 2.5, p.x2, p.y - 2.5, on ? c.path : c.rule, on ? 2 : 1.5));
  });
  // 探索の木（選ばなかった手）
  const chosen = new Set(s.steps.map((e) => e.to));
  s.explored.forEach((i) => {
    if (s.via[i] && !chosen.has(i))
      f.add(
        `<path d="${curve(W, [s.via[i].fromX, S[s.prev[i]].y - 2.5], [s.via[i].x, S[i].y - 2.5])}" fill="none" stroke="${c.path}" stroke-width="1.5" stroke-dasharray="4 4"/>`,
      );
  });
  // 文字は探索の線より手前、選んだ経路より奥
  for (const [t, size, x, y] of L.words) f.add(f.text(x, y, t, { size }));
  // 選んだ経路
  let px = s.x0;
  let d = "";
  const beats = [{ stand: 2.6 }];
  for (const e of s.steps) {
    const [a, b] = [S[e.from], S[e.to]];
    d += `M${r(px)} ${r(a.y - 2.5)}L${r(e.fromX)} ${r(a.y - 2.5)}${curve(W, [e.fromX, a.y - 2.5], [e.x, b.y - 2.5]).replace("M", "L")}`;
    if (Math.abs(e.fromX - px) > 1) beats.push({ walk: e.fromX });
    beats.push({ jump: [e.x, b.y - 3] }, { stand: 0.25 });
    px = e.x;
  }
  const gy = S[s.goal].y - 2.5;
  d += `M${r(px)} ${r(gy)}L${r(s.goalX)} ${r(gy)}`;
  if (Math.abs(s.goalX - px) > 1) beats.push({ walk: s.goalX });
  beats.push({ stand: 3.4 });
  f.add(`<path d="${d}" fill="none" stroke="${c.path}" stroke-width="4" stroke-linejoin="round"/>`);
  for (const e of s.steps.slice(0, -1))
    f.add(
      `<circle cx="${r(e.x)}" cy="${r(S[e.to].y - 2.5)}" r="4.5" fill="${c.bg}" stroke="${c.path}" stroke-width="2.5"/>`,
    );
  f.add(
    `<circle cx="${r(s.goalX)}" cy="${r(gy)}" r="9" fill="none" stroke="${c.goal}" stroke-width="3"/>`,
    `<circle cx="${r(s.goalX)}" cy="${r(gy)}" r="3" fill="${c.goal}"/>`,
  );
  const t = track(W, [s.x0, S[L.start].y - 3], beats, { slow: 1.5 });
  // 着いたら少しのあいだ立ち、消えてから出発点に戻る
  f.css.push(
    ...t.css,
    `@keyframes seen{0%,97%{opacity:1}98.5%,100%{opacity:0}}.seen{animation:seen ${r(t.length)}s linear infinite}`,
  );
  f.add(`<g class="seen">${t.wrap(buddy(c, W))}</g>`);
  // 凡例
  const y0 = L.h + 26;
  f.add(line(0, L.h + 0.5, L.w, L.h + 0.5, c.rule));
  for (const [k, label, x, y] of cells) {
    const m = y0 + y - 5;
    if (k === "ground") f.add(line(x, m, x + 26, m, c.path, 2));
    if (k === "tree")
      f.add(
        `<path d="M${x} ${m + 6}Q${x + 13} ${m - 16} ${x + 26} ${m + 6}" fill="none" stroke="${c.path}" stroke-width="1.5" stroke-dasharray="4 4"/>`,
      );
    if (k === "band")
      f.add(
        `<rect x="${x}" y="${m - 8}" width="24" height="16" fill="${c.predict}" opacity=".13"/>`,
        line(x + 25, m - 8, x + 25, m + 8, c.predict, 3),
      );
    if (k === "path")
      f.add(
        `<path d="M${x} ${m + 7}Q${x + 13} ${m - 19} ${x + 26} ${m + 7}" fill="none" stroke="${c.path}" stroke-width="4"/>`,
      );
    if (k === "goal")
      f.add(
        `<circle cx="${x + 13}" cy="${m}" r="8" fill="none" stroke="${c.goal}" stroke-width="3"/><circle cx="${x + 13}" cy="${m}" r="2.8" fill="${c.goal}"/>`,
      );
    f.add(f.text(x + 34, y0 + y, label, { size: 15 }));
  }
  return f;
}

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
const pageAlt = (p) => `${p.name}（${p.path}）：${p.desc.replaceAll("|", "")}`;
export const FIGURES = {
  ...PARTS,
  ...TOC({ narrow: 294, compact: 400, mid: 555, "": 809 }),
  title: {
    draw: title,
    tiers: { narrow: 324, "": 838 },
    alt: "kume のポートフォリオ",
    borrow: "stretch",
  },
  ...Object.fromEntries(
    Object.entries(HEADINGS).map(([k, h]) => [
      k,
      { draw: h.draw, tiers: { narrow: 294, compact: 400, mid: 555, "": 809 }, alt: h.text },
    ]),
  ),
  // 撮った画面（capture.mjs）。ファイルは docs/readme/ にある
  home: {
    alt: "9me.dev の実際の画面。PC で開いた Home（ロゴ、所属、眼鏡のイラスト、主な実績の一覧）と、スマートフォンで開いた入口（ロゴと OPEN のボタン）",
    borrow: "stretch",
    href: "https://9me.dev/home",
  },
  "rec-bar": {
    draw: recBar,
    tiers: { "": 324 },
    decorative: true,
  },
  "route-rec": {
    alt: "9me.dev の録画。経路探索の表示を出して About をスクロールすると、目標帯が画面の中ほどに示され、キャラクターが青い線の経路に沿って、文字や罫線の上を行き先まで跳び移る",
    borrow: "stretch",
  },
  screen: {
    draw: screen,
    tiers: T4,
    alt: "実際の Works のページ（9me.dev/works）。円の内側と外側でライトとダークが入れ替わっているが、文章・見出し・配置は同じ",
  },
  ...Object.fromEntries(
    PAGES.map((p, i) => [
      `page-${p.id}`,
      {
        draw: pageRow(p, i),
        tiers: { narrow: 294, compact: 400, mid: 555, "": 809 },
        alt: pageAlt(p),
        href: `https://9me.dev${p.path}`,
      },
    ]),
  ),
  route: {
    draw: route,
    tiers: T4,
    alt: "文字の上端を足場にした経路探索の図。キャラクターは「Works」の上から、調べた足場のうち最短の時間で着ける経路を選び、目指す範囲の中の行き先まで跳び移る",
  },
  open: { draw: open, tiers: T4, alt: "9me.dev を開く", href: "https://9me.dev" },
};
export const report = Object.fromEntries(
  Object.entries(ROUTE).map(([k, L]) => {
    const s = solve(L);
    return [
      k,
      `${s.steps.map((e) => s.S[e.to].word).join(" → ")}（調べた足場 ${s.explored.length}、${s.cost.toFixed(2)} 秒）`,
    ];
  }),
);
export { LOGO_W };
