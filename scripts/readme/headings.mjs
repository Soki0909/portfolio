/**
 * README の見出し。6 つとも同じ組み方。作者の kz_2613 の README の見出しの寸法と並びに合わせている。
 * - 上に区切りの線。右端の印はロゴを組んでいる部品（棒・四分円・腕）
 * - 番号：冒頭の目次（toc）と同じ番号。目次とつながっているので飾りではない
 * - 絵：節の中身がわかる小さな場面。文字より目立たせず、番号・題名と同じ床に立てる
 * - キャラクター：PC は題名の字の上、スマホは区切りの線の上を動き回る（walker.mjs）。文字と絵には重ならない
 * - PC は「番号・題名・（右端に）絵」を 1 行に。スマホは絵を題名より上に置く：
 *   線 → 番号と絵 → 題名 → 本文の順に読めて、題名と本文の間に何も入らない
 * GitHub は h1・h2 の下に線を引くので、README では h3 に入れる（線は上だけにする）。
 * 絵はすべてサイトにあるもの（眼鏡、各ページの骨組み、キャラクター、ロゴの部品、確認する画面の幅、ブランチの流れ）。
 * 伸びる図なので文字は拡大縮小しない。
 */
import { LOGO_LETTERS } from "../../src/lib/logo.ts";
import { Fig, at, buddy, col, glasses, glyphBox, logo, r, widthOf } from "./lib.mjs";
import { X } from "./motion.mjs";
import { walk } from "./walker.mjs";

const phone = (w) => w < 555;
const by = (w, wide, mid, small) => (w >= 809 ? wide : phone(w) ? small : mid);

/** 見出しの寸法はここだけで決める。SPACE は線の上の余白、SCENE は絵の高さの上限 */
const SPACE = (w) => by(w, 26, 26, 46); // スマホはこの余白でキャラクターが動く
const SCENE = (w) => by(w, 66, 62, 56);

/** 区切りの線と、右端のロゴの部品 */
const divider = (c, y) =>
  // 右端の印の分だけ手前で止める（入れ子の svg を左へずらす）
  `<svg x="-54" overflow="visible"><line x1="54" x2="100%" y1="${y}" y2="${y}" stroke="${c.rule}" stroke-width="1.5"/></svg>` +
  col(
    100,
    at(
      -42,
      y - 5,
      `<path d="M0 0h6v10H0zM11 10V0a10 10 0 0 1 10 10z" fill="${c.fg}"/><path d="M26.7 .7h14.6v8.6H26.7z" fill="none" stroke="${c.fg}" stroke-width="1.4"/>`,
    ),
  );

/** 見出しの組み。scene は { W, H, body }（左上が原点）を返す */
const heading = (id, no, words, scene) => (w, theme) => {
  const f = new Fig(w, 0, theme, { fluid: true });
  const { W, H, body } = scene(f, w);
  const space = SPACE(w);
  const floor = space + 28 + SCENE(w); // 番号と絵が立つ床
  const size = by(w, 32, 29, 28);
  const number = by(w, 46, 42, 42);
  f.h = phone(w) ? floor + size + 24 : floor + 8;
  f.add(
    divider(f.c, space),
    f.text(0, floor, no, { size: number, fill: "muted" }),
    phone(w)
      ? f.text(0.5, floor + size + 13, words, { size })
      : f.text(widthOf(no, number) + 18, floor, words, { size }),
    col(100, at(-W - 1, floor - H, body)),
  );
  if (phone(w)) walk(f, id, { line: true, x1: X(0), x2: X(-62, 100), y: space - 0.5 });
  else {
    const x1 = widthOf(no, number) + 18;
    const top = Math.max(...[...words].map((ch) => glyphBox(ch, size).top));
    walk(f, id, { line: false, x1: X(x1), x2: X(x1 + widthOf(words, size)), y: floor - top - 1 });
  }
  return f;
};

/* 大切にしたこと：作者の眼鏡。サイトと同じく、どの配色でも白い円に黒。円は罫線から昇りかけた形に切る */
function principles(f, w) {
  const d = SCENE(w) / 0.84;
  const H = d * 0.84;
  f.defs.push(
    `<clipPath id="g"><rect x="-4" y="-4" width="${d + 8}" height="${r(H + 4)}"/></clipPath>`,
  );
  return {
    W: d,
    H,
    body: `<g clip-path="url(#g)"><circle cx="${d / 2}" cy="${d / 2 + 1}" r="${d / 2}" fill="#ffffff" stroke="${f.theme === "light" ? f.c.fg : "none"}" stroke-width="1.5"/>${glasses(d * 0.03, d * 0.13, d * 0.94, "#111111")}</g>`,
  };
}

