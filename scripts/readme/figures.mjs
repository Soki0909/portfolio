/**
 * README の図。扱いを 3 つに分ける（docs/readme/README.md「3 つの扱い」）。
 * - 中身を偽装する図（表・ページ構成・手順）：罫線や枠はサイト（9me.dev）の作りで描き、
 *   中の字は GitHub の本文と同じ書体・大きさ・色（md.mjs の drawLine）で描く。表と文章にはキャラクターを入れない
 * - デザインをつける図（仕組みの図・リンクのカード・締め）：サイトと同じ見た目で作り込む
 *
 * 図は本文欄の幅いっぱいに伸ばす（fluid）。罫線・枠・列は割合（%）で置き、文字は 16px のまま描く。
 * 折り返しは版の幅（tier.w：その版を使う本文欄のいちばん狭い幅）で計算する。
 * draw(tier, theme) は { w, h, svg, fluid } を返す。
 * キャラクターの動きは motion.mjs（サイトの scripts/companion.ts と同じ式と経路探索）で作る。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND_ICONS } from "../../src/data/brand-icons.ts";
import { eventLines, pageLines } from "../../src/data/companion.ts";
import { LOGO_LETTERS } from "../../src/lib/logo.ts";
import { lineSurface } from "./heads.mjs";
import { THEMES, esc, round as r, svgDoc, textWidth, wrap } from "./lib.mjs";
import { H3, LH, drawLine, h3Lines, layoutInline } from "./md.mjs";
import {
  Actor,
  LOOK,
  X,
  atX,
  buddyStyle,
  cssX,
  freeSections,
  stepTrack,
  surface,
} from "./motion.mjs";

const pcOf = (T) => (t) => `${((Math.min(Math.max(t, 0), T) / T) * 100).toFixed(3)}%`;

/** 本文と同じ組みの段落。{ svg, h, lines }（lines は折り返した行。w は行の幅） */
function para(src, x, top, maxW, { color = "fg" } = {}) {
  const lines = layoutInline(src, maxW);
  const svg = lines.map((l, i) => drawLine(l, x, top + i * LH, { color })).join("");
  return { svg, h: lines.length * LH, lines };
}
/** 行の文字（足場の高さを決めるため） */
const plain = (l) => l.segs.map((s) => s.t).join("");

/** 横の線（x は数か "50%" のような割合） */
const hline = (y, cls, x1 = 0, x2 = "100%") =>
  `<line x1="${x1}" y1="${r(y)}" x2="${x2}" y2="${r(y)}" class="${cls}"/>`;

/** 本文欄に合わせて伸びる図 */
const fluid = (t, h, body, theme, css = "", label = "") => ({
  w: t.w,
  h: Math.ceil(h),
  fluid: true,
  svg: svgDoc(t.w, Math.ceil(h), body, theme, { css: buddyStyle(theme) + css, fluid: true, label }),
});

/** 段落の各行を足場と障害物にする（サイトの measure：行の字形の上端が足場、行の箱が障害物） */
function lineFeet(p, x, top, feet, obstacles, xp = 0) {
  p.lines.forEach((l, i) => {
    const y0 = top + i * LH;
    const ls = lineSurface(plain(l), 16, 400, x, y0 + 18);
    feet.push(surface(X(x, xp), X(x + l.w, xp), ls.y));
    // 障害物は字形の上端から行の下端まで（行そのものの足場はふさがない）
    obstacles.push({ x1: X(x, xp), x2: X(x + l.w, xp), y1: ls.y, y2: y0 + LH });
  });
}

// ---------------------------------------------------------------------------
// 1. リンクのカード（デザインをつける。Soki0909 のプロフィールの README と同じ作り）
// ---------------------------------------------------------------------------

const GLASSES_PATHS = [
  ...readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../../src/assets/icon/glasses.svg"),
    "utf8",
  ).matchAll(/ d="([^"]+)"/g),
].map((m) => m[1]);

/** 眼鏡（サイトのアイコン）。幅 w、左上 (x, y) */
function glassesIcon(x, y, w, cls = "") {
  const s = w / 986;
  return `<g transform="translate(${r(x - 21 * s)} ${r(y - 159 * s)}) scale(${r(s * 1000) / 1000})"><g class="${cls}" fill-rule="evenodd">${GLASSES_PATHS.map((d) => `<path d="${d}" class="s-ink"/>`).join("")}</g></g>`;
}

function card({ icon, title, sub, desc }) {
  return (t, theme) => {
    const c = THEMES[theme];
    const wide = t.w >= 400;
    const box = wide ? 44 : 36;
    const tx = wide ? 96 : 18;
    const descW = t.w - box - 18 - 16 - tx;
    const dl = wrap(desc, 15, descW);
    const H = Math.max(wide ? 90 : 0, 26 + 30 + dl.length * 24 + 12);
    let body = `<rect x="0.75" y="0.75" height="${r(H - 1.5)}" style="width: calc(100% - 1.5px)" class="s-frame"/>`;
    if (wide) body += icon(16, H / 2);
    body += `<text x="${tx}" y="38" font-size="${wide ? 21 : 20}" font-weight="700" class="s-ink">${esc(title)}<tspan dx="10" font-size="14" font-weight="400" class="mono s-sub">${esc(sub)}</tspan></text>`;
    body += dl
      .map(
        (l, i) =>
          `<text x="${tx}" y="${68 + i * 24}" font-size="15" class="s-sub">${esc(l)}</text>`,
      )
      .join("");
    const by = (H - box) / 2;
    body += `<svg x="100%" overflow="visible"><g transform="translate(${-box - 18} ${r(by)})"><rect width="${box}" height="${box}" class="s-ink"/><g transform="translate(${box / 2} ${box / 2})"><g class="nudge"><path d="M-9 0h16M1 -7l7 7l-7 7" fill="none" stroke="${c.bg}" stroke-width="2.4" stroke-linecap="square"/></g></g></g></svg>`;
    const css = `@keyframes nudge { 0%, 100% { transform: translateX(-3px); } 50% { transform: translateX(3px); } } .nudge { animation: nudge 1.6s ease-in-out infinite; }
@keyframes wink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.25); } } .wink { transform-box: fill-box; transform-origin: center; animation: wink 6s ease-in-out 1.5s infinite; }
`;
    // 次のカードとのあいだ 12px
    return fluid(t, H + 12, body, theme, css);
  };
}

const zennIcon = (x, cy) =>
  `<g transform="translate(${r(x + 10)} ${r(cy - 19)}) scale(1.6)"><path d="${BRAND_ICONS.Zenn}" class="s-ink"/></g>`;

