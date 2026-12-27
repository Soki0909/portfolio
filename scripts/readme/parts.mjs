/**
 * README の本文のうち、表・箇条書き・手順・リンクの一覧を組んだ図。中身ごとに形を変えている。
 * すべて伸びる図（文字は拡大縮小しない）。幅の段ごとに、並べ方そのものを替える。
 * 代替テキストは同じデータから作るので、図の文言とずれない。
 */
import {
  Fig,
  at,
  breakLines,
  buddy,
  col,
  glyphBox,
  line,
  para,
  r,
  rule,
  thing,
  track,
  widthOf,
} from "./lib.mjs";

export const ROWS = { narrow: 294, phone: 324, compact: 400, mid: 555, "": 809 };
const small = (w) => w < 555;
const invert = (c) => ({ ...c, fg: c.bg, bg: c.fg });
const arrow = (x, y, color, s = 1) =>
  `<path d="M${r(x - 24 * s)} ${r(y)}H${r(x)}M${r(x - 9 * s)} ${r(y - 9 * s)}L${r(x)} ${r(y)}L${r(x - 9 * s)} ${r(y + 9 * s)}" fill="none" stroke="${color}" stroke-width="2"/>`;
/** 見出しの文字を、幅に収まる大きさで折って置く */
const head = (f, x, y, text, max, size, opt = {}) =>
  para(f, x, y, text, max, { size, lh: size * 1.42, role: "display", ...opt });

/* ---------- 冒頭のリンク：主と従の 2 つ ---------- */

const LINKS = [
  {
    id: "site",
    name: "ポートフォリオ",
    host: "9me.dev",
    desc: "作品・活動・記事や発表を、一覧と時系列でまとめています。",
    href: "https://9me.dev/home",
  },
  {
    id: "article",
    name: "紹介記事",
    host: "zenn.dev",
    desc: "新しくポートフォリオを作りました！",
    href: "https://zenn.dev/9me/articles/f56d6e429bdf2b",
  },
];
const linkRow = (l, i) => (w, theme) => {
  const main = i === 0;
  const s = small(w);
  const pad = s ? 18 : 24;
  const size = s ? 22 : 26;
  const f = new Fig(w, 0, theme, { fluid: true });
  const c = main ? invert(f.c) : f.c;
  const fill = main ? "bg" : "fg";
  const base = s ? 40 : 45;
  const lines = breakLines(l.desc, 15, w - pad * 2 - (s ? 0 : 60));
  const box = base + 14 + lines.length * 23 + 12;
  f.h = box + (main ? 0 : 0);
  f.add(
    main
      ? `<rect width="100%" height="${box}" fill="${f.c.fg}"/>`
      : `<path d="M.75 0V${box}" stroke="${c.fg}" stroke-width="1.5"/>${rule(box - 0.75, c.fg, 1.5)}${col(100, `<path d="M-.75 0V${box}" stroke="${c.fg}" stroke-width="1.5"/>`)}`,
    f.text(pad, base, l.name, { size, fill }),
    f.text(pad + widthOf(l.name, size) + 14, base - 1, l.host, { size: 15, role: "mono", fill }),
    ...lines.map((t, k) => f.text(pad, base + 30 + k * 23, t, { size: 15, role: "body", fill })),
    col(100, arrow(-pad, s ? base - 8 : box / 2, c.fg)),
  );
  return f;
};

/* ---------- README-text.md へのリンク：外へのリンクより目立たせず、面も枠も付けない ---------- */

const TEXT_LINK = "README-text.md";
function textLink(w, theme) {
  const f = new Fig(w, small(w) ? 46 : 50, theme, { fluid: true });
  const pad = small(w) ? 18 : 24; // 上のリンクの文字と左右をそろえる
  const base = small(w) ? 30 : 33;
  return f.add(
    f.text(pad, base, TEXT_LINK, { size: 15, fill: "muted" }),
    col(100, arrow(-pad, base - 5, f.c.muted, 0.75)),
  );
}

/* ---------- 2 つの軸：この README でいちばん大きな文 ---------- */

