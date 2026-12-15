/**
 * README の図。Markdown の本文と同じ見た目（md.mjs）で組み、版（本文欄の幅）ごとに等倍で描く。
 * 開いたときは README の表や箇条書きにしか見えない。数秒たつと、キャラクターがその文字や罫線を足場にして動き、
 * 内容を実演する（サイトのキャラクターがページの文字や罫線を足場にするのと同じ考え方）。
 *
 * draw(tier, theme) は { w, h, svg } を返す。tier.w は版の幅（px）。
 */
import { LOGO_LETTERS } from "../../src/lib/logo.ts";
import {
  THEMES,
  buddyCss,
  motionCss,
  placeBuddy,
  plan,
  rect,
  round as r,
  svgDoc,
  switchCss,
  text,
  textWidth,
} from "./lib.mjs";
import { Doc, LH } from "./md.mjs";

/** 本文の中のキャラクターの大きさ（局所座標の 1 が何 px か）。字 1 つ分くらいの背丈 */
const S = 0.7;
/** 1 行目の上に立つキャラクターの頭の分の余白 */
const HEADROOM = 12;
/** 行の下端（行の上端から）。文字の右の空きに立つときの足の高さ。上の行の文字と重ならない */
const FLOOR = 22;
/** 表示してから動き始めるまでの秒数 */
const ENTER = 3;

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

// ---------------------------------------------------------------------------
// 1. 固定するもの・変化させるもの
// ---------------------------------------------------------------------------

const FIXED = ["文章", "見出し", "情報の順序", "導線（リンクの位置）", "基本の配置"];
const CHANGING = [
  "出現とページ遷移の動き",
  "ホバー・タップへの反応",
  "一緒に見て回るキャラクター",
  "ライト・ダークの配色",
];

/**
 * 表。キャラクターが「変化させるもの」の列を上から 1 行ずつ訪ね、その行の中身を実演する
 * （文字が現れ直す・押したときの色が付く・にっこりする・白黒が反転する）。「固定するもの」の列は動かない。
 */
function ideas(t, theme) {
  const c = THEMES[theme];
  const rows = [["固定するもの", "変化させるもの"]];
  for (let i = 0; i < FIXED.length; i++) rows.push([FIXED[i], CHANGING[i] ?? ""]);
  const cls = (ri) => (ri >= 1 && ri <= 4 ? `ch${ri}` : null);
  // 2 列で見出しが折り返す幅では、1 列の表を 2 つ縦に並べる
  const fits = !new Doc(t.w, theme).table(rows).cells[0].some((ce) => ce.lines.length > 1);
  const d = new Doc(t.w, theme);
  let tb;
  let col;
  if (fits) {
    tb = d.table(rows, { cellClass: (ri, ci) => (ci === 1 ? cls(ri) : null) });
    col = 1;
  } else {
    const a = d.table([[rows[0][0]], ...FIXED.map((x) => [x])]);
    tb = d.table([[rows[0][1]], ...CHANGING.map((x) => [x])], {
      cellClass: (ri) => cls(ri),
    });
    tb.w = Math.max(tb.w, a.w);
    col = 0;
  }
  const W = Math.ceil(tb.w);
  const id = "ib";
  const cell = (ri) => tb.cells[ri][col];
  // 立つ所：その行の下の罫線の上、文字の右
  const spot = (ri) => {
    const ce = cell(ri);
    const x = Math.min(Math.max(ce.lastEnd + 12, ce.x + 20), ce.x + ce.w - 9);
    return [x, ce.top + ce.h + 0.5];
  };
  const segs = [{ at: [W + 14, spot(1)[1]] }, { wait: ENTER }];
  const mark = (name) => segs.push({ wait: 0, tag: name });
  segs.push({ walk: spot(1), dur: (W + 14 - spot(1)[0]) / 70 });
  mark("r1");
  segs.push({ wait: 1.6 });
  for (const ri of [2, 3, 4]) {
    segs.push({ jump: spot(ri), h: 5, dur: 0.45 });
    mark(`r${ri}`);
    if (ri === 3) segs.push({ wait: 0.3 }, { jump: spot(ri), h: 7, dur: 0.4 }, { wait: 0.9 });
    else segs.push({ wait: 1.7 });
  }
  segs.push({ walk: [W + 14, spot(4)[1]], dur: (W + 14 - spot(4)[0]) / 70 });
  const p = plan({ x: W + 14, y: spot(1)[1] }, segs, 0);
  const T = Math.ceil(p.end + 9);
  p.T = T;
  const tg = p.tags;
  let css = buddyCss(id, theme) + motionCss(id, p, { scale: S });
  // 1 行目：文字が消えて、下から現れ直す
  css += `.ch1 { animation: ch1 ${T}s infinite; }
@keyframes ch1 { 0%, ${at(tg.r1 + 0.2, T)} { opacity: 1; transform: none; } ${at(tg.r1 + 0.3, T)} { opacity: 0; transform: translateY(6px); } ${at(tg.r1 + 0.6, T)} { opacity: 0; transform: translateY(6px); } ${at(tg.r1 + 1.3, T)}, 100% { opacity: 1; transform: none; } }
.ch1 { animation-timing-function: ease-out; }
`;
  // 2 行目：押したときの色
  const ce2 = cell(2);
  const hl = `<rect x="${r(ce2.x + 1)}" y="${r(ce2.top + 1)}" width="${r(ce2.w - 1)}" height="${r(ce2.h - 1)}" fill="${c.code}" class="hl2"/>`;
  css += fade(
    "hl2",
    [
      [0, 0],
      [tg.r2 + 0.2, 1],
      [tg.r2 + 1.6, 0],
    ],
    T,
    0.15,
  );
  // 3 行目：にっこり
  css += happy(id, tg.r3, tg.r4 - 0.2, T);
  // 4 行目：白黒が反転する（セルを文字の色で塗り、文字を背景の色で描き直す）
  const ce4 = cell(4);
  const inv = `<g class="inv4"><rect x="${r(ce4.x + 1)}" y="${r(ce4.top + 1)}" width="${r(ce4.w - 1)}" height="${r(ce4.h - 1)}" class="ink"/>${ce4.lines
    .map((l, li) =>
      // 背景の色の文字
      drawCellLine(l, ce4.textX, ce4.top + 1 + 6 + li * LH),
    )
    .join("")}</g>`;
  css += fade(
    "inv4",
    [
      [0, 0],
      [tg.r4 + 0.25, 1],
      [tg.r4 + 1.6, 0],
    ],
    T,
    0.12,
  );
  const body = hl + d.body + inv + placeBuddy(id, {}, { x: W + 14, y: spot(1)[1], scale: S });
  return {
    w: W,
    h: Math.ceil(d.height),
    svg: svgDoc(W, Math.ceil(d.height), body, theme, { css }),
  };
}

