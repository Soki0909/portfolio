/**
 * README の図。扱いを 3 つに分ける（docs/readme/README.md「3 つの扱い」）。
 * - 中身を偽装する図（表・ページ構成・手順）：罫線や枠はサイト（9me.dev）の作りで描き、
 *   中の字は GitHub の本文と同じ書体・大きさ・色（md.mjs の drawLine）で描く。表と文章にはキャラクターを入れない
 * - デザインをつける図（仕組みの図・リンクのカード・締め）：サイトと同じ見た目で作り込む
 * 本文欄の幅ごとに等倍で描く。draw(tier, theme) は { w, h, svg } を返す。tier.w は版の幅（px）。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND_ICONS } from "../../src/data/brand-icons.ts";
import { LOGO_LETTERS } from "../../src/lib/logo.ts";
import {
  THEMES,
  buddyCss,
  esc,
  motionCss,
  placeBuddy,
  plan,
  rect,
  round as r,
  svgDoc,
  switchCss,
  text,
  textWidth,
  wrap,
} from "./lib.mjs";
import { LH, drawLine, layoutInline } from "./md.mjs";

/** 図の中のキャラクターの大きさ（局所座標の 1 が何 px か） */
const S = 0.7;
/** 表示してから動き始めるまでの秒数 */
const ENTER = 2.5;

const at = (t, T) => `${r((t / T) * 100)}%`;

/** 目をにっこりにする時間帯 */
const happy = (id, on, off, T) =>
  switchCss(
    `${id}-eye-happy`,
    "opacity",
    [
      [0, 0],
      [on, 1],
      [off, 0],
    ],
    T,
  ) +
  switchCss(
    `${id}-eye-open`,
    "opacity",
    [
      [0, 1],
      [on, 0],
      [off, 1],
    ],
    T,
  );

/** 不透明度を [[秒, 値]...] で切り替える */
const fade = (cls, changes, T, f = 0.25) => switchCss(cls, "opacity", changes, T, { fade: f });

/** 本文と同じ組みの段落。{ svg, h, lines }（lines は折り返した行。w は行の幅） */
function para(src, x, top, maxW, { color = "fg" } = {}) {
  const lines = layoutInline(src, maxW);
  const svg = lines.map((l, i) => drawLine(l, x, top + i * LH, { color })).join("");
  return { svg, h: lines.length * LH, lines };
}

// ---------------------------------------------------------------------------
// 1. 固定するもの・変化させるもの（中身を偽装する表）
// ---------------------------------------------------------------------------

const FIXED = ["文章", "見出し", "情報の順序", "導線（リンクの位置）", "基本の配置"];
const CHANGING = [
  "出現とページ遷移の動き",
  "ホバー・タップへの反応",
  "一緒に見て回るキャラクター",
  "ライト・ダークの配色",
];

/** 列の見出しの下に太い線、項目のあいだに細い線（サイトの一覧と同じ作り） */
function listColumn(title, items, x, top, w) {
  let svg = para(`**${title}**`, x, top, w).svg;
  let y = top + LH + 8;
  svg += `<path d="M${r(x)} ${r(y)}H${r(x + w)}" class="s-rule"/>`;
  y += 1;
  items.forEach((it) => {
    const p = para(it, x, y + 8, w);
    svg += p.svg;
    y += p.h + 16;
    svg += `<path d="M${r(x)} ${r(y + 0.5)}H${r(x + w)}" class="s-hair"/>`;
    y += 1;
  });
  return { svg, h: y - top };
}

function ideas(t, theme) {
  const W = t.w;
  let body;
  let H;
  if (W >= 570) {
    const gap = 24;
    const cw = (W - gap) / 2;
    const a = listColumn("固定するもの", FIXED, 0, 0, cw);
    const b = listColumn("変化させるもの", CHANGING, cw + gap, 0, cw);
    body = a.svg + b.svg;
    H = Math.max(a.h, b.h);
  } else {
    const a = listColumn("固定するもの", FIXED, 0, 0, W);
    const b = listColumn("変化させるもの", CHANGING, 0, a.h + 24, W);
    body = a.svg + b.svg;
    H = a.h + 24 + b.h;
  }
  H = Math.ceil(H);
  return { w: W, h: H, svg: svgDoc(W, H, body, theme) };
}