const AXES = [
  ["見た目はスマートに、", "体験は遊び心豊かに"],
  ["情報は固定し、", "表現は変化させる"],
];
function axes(w, theme) {
  const size = w >= 809 ? 28 : w >= 555 ? 25 : w >= 400 ? 26 : 24;
  const one = !small(w);
  const f = new Fig(w, 0, theme, { fluid: true });
  let y = size + 10;
  for (const [a, b] of AXES) {
    if (one) f.add(f.text(1, y, a + b, { size }));
    else {
      f.add(f.text(1, y, a, { size }));
      y += size * 1.4;
      f.add(f.text(1, y, b, { size }));
    }
    y += size * (one ? 1.6 : 1.85);
  }
  f.add(f.text(0, y - 8, "この 2 つを軸にしています。", { size: 16, role: "body" }));
  f.h = y + 12;
  return f;
}

/* ---------- 軸から決めたこと：太い文と細い文だけ。絵は置かない（静かな場所） ---------- */

const POINTS = [
  [
    "白黒のグリッドと細い罫線で組む",
    "動きは、画面が開くときや切り替わるときの控えめなものに絞っています。",
  ],
  [
    "仕掛けに触れなくても、必要な情報はすべて読める",
    "動きや遊びは、文章・見出し・情報の順序・配置を変えない範囲で加えています。",
  ],
  ["主要な情報は JavaScript なしで読める", ""],
];
function points(w, theme) {
  const f = new Fig(w, 0, theme, { fluid: true });
  const two = !small(w);
  let y = 0;
  for (const [a, b] of POINTS) {
    f.add(rule(y + 0.5, f.c.fg));
    const h = head(f, 0, y + 38, a, two ? w * 0.46 : w - 4, 20);
    f.add(h.svg);
    let end = h.end;
    if (b) {
      const p = para(f, 0, two ? y + 37 : h.end + 30, b, two ? w * 0.47 : w - 4);
      f.add(two ? col(52, p.svg) : p.svg);
      end = Math.max(end, p.end);
    }
    y = end + 26;
  }
  f.h = y - 6;
  return f;
}

/* ---------- 固定するもの／変化させるもの：罫線に載った面と、反転した面 ---------- */

const FIXED = ["文章", "見出し", "情報の順序", "導線（リンクの位置）", "基本の配置"];
const CHANGING = [
  "出現とページ遷移の動き",
  "ホバー・タップへの反応",
  "一緒に見て回るキャラクター",
  "ライト・ダークの配色",
];
function contrast(w, theme) {
  const s = small(w);
  const wide = w >= 809;
  const f = new Fig(w, 0, theme, { fluid: true });
  const c = f.c;
  const W = s ? 46 : 56;
  const top = W * 0.62;
  const row = wide ? 50 : 44;
  const size = wide ? 20 : 17;
  const hs = wide ? 24 : 22;
  const H = hs + 46 + FIXED.length * row + 14;
  const H2 = s ? hs + 46 + CHANGING.length * row + 14 : H;
  const pad = wide ? 28 : 18;
  // 4 行でも、5 行の面と同じ高さを使い切る
  const row2 = s ? row : (row * FIXED.length) / CHANGING.length;
  const list = (items, fill, color, inset) =>
    items.map(
      (t, i) =>
        rule(hs + 46 + i * row, color, 1, inset, "100%") +
        f.text(inset, hs + 46 + i * row + row / 2 + size * 0.36, t, { size, fill }),
    );
  // 固定：動かない罫線の上に
  f.add(
    `<svg width="${s ? "100%" : "48%"}" y="${top}" height="${H}" overflow="visible">`,
    f.text(0, hs + 16, "固定するもの", { size: hs }),
    ...list(FIXED, "fg", c.rule, 0),
    `</svg>`,
  );
  // 変化：反転した面。上をキャラクターが歩く
  const y2 = s ? top + H + W * 0.95 : top;
  const x2 = s ? 0 : 50;
  const inner = [
    f.text(pad, hs + 16, "変化させるもの", { size: hs, fill: "bg" }),
    ...CHANGING.map(
      (t, i) =>
        rule(hs + 46 + i * row2, c.bg, 1, pad, s ? "94%" : "94%") +
        f.text(pad, hs + 46 + i * row2 + row2 / 2 + size * 0.36, t, { size, fill: "bg" }),
    ),
  ];
  f.add(
    col(82, at(0, y2, buddy(c, W, { wave: true, eyes: "happy" }))),
    `<svg x="${x2}%" y="${r(y2)}" width="${s ? 100 : 50}%" height="${H2}"><rect width="100%" height="100%" fill="${c.fg}"/>${inner.join("")}</svg>`,
  );
  f.h = y2 + H2;
  return f;
}