/** 反転したセルの文字（背景の色）。drawLine と同じ組み方で、色だけを変える */
function drawCellLine(l, x, top) {
  return `<text x="${r(x)}" y="${r(top + 18)}" class="bgc" font-size="16" xml:space="preserve">${l.segs.map((s) => s.t).join("")}</text>`;
}

// ---------------------------------------------------------------------------
// 2. ページ構成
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
const pageItem = (pg) => `**${pg.name}** \`${pg.path}\`：${pg.desc}`;

/** 入れ子の箇条書き。キャラクターが入口から Home、各ページへと、行の終わりを跳び移って下りていく */
function pages(t, theme) {
  const d = new Doc(t.w, theme);
  const ls = d.list([
    {
      text: pageItem(ENTRANCE),
      children: [{ text: pageItem(HOME), children: PAGES.map((pg) => ({ text: pageItem(pg) })) }],
    },
  ]);
  const id = "pb";
  // 各項目の最後の行の終わり
  const ends = ls.items.map((it) => {
    const lastFoot = d.feet.filter((f) => f.top >= it.top && f.top < it.top + it.h).at(-1);
    return [Math.min(lastFoot.x1 + 10, t.w - 8), lastFoot.top + FLOOR];
  });
  const segs = [{ at: [ends[0][0], -24] }, { wait: ENTER }];
  segs.push({ fall: ends[0], dur: 0.45 });
  segs.push({ wait: 0.9 });
  ends.slice(1).forEach((e, i) => {
    segs.push({ jump: e, h: 6, dur: 0.42 });
    segs.push({ wait: i === ends.length - 2 ? 0 : 0.35 });
  });
  segs.push({ wait: 0, tag: "goal" });
  segs.push({ wait: 1.8 });
  const last = ends.at(-1);
  segs.push({ jump: [last[0] + 40, d.height + 30], h: 6, dur: 0.6 });
  const p = plan({ x: ends[0][0], y: -24 }, segs, 0);
  const T = Math.ceil(p.end + 8);
  p.T = T;
  const css =
    buddyCss(id, theme) +
    motionCss(id, p, { scale: S }) +
    happy(id, p.tags.goal, p.tags.goal + 1.8, T);
  const body = d.body + placeBuddy(id, {}, { x: ends[0][0], y: -24, scale: S });
  const H = Math.ceil(d.height);
  return { w: t.w, h: H, svg: svgDoc(t.w, H, body, theme, { css }) };
}