export const LINKS = [
  {
    key: "link-site",
    href: "https://9me.dev/home",
    draw: card({
      icon: (x, cy) => glassesIcon(x, cy - 21, 60, "wink"),
      title: "ポートフォリオ",
      sub: "9me.dev",
      desc: "作品・活動・記事や発表を、一覧と時系列でまとめています。",
    }),
    alt: "ポートフォリオ 9me.dev：作品・活動・記事や発表を、一覧と時系列でまとめています。",
  },
  {
    key: "link-article",
    href: "https://zenn.dev/9me/articles/f56d6e429bdf2b",
    draw: card({
      icon: zennIcon,
      title: "紹介記事",
      sub: "zenn.dev",
      desc: "新しくポートフォリオを作りました！",
    }),
    alt: "紹介記事 zenn.dev：新しくポートフォリオを作りました！",
  },
];

// ---------------------------------------------------------------------------
// 2. 固定するもの・変化させるもの（中身を偽装する表。列の見出しの下に太い線、項目のあいだに細い線）
// ---------------------------------------------------------------------------

const FIXED = ["文章", "見出し", "情報の順序", "導線（リンクの位置）", "基本の配置"];
const CHANGING = [
  "出現とページ遷移の動き",
  "ホバー・タップへの反応",
  "一緒に見て回るキャラクター",
  "ライト・ダークの配色",
];

/** 1 列。入れ子の svg（x・幅は割合）の中に描き、線は列の幅いっぱい */
function listColumn(title, items, top, w) {
  // 列の見出しは表の中の小見出し（20px）。本文 16px より一段大きくして、列の切れ目を一目で分かるようにする
  const head = h3Lines(title, 0, top, w);
  let svg = head.svg;
  let y = top + head.h + 8;
  svg += hline(y, "s-rule");
  y += 1;
  for (const it of items) {
    const p = para(it, 0, y + 8, w);
    svg += p.svg;
    y += p.h + 16;
    svg += hline(y + 0.5, "s-hair");
    y += 1;
  }
  return { svg, h: y - top };
}

function ideas(t, theme) {
  if (t.w >= 555) {
    const cw = t.w * 0.47;
    const a = listColumn("固定するもの", FIXED, 0, cw);
    const b = listColumn("変化させるもの", CHANGING, 0, cw);
    const body = `<svg width="47%" overflow="visible">${a.svg}</svg><svg x="53%" width="47%" overflow="visible">${b.svg}</svg>`;
    return fluid(t, Math.max(a.h, b.h), body, theme);
  }
  const a = listColumn("固定するもの", FIXED, 0, t.w);
  const b = listColumn("変化させるもの", CHANGING, a.h + 24, t.w);
  return fluid(t, a.h + 24 + b.h, a.svg + b.svg, theme);
}

// ---------------------------------------------------------------------------
// 3. ページ構成（中身を偽装するサイトマップ）。キャラクターが入口に跳び込み、
//    サイトと同じ経路探索で Home、各ページへ順に移り、そのページに着いたときの一言（src/data/companion.ts）を言う
// ---------------------------------------------------------------------------

const ENTRANCE = {
  key: "entrance",
  name: "入口",
  path: "/",
  desc: "Open で本編へ。ほかの場所を押すと白黒が反転する",
};
const HOME = { key: "home", name: "Home", path: "/home", desc: "代表作品・主な実績・最近の出来事" };
const PAGES = [
  {
    key: "works",
    name: "Works",
    path: "/works",
    desc: "作品の一覧と詳細。担当・成果・使用技術・開発の歩み",
  },
  { key: "activities", name: "Activities", path: "/activities", desc: "イベント運営などの活動" },
  {
    key: "history",
    name: "History",
    path: "/history",
    desc: "作品と活動を年ごとの時系列で横断する",
  },
  { key: "articles", name: "Articles", path: "/articles", desc: "記事と発表" },
  { key: "about", name: "About", path: "/about", desc: "プロフィール、技術と使った作品の対応" },
];
const PB = 30;