// ---------------------------------------------------------------------------
// 2. ページ構成（中身を偽装するサイトマップ。キャラクターが入口から各ページへ跳び移る）
// ---------------------------------------------------------------------------

const ENTRANCE = {
  name: "入口",
  path: "/",
  desc: "Open で本編へ。ほかの場所を押すと白黒が反転する",
};
const HOME = { name: "Home", path: "/home", desc: "代表作品・主な実績・最近の出来事" };
const PAGES = [
  { name: "Works", path: "/works", desc: "作品の一覧と詳細。担当・成果・使用技術・開発の歩み" },
  { name: "Activities", path: "/activities", desc: "イベント運営などの活動" },
  { name: "History", path: "/history", desc: "作品と活動を年ごとの時系列で横断する" },
  { name: "Articles", path: "/articles", desc: "記事と発表" },
  { name: "About", path: "/about", desc: "プロフィール、技術と使った作品の対応" },
];

function pages(t, theme) {
  const W = t.w;
  const IND = 28;
  const M = 8; // 印（四角）の大きさ
  const nodes = [
    { ...ENTRANCE, level: 0 },
    { ...HOME, level: 1 },
    ...PAGES.map((pg) => ({ ...pg, level: 2 })),
  ];
  const top0 = 16; // 1 行目の上に、キャラクターが降りてくる空き
  let y = top0;
  let body = "";
  for (const n of nodes) {
    const x = n.level * IND;
    const tx = x + M + 12;
    const p1 = para(`**${n.name}** \`${n.path}\``, tx, y, W - tx);
    const p2 = para(n.desc, tx, y + p1.h, W - tx, { color: "muted" });
    n.top = y;
    n.mx = x;
    n.my = y + 12 - M / 2;
    body += p1.svg + p2.svg;
    y += p1.h + p2.h + 12;
  }
  // 木の線：親の印の中心から下へ、子の印の左まで
  let tree = "";
  const kids = (lv) => nodes.filter((n) => n.level === lv);
  for (const lv of [1, 2]) {
    const parent = kids(lv - 1).at(-1);
    const ch = kids(lv);
    const cx = parent.mx + M / 2;
    tree += `<path d="M${r(cx)} ${r(parent.my + M)}V${r(ch.at(-1).my + M / 2)}" class="s-line"/>`;
    for (const c of ch)
      tree += `<path d="M${r(cx)} ${r(c.my + M / 2)}H${r(c.mx)}" class="s-line"/>`;
  }
  const marks = nodes
    .map((n) =>
      n.level === 0
        ? `<rect x="${r(n.mx + 0.75)}" y="${r(n.my + 0.75)}" width="${M - 1.5}" height="${M - 1.5}" class="s-frame"/>`
        : `<rect x="${r(n.mx)}" y="${r(n.my)}" width="${M}" height="${M}" class="s-ink"/>`,
    )
    .join("");
  const H = Math.ceil(y - 12 + 4);
  // キャラクター：入口の印の上に降り、Home、各ページの印へ順に跳び移って、最後の印から下へ去る
  const id = "pb";
  const spot = (n) => [n.mx + M / 2, n.my];
  const segs = [{ at: [spot(nodes[0])[0], -30] }, { wait: ENTER }];
  segs.push({ fall: spot(nodes[0]), dur: 0.5 }, { wait: 0.8 });
  nodes.slice(1).forEach((n, i) => {
    segs.push({ jump: spot(n), h: 8, dur: 0.5 });
    segs.push({ wait: i === 0 ? 0.8 : 0.45 });
  });
  segs.push({ wait: 0, tag: "goal" }, { wait: 1.6 });
  const last = spot(nodes.at(-1));
  segs.push(
    { walk: [last[0] - 18, last[1]], dur: 0.35 },
    { fall: [last[0] - 24, H + 30], dur: 0.5 },
  );
  const p = plan({ x: spot(nodes[0])[0], y: -30 }, segs, 0);
  const T = Math.ceil(p.end + 7);
  p.T = T;
  const css =
    buddyCss(id, theme) +
    motionCss(id, p, { scale: S }) +
    happy(id, p.tags.goal, p.tags.goal + 1.6, T);
  body = tree + marks + body + placeBuddy(id, {}, { x: spot(nodes[0])[0], y: -30, scale: S });
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { css }) };
}