// ---------------------------------------------------------------------------
// 3. キャラクターの仕組み
// ---------------------------------------------------------------------------

const STEPS = [
  { title: "測る", desc: "文字の各行と画像・線・枠の位置を測り、足場にする" },
  { title: "つなぐ", desc: "足場の端を点にして、歩く・落ちる・跳ぶでつなぐ" },
  { title: "探す", desc: "ダイクストラ法で、最短時間の経路を選ぶ" },
  { title: "ついていく", desc: "スクロールとページの移動についていく" },
];

/**
 * 番号付きの手順。この手順の文字の行そのものを足場にして、4 つの手順を順に重ねて見せる。
 * 測る（行の上端に点線と端の点）→ つなぐ（行の端どうしを点線の弧で結ぶ）→
 * 探す（最初の行の終わりから最後の行の終わりまでの経路を太線で引く）→ ついていく（キャラクターがたどる）
 */
function mechanism(t, theme) {
  const d = new Doc(t.w, theme, { headroom: HEADROOM });
  d.list(
    STEPS.map((s) => ({ text: `**${s.title}**：${s.desc}` })),
    { ordered: true },
  );
  const feet = d.feet.filter((f) => f.kind === "text");
  const id = "mb";
  // 経路：最初の行の終わり → 行の左の端まで歩いて、下の行へ順に落ちる → 最後の行を終わりまで歩く
  const x0 = feet[0].x0 + 4;
  const route = [[feet[0].x1 - 4, feet[0].y]];
  route.push([x0, feet[0].y]);
  for (const f of feet.slice(1)) route.push([x0 - 0.01, f.y]);
  route.push([feet.at(-1).x1 - 4, feet.at(-1).y]);
  // 1. 測る：足場の点線と端の小さな四角
  const measure = feet
    .map(
      (f) =>
        `<path d="M${r(f.x0)} ${r(f.y)}H${r(f.x1)}" class="ln-dash"/><rect x="${r(f.x0 - 1.5)}" y="${r(f.y - 1.5)}" width="3" height="3" class="box-strong"/><rect x="${r(f.x1 - 1.5)}" y="${r(f.y - 1.5)}" width="3" height="3" class="box-strong"/>`,
    )
    .join("");
  // 2. つなぐ：行の端どうしを弧で（左は落ちる、右は跳ぶ）
  let links = "";
  for (let i = 0; i < feet.length - 1; i++) {
    const a = feet[i];
    const b = feet[i + 1];
    links += `<path d="M${r(a.x0)} ${r(a.y)}V${r(b.y)}" class="ar-muted"/>`;
    const xr = Math.min(a.x1, b.x1);
    links += `<path d="M${r(xr)} ${r(b.y)}Q${r(xr + 14)} ${r(a.y - 10)} ${r(a.x1)} ${r(a.y)}" class="ar-muted"/>`;
  }
  // 3. 探す：選んだ経路
  let len = 0;
  for (let i = 1; i < route.length; i++)
    len += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
  const pathD = route.map(([x, y], i) => `${i ? "L" : "M"}${r(x)} ${r(y)}`).join("");
  const routeSvg = `<path d="${pathD}" class="route" stroke-dasharray="${r(len)}" stroke-dashoffset="${r(len)}"/>`;
  // 4. ついていく
  const segs = [{ at: [route[0][0], -24] }, { wait: ENTER }, { wait: 0, tag: "measure" }];
  segs.push({ wait: 2.2, tag: "link" });
  segs.push({ wait: 2.2, tag: "search" });
  segs.push({ wait: 1.6 });
  segs.push({ fall: route[0], dur: 0.45, tag: "follow" });
  segs.push({ walk: route[1], dur: Math.abs(route[0][0] - route[1][0]) / 110 });
  for (let i = 2; i < route.length - 1; i++)
    segs.push(
      { walk: [route[i - 1][0] - 7, route[i - 1][1]], dur: 0.12 },
      { fall: [route[i][0] + 4, route[i][1]], dur: 0.32 },
    );
  segs.push({ walk: route.at(-1), dur: Math.abs(route.at(-1)[0] - x0) / 110 });
  segs.push({ wait: 1.6, tag: "goal" });
  segs.push({ wait: 0, tag: "clear" });
  segs.push({ jump: [Math.min(route.at(-1)[0] + 36, t.w + 20), d.height + 30], h: 6, dur: 0.6 });
  const p = plan({ x: route[0][0], y: -24 }, segs, 0);
  const T = Math.ceil(p.end + 8);
  p.T = T;
  const tg = p.tags;
  let css = buddyCss(id, theme) + motionCss(id, p, { scale: S });
  css += fade(
    "m-measure",
    [
      [0, 0],
      [tg.measure + 0.4, 1],
      [tg.clear + 0.6, 0],
    ],
    T,
    0.5,
  );
  css += fade(
    "m-links",
    [
      [0, 0],
      [tg.link + 0.4, 1],
      [tg.clear + 0.6, 0],
    ],
    T,
    0.5,
  );
  css += `.route { animation: route ${T}s infinite; }
@keyframes route { 0%, ${at(tg.search, T)} { stroke-dashoffset: ${r(len)}; opacity: 1; } ${at(tg.search + 1.4, T)}, ${at(tg.clear, T)} { stroke-dashoffset: 0; opacity: 1; } ${at(tg.clear + 0.6, T)}, 100% { stroke-dashoffset: 0; opacity: 0; } }
`;
  css += happy(id, tg.goal, tg.clear, T);
  const body =
    d.body +
    `<g class="m-measure" opacity="0">${measure}</g><g class="m-links" opacity="0">${links}</g>${routeSvg}` +
    placeBuddy(id, {}, { x: route[0][0], y: -24, scale: S });
  const H = Math.ceil(d.height);
  return { w: t.w, h: H, svg: svgDoc(t.w, H, body, theme, { css }) };
}