function pages(t, theme) {
  const M = 8;
  const TOP = 66; // 吹き出しの空き
  const wide = t.w >= 809;
  const feet = [];
  const obstacles = [];
  let body = "";
  let lines = "";
  const node = (n, x, top, w, { open = false } = {}) => {
    const tx = x + M + 10;
    const p1 = para(`**${n.name}** \`${n.path}\``, tx, top, w - (tx - x));
    const p2 = para(n.desc, tx, top + p1.h, w - (tx - x), { color: "muted" });
    body += p1.svg + p2.svg;
    lineFeet(p1, tx, top, feet, obstacles);
    lineFeet(p2, tx, top + p1.h, feet, obstacles);
    const my = top + 12 - M / 2;
    lines += open
      ? `<rect x="${r(x + 0.75)}" y="${r(my + 0.75)}" width="${M - 1.5}" height="${M - 1.5}" class="s-frame"/>`
      : `<rect x="${r(x)}" y="${r(my)}" width="${M}" height="${M}" class="s-ink"/>`;
    return {
      ...n,
      x,
      tx,
      top,
      my,
      h: p1.h + p2.h,
      end: tx + p1.lines[0].w,
      surf: feet.at(-1 - p2.lines.length),
    };
  };
  /** つなぐ線（横の線は足場にもなる） */
  const link = (x1, x2, y, arrow = false) => {
    lines += `<path d="M${r(x1)} ${r(y)}H${r(x2)}" class="s-line"/>`;
    if (arrow)
      lines += `<path d="M${r(x2 - 5)} ${r(y - 4)}L${r(x2)} ${r(y)}L${r(x2 - 5)} ${r(y + 4)}" class="s-line"/>`;
    feet.push(surface(X(x1), X(x2), y - 0.5));
  };
  const nodes = [];
  let H;
  if (wide) {
    // 横に 3 段：入口 → Home → 各ページの一覧（一覧の行は本文欄の右の端まで、あいだに細い線）
    const xa = 0;
    const xb = 214;
    const xc = 410;
    const a = node(ENTRANCE, xa, TOP, 190, { open: true });
    const b = node(HOME, xb, TOP, 176);
    link(a.end + 10, xb - 8, TOP + 12, true);
    nodes.push(a, b);
    let y = TOP;
    PAGES.forEach((pg, i) => {
      const n = node(pg, xc, y, t.w - xc);
      nodes.push(n);
      y += n.h + 8;
      if (i < PAGES.length - 1) {
        lines += `<line x1="${xc + M + 10}" y1="${r(y + 0.5)}" x2="100%" y2="${r(y + 0.5)}" class="s-hair"/>`;
        feet.push(surface(X(xc + M + 10), X(0, 100), y));
        y += 9;
      }
    });
    // Home から一覧へ：横の線、縦の線、各行への短い線
    const bx = xc - 16;
    link(b.end + 10, bx, TOP + 12);
    const rows = nodes.slice(2);
    lines += `<path d="M${bx} ${TOP + 12}V${r(rows.at(-1).my + M / 2)}" class="s-line"/>`;
    for (const n of rows.slice(1))
      lines += `<path d="M${bx} ${r(n.my + M / 2)}H${xc}" class="s-line"/>`;
    lines += `<path d="M${bx} ${TOP + 12}H${xc}" class="s-line"/>`;
    H = y + 4;
  } else {
    // 縦の木：入口 → Home → 各ページ
    let y = TOP;
    const IND = 28;
    const put = (n, lv, opt) => {
      const nn = node(n, lv * IND, y, t.w - lv * IND, opt);
      nodes.push(nn);
      y += nn.h + 16;
      return nn;
    };
    const a = put(ENTRANCE, 0, { open: true });
    const b = put(HOME, 1);
    const kids = PAGES.map((pg) => put(pg, 2));
    for (const [parent, ch] of [
      [a, [b]],
      [b, kids],
    ]) {
      const cx = parent.x + M / 2;
      lines += `<path d="M${r(cx)} ${r(parent.my + M)}V${r(ch.at(-1).my + M / 2)}" class="s-line"/>`;
      for (const c of ch)
        lines += `<path d="M${r(cx)} ${r(c.my + M / 2)}H${r(c.x)}" class="s-line"/>`;
    }
    H = y - 16 + 4;
  }

  // キャラクター：入口の行へ上から跳び込み（サイトの入口と同じ）、各ページの行の端へ順に移る
  const a = new Actor({ id: "pb", W: PB, x: X(0), y: -PB, Wn: t.w, item: "question" });
  freeSections(feet, obstacles, a.D.head, t.w, a.D.body);
  const anchor = (n) => {
    const s = n.surf;
    const an = a.anchorsOf(s);
    return { x: an[0] ?? X(n.end - a.D.body / 2), y: s.y };
  };
  const g0 = anchor(nodes[0]);
  // 筋書き「サイトを案内して回る」：入口へ跳び込んであいさつし、Home から各ページへ経路探索でたどる。
  // 着いたページでは、そのページに着いたときの一言を言い、ページごとにちがう仕草で見せる
  a.place(X(g0.x.a - PB * 3), -PB * 0.2);
  a.wait(0.5);
  a.leap(g0.x, g0.y, { crouch: false, rise: PB * 0.8, approach: false });
  a.expr("happy", 1000);
  a.say(pageLines.entrance.arrive[0]);
  a.wait(0.6).wave().wait(0.6);
  // ページごとの仕草（サイトの fidgets から、そのページに合うもの）
  const gesture = {
    home: () => a.hopTwice(),
    works: () => a.peek(),
    activities: () => {
      a.itemReaction();
      a.wait(0.8);
    },
    history: () => a.lookAround(),
    articles: () => a.peek(),
    about: () => a.tilt(),
  };
  for (const n of nodes.slice(1)) {
    a.hush();
    a.travel(feet, anchor(n));
    const line = pageLines[n.key].arrive[0];
    // 吹き出しは文字に重ねない：上が空いていれば上、右に収まれば右。どちらもなければ仕草だけ
    if (wide && n.key === "home") {
      a.say(line);
      a.wait(0.5);
      gesture.home();
      a.wait(0.9);
    } else if (a.fitsRight(line)) {
      a.say(line, { side: "right" });
      a.wait(0.4);
      gesture[n.key]();
      a.wait(0.5);
    } else {
      a.wait(0.2);
      gesture[n.key]();
      a.wait(0.3);
    }
  }
  a.hush();
  a.wait(0.4).hopTwice().wait(0.6);
  // 下の本文へ跳び降りる
  a.leap(X(anchor(nodes.at(-1)).x.a + PB * 1.4), H + PB * 1.5, { sup: nodes.at(-1).surf });
  const T = Math.ceil(a.t + 0.6);
  const out = a.render(T, theme, { width: t.w, rest: { ...g0, item: "question" } });
  return fluid(t, H, lines + body + out.markup, theme, out.css);
}

// ---------------------------------------------------------------------------
// 4. キャラクターの仕組み（デザインをつける図）。小さなページの絵を 4 つ並べ、
//    サイトの経路探索の表示（scripts/companion-viz.ts）と同じ描き方で手順を見せる。
//    足場・点・経路・時間は、motion.mjs の経路探索（サイトと同じダイクストラ法）で求めた値
// ---------------------------------------------------------------------------

const STEPS = [
  { title: "測る", desc: "文字の各行と画像・線・枠の位置を測り、足場にする" },
  { title: "つなぐ", desc: "足場の端を点にして、歩く・落ちる・跳ぶでつなぐ" },
  { title: "探す", desc: "ダイクストラ法で、最短時間の経路を選ぶ" },
  { title: "ついていく", desc: "スクロールとページの移動についていく" },
];
const PH = 120;
/** 絵の中の行（割合 x1・x2、上端 y） */
const BARS = [
  { x1: 9, x2: 60, y: 40 },
  { x1: 34, x2: 91, y: 56 },
  { x1: 9, x2: 54, y: 92 },
];
const MB = 22;