/* ---------- キャラクターの図：サイトの一部を、反対の配色の窓に描く ---------- */

/**
 * 窓を並べる。1 つの窓に 1 つの場面と、下に短い文。
 * どの幅でも窓が列いっぱいに広がるので、横に空きが残らない。スマホも 2 列にする
 * cells：{ title?, text, draw(f, W, H) }。floor は場面が載る床の線
 */
function windows(w, theme, cells, { wide = 2, height, floor }) {
  const cols = w >= 809 ? wide : 2;
  const f = new Fig(w, 0, theme, { fluid: true });
  const gap = small(w) ? 4 : 2.4; // 列の間（%）
  const cw = (100 - gap * (cols - 1)) / cols;
  const px = (w * cw) / 100;
  const H = height(px);
  const tight = px < 200;
  const size = tight ? 14.5 : 16;
  const lh = tight ? 23 : 26;
  let y = 0;
  for (let i = 0; i < cells.length; i += cols) {
    let end = 0;
    cells.slice(i, i + cols).forEach(({ title, text, draw }, j) => {
      const scene = f.site(
        (c) =>
          `<rect y="${r(y)}" width="100%" height="${H}" fill="${c.bg}"/>` +
          (floor ? rule(y + H - 16, c.fg, 1.5) : "") +
          col(50, at(0, y, draw(f, px, H))),
      );
      let ty = y + H + (title ? 34 : 30);
      const head = [];
      if (title) {
        const ts = tight ? 19 : 22;
        head.push(
          f.text(0, ty, String(i + j + 1), { size: tight ? 15 : 17, role: "mono", fill: "muted" }),
          f.text(tight ? 16 : 20, ty, title, { size: ts }),
        );
        ty += lh + 4;
      }
      const p = para(f, 0, ty, text, px - 2, { size, lh });
      f.add(
        `<svg x="${r(j * (cw + gap))}%" width="${r(cw)}%" overflow="visible">${scene}${head.join("")}${p.svg}</svg>`,
      );
      end = Math.max(end, p.end);
    });
    y = end + 32;
  }
  f.h = y - 18;
  return f;
}

/* ---------- しくみ：同じ 2 つの語が、段ごとに経路になっていく ---------- */

const STEPS = [
  ["測る", "画面の文字・画像・罫線の位置を、リアルタイムに調べて足場にする。"],
  ["つなぐ", "足場どうしを、歩く・跳ぶ・降りるでつなぐ。"],
  ["探す", "ダイクストラ法で、いちばん早く着ける経路を選ぶ。"],
  ["ついていく", "スクロールやページ遷移のたびに、探し直してついてくる。"],
];
/** 場面 k。原点は窓の上の辺の中央 */
const stage = (k) => (f, W, H) => {
  const c = f.c;
  const s = Math.min(1.25, (W - 24) / 190); // 190 は 2 語が占める幅
  const size = 36 * s;
  const words = [
    ["Home", -94 * s, H / 2 + 50 * s],
    ["Works", -20 * s, H / 2 + 6 * s],
  ];
  const [a, b] = words.map(([t, x, y]) => [
    x + 1,
    x + widthOf(t, size) - 1,
    y - glyphBox(t[0], size).top - 1,
  ]);
  const out = words.map(([t, x, y]) => f.text(x, y, t, { size }));
  const plat = ([x0, x1, y], w = 3) => line(x0, y, x1, y, c.path, w);
  const dot = (x, y, on = true) =>
    `<circle cx="${r(x)}" cy="${r(y)}" r="${r(3 + 1.5 * s)}" fill="${on ? c.path : c.bg}" stroke="${c.path}" stroke-width="2"/>`;
  const hop = (x0, y0, x1, y1, up, w, dash) =>
    `<path d="M${r(x0)} ${r(y0)}Q${r((x0 + x1) / 2)} ${r(Math.min(y0, y1) - up * s)} ${r(x1)} ${r(y1)}" fill="none" stroke="${c.path}" stroke-width="${w}"${dash ? ' stroke-dasharray="4 4"' : ""}/>`;
  if (k === 0) out.push(plat(a), plat(b));
  if (k === 1)
    out.push(
      plat(a, 1.5),
      plat(b, 1.5),
      hop(a[0], a[2], b[0], b[2], 34, 1.5, true),
      hop(a[1], a[2], b[1], b[2], 40, 1.5, true),
      ...[a, b].flatMap(([x0, x1, y]) => [dot(x0, y, false), dot(x1, y, false)]),
    );
  if (k === 2)
    out.push(
      line(a[0], a[2], a[0] + 52 * s, a[2], c.path, 3.5),
      hop(a[0] + 52 * s, a[2], b[0] + 8 * s, b[2], 24, 3.5),
      line(b[0] + 8 * s, b[2], b[1], b[2], c.path, 3.5),
      dot(a[0], a[2]),
      dot(b[1], b[2]),
    );
  if (k === 3) {
    // 選んだ経路を、実際に行き来する
    const B = 26 + 26 * s;
    const [x0, x1, x2] = [a[0] + 8 * s, a[0] + 52 * s, b[1] - 12 * s];
    const t = track(
      B,
      [x2, b[2]],
      [
        { stand: 2.4 },
        { walk: b[0] + 10 * s },
        { jump: [x1, a[2]] },
        { walk: x0 },
        { stand: 1.8 },
        { walk: x1 },
        { jump: [b[0] + 10 * s, b[2]] },
        { walk: x2 },
        { stand: 0.6 },
      ],
      { name: "s" },
    );
    f.css.push(...t.css);
    out.push(t.wrap(buddy(c, B)));
  }
  return out.join("\n");
};
const steps = (w, theme) =>
  windows(
    w,
    theme,
    STEPS.map(([title, text], k) => ({ title, text, draw: stage(k) })),
    { wide: 4, height: (px) => (px < 170 ? 112 : px < 240 ? 136 : 168) },
  );