// ---------------------------------------------------------------------------
// 3. キャラクターの仕組み（デザインをつける図。4 つの場面を並べ、小さなページの絵で手順を見せる）
// ---------------------------------------------------------------------------

const STEPS = [
  { title: "測る", desc: "文字の各行と画像・線・枠の位置を測り、足場にする" },
  { title: "つなぐ", desc: "足場の端を点にして、歩く・落ちる・跳ぶでつなぐ" },
  { title: "探す", desc: "ダイクストラ法で、最短時間の経路を選ぶ" },
  { title: "ついていく", desc: "スクロールとページの移動についていく" },
];

/** 小さなページの絵。行（灰色の帯）3 本と、その上端の足場 */
function miniPage(w) {
  const pad = 14;
  const bars = [
    { x: pad, y: 30, w: (w - pad * 2) * 0.62 },
    { x: pad + (w - pad * 2) * 0.3, y: 58, w: (w - pad * 2) * 0.7 },
    { x: pad, y: 86, w: (w - pad * 2) * 0.46 },
  ];
  return { bars, h: 104 };
}

function mechanism(t, theme) {
  const W = t.w;
  const cols = W >= 838 ? 4 : W >= 570 ? 2 : 1;
  const gap = 16;
  const cw = (W - gap * (cols - 1)) / cols;
  const pw = Math.min(cw, 300);
  const mp = miniPage(pw);
  const id = "mb";
  let body = "";
  let css = buddyCss(id, theme);
  // 経路（場面 3・4 で使う）：1 本目の終わり → 2 本目へ落ちる → 2 本目を左へ → 3 本目へ落ちる → 3 本目の終わり
  const [b1, b2, b3] = mp.bars;
  const route = [
    [b1.x + 6, b1.y],
    [b1.x + b1.w, b1.y],
    [b1.x + b1.w + 8, b2.y],
    [b2.x + 6, b2.y],
    [b2.x - 8, b3.y],
    [b3.x + b3.w - 6, b3.y],
  ];
  const routeD = route.map(([x, y], i) => `${i ? "L" : "M"}${r(x)} ${r(y)}`).join("");
  let len = 0;
  for (let i = 1; i < route.length; i++)
    len += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
  // 時間割（全部の場面で共通）
  const T = 14;
  const tMeasure = ENTER;
  const tLink = ENTER + 1.2;
  const tSearch = ENTER + 2.4;
  const tFollow = ENTER + 3.8;
  const rowsH = [];
  let y = 0;
  const cells = [];
  STEPS.forEach((st, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * (cw + gap);
    const textW = cw;
    const title = para(`**${st.title}**`, x + 22, 0, textW - 22);
    const desc = para(st.desc, x, 0, textW);
    cells.push({ i, x, row, h: mp.h + 12 + LH + desc.h });
  });
  const rows = Math.ceil(STEPS.length / cols);
  for (let rI = 0; rI < rows; rI++)
    rowsH.push(Math.max(...cells.filter((c) => c.row === rI).map((c) => c.h)));
  const rowTop = (rI) => rowsH.slice(0, rI).reduce((a, b) => a + b + 24, 0);
  STEPS.forEach((st, i) => {
    const c = cells[i];
    const x = c.x;
    const top = rowTop(c.row);
    const g = (inner) => `<g transform="translate(${r(x)} ${r(top)})">${inner}</g>`;
    // 絵の枠と行
    let pic = `<rect x="0.5" y="0.5" width="${r(pw - 1)}" height="${mp.h - 1}" class="s-surface"/>`;
    pic += mp.bars
      .map(
        (b) =>
          `<rect x="${r(b.x)}" y="${r(b.y)}" width="${r(b.w)}" height="10" class="s-sub" opacity=".35"/>`,
      )
      .join("");
    const ends = mp.bars
      .map(
        (b) =>
          `<rect x="${r(b.x - 2)}" y="${r(b.y - 2)}" width="4" height="4" class="s-ink"/><rect x="${r(b.x + b.w - 2)}" y="${r(b.y - 2)}" width="4" height="4" class="s-ink"/>`,
      )
      .join("");
    const feet = mp.bars
      .map((b) => `<path d="M${r(b.x)} ${r(b.y)}H${r(b.x + b.w)}" class="s-dash"/>`)
      .join("");
    if (i === 0) {
      pic += `<g class="m1">${feet}${ends}</g>`;
      css += `.m1 { animation: m1 ${T}s infinite; }
@keyframes m1 { 0%, ${at(tMeasure, T)} { opacity: 0; } ${at(tMeasure + 0.5, T)}, ${at(T - 0.6, T)} { opacity: 1; } 100% { opacity: 0; } }
`;
    } else {
      pic += feet + ends;
    }
    if (i === 1) {
      // 端どうしを結ぶ弧（落ちる・跳ぶ）
      let arcs = "";
      for (let k = 0; k < 2; k++) {
        const a = mp.bars[k];
        const b = mp.bars[k + 1];
        arcs += `<path d="M${r(a.x + a.w)} ${r(a.y)}Q${r(a.x + a.w + 12)} ${r(a.y)} ${r(Math.min(a.x + a.w, b.x + b.w) + 2)} ${r(b.y)}" class="s-line"/>`;
        arcs += `<path d="M${r(a.x)} ${r(a.y)}Q${r(Math.min(a.x, b.x) - 10)} ${r((a.y + b.y) / 2)} ${r(b.x)} ${r(b.y)}" class="s-line"/>`;
      }
      pic += `<g class="m2">${arcs}</g>`;
      css += `.m2 { animation: m2 ${T}s infinite; }
@keyframes m2 { 0%, ${at(tLink, T)} { opacity: 0; } ${at(tLink + 0.5, T)}, ${at(T - 0.6, T)} { opacity: 1; } 100% { opacity: 0; } }
`;
    }
    if (i === 2) {
      pic += `<path d="${routeD}" class="m3" fill="none" stroke-width="2.2" stroke-linejoin="round" stroke-dasharray="${r(len)}" stroke-dashoffset="${r(len)}" style="stroke: ${THEMES[theme].ink}"/>`;
      css += `.m3 { animation: m3 ${T}s infinite; }
@keyframes m3 { 0%, ${at(tSearch, T)} { stroke-dashoffset: ${r(len)}; } ${at(tSearch + 1.2, T)}, 100% { stroke-dashoffset: 0; } }
`;
    }
    if (i === 3) pic += `<path d="${routeD}" class="s-dash"/>`;
    body += g(
      pic + `<rect x="0.5" y="0.5" width="${r(pw - 1)}" height="${mp.h - 1}" class="s-line"/>`,
    );
    // 番号と見出し、説明（本文と同じ組み）
    const ty = top + mp.h + 12;
    body += `<text x="${r(x)}" y="${r(ty + 18)}" class="mono s-sub" font-size="13.6">${i + 1}</text>`;
    body += para(`**${st.title}**`, x + 22, ty, cw - 22).svg;
    body += para(st.desc, x, ty + LH, cw).svg;
    if (i === 3) {
      // キャラクターが経路をたどる（場面 4 の絵の中）
      const ox = x;
      const oy = top;
      const segs = [{ at: [ox + route[0][0], oy + route[0][1]] }, { wait: tFollow }];
      segs.push({ walk: [ox + route[1][0], oy + route[1][1]], dur: 0.9 });
      segs.push({ fall: [ox + route[2][0], oy + route[2][1]], dur: 0.35 });
      segs.push({ walk: [ox + route[3][0], oy + route[3][1]], dur: 0.9 });
      segs.push({ fall: [ox + route[4][0], oy + route[4][1]], dur: 0.35 });
      segs.push({ walk: [ox + route[5][0], oy + route[5][1]], dur: 0.8 });
      segs.push({ wait: 0, tag: "goal" }, { wait: 1.4 });
      segs.push({ jump: [ox + route[0][0], oy + route[0][1]], h: 18, dur: 0.8 });
      const p = plan({ x: ox + route[0][0], y: oy + route[0][1] }, segs, T);
      p.T = T;
      css += motionCss(id, p, { scale: 0.62 }) + happy(id, p.tags.goal, p.tags.goal + 1.4, T);
      body += placeBuddy(id, {}, { x: ox + route[0][0], y: oy + route[0][1], scale: 0.62 });
    }
  });
  const H = Math.ceil(rowTop(rows - 1) + rowsH.at(-1));
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { css }) };
}