// ---------------------------------------------------------------------------
// 4. 技術構成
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

/** 表。キャラクターが原稿の箱を頭に載せ、段階の列を上から下へ運ぶ */
function stack(t, theme) {
  const d = new Doc(t.w, theme);
  const tb = d.table([["段階", "使っているもの"], ...STACK]);
  const W = Math.ceil(tb.w);
  const id = "sb";
  const spot = (ri) => {
    const ce = tb.cells[ri][0];
    return [Math.min(ce.lastEnd + 13, ce.x + ce.w - 9), ce.top + ce.h + 0.5];
  };
  const segs = [{ at: [-14, spot(1)[1]] }, { wait: ENTER }];
  segs.push({ walk: spot(1), dur: (spot(1)[0] + 14) / 60 });
  segs.push({ wait: 0.5 });
  for (let ri = 2; ri <= 6; ri++) segs.push({ jump: spot(ri), h: 5, dur: 0.42 }, { wait: 0.45 });
  segs.push({ wait: 0, tag: "drop" });
  segs.push({ wait: 1.2 });
  segs.push({ walk: [-14, spot(6)[1]], dur: (spot(6)[0] + 14) / 60 });
  const p = plan({ x: -14, y: spot(1)[1] }, segs, 0);
  const T = Math.ceil(p.end + 8);
  p.T = T;
  let css = buddyCss(id, theme) + motionCss(id, p, { scale: S });
  // 配信の行で箱を置き、にっこりする
  css += fade(
    `${id}-item-box`,
    [
      [0, 1],
      [p.tags.drop, 0],
      [T - 0.3, 1],
    ],
    T,
    0.2,
  );
  css += happy(id, p.tags.drop, p.tags.drop + 1.2, T);
  const body = d.body + placeBuddy(id, { items: ["box"] }, { x: -14, y: spot(1)[1], scale: S });
  const H = Math.ceil(d.height);
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { css }) };
}

// ---------------------------------------------------------------------------
// 5. 品質の確かめ方
// ---------------------------------------------------------------------------

const CHECKS = [
  ["整形・型検査・単体テスト", "Prettier、astro check、Vitest を並列に"],
  ["ビルド", "原稿の参照の誤りはここで止める"],
  ["公開物の検査", "公開しない語、メールアドレス、内部リンクの切れ、台詞の参照先"],
  ["E2E", "全ページ、遷移、404 と転送、History、axe、画面の幅 280〜1920px"],
];

