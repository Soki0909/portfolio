/**
 * README の図。どの図もライト・ダーク × 画面の幅の 4 段階を描き分ける（t.key：narrow / compact / mid / wide）。
 * 縮めたり広げたりせず、幅ごとに並べ方を組み替える。サイトと同じく白黒・角は直角・細い線で組む。
 * 図の文字は、表示の倍率が最も小さくなっても 12.5px 以上になる大きさにする（MIN_TEXT）。
 */
import { LOGO_LETTERS } from "../../src/lib/logo.ts";
import {
  MIN_TEXT,
  arrow,
  buddyCss,
  esc,
  line,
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

/** 版ごとの文字の大きさ */
const sizes = (t) => {
  const base = MIN_TEXT[t.key];
  return { body: base, small: base, title: base + 2, label: base, mono: base - 0.5 };
};

/** 折り返した段落。返り値は { svg, h }（h は最後の行の下まで） */
function para(x, y, str, size, maxW, opts = {}) {
  const lines = wrap(str, size, maxW, opts);
  const lh = opts.lh ?? size * 1.6;
  return {
    svg: text(x, y + size * 0.95, lines, { size, lh, ...opts }),
    h: lines.length * lh,
    lines,
  };
}

// ---------------------------------------------------------------------------
// 1. 固定するもの・変化させるもの
// ---------------------------------------------------------------------------

const IDEAS = [
  {
    title: "固定するもの",
    sub: "読むための情報。誰が見ても同じ形で届ける",
    items: ["文章", "見出し", "情報の順序", "導線（リンクの位置）", "基本の配置"],
  },
  {
    title: "変化させるもの",
    sub: "見せ方。情報を得るために触る必要はない",
    items: [
      "出現とページ遷移の動き",
      "ホバー・タップへの反応",
      "一緒に見て回るキャラクター",
      "ライト・ダークの配色",
    ],
  },
];

function ideas(t, theme) {
  const S = sizes(t);
  const W = t.w;
  const cols = W >= 600 ? 2 : 1;
  const gap = 32;
  const colW = cols === 2 ? (W - gap) / 2 : W;
  const rowH = Math.round(S.body * 2.6);
  let body = "";
  let css = "";
  const heights = [];
  IDEAS.forEach((col, i) => {
    const x = cols === 2 ? i * (colW + gap) : 0;
    let y = cols === 2 ? 30 : i === 0 ? 30 : heights[0] + 44;
    const y0 = y;
    body += text(x, y, col.title, { size: S.title, weight: 600 });
    y += 12;
    body += line(x, y, x + colW, y, "ln-strong");
    if (i === 1) {
      // 変化させる側だけ、線の上をキャラクターが行き来する
      const id = "ib";
      const p = plan(
        { x: x + colW - 20, y },
        [
          { wait: 3 },
          { walk: [x + colW - 120, y], dur: 2.2 },
          { wait: 1.6, face: 1 },
          { walk: [x + colW - 20, y], dur: 2.2 },
          { wait: 0.1, face: -1 },
        ],
        12,
      );
      p.parts[0].face = -1;
      css += buddyCss(id, theme) + motionCss(id, p, { scale: 0.72 });
      body += placeBuddy(id, {}, { x: x + colW - 20, y, scale: 0.72 });
    }
    y += 10;
    const sp = para(x, y, col.sub, S.small, colW, { color: "muted" });
    body += sp.svg;
    y += sp.h + 8;
    for (const item of col.items) {
      const ip = para(x, y + (rowH - S.body * 1.6) / 2, item, S.body, colW - 8);
      body += ip.svg;
      y += Math.max(rowH, ip.h + 16);
      body += line(x, y, x + colW, y);
    }
    heights[i] = y - (cols === 2 ? 0 : 0);
    if (cols === 1 && i === 0) heights[0] = y;
    heights[i] = y;
    void y0;
  });
  const H = Math.ceil(Math.max(...heights) + 4);
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { css }) };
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
const DIRECT = "共有されたリンクや検索から詳細ページへ直接来たときは、入口を通らない";

