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
  widthOf,
} from "./lib.mjs";

const ROWS = { narrow: 294, compact: 400, mid: 555, "": 809 };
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

/* ---------- 足場から経路まで：同じ 2 つの語が、段ごとに経路になっていく ---------- */

const STEPS = [
  ["測る", "文字の各行と画像・線・枠の位置を測り、足場にする。"],
  ["つなぐ", "足場の端を点にして、歩く・落ちる・跳ぶでつなぐ。"],
  ["探す", "ダイクストラ法で、最短時間の経路を選ぶ。"],
  ["ついていく", "スクロールとページの移動についていく。"],
];
function stage(f, k) {
  const c = f.c;
  const size = 36;
  const words = [
    ["Home", 6, 132],
    ["Works", 78, 86],
  ];
  const tops = words.map(([t, x, y]) => {
    const g = glyphBox(t[0], size);
    return [x + 1, x + widthOf(t, size) - 1, y - g.top - 1];
  });
  const [a, b] = tops;
  const out = words.map(([t, x, y]) => f.text(x, y, t, { size }));
  const plat = ([x0, x1, y], w = 3) => line(x0, y, x1, y, c.path, w);
  const dot = (x, y, on = true) =>
    `<circle cx="${r(x)}" cy="${r(y)}" r="4.5" fill="${on ? c.path : c.sheet}" stroke="${c.path}" stroke-width="2"/>`;
  const hop = (x0, y0, x1, y1, up, w, dash) =>
    `<path d="M${r(x0)} ${r(y0)}Q${r((x0 + x1) / 2)} ${r(Math.min(y0, y1) - up)} ${r(x1)} ${r(y1)}" fill="none" stroke="${c.path}" stroke-width="${w}"${dash ? ' stroke-dasharray="4 4"' : ""}/>`;
  if (k === 0) out.push(plat(a), plat(b));
  if (k === 1)
    out.push(
      plat(a, 1.5),
      plat(b, 1.5),
      hop(a[0], a[2], b[0], b[2], 34, 1.5, true),
      hop(a[1], a[2], b[1], b[2], 40, 1.5, true),
      hop(a[1], a[2], b[0], b[2], 18, 1.5, true),
      ...[a, b].flatMap(([x0, x1, y]) => [dot(x0, y, false), dot(x1, y, false)]),
    );
  if (k === 2)
    out.push(
      line(a[0], a[2], a[0] + 52, a[2], c.path, 3.5),
      hop(a[0] + 52, a[2], b[0] + 8, b[2], 24, 3.5),
      line(b[0] + 8, b[2], b[1], b[2], c.path, 3.5),
      dot(a[0], a[2]),
      dot(b[1], b[2]),
    );
  if (k === 3) out.push(at((b[0] + b[1]) / 2 + 12, b[2] + 1, buddy(c, 60, { eyes: "happy" })));
  return out.join("\n");
}
function steps(w, theme) {
  const cols = w >= 809 ? 4 : w >= 555 ? 2 : 1;
  const f = new Fig(w, 0, theme, { fluid: true });
  const cell = w / cols;
  const max = cell - 22;
  // 1 列のときは、場面の上の余りを詰める
  const trim = cols === 1 ? 24 : 0;
  let y = -trim;
  for (let i = 0; i < STEPS.length; i += cols) {
    let end = 0;
    STEPS.slice(i, i + cols).forEach(([name, text], j) => {
      const k = i + j;
      const p = para(f, 0, y + 208, text, max, { size: 15, lh: 24 });
      f.add(
        col(
          (j * 100) / cols,
          at(0, y, stage(f, k)),
          f.text(0, y + 176, String(k + 1), { size: 18, role: "mono" }),
          f.text(20, y + 176, name, { size: 23 }),
          p.svg,
        ),
      );
      end = Math.max(end, p.end);
    });
    y = end + (cols === 4 ? 0 : 14 - trim);
  }
  f.h = y + trim + (cols === 4 ? 14 : 0);
  return f;
}

/* ---------- キャラクターの振る舞い：4 つの場面 ---------- */