/** 番号付きの手順。時計を持ったキャラクターが上から順に跳び移り、通った手順の終わりに ✓ が付く */
function quality(t, theme) {
  const d = new Doc(t.w, theme);
  const ls = d.list(
    CHECKS.map(([a, b]) => ({ text: `**${a}**：${b}` })),
    { ordered: true },
  );
  const id = "qb";
  const ends = ls.items.map((it) => {
    const f = d.feet.filter((x) => x.top >= it.top && x.top < it.top + it.h).at(-1);
    return { x: f.x1, y: f.top + FLOOR, top: f.top };
  });
  const checkW = textWidth(" ✓", 16);
  const spot = (e) => [Math.min(e.x + checkW + 12, t.w - 8), e.y];
  const segs = [{ at: [spot(ends[0])[0], -24] }, { wait: ENTER }];
  segs.push({ fall: spot(ends[0]), dur: 0.45 });
  ends.forEach((e, i) => {
    if (i > 0) segs.push({ jump: spot(e), h: 6, dur: 0.45 });
    segs.push({ wait: 0.5, tag: `c${i}` }, { wait: 0.6 });
  });
  segs.push({ wait: 0, tag: "done" }, { wait: 1.6 });
  segs.push({ jump: [spot(ends.at(-1))[0] + 30, d.height + 30], h: 6, dur: 0.6 });
  const p = plan({ x: spot(ends[0])[0], y: -24 }, segs, 0);
  const T = Math.ceil(p.end + 8);
  p.T = T;
  let css = buddyCss(id, theme) + motionCss(id, p, { scale: S });
  css += `.${id}-item-clock .clock-hand { transform-box: view-box; transform-origin: 12px 1.6px; animation: ${id}-hand 1.6s linear infinite; }
@keyframes ${id}-hand { to { transform: rotate(360deg); } }
`;
  let marks = "";
  ends.forEach((e, i) => {
    marks += `<text x="${r(e.x)}" y="${r(e.top + 18)}" class="fg c${i}" font-size="16" xml:space="preserve"> ✓</text>`;
    css += fade(
      `c${i}`,
      [
        [0, 0],
        [p.tags[`c${i}`] + 0.15, 1],
        [T - 1, 0],
      ],
      T,
      0.15,
    );
  });
  css += happy(id, p.tags.done, p.tags.done + 1.6, T);
  const body =
    d.body +
    marks +
    placeBuddy(id, { items: ["clock"] }, { x: spot(ends[0])[0], y: -24, scale: S });
  const H = Math.ceil(d.height);
  return { w: t.w, h: H, svg: svgDoc(t.w, H, body, theme, { css }) };
}

// ---------------------------------------------------------------------------
// 6. リンク：本文と同じ色に下線。1 つのリンクを 1 枚にして <a> で包む
// ---------------------------------------------------------------------------

/** 1 行（または折り返した数行）のリンク。top は上の余白（箇条書きの項目の間 4px など） */
function linkLine(src, { list = false, top = 0 } = {}) {
  return (t, theme) => {
    const d = new Doc(t.w, theme, { headroom: top });
    if (list) d.list([{ text: src }]);
    else d.p(src);
    const w = Math.ceil(Math.max(...d.feet.map((f) => f.x1)) + 2);
    const H = Math.ceil(d.height);
    return { w, h: H, svg: svgDoc(w, H, d.body, theme) };
  };
}

export const LINKS = [
  { key: "link-site", href: "https://9me.dev", src: "サイト：[[9me.dev]]", alt: "サイト：9me.dev" },
  {
    key: "link-article",
    href: "https://zenn.dev/9me/articles/f56d6e429bdf2b",
    src: "紹介記事：[[新しくポートフォリオを作りました！]]（Zenn）",
    alt: "紹介記事：新しくポートフォリオを作りました！（Zenn）",
  },
];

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
    alt: `固定するものと変化させるものの表。固定するもの：${FIXED.join("、")}。変化させるもの：${CHANGING.join("、")}`,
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
    alt: `技術構成の表。${STACK.map(([a, b]) => `${a}：${b}`).join("。")}`,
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
  ...LINKS.map((l) => ({
    key: l.key,
    draw: linkLine(l.src),
    href: l.href,
    alt: l.alt,
    inline: true,
  })),
  ...DOCS.map((doc, i) => ({
    key: `doc-${i}`,
    draw: linkLine(`[[\`${doc.path}\`]]：${doc.desc}`, { list: true, top: i === 0 ? 0 : 4 }),
    href: `./${doc.path}`,
    alt: `${doc.path}：${doc.desc}`,
    inline: true,
  })),
];