/* ---------- できること：4 つの場面 ---------- */

// 案内の例。サイトにある台詞（src/data/companion.ts）
const SAY = ["画像を押すと", "大きくなるよ"];
const TRAITS = [
  ["つまんで運んだり、投げたりできます。", hold],
  ["場所ごとに置いてある持ち物を拾います。", pick],
  ["その場所の見方や使い方を、ひとこと案内します。", talk],
  ["動きを減らす設定のときは、見出しの横に立ち止まります。", still],
];
const near = (W) => (W < 200 ? 0.8 : 1);
function hold(f, W, H) {
  const c = f.c;
  const k = near(W);
  const half = Math.min(W / 2 - 24, 120);
  const X = (t) => -half + half * 2 * t;
  const Y = (t) => H - 22 - Math.sin(Math.PI * (0.1 + t * 0.9)) * (H - 78 * k);
  const pts = Array.from({ length: 30 }, (_, i) => `${r(X(i / 29))} ${r(Y(i / 29) - 18 * k)}`);
  return [
    `<path d="M${pts.join("L")}" fill="none" stroke="${c.rule}" stroke-dasharray="3 5" stroke-width="1.5"/>`,
    ...[0, 0.38].map(
      (t) => `<g opacity="${t ? 0.5 : 0.3}">${at(X(t), Y(t), buddy(c, 50 * k))}</g>`,
    ),
    at(X(0.8), Y(0.8), `<g transform="rotate(14)">${buddy(c, 56 * k, { wave: true })}</g>`),
  ].join("");
}
function pick(f, W, H) {
  const c = f.c;
  const k = near(W);
  const y = H - 16;
  return [
    at(-26 * k, y, buddy(c, 78 * k, { item: "box", eyes: "happy" })),
    at(34 * k, y, thing(c, "cup", 78 * k)),
  ].join("");
}
function talk(f, W, H) {
  const c = f.c;
  const k = near(W);
  const y = H - 16;
  const size = 15;
  const lines = SAY;
  const bw = widthOf(lines[0], size) + 22;
  const x = Math.max(-W / 2 + 6, -bw / 2 - 30 * k);
  const by = y - 44 * k - 62;
  return [
    at(x + 26 * k, y, buddy(c, 74 * k)),
    `<path d="M${r(x)} ${r(by)}h${r(bw)}v54H${r(x + 34 * k)}l-8 9v-9H${r(x)}z" fill="${c.fg}"/>`,
    ...lines.map((l, i) => f.text(x + 11, by + 23 + i * 21, l, { size, fill: "bg" })),
  ].join("");
}
function still(f, W, H) {
  const k = near(W);
  const size = 32 * k;
  const tw = widthOf("History", size);
  const x = -(tw + 40 * k) / 2;
  const y = H - 16;
  return [
    f.text(x, y - 12 * k, "History", { size }),
    at(x + tw + 28 * k, y, buddy(f.c, 72 * k)),
  ].join("");
}
const traits = (w, theme) =>
  windows(
    w,
    theme,
    TRAITS.map(([text, draw]) => ({ text, draw })),
    { floor: true, height: (px) => (px < 200 ? 128 : 150) },
  );