// ---------------------------------------------------------------------------
// 4. 技術構成（中身を偽装する表。項目名の列と中身の列、行のあいだに細い線）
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
  const W = t.w;
  const side = W >= 406;
  const lw = side ? 104 : 0;
  let y = 0;
  let body = `<path d="M0 1H${W}" class="s-rule"/>`;
  y = 2;
  for (const [k, v] of STACK) {
    const top = y + 10;
    const a = para(`**${k}**`, 0, top, side ? lw - 12 : W);
    const b = para(v, lw, side ? top : top + a.h, W - lw);
    body += a.svg + b.svg;
    y = top + (side ? Math.max(a.h, b.h) : a.h + b.h) + 10;
    body += `<path d="M0 ${r(y + 0.5)}H${W}" class="s-hair"/>`;
    y += 1;
  }
  const H = Math.ceil(y);
  return { w: W, h: H, svg: svgDoc(W, H, body, theme) };
}

// ---------------------------------------------------------------------------
// 5. 品質の確かめ方（中身を偽装する手順。左に縦の線と印、時計を持ったキャラクターが上から順に下りる）
// ---------------------------------------------------------------------------

const CHECKS = [
  ["整形・型検査・単体テスト", "Prettier、astro check、Vitest を並列に"],
  ["ビルド", "原稿の参照の誤りはここで止める"],
  ["公開物の検査", "公開しない語、メールアドレス、内部リンクの切れ、台詞の参照先"],
  ["E2E", "全ページ、遷移、404 と転送、History、axe、画面の幅 280〜1920px"],
];