/* ページ構成：実際のページの骨組みを、入口から順に重ねる */
const SHEETS = [
  (c) => `${logo(29, 31, 0.8, c.fg)}<path d="M41 50h16v6H41z" fill="none" stroke="${c.fg}"/>`,
  (c) =>
    `${logo(9, 22, 0.62, c.fg)}<circle cx="74" cy="25" r="10" fill="none" stroke="${c.fg}"/><path d="M8 42h82M8 51h82M8 60h82" stroke="${c.fg}"/>`,
  (c) =>
    `<path d="M8 12h34v9H8zM8 36h25v18H8zM37 36h25v18H37zM66 36h25v18H66z" fill="${c.fg}"/><path d="M8 28h83M8 60h18M37 60h18M66 60h18" stroke="${c.fg}"/>`,
  (c) =>
    `<path d="M8 12h44v9H8zM8 36h40v26H8zM52 36h39v26H52z" fill="none" stroke="${c.fg}"/><path d="M8 12h44v9H8z" fill="${c.fg}"/><path d="M8 28h83" stroke="${c.fg}"/>`,
  (c) =>
    `<path d="M8 11h20v9H8zM8 34h52v5H8zM30 44h38v5H30zM54 54h37v5H54z" fill="${c.fg}"/><path d="M8 27h83" stroke="${c.fg}"/>`,
];
function pages(f, w) {
  const c = f.c;
  const k = by(w, 0.66, 0.6, 0.55);
  const [dx, dy] = [k * 56, k * 6];
  const n = SHEETS.length;
  return {
    W: 100 * k + dx * (n - 1),
    H: 72 * k + dy * (n - 1) + 2,
    body: SHEETS.map((draw, i) =>
      at(
        dx * i,
        1 + dy * (n - 1 - i),
        `<g transform="scale(${k})"><path d="M0 0h99v71H0z" fill="${c.sheet}" stroke="${c.fg}" stroke-width="1.2"/>${draw(c)}</g>`,
      ),
    ).join(""),
  };
}

/* キャラクター：いちばん強い場面。反転した窓から、本人が顔を出す */
function character(f, w) {
  const c = f.c;
  const inv = { ...c, fg: c.bg, bg: c.fg };
  const [W, H, B] = [SCENE(w) * 2, SCENE(w), SCENE(w) * 2.5];
  // ときどきまばたきする（サイトと同じ。形は変えず、目だけ）
  f.css.push(
    `@keyframes blink{0%,46%,48%,94%,96%,100%{transform:scaleY(1)}47%,95%{transform:scaleY(.08)}}.eye{transform-box:fill-box;transform-origin:center;animation:blink 7s linear infinite}`,
  );
  f.defs.push(`<clipPath id="g"><rect width="${W}" height="${H}"/></clipPath>`);
  return {
    W,
    H,
    body: `<g clip-path="url(#g)"><rect width="${W}" height="${H}" fill="${c.fg}"/>${at(W / 2, H + B * 0.27, buddy(inv, B))}</g>`,
  };
}

/** 部品の外接矩形（ロゴの字形で使う命令だけを読む） */
function bounds(d) {
  let [x, y] = [0, 0];
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [, cmd, args] of d.matchAll(/([MLhvAz])([^MLhvAz]*)/g)) {
    const n = args.match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
    if (cmd === "z") continue;
    if (cmd === "h") x += n[0];
    else if (cmd === "v") y += n[0];
    else [x, y] = n.slice(-2);
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], y);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], y);
  }
  return b;
}

/* 技術構成：ロゴを、組んでいる部品（棒・四分円・腕）にばらす */
function stack(f, w) {
  const c = f.c;
  const u = by(w, 3.4, 3.1, 2.9);
  const gap = 3.4;
  // 文字ごとに、部品を文字の中心から外へ離す
  const parts = LOGO_LETTERS.flatMap((l, li) =>
    l.parts.map((p) => {
      const [x0, y0, x1, y1] = bounds(p.d);
      const stem = l.char === "k" && p.kind === "stem";
      const dx = stem ? -0.6 : ((x0 + x1) / 2 - (l.char === "m" ? 8 : 5)) * 0.24;
      const dy = stem ? 0 : ((y0 + y1) / 2 - 5) * 0.3;
      return { d: p.d, x: l.x + li * gap + 1.3 + dx, y: dy, solid: p.kind !== "bar" };
    }),
  );
  return {
    W: (48.5 + gap * 4) * u,
    H: 17.4 * u,
    body: at(
      0,
      5 * u,
      `<g transform="scale(${u})">${parts
        .map(
          (p) =>
            `<path transform="translate(${r(p.x)} ${r(p.y)})" d="${p.d}" fill="${p.solid ? c.fg : "none"}" stroke="${c.fg}" stroke-width=".24"/>`,
        )
        .join("")}</g>`,
    ),
  };
}