/* ---------- 技術構成：項目名を大きく立てた仕様表 ---------- */

const SPEC = [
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
function spec(w, theme) {
  const f = new Fig(w, 0, theme, { fluid: true });
  const s = small(w);
  const size = s ? 20 : 22;
  const x = s ? 0 : w >= 809 ? 208 : 160;
  let y = 0;
  SPEC.forEach(([k, v], i) => {
    f.add(rule(y + (i ? 0.5 : 1.5), i ? f.c.rule : f.c.fg, i ? 1 : 3));
    f.add(f.text(1, y + size + 14, k, { size }));
    const p = para(f, x, s ? y + size + 44 : y + 38, v, w - x - 4);
    f.add(p.svg);
    y = Math.max(p.end + 22, y + size + 32);
  });
  f.add(rule(y + 1.5, f.c.fg, 3));
  f.h = y + 4;
  return f;
}

/* ---------- pnpm verify：並列は積み、順番は送る ---------- */

export const VERIFY = [
  ["整形・型検査・単体テスト", ["Prettier", "astro check", "Vitest"], "3 つを並列に。"],
  ["ビルド", ["ビルド"], "原稿の参照の誤りはここで止める。"],
  [
    "公開物の検査",
    ["公開物の検査"],
    "公開しない語、メールアドレス、内部リンクの切れ、台詞の参照先。",
  ],
  ["E2E", ["E2E"], "全ページ、遷移、404 と転送、History、axe、画面の幅 280〜1920px。"],
];
function verify(w, theme) {
  const f = new Fig(w, 0, theme, { fluid: true });
  const c = f.c;
  const tip = w >= 809 ? 16 : 12;
  // 面の右端（列の幅に対する %）。残りは先端と余白
  const reach = 88;
  if (!small(w)) {
    const H = w >= 809 ? 168 : 150;
    const size = w >= 809 ? 20 : 15;
    let end = 0;
    VERIFY.forEach(([name, lanes, text], i) => {
      const lh = (H - (lanes.length - 1) * 6) / lanes.length;
      const block = lanes
        .map((l, k) => {
          const y = 30 + k * (lh + 6);
          return (
            `<rect y="${r(y)}" width="${reach}%" height="${r(lh)}" fill="${c.surface}"/>` +
            // 右を向いた先端で、次へ送る
            col(
              reach,
              `<path d="M-1 ${r(y)}h1l${tip} ${r(lh / 2)}l${-tip} ${r(lh / 2)}h-1z" fill="${c.surface}"/><path d="M0 ${r(y)}l${tip} ${r(lh / 2)}l${-tip} ${r(lh / 2)}" fill="none" stroke="${c.fg}" stroke-width="1.5"/>`,
            ) +
            rule(y, c.fg, 1.5, 0, `${reach}%`) +
            rule(y + lh, c.fg, 1.5, 0, `${reach}%`) +
            line(0.75, y, 0.75, y + lh, c.fg, 1.5) +
            f.text(14, y + lh / 2 + size * 0.36, l, { size })
          );
        })
        .join("");
      const own = i === 0;
      const t = own ? head(f, 0, H + 58, name, w / 4 - 16, 16) : null;
      const p = para(f, 0, (t ? t.end : H + 32) + 26, text, w / 4 - 18, { size: 15, lh: 24 });
      f.add(
        `<svg x="${i * 25}%" width="25%" overflow="visible">${f.text(0, 18, String(i + 1), { size: 16, role: "mono" })}${block}${t?.svg ?? ""}${p.svg}</svg>`,
      );
      end = Math.max(end, p.end);
    });
    f.h = end + 14;
    return f;
  }
  // スマホ：上から下へ。並列の 3 つだけが横に並ぶ
  let y = 0;
  VERIFY.forEach(([name, lanes, text], i) => {
    const h = 58;
    const last = i === VERIFY.length - 1;
    if (i === 0) {
      f.add(
        f.text(0, y + 20, "1", { size: 16, role: "mono" }),
        f.text(20, y + 20, name, { size: 18 }),
      );
      y += 34;
      lanes.forEach((l, k) =>
        f.add(
          `<svg x="${r(k * 34)}%" y="${y}" width="32%" height="${h}"><rect x=".75" y=".75" height="${h - 1.5}" fill="${c.surface}" stroke="${c.fg}" stroke-width="1.5" style="width:calc(100% - 1.5px)"/><svg x="50%" overflow="visible">${f.text(0, h / 2 + 5, l, { size: 14, anchor: "middle" })}</svg></svg>`,
        ),
      );
    } else
      f.add(
        `<rect x=".75" y="${y + 0.75}" height="${h - 1.5}" fill="${c.surface}" stroke="${c.fg}" stroke-width="1.5" style="width:calc(100% - 1.5px)"/>`,
        f.text(16, y + h / 2 + 6, String(i + 1), { size: 16, role: "mono" }),
        f.text(38, y + h / 2 + 7.5, name, { size: 21 }),
      );
    const p = para(f, 0, y + h + 28, text, w - 34);
    f.add(p.svg);
    if (!last)
      f.add(
        col(
          100,
          `<path d="M-12 ${y + h + 8}V${r(p.end + 14)}M-19 ${r(p.end + 7)}l7 8l7-8" fill="none" stroke="${c.fg}" stroke-width="2"/>`,
        ),
      );
    y = p.end + 24;
  });
  f.h = y - 10;
  return f;
}

/* ---------- まとめ ---------- */

const list = (rows) => rows.map(([k, v]) => `${k}：${v.replace(/。$/, "")}`).join("。") + "。";
const items = (rows) => rows.map((t) => `- ${t}`).join("\n");
export const PARTS = {
  ...Object.fromEntries(
    LINKS.map((l, i) => [
      `link-${l.id}`,
      {
        draw: linkRow(l, i),
        tiers: ROWS,
        alt: `${l.name} ${l.host}：${l.desc}`,
        text: `- [${l.name}](${l.href})（${l.host}）：${l.desc}`,
        href: l.href,
      },
    ]),
  ),
  "link-text": {
    draw: textLink,
    tiers: ROWS,
    alt: TEXT_LINK,
    text: "", // README-text.md には、自分へのリンクを置かない
    href: "README-text.md",
  },
  axes: {
    draw: axes,
    tiers: ROWS,
    alt: `「${AXES.map((a) => a.join("")).join("」と「")}」。この 2 つを軸にしています。`,
    text: `${items(AXES.map((a) => a.join("")))}\n\nこの 2 つを軸にしています。`,
  },
  points: {
    draw: points,
    tiers: ROWS,
    alt: POINTS.map(([a, b]) => `${a}。${b}`).join(""),
    text: items(POINTS.map(([a, b]) => `**${a}**${b && `\n\n  ${b}`}`)),
  },
  contrast: {
    draw: contrast,
    tiers: ROWS,
    alt: `固定するもの：${FIXED.join("、")}。変化させるもの：${CHANGING.join("、")}。`,
    text: `固定するもの：\n\n${items(FIXED)}\n\n変化させるもの：\n\n${items(CHANGING)}`,
  },
  steps: {
    draw: steps,
    tiers: ROWS,
    alt: STEPS.map(([k, v], i) => `${i + 1}. ${k}：${v}`).join(""),
    text: STEPS.map(([k, v], i) => `${i + 1}. **${k}**：${v}`).join("\n"),
  },
  traits: {
    draw: traits,
    tiers: ROWS,
    alt: TRAITS.map(([t]) => t).join(""),
    text: items(TRAITS.map(([t, draw]) => (draw === talk ? `${t}例：「${SAY.join("")}」` : t))),
  },
  spec: {
    draw: spec,
    tiers: ROWS,
    alt: list(SPEC),
    text: items(SPEC.map(([k, v]) => `**${k}**：${v}`)),
  },
  verify: {
    draw: verify,
    tiers: ROWS,
    alt: VERIFY.map(([k, lanes, v], i) =>
      i ? `${i + 1}. ${k}：${v}` : `1. ${k}：${lanes.join("、")} を並列に。`,
    ).join(""),
    text: VERIFY.map(
      ([k, lanes, v], i) => `${i + 1}. **${k}**：${i ? "" : `${lanes.join("、")} の `}${v}`,
    ).join("\n"),
  },
};