function quality(t, theme) {
  const W = t.w;
  const M = 10;
  const rail = M / 2;
  const tx = M + 16;
  const top0 = 16;
  let y = top0;
  let body = "";
  const steps = CHECKS.map(([a, b], i) => {
    const p1 = para(`${i + 1}. **${a}**`, tx, y, W - tx);
    const p2 = para(b, tx, y + p1.h, W - tx, { color: "muted" });
    const s = { top: y, my: y + 12 - M / 2, end: tx + p1.lines.at(-1).w, endTop: y + p1.h - LH };
    body += p1.svg + p2.svg;
    y += p1.h + p2.h + 16;
    return s;
  });
  const H = Math.ceil(y - 16 + 4);
  let rails = `<path d="M${rail} ${r(steps[0].my + M)}V${r(steps.at(-1).my)}" class="s-line"/>`;
  rails += steps
    .map(
      (s) =>
        `<rect x="0.75" y="${r(s.my + 0.75)}" width="${M - 1.5}" height="${M - 1.5}" class="s-frame s-paper"/>`,
    )
    .join("");
  const id = "qb";
  const segs = [{ at: [rail, -30] }, { wait: ENTER }];
  segs.push({ fall: [rail, steps[0].my], dur: 0.5 });
  steps.forEach((s, i) => {
    if (i > 0)
      segs.push({ walk: [rail + 9, steps[i - 1].my], dur: 0.2 }, { fall: [rail, s.my], dur: 0.45 });
    segs.push({ wait: 0.5, tag: `c${i}` }, { wait: 0.6 });
  });
  segs.push({ wait: 0, tag: "done" }, { wait: 1.6 });
  segs.push(
    { walk: [rail + 10, steps.at(-1).my], dur: 0.2 },
    { fall: [rail + 16, H + 30], dur: 0.5 },
  );
  const p = plan({ x: rail, y: -30 }, segs, 0);
  const T = Math.ceil(p.end + 7);
  p.T = T;
  let css = buddyCss(id, theme) + motionCss(id, p, { scale: S });
  css += `.${id}-item-clock .clock-hand { transform-box: view-box; transform-origin: 12px 1.6px; animation: ${id}-hand 1.6s linear infinite; }
@keyframes ${id}-hand { to { transform: rotate(360deg); } }
`;
  // 通った手順の印が塗りつぶされ、見出しの終わりに ✓ が付く
  let marks = "";
  steps.forEach((s, i) => {
    marks += `<g class="c${i}"><rect x="0" y="${r(s.my)}" width="${M}" height="${M}" class="s-ink"/><text x="${r(s.end)}" y="${r(s.endTop + 18)}" class="s-ink" font-size="16" xml:space="preserve"> ✓</text></g>`;
    css += fade(
      `c${i}`,
      [
        [0, 0],
        [p.tags[`c${i}`] + 0.1, 1],
        [T - 1, 0],
      ],
      T,
      0.15,
    );
  });
  css += happy(id, p.tags.done, p.tags.done + 1.6, T);
  body = rails + marks + body + placeBuddy(id, { items: ["clock"] }, { x: rail, y: -30, scale: S });
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { css }) };
}