/* 品質の確かめ方：毎回確かめる画面の幅（280〜1920px）を、同じ縮尺で重ねる */
function quality(f, w) {
  const c = f.c;
  const H = SCENE(w) - 2;
  const W = H * 2.7;
  const k = W / 1920;

  const frames = [
    [1920, 1],
    [1280, 0.82],
    [768, 0.68],
    [375, 0.5],
    [280, 0.36],
  ].map(([v, t]) => {
    const on = v === 280;
    return `<path d="M${r(W - v * k)} ${r(H + 1 - H * t)}H${W}V${H + 1}H${r(W - v * k)}z" fill="${on ? c.fg : "none"}" stroke="${c.fg}" stroke-width="1.4"/>`;
  });
  return { W, H: H + 2, body: frames.join("") };
}

/* 開発の進め方：main から分かれ、確かめてから戻る 1 本の枝 */
function process(f, w) {
  const c = f.c;
  const W = by(w, 236, 200, 190);
  const [yb, ym] = [8, SCENE(w) - 8]; // 枝・main
  const X = (t) => W * t;
  const dot = (x, y, on) =>
    `<circle cx="${r(x)}" cy="${y}" r="6.5" fill="${on ? c.fg : c.sheet}" stroke="${c.fg}" stroke-width="3"/>`;
  return {
    W,
    H: ym + 7,
    body: [
      `<path d="M0 ${ym}H${W}" stroke="${c.fg}" stroke-width="3"/>`,
      `<path d="M${r(X(0.08))} ${ym}C${r(X(0.16))} ${ym} ${r(X(0.12))} ${yb} ${r(X(0.24))} ${yb}H${r(X(0.72))}C${r(X(0.84))} ${yb} ${r(X(0.8))} ${ym} ${r(X(0.9))} ${ym}" fill="none" stroke="${c.fg}" stroke-width="3"/>`,
      dot(X(0.08), ym, true),
      dot(X(0.24), yb),
      dot(X(0.48), yb),
      dot(X(0.72), yb),
      dot(X(0.9), ym, true),
    ].join(""),
  };
}

/** 節の一覧。見出しと目次の両方がここから作られるので、番号と名前がずれない */
export const SECTIONS = [
  ["principles", "大切にしたこと", principles],
  ["pages", "ページ構成", pages],
  ["character", "キャラクター", character],
  ["stack", "技術構成", stack],
  ["quality", "品質の確かめ方", quality],
  ["process", "開発の進め方", process],
].map(([id, text, scene], i) => ({ id, text, scene, no: String(i + 1).padStart(2, "0") }));

export const HEADINGS = Object.fromEntries(
  SECTIONS.map((s) => [
    `h-${s.id}`,
    { text: `${s.no} ${s.text}`, draw: heading(s.id, s.no, s.text, s.scene) },
  ]),
);

/** 目次の 1 項目。押すとその節へ移る */
const tocItem = (s) => (w, theme) => {
  const H = by(w, 58, 52, 48);
  const f = new Fig(w, H, theme, { fluid: true });
  const t = by(w, 21, 18, w < 400 ? 14.5 : 17);
  const base = H / 2 + t * 0.36;
  f.add(
    f.text(1, base, s.no, { size: by(w, 15, 14, 13), role: "mono", fill: "muted" }),
    f.text(by(w, 44, 36, w < 400 ? 26 : 32), base, s.text, { size: t }),
    phone(w)
      ? ""
      : col(
          100,
          `<path d="M-12 ${H / 2 - 8}v15m-6-6 6 6 6-6" fill="none" stroke="${f.c.fg}" stroke-width="1.8"/>`,
        ),
    `<path d="M0 ${H - 0.5}H2000" stroke="${f.c.rule}"/>`,
  );
  return f;
};
export const TOC = (tiers) =>
  Object.fromEntries(
    SECTIONS.map((s) => [
      `toc-${s.id}`,
      { draw: tocItem(s), tiers, alt: `${s.no} ${s.text}`, href: `#${s.id}` },
    ]),
  );