function mechanism(t, theme) {
  const cols = t.w >= 809 ? 4 : t.w >= 400 ? 2 : 1;
  const gapP = cols === 1 ? 0 : 3;
  const wp = (100 - gapP * (cols - 1)) / cols;
  const pw = (t.w * wp) / 100;
  // 足場と経路（絵の幅 pw で計算する。位置は絵の幅に対する割合）
  const feet = BARS.map((b) => surface(X(0, b.x1), X(0, b.x2), b.y));
  const obstacles = BARS.map((b) => ({ x1: X(0, b.x1), x2: X(0, b.x2), y1: b.y, y2: b.y + 8 }));
  const a = new Actor({ id: "mb", W: MB, x: X(0, 18), y: BARS[0].y, Wn: pw, item: "box" });
  freeSections(feet, obstacles, a.D.head, pw, a.D.body);
  const goal = { x: a.anchorsOf(feet[2])[0], y: feet[2].y };
  const START = 1.6;
  a.wait(START);
  const res = a.travel(feet, goal);
  a.expr("happy", 1100);
  a.emote("♪", 1100);
  a.wait(1.6);
  const T = Math.ceil(a.t + 3.5);
  const pc = pcOf(T);
  const nx = (x) => (x.p * pw) / 100 + x.a;
  // 1〜3 の絵にも同じキャラクターを立たせ、その手順を見守らせる（4 で経路をたどる前の、同じ場所・同じ持ち物）
  const start = { x: X(0, 18), y: BARS[0].y };
  const watcher = (n) => {
    const w = new Actor({
      id: `mb${n}`,
      W: MB,
      x: start.x,
      y: start.y,
      Wn: pw,
      item: "box",
      seed: 3 + n,
    });
    w.emoteMinY = 12;
    return w;
  };
  const watchers = [];
  const P = (px) => `${r((px / pw) * 100 * 1000) / 1000}%`;
  let css = "";
  // 不透明度：at 秒に現れ、周の終わりに消える。動きを止めたときは現れた姿
  const show = (cls, at, end = T - 0.6) => {
    css += `.${cls} { animation: ${cls} ${r(T)}s linear infinite; }
@keyframes ${cls} { 0%, ${pc(at - 0.001)} { opacity: 0; } ${pc(at + 0.12)}, ${pc(end)} { opacity: 1; } ${pc(end + 0.3)}, 100% { opacity: 0; } }
`;
  };

  // 絵の部品
  const page = `<rect x="0" y="0" width="100%" height="${PH}" class="s-surface"/>`;
  const bars = BARS.map(
    (b) => `<rect x="${b.x1}%" y="${b.y}" width="${b.x2 - b.x1}%" height="8" class="s-hairf"/>`,
  ).join("");
  /** 足場の線：立ち止まれる区間は実線、上がふさがった区間は点線 */
  const feetSvg = (cls = "") =>
    feet
      .map((s, i) => {
        let out = `<line x1="${cssPct(s.x1)}" y1="${s.y - 0.5}" x2="${cssPct(s.x2)}" y2="${s.y - 0.5}" class="m-dot"/>`;
        for (const [p, q] of s.free)
          out += `<line x1="${P(nx(p))}" y1="${s.y - 0.5}" x2="${P(nx(q))}" y2="${s.y - 0.5}" class="m-free"/>`;
        return `<g class="${cls ? `${cls}${i}` : ""}">${out}</g>`;
      })
      .join("");
  const cssPct = (x) => `${r(x.p * 1000) / 1000}%`;
  const anchors = feet.flatMap((s) => a.anchorsOf(s).map((x) => ({ x: nx(x), y: s.y })));
  const square = (x, y, cls, fill = false) =>
    `<svg x="${P(x)}" overflow="visible"><rect x="-3" y="${y - 7}" width="6" height="6" class="${fill ? "m-goal" : "m-anchor"} ${cls}"/></svg>`;
  /** 放物線を、絵の幅で伸び縮みする座標（横は割合）で描く */
  const arcPath = (x0, y0, x1, y1, rise) => {
    const apex = Math.min(y0, y1) - rise;
    const g = 1;
    const t1 = Math.sqrt((2 * (y0 - apex)) / g);
    const TT = t1 + Math.sqrt((2 * (y1 - apex)) / g);
    let d = "";
    for (let i = 0; i <= 16; i++) {
      const tt = (TT * i) / 16;
      const px = ((x0 + ((x1 - x0) * tt) / TT) / pw) * 100;
      const py = y0 - g * t1 * tt + 0.5 * g * tt * tt;
      d += `${i ? "L" : "M"}${r(px * 100) / 100} ${r(py)}`;
    }
    return d;
  };
  const stretch = (inner) =>
    `<svg width="100%" height="${PH}" viewBox="0 0 100 ${PH}" preserveAspectRatio="none" overflow="visible">${inner}</svg>`;
  // 見込みの線（経路）：歩く所は実線、跳ぶ所は放物線（サイトの segsOf と同じ作り）
  const W = MB;
  const segs = [];
  let cx = res.x0;
  res.path.forEach((e, k) => {
    const A = feet[res.from[k]];
    const B = feet[e.to];
    if (e.kind === "walk") {
      segs.push({ kind: "walk", d: `M${cx} ${A.y}L${e.x} ${A.y}` });
      cx = e.x;
    } else if (e.kind === "jump") {
      segs.push({ kind: "walk", x0: cx, x1: e.fromX, y: A.y });
      segs.push({
        kind: "arc",
        d: arcPath(
          e.fromX,
          A.y,
          e.x,
          B.y,
          Math.max(0, A.y - B.y) + W * 0.45 + Math.abs(e.x - e.fromX) * 0.08,
        ),
      });
      cx = e.x;
    } else {
      const ex = e.edgeX - e.dir;
      segs.push({ kind: "walk", x0: cx, x1: ex, y: A.y });
      const lx = Math.min(
        Math.max(e.edgeX + e.dir * Math.max(16 / a.k, W * 0.7), nx(B.x1) + 2),
        nx(B.x2) - 2,
      );
      segs.push({ kind: "arc", d: arcPath(ex, A.y, lx, B.y, W * 0.45 + Math.abs(lx - ex) * 0.08) });
      cx = lx;
    }
  });
  segs.push({ kind: "walk", x0: cx, x1: nx(goal.x), y: goal.y });
  const planSvg = (cls) =>
    stretch(
      segs
        .map((s, i) =>
          s.kind === "arc"
            ? `<path d="${s.d}" class="m-arc ${cls}${i}"/>`
            : s.x0 !== undefined
              ? `<path d="M${r((s.x0 / pw) * 100)} ${s.y - 0.5}L${r((s.x1 / pw) * 100)} ${s.y - 0.5}" class="m-walk ${cls}${i}"/>`
              : "",
        )
        .join(""),
    );

  // 場面ごとの絵
  const scenes = [];
  // 1. 測る：上から下へ走査し、通った行の上端に足場の線が現れる
  {
    const y0 = 20;
    const y1 = PH - 8;
    const t0 = 0.8;
    const dur = 1.6;
    css += `.m1-scan { animation: m1-scan ${r(T)}s linear infinite; }
@keyframes m1-scan { 0%, ${pc(t0)} { transform: translateY(${y0}px); opacity: 0; } ${pc(t0 + 0.05)} { opacity: 1; } ${pc(t0 + dur)} { transform: translateY(${y1}px); opacity: 1; } ${pc(t0 + dur + 0.2)}, 100% { transform: translateY(${y1}px); opacity: 0; } }
`;
    feet.forEach((s, i) => show(`m1-f${i}`, t0 + ((s.y - y0) / (y1 - y0)) * dur));
    // 走査の線を目で追い、足場が引かれ終わると持ち物を回して喜ぶ
    const w = watcher(1);
    w.wait(t0 - 0.3);
    w.look(0, -LOOK);
    w.wait(0.4);
    w.look(0, LOOK);
    w.wait(dur - 0.1);
    w.look(0, 0);
    w.itemReaction();
    w.wait(0.9).hopTwice().wait(0.8);
    while (w.t < T - 3.2) w.wait(0.6).sit(2).wait(0.4);
    watchers.push(w);
    scenes.push(
      page +
        bars +
        feetSvg("m1-f") +
        `<g class="m1-scan" opacity="0"><line x1="0" y1="0" x2="100%" y2="0" class="m-scan"/></g>`,
    );
  }
  // 2. つなぐ：区間の端に点が現れ、点のあいだを、落ちる・跳ぶでつなぐ（探索で調べた辺）
  {
    let svg = page + bars + feetSvg();
    anchors.forEach((p, i) => {
      svg += square(p.x, p.y, `m2-a${i}`);
      show(`m2-a${i}`, 0.8 + i * 0.25);
    });
    const seen = new Set();
    const edges = res.edges.filter((e) => {
      const k = `${r(e.x0)},${e.y0},${r(e.x1)},${e.y1}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    let inner = "";
    edges.forEach((e, i) => {
      const rise =
        e.kind === "drop"
          ? W * 0.45 + Math.abs(e.x1 - e.x0) * 0.08
          : Math.max(0, e.y0 - e.y1) + W * 0.45 + Math.abs(e.x1 - e.x0) * 0.08;
      inner += `<path d="${arcPath(e.x0, e.y0, e.x1, e.y1, rise)}" class="m-edge m2-e${i}"/>`;
      show(`m2-e${i}`, 1.8 + i * 0.3);
    });
    svg += stretch(inner);
    // 点が現れるたびにそちらを見て、つなぐ線が引かれると気づいて喜ぶ
    const w = watcher(2);
    const me = nx(start.x);
    anchors.forEach((p, i) => {
      w.t = 0.8 + i * 0.25;
      const dx = p.x - me;
      w.look(
        Math.abs(dx) < 4 ? 0 : Math.sign(dx) * LOOK * (dx * w.face > 0 ? 1 : -1),
        p.y > start.y + 4 ? LOOK * 0.6 : 0,
      );
    });
    w.t = 1.8;
    w.look(0, 0);
    w.notice(LOOK, LOOK * 0.5);
    w.t = Math.max(w.t, 1.8 + edges.length * 0.3 + 0.2);
    w.hopTwice().wait(0.6);
    while (w.t < T - 3.5) w.wait(0.5).peek().wait(0.6);
    watchers.push(w);
    scenes.push(svg);
  }
  // 3. 探す：調べた順に、足場までの時間（秒）が付き、最短の経路が残る
  {
    let svg = page + bars + feetSvg();
    anchors.forEach((p) => (svg += square(p.x, p.y, "")));
    res.order.forEach(([i, cost], k) => {
      const s = feet[i];
      svg += `<text x="${cssPct(s.x1)}" dx="1" y="${s.y + 18}" font-size="10" class="mono s-sub m3-c${k}">${cost.toFixed(2)}</text>`;
      show(`m3-c${k}`, 0.8 + k * 0.5);
    });
    const tp = 0.8 + res.order.length * 0.5 + 0.2;
    svg += `<g class="m3-p">${planSvg("m3-s")}</g>`;
    show("m3-p", tp);
    svg += `<svg x="${P(nx(goal.x))}" overflow="visible"><g class="m3-p"><circle cx="0" cy="${goal.y - 4}" r="7" class="m-ring m-pulse"/><circle cx="0" cy="${goal.y - 4}" r="2" class="s-ink"/></g></svg>`;
    css += `.m-pulse { transform-box: fill-box; transform-origin: center; animation: m-pulse 1.5s ease-in-out infinite; }
@keyframes m-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.2); } }
`;
    // 秒数が付いていくあいだは首をかしげ、経路が決まるとひらめいて、行き先を腕で指す
    const w = watcher(3);
    w.t = 0.8;
    while (w.t + 1.3 < tp) w.tilt().wait(0.2);
    w.t = Math.max(w.t, tp);
    w.notice(LOOK, LOOK * 0.6);
    // 腕は体の後ろ側にあるので、行き先に背を向けて、目だけ行き先へ向けて指す
    w.setFace(nx(goal.x) >= nx(start.x) ? -1 : 1);
    w.look(-LOOK * 0.6, LOOK * 0.8);
    w.point(1900).wait(2.1);
    w.look(0, 0);
    w.setFace(1);
    w.hopTwice();
    watchers.push(w);
    scenes.push(svg);
  }
  // 4. ついていく：キャラクターが、選んだ経路をたどる（歩く・端から小さく跳んで降りる）
  {
    const out = a.render(T, theme, { width: pw, rest: { ...goal, item: "box" } });
    css += out.css;
    let svg = page + bars + feetSvg();
    svg += `<g class="m4-p">${planSvg("")}</g>`;
    css += `.m4-p { animation: m4-p ${r(T)}s linear infinite; }
@keyframes m4-p { 0%, ${pc(START - 0.6)} { opacity: 0; } ${pc(START - 0.4)}, ${pc(START)} { opacity: 1; } ${pc(a.tags.done ?? a.t - 1.6)}, 100% { opacity: 0.25; } }
`;
    svg += `<svg x="${P(nx(goal.x))}" overflow="visible"><circle cx="0" cy="${goal.y - 4}" r="7" class="m-ring m-pulse"/></svg>`;
    svg += out.markup;
    scenes.push(svg);
  }
  watchers.forEach((w, i) => {
    const o = w.render(T, theme, { width: pw, rest: { ...start, item: "box" } });
    css += o.css;
    scenes[i] += o.markup;
  });

  // 並べる：列ごとに入れ子の svg（x・幅は割合）。絵の下に番号・見出し・説明
  let body = "";
  let y = 0;
  let H = 0;
  const rows = Math.ceil(4 / cols);
  for (let row = 0; row < rows; row++) {
    let rowH = 0;
    const cells = [];
    for (let c = 0; c < cols; c++) {
      const i = row * cols + c;
      if (i >= 4) break;
      const s = STEPS[i];
      const tw = pw - 4;
      // 手順の見出しは図の中の小見出し（20px）、番号は等幅の 13.6px（本文のコードと同じ）
      const head = h3Lines(s.title, 22, y + PH + 12, tw - 22);
      const desc = para(s.desc, 0, y + PH + 12 + head.h + 2, tw);
      const num = `<text x="0" y="${y + PH + 12 + H3.base - 1}" font-size="13.6" class="mono s-sub">${i + 1}</text>`;
      cells.push({
        i,
        c,
        svg: `<svg y="${y}" width="100%" height="${PH}" overflow="visible">${scenes[i]}</svg>${num}${head.svg}${desc.svg}`,
      });
      rowH = Math.max(rowH, PH + 12 + head.h + 2 + desc.h);
    }
    for (const cell of cells)
      body += `<svg x="${r(cell.c * (wp + gapP) * 1000) / 1000}%" width="${r(wp * 1000) / 1000}%" overflow="visible">${cell.svg}</svg>`;
    y += rowH + 24;
    H = y - 24;
  }
  const c = THEMES[theme];
  css += `.m-dot { stroke: ${c.sub}; stroke-width: 1; stroke-dasharray: 1 3; fill: none; }
.m-free { stroke: ${c.ink}; stroke-width: 2; fill: none; }
.m-anchor { fill: ${c.bg}; stroke: ${c.ink}; stroke-width: 1; }
.m-goal { fill: ${c.ink}; stroke: ${c.ink}; stroke-width: 1; }
.m-scan { stroke: ${c.ink}; stroke-width: 1; stroke-dasharray: 6 4; }
.m-edge { fill: none; stroke: ${c.sub}; stroke-width: 1; vector-effect: non-scaling-stroke; }
.m-arc { fill: none; stroke: ${c.ink}; stroke-width: 1.5; stroke-dasharray: 4 4; vector-effect: non-scaling-stroke; }
.m-walk { fill: none; stroke: ${c.ink}; stroke-width: 2; vector-effect: non-scaling-stroke; }
.m-ring { fill: none; stroke: ${c.ink}; stroke-width: 1.5; }
`;
  return fluid(t, H, body, theme, css);
}

// ---------------------------------------------------------------------------
// 5. 技術構成（中身を偽装する表。項目名の列と中身の列、行のあいだに細い線）
// ---------------------------------------------------------------------------

const STACK = [
  ["原稿", "Markdown（作品・活動）、YAML（出来事・記事）、TypeScript（プロフィール）"],
  ["読み込み", "Astro Content Collections。参照の誤りはビルドで止める"],
  ["ビルド", "Astro 7（静的出力）、TypeScript（strictest）、標準 CSS（デザイントークン）"],
  [
    "生成",
    "共有用の画像（OG、sharp）、見出し用のフォント（subset-font）、sitemap、旧 URL の転送、セキュリティヘッダー（CSP）",
  ],
  ["表示", "ページ間の View Transitions、ダークモード、和文の改行位置の調整（BudouX）"],
  ["配信", "Cloudflare Workers Static Assets。main へのマージで Workers Builds が自動でデプロイ"],
  ["検査", "プルリクエストごとに GitHub Actions で Vitest、Playwright、axe-core"],
];

function stack(t, theme) {
  const side = t.w >= 400;
  const lw = side ? 120 : 0;
  let body = hline(1, "s-rule");
  let y = 2;
  for (const [k, v] of STACK) {
    const top = y + 10;
    // 項目名は表の中の小見出し（20px）。横並びのときは中身の 1 行目とベースラインをそろえる
    const a = h3Lines(k, 0, side ? top - (H3.base - 18) : top, side ? lw - 12 : t.w);
    const b = para(v, lw, side ? top : top + a.h + 2, t.w - lw);
    body += a.svg + b.svg;
    y = top + (side ? Math.max(a.h - (H3.base - 18), b.h) : a.h + 2 + b.h) + 10;
    body += hline(y + 0.5, "s-hair");
    y += 1;
  }
  return fluid(t, y, body, theme);
}

// ---------------------------------------------------------------------------
// 6. 品質の確かめ方（中身を偽装する手順）。時計を持ったキャラクターが手順の印を順に訪ね、
//    着くたびに時計の針が回り（サイトの持ち物の反応）、通った手順に ✓ が付く
// ---------------------------------------------------------------------------

const CHECKS = [
  ["整形・型検査・単体テスト", "Prettier、astro check、Vitest を並列に"],
  ["ビルド", "原稿の参照の誤りはここで止める"],
  ["公開物の検査", "公開しない語、メールアドレス、内部リンクの切れ、台詞の参照先"],
  ["E2E", "全ページ、遷移、404 と転送、History、axe、画面の幅 280〜1920px"],
];
const QB = 30;

function quality(t, theme) {
  const M = 10;
  const wide = t.w >= 809;
  const a = new Actor({ id: "qb", W: QB, x: X(0), y: -QB, Wn: t.w, item: "clock" });
  let body = "";
  let marks = "";
  let css = "";
  let H;
  const checks = [];
  // 筋書き「順番に確かめて回る」：時計を持って手順の印を順に訪ね、手順ごとにちがう確かめ方をする。
  // 1. 並列に走る検査は、時計の針を回してすぐ済ませる。2. ビルドは座って待つ。3. 公開物は字をのぞき込んで調べる。
  // 4. E2E は、線の端まで走って戻る（狭い画面では見回す）。済んだ手順に ✓ が付く
  const act = [
    () => a.wait(0.1),
    () => a.sit(2.2).wait(0.1),
    () => a.peek(),
    () => {
      if (wide) {
        const back = a.x;
        a.walkTo(X(-a.D.body / 2 - 4, 100), { run: true });
        a.wait(0.2);
        a.walkTo(back, { run: true });
        a.setFace(-1);
      } else a.lookAround();
    },
  ];
  if (wide) {
    // 横に 4 列：上に手順をつなぐ線と印、下に見出しと説明
    const TOP = 40;
    const railY = TOP + M / 2;
    marks += hline(railY, "s-line");
    const cw = t.w / 4 - 16;
    let maxH = 0;
    CHECKS.forEach(([ti, de], i) => {
      const p = i * 25;
      const h1 = para(`${i + 1}. **${ti}**`, 0, TOP + M + 14, cw);
      const h2 = para(de, 0, TOP + M + 14 + h1.h, cw, { color: "muted" });
      const end = h1.lines.at(-1).w;
      const endTop = TOP + M + 14 + h1.h - LH;
      body += `<svg x="${p}%" overflow="visible">${h1.svg}${h2.svg}<g class="qc${i}" opacity="1"><text x="${r(end)}" y="${r(endTop + 18)}" class="s-ink" font-size="16" xml:space="preserve"> ✓</text></g></svg>`;
      marks += `<svg x="${p}%" overflow="visible"><rect x="0.75" y="${r(TOP + 0.75)}" width="${M - 1.5}" height="${M - 1.5}" class="s-frame s-paper"/><rect x="0" y="${TOP}" width="${M}" height="${M}" class="s-ink qc${i}" opacity="1"/></svg>`;
      maxH = Math.max(maxH, h1.h + h2.h);
      // 印の右どなり（線の上）に立つ。左端の印でも体が図からはみ出さない
      checks.push({ x: X(M + 4 + a.D.body / 2, p), y: railY });
    });
    H = TOP + M + 14 + maxH + 4;
    // 線の上に跳び込み、印の右どなりへ順に歩いて（離れていれば走って）行く
    a.place(X(-QB * 1.2), -QB * 0.3);
    a.wait(0.5);
    a.leap(checks[0].x, railY, { crouch: false, rise: QB * 0.8, approach: false });
    checks.forEach((c, i) => {
      if (i > 0) a.walkTo(c.x);
      a.setFace(-1);
      a.wait(0.2);
      act[i]();
      a.itemReaction();
      a.mark(`c${i}`);
      a.wait(0.9);
    });
  } else {
    // 縦に積む：左の余白に線と印、右に見出しと説明。キャラクターは余白の中で、印から印へ跳び降りる（文字には乗らない）
    const TOP = 40;
    const mx = 10; // 印の中心
    const tx = 32;
    let y = TOP;
    CHECKS.forEach(([ti, de], i) => {
      const h1 = para(`${i + 1}. **${ti}**`, tx, y, t.w - tx);
      const h2 = para(de, tx, y + h1.h, t.w - tx, { color: "muted" });
      const end = tx + h1.lines.at(-1).w;
      const endTop = y + h1.h - LH;
      const my = y + 12 - M / 2;
      body +=
        h1.svg +
        h2.svg +
        `<g class="qc${i}"><text x="${r(end)}" y="${r(endTop + 18)}" class="s-ink" font-size="16" xml:space="preserve"> ✓</text></g>`;
      marks += `<rect x="${mx - M / 2 + 0.75}" y="${r(my + 0.75)}" width="${M - 1.5}" height="${M - 1.5}" class="s-frame s-paper"/><rect x="${mx - M / 2}" y="${r(my)}" width="${M}" height="${M}" class="s-ink qc${i}"/>`;
      checks.push({ x: X(mx), y: my, s: surface(X(mx - M / 2), X(mx + M / 2), my) });
      y += h1.h + h2.h + 20;
    });
    marks = `<path d="M${mx} ${r(checks[0].y + M)}V${r(checks.at(-1).y)}" class="s-line"/>` + marks;
    H = y - 20 + 4;
    a.place(X(mx + QB * 2.5), -QB * 0.3);
    a.wait(0.5);
    checks.forEach((c, i) => {
      if (i === 0) a.leap(c.x, c.y, { crouch: false, rise: QB * 0.6, approach: false });
      else a.leap(c.x, c.y, { sup: checks[i - 1].s, approach: false });
      a.setFace(1);
      a.wait(0.2);
      act[i]();
      a.itemReaction();
      a.mark(`c${i}`);
      a.wait(0.9);
    });
  }
  a.wait(0.3)
    .notice(0, -LOOK * 0.5)
    .hopTwice()
    .wait(0.8);
  const rest = { x: a.x, y: a.y, item: "clock" };
  // 去る：横並びは右へ、縦積みは余白の中をまっすぐ下へ（文字の上を通らない）
  a.leap(wide ? X(a.x.a + QB * 1.4, a.x.p) : X(a.x.a - 2), H + QB * 1.5, { approach: false });
  const T = Math.ceil(a.t + 0.8);
  const pc = pcOf(T);
  // 通った手順の印が塗りつぶされ、見出しの終わりに ✓ が付く（動きを止めたときは、すべて付いた姿）
  CHECKS.forEach((_, i) => {
    const at = a.tags[`c${i}`] + 0.36;
    css += `.qc${i} { animation: qc${i} ${r(T)}s linear infinite; }
@keyframes qc${i} { 0%, ${pc(at - 0.001)} { opacity: 0; } ${pc(at + 0.15)}, ${pc(T - 0.5)} { opacity: 1; } ${pc(T - 0.15)}, 100% { opacity: 0; } }
`;
  });
  const out = a.render(T, theme, { width: t.w, rest });
  return fluid(t, H, marks + body + out.markup, theme, css + out.css);
}

// ---------------------------------------------------------------------------
// 7. 締め：ロゴ「kume」が部品から組み上がり、キャラクターが跳び込んできてお礼を言う
// ---------------------------------------------------------------------------

function footer(t, theme) {
  const wide = t.w >= 555;
  const logoW = wide ? Math.min(380, t.w * 0.5) : t.w * 0.8;
  const unit = logoW / 49.1;
  const TOP = 64;
  const lx = 0.3 * unit;
  const ly = TOP + 4.3 * unit;
  const FW = wide ? 44 : 36; // 大きい版はサイトと同じ大きさ
  const logoBottom = ly + 10 * unit;
  const ow = 150;
  const oh = 46;
  // OPEN の枠の位置（広い画面はロゴの右、狭い画面はロゴの下）
  const oy = wide ? ly - 4.3 * unit + (14.3 * unit - oh) / 2 + 8 : logoBottom + 30;
  const ox = wide ? X(-ow, 100) : X(0);
  const H = wide ? Math.max(logoBottom, oy + oh + 24) + 10 : oy + oh + 24 + 10;
  const a = new Actor({ id: "fb", W: FW, x: X(0), y: -40, Wn: t.w, item: "flag" });
  const mx = lx + (21.2 + 14.7) * unit;
  const my = ly;
  // 筋書き「見送り」：組み上がったロゴの「m」へ跳び込み、ページの終わりのサイトと同じく、お礼を言って手を振る。
  // 「e」の上を走って OPEN の枠へ跳び移り、腕で枠を指して入口を教え（広い画面だけ一言）、座って見送る。
  // 最後に枠から跳び降りて去る
  a.place(X(mx - FW * 3), -FW * 0.2);
  a.wait(1.2);
  a.leap(X(mx), my, { crouch: false, rise: FW * 0.8, approach: false });
  a.look(0, -LOOK * 0.4);
  a.expr("happy", 1300);
  const said = a.say(eventLines.end[0]);
  a.wave();
  a.t = said + 0.4;
  a.look(0, 0);
  a.hopTwice().wait(0.6);
  const eEnd = lx + 48.6 * unit;
  const logoTop = surface(X(lx + 21.2 * unit), X(eEnd), my);
  a.walkTo(X(eEnd - a.D.body / 2 - 2), { run: true });
  // OPEN の枠の上の、真ん中より少し右
  const onBox = X(ox.a + ow * 0.6, ox.p);
  a.leap(onBox, oy, { sup: logoTop });
  a.wait(0.3);
  // 腕は体の後ろ側（左）にあり、左下を指す（サイトの point と同じ）。右を向いたまま、左下の OPEN の字を見て指す
  a.setFace(1);
  a.look(-LOOK * 0.6, LOOK * 0.8);
  if (wide) a.say(pageLines.entrance.spots.open.say[0]);
  a.point(2200);
  a.wait(2.4);
  a.look(0, 0);
  a.hush();
  a.sit(2.4).wait(0.3);
  a.itemReaction();
  a.wait(0.9);
  const rest = { x: onBox, y: oy, item: "flag" };
  // 枠から下へ跳び降りて去る
  a.leap(X(onBox.a + FW * 1.3, onBox.p), H + FW * 1.6, { approach: false });
  const T = Math.ceil(a.t + 0.6);
  const pc = pcOf(T);
  let i = 0;
  let pieces = "";
  let css = "";
  const n = LOGO_LETTERS.reduce((s, l) => s + l.parts.length, 0);
  for (const l of LOGO_LETTERS)
    for (const part of l.parts) {
      const ang = (i * 2.399) % (2 * Math.PI);
      const dx = Math.cos(ang) * (8 + (i % 5) * 3);
      const dy = Math.sin(ang) * (6 + (i % 4) * 2.5);
      const rot = ((i * 47) % 120) - 60;
      const delay = (i / n) * 0.9;
      const c = `lp${i}`;
      pieces += `<g transform="translate(${l.x} 0)"><path d="${part.d}" class="lp ${c}"/></g>`;
      const off = `transform: translate(${r(dx)}px, ${r(dy)}px) rotate(${rot}deg); opacity: 0;`;
      css += `.${c} { animation: ${c} ${T}s infinite; }
@keyframes ${c} { 0%, ${pc(0.1 + delay)} { ${off} } ${pc(1.1 + delay)}, ${pc(T - 1.4)} { transform: none; opacity: 1; } ${pc(T - 0.4)}, 100% { ${off} } }
`;
      i++;
    }
  css += `.lp { transform-box: fill-box; transform-origin: center; animation-timing-function: cubic-bezier(.22,1,.36,1); }\n`;
  const fg = THEMES[theme].fg;
  let body = `<g transform="translate(${r(lx)} ${r(ly)}) scale(${r(unit)})" fill="${fg}" stroke="${fg}" stroke-width="0.22">${pieces}</g>`;
  const open = (x, y, anchor) =>
    `<rect x="${x + 0.5}" y="${r(y + 0.5)}" width="${ow - 1}" height="${oh - 1}" class="box-strong"/><text x="${x + ow / 2}" y="${r(y + oh / 2 + 5)}" font-size="15" letter-spacing="4" text-anchor="middle" class="fg mono">OPEN</text><text x="${anchor === "end" ? x + ow : x}" y="${r(y + oh + 24)}" font-size="13.6" class="muted mono"${anchor === "end" ? ' text-anchor="end"' : ""}>9me.dev</text>`;
  if (wide) body += `<svg x="100%" overflow="visible">${open(-ow, oy, "end")}</svg>`;
  else body += open(0, oy);
  const out = a.render(T, theme, { width: t.w, rest });
  return fluid(t, H, body + out.markup, theme, css + out.css);
}

// ---------------------------------------------------------------------------
// ドキュメントへのリンク（完全に偽装する。本文の箇条書きと同じ見た目で、リンクは本文の色に下線）
// 1 行ずつ左に寄せて等倍で出す（伸ばさない）
// ---------------------------------------------------------------------------

export const DOCS = [
  { path: "CLAUDE.md", desc: "方針・掲載ルール・作業ルール。エージェントも同じルールに従う" },
  {
    path: "docs/decisions/",
    desc: "技術判断の記録（ADR）。構成、URL、情報設計、デザインの版ごとの変更、キャラクター、性能、セキュリティなど",
  },
  { path: "docs/operations.md", desc: "内容を変える・足すときの手順、コマンド、配信の設定" },
  { path: "docs/design/worklog.md", desc: "デザインとインタラクションの作業記録" },
  { path: "docs/readme/README.md", desc: "この README の図版の作り方" },
];

/** 箇条書きの 1 項目（本文と同じ字下げ・印） */
function docItem(src, gapTop) {
  return (t, theme) => {
    const x = 32;
    const p = para(src, x, gapTop, t.w - x);
    const body = `<circle cx="17" cy="${gapTop + 13}" r="3" class="ink"/>` + p.svg;
    const w = Math.ceil(Math.max(...p.lines.map((l) => x + l.w)) + 2);
    const H = gapTop + p.h;
    return { w, h: H, svg: svgDoc(w, H, body, theme) };
  };
}

export const FIGURES = [
  {
    key: "ideas",
    draw: ideas,
    alt: `固定するものと変化させるもの。固定するもの：${FIXED.join("、")}。変化させるもの：${CHANGING.join("、")}`,
  },
  {
    key: "pages",
    draw: pages,
    alt: `ページ構成。${ENTRANCE.name}（${ENTRANCE.path}、${ENTRANCE.desc}）から ${HOME.name}（${HOME.path}、${HOME.desc}）へ進み、そこから ${PAGES.map((pg) => `${pg.name}（${pg.path}、${pg.desc}）`).join("、")} へ分かれる`,
  },
  {
    key: "mechanism",
    draw: mechanism,
    alt: `キャラクターの仕組み。${STEPS.map((s, i) => `${i + 1}. ${s.title}：${s.desc}`).join("。")}`,
  },
  {
    key: "stack",
    draw: stack,
    alt: `技術構成。${STACK.map(([a, b]) => `${a}：${b}`).join("。")}`,
  },
  {
    key: "quality",
    draw: quality,
    alt: `確かめる順番。${CHECKS.map(([a, b], i) => `${i + 1}. ${a}：${b}`).join("。")}`,
  },
  {
    key: "footer",
    draw: footer,
    href: "https://9me.dev",
    alt: "kume のロゴの上でキャラクターが「最後まで見てくれてありがとう」と言っている。OPEN：https://9me.dev を開く",
  },
  ...LINKS,
  ...DOCS.map((doc, i) => ({
    key: `doc-${i}`,
    draw: docItem(`[[\`${doc.path}\`]]：${doc.desc}`, i === 0 ? 0 : 4),
    href: `./${doc.path}`,
    alt: `${doc.path}：${doc.desc}`,
  })),
];