// ---------------------------------------------------------------------------
// 6. リンクのカード（デザインをつける。Soki0909 のプロフィールの README と同じ作り）
// ---------------------------------------------------------------------------

const GLASSES_SVG = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../../src/assets/icon/glasses.svg"),
  "utf8",
);
const GLASSES_PATHS = [...GLASSES_SVG.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);

/** 眼鏡（サイトのアイコン）。幅 w、左上 (x, y) */
function glassesIcon(x, y, w, cls = "") {
  const s = w / 986;
  return `<g transform="translate(${r(x - 21 * s)} ${r(y - 159 * s)}) scale(${r(s * 1000) / 1000})"><g class="${cls}" fill-rule="evenodd">${GLASSES_PATHS.map((d) => `<path d="${d}" class="s-ink"/>`).join("")}</g></g>`;
}

function card({ icon, title, sub, desc }) {
  return (t, theme) => {
    const W = t.w;
    const wide = W >= 406;
    const c = THEMES[theme];
    const box = wide ? 44 : 36;
    const tx = wide ? 96 : 18;
    const titleSize = wide ? 21 : 20;
    const descSize = 15;
    const descW = W - box - 18 - 16 - tx;
    const dl = wrap(desc, descSize, descW);
    const H = Math.max(wide ? 90 : 0, 26 + 30 + dl.length * 24 + 12);
    let body = `<rect x="0.75" y="0.75" width="${r(W - 1.5)}" height="${r(H - 1.5)}" class="s-frame"/>`;
    if (wide) body += icon(16, H / 2);
    body += `<text x="${tx}" y="38" font-size="${titleSize}" font-weight="700" class="s-ink">${esc(title)}<tspan dx="10" font-size="14" font-weight="400" class="mono s-sub">${esc(sub)}</tspan></text>`;
    body += dl
      .map(
        (l, i) =>
          `<text x="${tx}" y="${68 + i * 24}" font-size="${descSize}" class="s-sub">${esc(l)}</text>`,
      )
      .join("");
    const bx = W - box - 18;
    const by = (H - box) / 2;
    body += `<rect x="${r(bx)}" y="${r(by)}" width="${box}" height="${box}" class="s-ink"/><g transform="translate(${r(bx + box / 2)} ${r(by + box / 2)})"><g class="nudge"><path d="M-9 0h16M1 -7l7 7l-7 7" fill="none" stroke="${c.bg}" stroke-width="2.4" stroke-linecap="square"/></g></g>`;
    const css = `@keyframes nudge { 0%, 100% { transform: translateX(-3px); } 50% { transform: translateX(3px); } } .nudge { animation: nudge 1.6s ease-in-out infinite; }
@keyframes wink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.25); } } .wink { transform-box: fill-box; transform-origin: center; animation: wink 6s ease-in-out 1.5s infinite; }
`;
    // 次のカードとのあいだ
    const Hall = H + 12;
    return { w: W, h: Hall, svg: svgDoc(W, Hall, body, theme, { css }) };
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
// ドキュメントへのリンク（完全に偽装する。本文の箇条書きと同じ見た目で、リンクは本文の色に下線）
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

// ---------------------------------------------------------------------------
// 7. 締め：ロゴ「kume」が部品から組み上がり、キャラクターがお礼を言う
// ---------------------------------------------------------------------------

function footer(t, theme) {
  const W = t.w;
  const wide = W >= 570;
  const logoW = wide ? Math.min(380, W * 0.5) : W * 0.8;
  const unit = logoW / 49.1;
  const lx = 0.3 * unit;
  const ly = 64 + 4.3 * unit;
  const T = 16;
  let i = 0;
  let pieces = "";
  let css = "";
  const n = LOGO_LETTERS.reduce((a, l) => a + l.parts.length, 0);
  for (const l of LOGO_LETTERS) {
    for (const part of l.parts) {
      // 散らばり方は部品の番号から決める（毎回同じ）
      const a = (i * 2.399) % (2 * Math.PI);
      const dx = Math.cos(a) * (8 + (i % 5) * 3);
      const dy = Math.sin(a) * (6 + (i % 4) * 2.5);
      const rot = ((i * 47) % 120) - 60;
      const delay = (i / n) * 0.9;
      const c = `lp${i}`;
      pieces += `<g transform="translate(${l.x} 0)"><path d="${part.d}" class="lp ${c}"/></g>`;
      // 組み上がった姿がふだんの姿。周期の終わりに散らばり、はじめに組み上がる
      css += `.${c} { animation: ${c} ${T}s infinite; }
@keyframes ${c} { 0% { transform: translate(${r(dx)}px, ${r(dy)}px) rotate(${rot}deg); opacity: 0; } ${at(0.1 + delay, T)} { transform: translate(${r(dx)}px, ${r(dy)}px) rotate(${rot}deg); opacity: 0; } ${at(1.1 + delay, T)}, ${at(T - 1.4, T)} { transform: none; opacity: 1; } ${at(T - 0.4, T)}, 100% { transform: translate(${r(dx)}px, ${r(dy)}px) rotate(${rot}deg); opacity: 0; } }
`;
      i++;
    }
  }
  css += `.lp { transform-box: fill-box; transform-origin: center; animation-timing-function: cubic-bezier(.22,1,.36,1); }`;
  const fg = THEMES[theme].fg;
  let body = `<g transform="translate(${r(lx)} ${r(ly)}) scale(${r(unit)})" fill="${fg}" stroke="${fg}" stroke-width="0.22">${pieces}</g>`;
  // キャラクター：「m」の右の山の上に立つ
  const mx = lx + (21.2 + 14.7) * unit;
  const my = ly;
  const id = "fb";
  const p = plan({ x: mx, y: my }, [{ wait: T }], T);
  css += buddyCss(id, theme) + motionCss(id, p, { scale: 0.9 });
  css += happy(id, 2.2, T - 2, T);
  css += fade(
    "bubble",
    [
      [0, 0],
      [2.4, 1],
      [T - 2, 0],
    ],
    T,
  );
  // 動きを減らす設定では、吹き出しを出したまま止める
  css += `@media (prefers-reduced-motion: reduce) { .bubble { opacity: 1; } }\n`;
  body += placeBuddy(id, {}, { x: mx, y: my, scale: 0.9 });
  // 吹き出し（角丸・細い線・等幅の字。サイトの吹き出しと同じ作り）
  const msg = "最後まで見てくれてありがとう";
  const bs = 13.6;
  const bw = textWidth(msg, bs, { mono: true }) + 20;
  const bx = Math.min(Math.max(0.5, mx - bw / 2), W - bw - 0.5);
  const by = my - 30 - 32;
  body += `<g class="bubble"><rect x="${r(bx)}" y="${r(by)}" width="${r(bw)}" height="26" rx="8" class="box-strong" fill="none"/><path d="M${r(mx - 5)} ${r(by + 26)}l5 5 5 -5" class="paper" style="stroke-linejoin:miter"/><rect x="${r(mx - 4)}" y="${r(by + 25)}" width="8" height="1.6" class="bgc"/>${text(bx + 10, by + 17.5, msg, { size: bs, mono: true })}</g>`;
  // サイトへの入口（サイトの Open の箱と同じ形）。図全体が https://9me.dev へのリンク
  const logoBottom = ly + 10 * unit;
  const ow = 150;
  const oh = 46;
  let ox;
  let oy;
  if (wide) {
    ox = W - ow - 0.5;
    oy = ly - 4.3 * unit + (14.3 * unit - oh) / 2 + 8;
  } else {
    ox = 0.5;
    oy = logoBottom + 30;
  }
  body += rect(ox, oy, ow, oh, "box-strong");
  body += text(ox + ow / 2, oy + oh / 2 + 5, "OPEN", {
    size: 15,
    mono: true,
    anchor: "middle",
    spacing: 4,
  });
  body += text(wide ? ox + ow : ox, oy + oh + 24, "9me.dev", {
    size: 13.6,
    color: "muted",
    anchor: wide ? "end" : undefined,
    mono: true,
  });
  const H = Math.ceil(Math.max(logoBottom, oy + oh + 24) + 10);
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { css }) };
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