const TRAITS = [
  ["掴んで運んだり放り投げたりでき、場所ごとに置いてある持ち物を拾います。", hold],
  [
    "台詞はその場所の見方・使い方の案内に限っています。掲載内容の事実（数値・役割・受賞）は言いません。",
    talk,
  ],
  ["動きを減らす設定や JavaScript なしの環境では、見出しの横に静止した姿だけを出します。", still],
  ["フッターの切り替えで、測った足場と探索の経路を表示できます。", toggle],
];
function hold(f, W, H) {
  const c = f.c;
  const n = 5;
  const X = (t) => 46 + (W - 100) * t;
  const Y = (t) => H - 14 - Math.sin(Math.PI * (0.12 + t * 0.88)) * (H - 74);
  const pts = Array.from({ length: 30 }, (_, i) => `${r(X(i / 29))} ${r(Y(i / 29) - 18)}`);
  return [
    `<path d="M${pts.join("L")}" fill="none" stroke="${c.rule}" stroke-dasharray="3 5" stroke-width="1.5"/>`,
    ...[0, 2].map(
      (i) =>
        `<g opacity="${i ? 0.45 : 0.25}">${at(X(i / (n - 1)), Y(i / (n - 1)), buddy(c, 54))}</g>`,
    ),
    at(X(0.8), Y(0.8), `<g transform="rotate(14)">${buddy(c, 58, { wave: true })}</g>`),
    at(W - 26, H, thing(c, "box", 58)),
  ].join("");
}
function talk(f, W, H) {
  const c = f.c;
  const t = "作品と活動を時間の順に並べたよ";
  const max = W - 112;
  const size = 15;
  const lines = breakLines(t, size, max, "display");
  const bw = Math.max(...lines.map((l) => widthOf(l, size))) + 28;
  const bh = lines.length * 23 + 20;
  const by = H - 50 - bh;
  return [
    at(38, H, buddy(c, 78)),
    `<path d="M78 ${r(by)}h${r(bw)}v${r(bh)}H92l-14 13z" fill="${c.fg}"/>`,
    ...lines.map((l, i) => f.text(92, by + 28 + i * 23, l, { size, fill: "bg" })),
  ].join("");
}
function still(f, W, H) {
  const size = 32;
  return [
    f.text(-1, H - 12, "History", { size }),
    at(widthOf("History", size) + 34, H - 11, buddy(f.c, 78)),
  ].join("");
}
function toggle(f, W, H) {
  const c = f.c;
  const y = H - 30;
  const x1 = Math.min(W - 40, 210);
  return [
    `<rect x="1" y="${y - 12}" width="42" height="24" rx="12" fill="${c.fg}"/><circle cx="31" cy="${y}" r="8" fill="${c.bg}"/>`,
    f.text(56, y + 5.5, "キャラクターの経路探索を見る", { size: 15 }),
    line(0, y - 30, 78, y - 30, c.path, 3),
    line(x1 - 60, y - 58, x1 + 30, y - 58, c.path, 3),
    `<path d="M62 ${y - 30}Q${r((62 + x1 - 44) / 2)} ${y - 98} ${r(x1 - 44)} ${y - 58}" fill="none" stroke="${c.path}" stroke-width="2" stroke-dasharray="5 4"/>`,
    at(22, y - 31, buddy(c, 50)),
    `<circle cx="${x1 + 12}" cy="${y - 58}" r="5.5" fill="${c.goal}"/>`,
  ].join("");
}
function traits(w, theme) {
  const cols = small(w) ? 1 : 2;
  const f = new Fig(w, 0, theme, { fluid: true });
  const cell = w / cols - (cols > 1 ? 24 : 4);
  let y = 0;
  for (let i = 0; i < TRAITS.length; i += cols) {
    const H = cols === 1 && TRAITS[i][1] === still ? 74 : 128;
    let end = 0;
    TRAITS.slice(i, i + cols).forEach(([text, draw], j) => {
      const p = para(f, 0, y + H + 32, text, cell);
      f.add(
        `<svg x="${j * 52}%" width="${cols > 1 ? 48 : 100}%" overflow="visible">${at(0, y, draw(f, cell, H))}${rule(y + H + 0.5, f.c.fg)}${p.svg}</svg>`,
      );
      end = Math.max(end, p.end);
    });
    y = end + 34;
  }
  f.h = y - 18;
  return f;
}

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
            `<rect y="${r(y)}" width="${reach}%" height="${r(lh)}" fill="${c.fg}"/>` +
            // 右を向いた先端で、次へ送る
            col(
              reach,
              `<path d="M-2 ${r(y)}h2l${tip} ${r(lh / 2)}l${-tip} ${r(lh / 2)}h-2z" fill="${c.fg}"/>`,
            ) +
            f.text(14, y + lh / 2 + size * 0.36, l, { size, fill: "bg" })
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
          `<svg x="${r(k * 34)}%" y="${y}" width="32%" height="${h}"><rect width="100%" height="100%" fill="${c.fg}"/><svg x="50%" overflow="visible">${f.text(0, h / 2 + 5, l, { size: 14, fill: "bg", anchor: "middle" })}</svg></svg>`,
        ),
      );
    } else
      f.add(
        `<rect y="${y}" width="100%" height="${h}" fill="${c.fg}"/>`,
        f.text(16, y + h / 2 + 6, String(i + 1), { size: 16, role: "mono", fill: "bg" }),
        f.text(38, y + h / 2 + 7.5, name, { size: 21, fill: "bg" }),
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

/* ---------- 記録への道しるべ：綴じた紙の耳のような見出し札。1 行が 1 つのリンク ---------- */

const DOCS = [
  [
    "rules",
    "CLAUDE.md",
    "方針・掲載ルール・作業ルール。エージェントも同じルールに従う",
    "./CLAUDE.md",
  ],
  [
    "decisions",
    "docs/decisions/",
    "技術判断の記録（ADR）。構成、URL、情報設計、デザインの版ごとの変更、キャラクター、性能、セキュリティなど",
    "./docs/decisions/",
  ],
  [
    "operations",
    "docs/operations.md",
    "内容を変える・足すときの手順、コマンド、配信の設定",
    "./docs/operations.md",
  ],
  [
    "worklog",
    "docs/design/worklog.md",
    "デザインとインタラクションの作業記録",
    "./docs/design/worklog.md",
  ],
  [
    "readme",
    "docs/readme/README.md",
    "この README の図・画面・録画の作り方",
    "./docs/readme/README.md",
  ],
];
const docRow =
  ([, name, desc]) =>
  (w, theme) => {
    const f = new Fig(w, 0, theme, { fluid: true });
    const c = f.c;
    const s = small(w);
    const tab = 34;
    const pad = 16;
    const tw = widthOf(name, 15, "mono") + pad * 2;
    const p = para(f, pad, tab + 32, desc, w - pad * 2 - (s ? 0 : 56));
    const h = p.end + 20;
    f.add(
      `<rect y="${tab}" width="100%" height="${r(h - tab)}" fill="${c.surface}"/>`,
      `<rect y="6" width="${r(tw)}" height="${tab - 6}" fill="${c.fg}"/>`,
      f.text(pad, 25.5, name, { size: 15, role: "mono", fill: "bg" }),
      rule(tab, c.fg, 1.5),
      p.svg,
      s ? col(100, arrow(-4, 20, c.fg, 0.8)) : col(100, arrow(-pad - 4, (tab + h) / 2, c.fg)),
    );
    f.h = h + 10;
    return f;
  };

/* ---------- まとめ ---------- */

const list = (rows) => rows.map(([k, v]) => `${k}：${v.replace(/。$/, "")}`).join("。") + "。";
export const PARTS = {
  ...Object.fromEntries(
    LINKS.map((l, i) => [
      `link-${l.id}`,
      { draw: linkRow(l, i), tiers: ROWS, alt: `${l.name} ${l.host}：${l.desc}`, href: l.href },
    ]),
  ),
  axes: {
    draw: axes,
    tiers: ROWS,
    alt: `「${AXES.map((a) => a.join("")).join("」と「")}」。この 2 つを軸にしています。`,
  },
  points: {
    draw: points,
    tiers: ROWS,
    alt: POINTS.map(([a, b]) => `${a}。${b}`).join(""),
  },
  contrast: {
    draw: contrast,
    tiers: ROWS,
    alt: `固定するもの：${FIXED.join("、")}。変化させるもの：${CHANGING.join("、")}。`,
  },
  steps: {
    draw: steps,
    tiers: ROWS,
    alt: STEPS.map(([k, v], i) => `${i + 1}. ${k}：${v}`).join(""),
  },
  traits: { draw: traits, tiers: ROWS, alt: TRAITS.map(([t]) => t).join("") },
  spec: { draw: spec, tiers: ROWS, alt: list(SPEC) },
  verify: {
    draw: verify,
    tiers: ROWS,
    alt: VERIFY.map(([k, lanes, v], i) =>
      i ? `${i + 1}. ${k}：${v}` : `1. ${k}：${lanes.join("、")} を並列に。`,
    ).join(""),
  },
  ...Object.fromEntries(
    DOCS.map((d) => [
      `doc-${d[0]}`,
      { draw: docRow(d), tiers: ROWS, alt: `${d[1]}：${d[2]}`, href: d[3] },
    ]),
  ),
};