/** ページの箱。名前と URL を 1 行目に、説明をその下に置く。返り値 { svg, h } */
function pageBox(x, y, w, pg, S, { strong = false, pathBelow = false } = {}) {
  const pad = 12;
  let svg = "";
  let cy = y + pad;
  svg += text(x + pad, cy + S.title * 0.9, pg.name, { size: S.title, weight: 600 });
  if (pathBelow) {
    cy += S.title * 1.4;
    svg += text(x + pad, cy + S.mono * 0.95, pg.path, { size: S.mono, mono: true, color: "muted" });
    cy += S.mono * 1.5;
  } else {
    svg += text(x + w - pad, cy + S.title * 0.9, pg.path, {
      size: S.mono,
      mono: true,
      color: "muted",
      anchor: "end",
    });
    cy += S.title * 1.5;
  }
  const d = para(x + pad, cy, pg.desc, S.small, w - pad * 2, { color: "muted" });
  svg += d.svg;
  const h = cy - y + d.h + pad - 2;
  svg = rect(x, y, w, h, strong ? "box-strong" : "box") + svg;
  return { svg, h };
}

function pages(t, theme) {
  const S = sizes(t);
  const W = t.w;
  let body = "";
  let H;
  if (t.key === "wide") {
    // 上の段：入口 → Home。下の段：5 つのページを横に並べ、Home から枝分かれさせる
    const bw = 300;
    const e = pageBox(0.5, 0.5, bw, ENTRANCE, S);
    const hx = bw + 60;
    const hm = pageBox(hx, 0.5, bw, HOME, S, { strong: true });
    const topH = Math.max(e.h, hm.h);
    body += e.svg + hm.svg + arrow(bw + 6, topH / 2, hx - 4, topH / 2);
    const gap = 14;
    const pw = (W - 1 - gap * 4) / 5;
    const by = topH + 64;
    const bus = topH + 34;
    body += line(hx + 40, topH, hx + 40, bus, "ar");
    body += line(0.5 + pw / 2, bus, 0.5 + 4 * (pw + gap) + pw / 2, bus, "ar");
    let bh = 0;
    const boxes = PAGES.map((pg, i) => {
      const x = 0.5 + i * (pw + gap);
      const b = pageBox(x, by, pw, pg, S, { pathBelow: true });
      bh = Math.max(bh, b.h);
      return { x, b };
    });
    for (const { x, b } of boxes) body += b.svg + arrow(x + pw / 2, bus, x + pw / 2, by - 3);
    const ny = by + bh + 34;
    body += arrow(0.5 + pw / 2, ny - 6, 0.5 + pw / 2, by + bh + 4, "ar-muted").replace(
      'class="ah"',
      'class="ah" opacity=".6"',
    );
    body += text(0.5 + pw / 2 + 14, ny, DIRECT, { size: S.small, color: "muted" });
    H = ny + 10;
  } else {
    // 縦の木：入口 → Home → 左の幹から 5 つのページへ枝を出す
    const pathBelow = t.key === "narrow";
    const e = pageBox(0.5, 0.5, W - 1, ENTRANCE, S);
    let y = e.h + 30;
    body += e.svg + arrow(30, e.h + 4, 30, y - 3);
    const hm = pageBox(0.5, y, W - 1, HOME, S, { strong: true });
    body += hm.svg;
    y += hm.h;
    const trunkX = 30;
    const ind = 56;
    const top = y;
    let last = 0;
    for (const pg of PAGES) {
      y += 14;
      const b = pageBox(ind, y, W - ind - 0.5, pg, S, { pathBelow });
      const mid = y + Math.min(b.h / 2, 24);
      body += b.svg + arrow(trunkX, mid, ind - 3, mid);
      last = mid;
      y += b.h;
    }
    body += line(trunkX, top, trunkX, last, "ar");
    y += 22;
    const d = para(ind, y - S.small, DIRECT, S.small, W - ind, { color: "muted" });
    body +=
      `<path d="M${trunkX - 8} ${r(y - S.small * 0.35)}H${ind - 10}" class="ar-muted"/>` + d.svg;
    H = y - S.small + d.h + 6;
  }
  return { w: W, h: Math.ceil(H), svg: svgDoc(W, Math.ceil(H), body, theme) };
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

/** 小さな挿絵（幅 w・高さ 72）。3 本の足場（文字の行に見立てた帯）の上で、段階ごとに描き足す */
function stepArt(k, x, y, w, theme, uid) {
  const f = [
    { x0: 0.04, x1: 0.46, y: 18 },
    { x0: 0.4, x1: 0.94, y: 40 },
    { x0: 0.02, x1: 0.98, y: 64 },
  ].map((b) => ({ x0: x + b.x0 * w, x1: x + b.x1 * w, y: y + b.y }));
  let s = "";
  // 文字の行に見立てた帯（下の 2 本は行、いちばん下は床）
  s += f
    .slice(0, 2)
    .map(
      (b) =>
        `<rect x="${r(b.x0)}" y="${r(b.y)}" width="${r(b.x1 - b.x0)}" height="7" class="box-faint"/>`,
    )
    .join("");
  s += line(f[2].x0, f[2].y, f[2].x1, f[2].y, "ln-strong");
  const node = (px, py) =>
    `<rect x="${r(px - 2.5)}" y="${r(py - 2.5)}" width="5" height="5" class="box-strong"/>`;
  if (k === 0) {
    s += f
      .slice(0, 2)
      .map((b) => `<path d="M${r(b.x0)} ${r(b.y - 0.5)}H${r(b.x1)}" class="ln-dash"/>`)
      .join("");
    s += f
      .slice(0, 2)
      .map((b) => node(b.x0, b.y) + node(b.x1, b.y))
      .join("");
  }
  if (k >= 1) {
    const ends = f.slice(0, 2).flatMap((b) => [
      [b.x0, b.y],
      [b.x1, b.y],
    ]);
    // 落ちる（縦の点線）と跳ぶ（弧）
    const edges = `<path d="M${r(f[0].x0)} ${r(f[0].y)}V${r(f[2].y)}M${r(f[1].x1)} ${r(f[1].y)}V${r(f[2].y)}" class="ln-dash"/><path d="M${r(f[0].x1)} ${r(f[0].y)}L${r(f[0].x1)} ${r(f[1].y)}" class="ln-dash"/><path d="M${r(f[2].x0 + w * 0.2)} ${r(f[2].y)}Q${r(x + w * 0.3)} ${r(y + 20)} ${r(f[1].x0)} ${r(f[1].y)}" class="ln-dash"/>`;
    s += edges + ends.map(([a, b]) => node(a, b)).join("");
  }
  if (k === 2) {
    // 選んだ経路を太い線で引く
    s += `<path d="M${r(f[0].x0 + w * 0.1)} ${r(f[0].y)}H${r(f[0].x1)}V${r(f[1].y)}H${r(f[1].x1)}V${r(f[2].y)}" class="${uid}-route"/>`;
  }
  if (k === 3) {
    s += `<path d="M${r(x + w * 0.62)} ${r(f[1].y)}Q${r(x + w * 0.86)} ${r(y + 6)} ${r(x + w * 0.9)} ${r(f[2].y)}" class="ln-dash"/>`;
  }
  return { svg: s, floor: f };
}

function mechanism(t, theme) {
  const S = sizes(t);
  const W = t.w;
  let body = "";
  let css = "";
  const uid = `m${t.key[0]}`;
  css += `.${uid}-route { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-dasharray: 220; animation: ${uid}-draw 6s infinite; }
@keyframes ${uid}-draw { 0%, 20% { stroke-dashoffset: 220; } 55%, 100% { stroke-dashoffset: 0; } }`;
  const artH = 72;
  let H = 0;
  let hopAt = null;
  if (t.key === "wide" || t.key === "mid") {
    const gap = 26;
    const cw = (W - gap * 3) / 4;
    let maxH = 0;
    STEPS.forEach((st, i) => {
      const x = i * (cw + gap);
      const art = stepArt(i, x, 0, cw, theme, uid);
      body += art.svg;
      if (i === 3) hopAt = { x, w: cw, f: art.floor };
      if (i < 3) body += arrow(x + cw + 6, artH / 2 + 8, x + cw + gap - 6, artH / 2 + 8);
      let y = artH + 18;
      body += text(x, y + S.title * 0.9, st.title, { size: S.title, weight: 600 });
      y += S.title * 1.6;
      const d = para(x, y, st.desc, S.small, cw, { color: "muted" });
      body += d.svg;
      maxH = Math.max(maxH, y + d.h);
    });
    H = maxH + 4;
  } else {
    // 縦に積む。左に挿絵、右に説明
    const aw = t.key === "narrow" ? 112 : 150;
    const tx = aw + 20;
    let y = 0;
    STEPS.forEach((st, i) => {
      const art = stepArt(i, 0, y, aw, theme, uid);
      body += art.svg;
      if (i === 3) hopAt = { x: 0, w: aw, f: art.floor, y };
      body += text(tx, y + 14 + S.title * 0.9, st.title, { size: S.title, weight: 600 });
      const d = para(tx, y + 14 + S.title * 1.6, st.desc, S.small, W - tx, { color: "muted" });
      body += d.svg;
      const rowH = Math.max(artH + 10, 14 + S.title * 1.6 + d.h + 6);
      y += rowH;
      if (i < 3) {
        body += arrow(aw / 2, y + 2, aw / 2, y + 16);
        y += 22;
      }
    });
    H = y + 4;
  }
  // 4 つ目の挿絵：キャラクターが上の足場から床へ跳ぶ
  {
    const id = `${uid}c`;
    const f = hopAt.f;
    const a = { x: hopAt.x + hopAt.w * 0.62, y: f[1].y };
    const b = { x: hopAt.x + hopAt.w * 0.9, y: f[2].y };
    const p = plan(
      a,
      [
        { wait: 2 },
        { walk: [a.x + 4, a.y], dur: 0.3 },
        { jump: [b.x, b.y], h: 22, dur: 0.75 },
        { wait: 1.5 },
        { walk: [b.x - 30, b.y], dur: 1.2, face: -1 },
        { jump: [a.x, a.y], h: 14, dur: 0.7 },
        { wait: 0.2, face: 1 },
      ],
      7,
    );
    css += buddyCss(id, theme) + motionCss(id, p, { scale: 0.6 });
    body += placeBuddy(id, {}, { x: a.x, y: a.y, scale: 0.6 });
  }
  const color = theme === "dark" ? "#f0f6fc" : "#1f2328";
  return {
    w: W,
    h: Math.ceil(H),
    svg: svgDoc(W, Math.ceil(H), `<g color="${color}">${body}</g>`, theme, { css }),
  };
}

// ---------------------------------------------------------------------------
// 4. 技術構成
// ---------------------------------------------------------------------------

const STAGES = [
  {
    label: "原稿",
    items: [
      ["Markdown", "作品・活動"],
      ["YAML", "出来事・記事"],
      ["TypeScript", "プロフィール"],
    ],
  },
  {
    label: "ビルド",
    items: [
      ["Astro 7", "静的出力"],
      ["TypeScript", "strictest"],
      ["CSS", "デザイントークン"],
    ],
  },
  {
    label: "ビルド後の処理",
    items: [
      ["BudouX", "和文の改行位置"],
      ["subset-font", "見出しのフォント"],
      ["sharp", "共有用の画像"],
    ],
  },
  { label: "配信", items: [["Cloudflare Workers", "Static Assets"]] },
  {
    label: "ブラウザ",
    items: [["TypeScript", "キャラクター、経路の可視化、ページ遷移、History の絞り込み"]],
  },
];
const LANES = [
  { from: "プルリクエスト", name: "GitHub Actions", sub: "Vitest、Playwright、axe-core で検査" },
  { from: "main へのマージ", name: "Workers Builds", sub: "ビルドして配信へデプロイ" },
];

/** 箱の中に、名前（太字）と補足（補助の色）の組を縦に並べる。返り値 { svg, h } */
function itemList(x, y, w, items, S) {
  let svg = "";
  let cy = y + 12;
  items.forEach(([name, sub], i) => {
    if (i > 0) {
      svg += line(x + 10, cy - 6, x + w - 10, cy - 6);
      cy += 6;
    }
    const n = para(x + 12, cy, name, S.body, w - 24, { weight: 600 });
    svg += n.svg;
    cy += n.h;
    const s = para(x + 12, cy - 2, sub, S.small, w - 24, { color: "muted" });
    svg += s.svg;
    cy += s.h + 8;
  });
  return { svg, h: cy - y + 2 };
}

function stack(t, theme) {
  const S = sizes(t);
  const W = t.w;
  let body = "";
  let H;
  if (t.key === "wide") {
    const gap = 26;
    const cw = (W - 1 - gap * 4) / 5;
    const top = 26;
    const lists = STAGES.map((st, i) => itemList(0.5 + i * (cw + gap), top, cw, st.items, S));
    const bh = Math.max(...lists.map((l) => l.h));
    STAGES.forEach((st, i) => {
      const x = 0.5 + i * (cw + gap);
      body += text(x, 16, st.label, { size: S.label, color: "muted" });
      body += rect(x, top, cw, bh, i === 3 ? "box-strong" : "box") + lists[i].svg;
      if (i < 4) body += arrow(x + cw + 4, top + bh / 2, x + cw + gap - 4, top + bh / 2);
    });
    // 下の段：検査とデプロイの流れ
    let y = top + bh + 40;
    const deployX = 0.5 + 3 * (cw + gap) + cw / 2;
    LANES.forEach((ln, i) => {
      const fx = 0.5;
      const bx = 0.5 + 1 * (cw + gap);
      const bw = cw * 2 + gap;
      const lh = 56;
      body += text(fx, y + lh / 2 + 5, ln.from, { size: S.body });
      body += arrow(fx + textWidth(ln.from, S.body) + 10, y + lh / 2, bx - 4, y + lh / 2);
      body += rect(bx, y, bw, lh, "box");
      body += text(bx + 12, y + 22, ln.name, { size: S.body, weight: 600 });
      body += text(bx + 12, y + 42, ln.sub, { size: S.small, color: "muted" });
      if (i === 1) {
        body += line(bx + bw, y + lh / 2, deployX, y + lh / 2, "ar");
        body += arrow(deployX, y + lh / 2, deployX, top + bh + 4);
      }
      y += 70;
    });
    H = y - 10;
  } else {
    // 縦に積む。段の名前を左に、箱を右に
    const lw = t.key === "narrow" ? 0 : 108;
    const bx = lw ? lw : 0.5;
    const bw = W - bx - 0.5;
    let y = 0;
    STAGES.forEach((st, i) => {
      if (!lw) {
        body += text(0, y + S.label, st.label, { size: S.label, color: "muted" });
        y += S.label * 1.6;
      } else body += text(0, y + 12 + S.body * 0.95, st.label, { size: S.label, color: "muted" });
      // compact・mid は名前と補足を横に並べる 2 列の箱にする
      const cols = t.key === "narrow" || st.items.length === 1 ? 1 : t.key === "mid" ? 3 : 1;
      let l;
      if (cols === 3) {
        const cw = bw / 3;
        const parts = st.items.map((it, k) => itemList(bx + k * cw, y, cw, [it], S));
        l = {
          svg:
            parts.map((p) => p.svg).join("") +
            [1, 2]
              .map((k) =>
                line(bx + k * cw, y + 8, bx + k * cw, y + Math.max(...parts.map((p) => p.h)) - 8),
              )
              .join(""),
          h: Math.max(...parts.map((p) => p.h)),
        };
      } else l = itemList(bx, y, bw, st.items, S);
      body += rect(bx, y, bw, l.h, i === 3 ? "box-strong" : "box") + l.svg;
      y += l.h;
      if (i < 4) {
        body += arrow(bx + 24, y + 3, bx + 24, y + 19);
        y += 22;
      }
    });
    y += 26;
    for (const ln of LANES) {
      const head = `${ln.from} → ${ln.name}`;
      body += text(0, y + S.body, head, { size: S.body, weight: 600 });
      const d = para(0, y + S.body * 1.5, ln.sub, S.small, W, { color: "muted" });
      body += d.svg;
      y += S.body * 1.5 + d.h + 12;
    }
    H = y;
  }
  return { w: W, h: Math.ceil(H), svg: svgDoc(W, Math.ceil(H), body, theme) };
}

// ---------------------------------------------------------------------------
// 5. 品質の確かめ方
// ---------------------------------------------------------------------------

const CHECKS = [
  {
    names: ["整形", "型検査", "単体テスト"],
    sub: "Prettier、astro check、Vitest を並列に",
    parallel: true,
  },
  { names: ["ビルド"], sub: "原稿の参照の誤りはここで止める" },
  { names: ["公開物の検査"], sub: "公開しない語、メールアドレス、内部リンクの切れ、台詞の参照先" },
  { names: ["E2E"], sub: "全ページ、遷移、404 と転送、History、axe、画面の幅 280〜1920px" },
];

function quality(t, theme) {
  const S = sizes(t);
  const W = t.w;
  let body = "";
  let H;
  const horizontal = t.key === "wide" || t.key === "mid";
  if (horizontal) {
    const gap = 26;
    const cw = (W - 1 - gap * 3) / 4;
    const parts = CHECKS.map((c, i) => {
      const x = 0.5 + i * (cw + gap);
      let svg = "";
      let y = 0.5 + 12;
      c.names.forEach((n, k) => {
        svg += text(x + 12, y + S.body * 0.95, n, { size: S.body, weight: 600 });
        y += S.body * 1.6;
        void k;
      });
      const d = para(x + 12, y + 2, c.sub, S.small, cw - 24, { color: "muted" });
      svg += d.svg;
      return { x, svg, h: y + d.h + 14 };
    });
    const bh = Math.max(...parts.map((p) => p.h));
    parts.forEach((p, i) => {
      body += rect(p.x, 0.5, cw, bh, i === 3 ? "box-strong" : "box") + p.svg;
      if (i < 3) body += arrow(p.x + cw + 4, bh / 2, p.x + cw + gap - 4, bh / 2);
    });
    H = bh + 2;
  } else {
    let y = 0.5;
    CHECKS.forEach((c, i) => {
      let svg = "";
      let cy = y + 12;
      svg += text(12, cy + S.body * 0.95, c.names.join("・"), { size: S.body, weight: 600 });
      cy += S.body * 1.6;
      const d = para(12, cy + 2, c.sub, S.small, W - 24, { color: "muted" });
      svg += d.svg;
      const h = cy - y + d.h + 14;
      body += rect(0.5, y, W - 1, h, i === 3 ? "box-strong" : "box") + svg;
      y += h;
      if (i < 3) {
        body += arrow(24, y + 3, 24, y + 19);
        y += 22;
      }
    });
    H = y + 1;
  }
  return { w: W, h: Math.ceil(H), svg: svgDoc(W, Math.ceil(H), body, theme) };
}

// ---------------------------------------------------------------------------
// 6. 締め：ロゴ「kume」が部品から組み上がり、キャラクターがお礼を言う
// ---------------------------------------------------------------------------

function footer(t, theme) {
  const W = t.w;
  const S = sizes(t);
  const wide = t.key === "wide" || t.key === "mid";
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
    for (const p of l.parts) {
      // 散らばり方は部品の番号から決める（毎回同じ）
      const a = (i * 2.399) % (2 * Math.PI);
      const dx = Math.cos(a) * (8 + (i % 5) * 3);
      const dy = Math.sin(a) * (6 + (i % 4) * 2.5);
      const rot = ((i * 47) % 120) - 60;
      const delay = (i / n) * 0.9;
      const c = `lp${i}`;
      pieces += `<g transform="translate(${l.x} 0)"><path d="${p.d}" class="lp ${c}"/></g>`;
      // 組み上がった姿がふだんの姿。周期の終わりに散らばり、はじめに組み上がる
      const at = (s) => `${r((s / T) * 100)}%`;
      css += `.${c} { animation: ${c} ${T}s infinite; }
@keyframes ${c} { 0% { transform: translate(${r(dx)}px, ${r(dy)}px) rotate(${rot}deg); opacity: 0; } ${at(0.1 + delay)} { transform: translate(${r(dx)}px, ${r(dy)}px) rotate(${rot}deg); opacity: 0; } ${at(1.1 + delay)}, ${at(T - 1.4)} { transform: none; opacity: 1; } ${at(T - 0.4)}, 100% { transform: translate(${r(dx)}px, ${r(dy)}px) rotate(${rot}deg); opacity: 0; } }
`;
      i++;
    }
  }
  css += `.lp { transform-box: fill-box; transform-origin: center; animation-timing-function: cubic-bezier(.22,1,.36,1); }`;
  const fg = theme === "dark" ? "#f0f6fc" : "#1f2328";
  let body = `<g transform="translate(${r(lx)} ${r(ly)}) scale(${r(unit)})" fill="${fg}" stroke="${fg}" stroke-width="0.22">${pieces}</g>`;
  // キャラクター：「m」の右の山の上に立つ
  const mx = lx + (21.2 + 14.7) * unit;
  const my = ly;
  const id = "fb";
  const p = plan({ x: mx, y: my }, [{ wait: T }], T);
  css += buddyCss(id, theme) + motionCss(id, p, { scale: 0.9 });
  css += switchCss(
    `${id}-eye-happy`,
    "opacity",
    [
      [0, 0],
      [2.2, 1],
      [T - 2, 0],
    ],
    T,
  );
  css += switchCss(
    `${id}-eye-open`,
    "opacity",
    [
      [0, 1],
      [2.2, 0],
      [T - 2, 1],
    ],
    T,
  );
  css += switchCss(
    "bubble",
    "opacity",
    [
      [0, 0],
      [2.4, 1],
      [T - 2, 0],
    ],
    T,
    { fade: 0.25 },
  );
  body += placeBuddy(id, {}, { x: mx, y: my, scale: 0.9 });
  // 吹き出し（角丸・細い線・等幅の小さな字。サイトの吹き出しと同じ作り）
  const msg = "最後まで見てくれてありがとう";
  const bs = Math.max(13, S.small - 1);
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
    size: S.small,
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
    alt: `固定するものと変化させるもの。固定するもの（${IDEAS[0].sub}）：${IDEAS[0].items.join("、")}。変化させるもの（${IDEAS[1].sub}）：${IDEAS[1].items.join("、")}`,
  },
  {
    key: "pages",
    draw: pages,
    alt: `ページ構成。入口（/）から Home（/home）へ進み、Home から ${PAGES.map((p) => `${p.name}（${p.path}、${p.desc}）`).join("、")} へ分かれる。${DIRECT}`,
  },
  {
    key: "mechanism",
    draw: mechanism,
    alt: `キャラクターの仕組み。${STEPS.map((s) => `${s.title}：${s.desc}`).join("。")}`,
  },
  {
    key: "stack",
    draw: stack,
    alt: `技術構成。${STAGES.map((s) => `${s.label}：${s.items.map(([a, b]) => `${a}（${b}）`).join("、")}`).join("。")}。${LANES.map((l) => `${l.from}は ${l.name}（${l.sub}）`).join("。")}`,
  },
  {
    key: "quality",
    draw: quality,
    alt: `確かめる順番。${CHECKS.map((c) => `${c.names.join("・")}（${c.sub}）`).join(" → ")}`,
  },
  {
    key: "footer",
    draw: footer,
    href: "https://9me.dev",
    alt: "kume のロゴの上でキャラクターが「最後まで見てくれてありがとう」と言っている。OPEN：https://9me.dev を開く",
  },
];

void esc;
