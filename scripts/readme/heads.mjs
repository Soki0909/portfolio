/**
 * 見出しの図版。作品名の見出し（h1）と、節の見出し（h2）。
 * 字は GitHub の見出しと同じ書体・大きさ・太さで描き、ふつうの見出しに見せる。
 * キャラクターの動きは motion.mjs（サイトの scripts/companion.ts と同じ式）で作る。
 * 足場はサイトと同じく、文字の行の字形の上端（行の中でいちばん高い字の上端で、平ら）。
 */
import { Actor, LOOK, Loot, X, buddyStyle, surface } from "./motion.mjs";
import { esc, round as r, svgDoc, textWidth, THEMES, wrap } from "./lib.mjs";

/** 字の上端の高さ（em、ベースラインから） */
function topEm(ch) {
  if (ch === "ー") return 0.42;
  if ("ャュョァィゥェォッ".includes(ch)) return 0.62;
  if ("ぁぃぅぇぉっゃゅょ".includes(ch)) return 0.6;
  const c = ch.codePointAt(0);
  if (c >= 0x3040 && c <= 0x309f) return 0.76; // ひらがな
  if (c >= 0x30a0 && c <= 0x30ff) return 0.8; // カタカナ
  if (c < 0x2e80)
    return (
      { k: 0.74, l: 0.74, h: 0.74, d: 0.74, b: 0.74 }[ch] ?? (/[A-Z0-9]/.test(ch) ? 0.71 : 0.52)
    );
  return 0.86;
}

/** 1 行の字の幅と、行の足場の高さ（サイトの glyphRatio：行の中でいちばん高い字の上端） */
export function lineSurface(str, size, weight, x0, baseline) {
  const w = textWidth(str, size, { weight });
  const top = Math.max(...[...str].filter((c) => c !== " ").map(topEm));
  return { x1: x0, x2: x0 + w, y: baseline - top * size, w };
}

// ---------------------------------------------------------------------------
// 作品名の見出し（h1）と、その上の引用
// ---------------------------------------------------------------------------

export const TITLE = "kume のポートフォリオ";
export const QUOTE = "見た目はスマートに、体験は遊び心豊かに。";

/**
 * h1 は <h1> の中に align="absbottom" で置く。画像の下端が見出しの行の下端になるので、
 * 最後の行のベースラインは下端から 8px（GitHub の h1：32px・行の高さ 40px）。
 * 引用は GitHub の引用（16px、左に 0.25em の線、文字は補助の色）と同じ見た目。
 *
 * 動き：表示してすぐ、サイトを直接開いたときと同じく、見出しの行の端から面の内側を通って顔を出す。
 * 見出しの上でひと休みして、顔を出した所へ沈む（筋書きは下のコメント）。
 */
export function title(tier, theme) {
  const c = THEMES[theme];
  const narrow = textWidth(TITLE, 32, { weight: 600 }) + 24 > tier.w;
  const lines = narrow ? ["kume", "のポートフォリオ"] : [TITLE];
  const quoteLines = wrap(QUOTE, 16, tier.w - 20);
  const qH = quoteLines.length * 24;
  const top = qH + 24;
  const H = top + lines.length * 40;
  const W = Math.ceil(
    Math.min(
      tier.w,
      Math.max(
        ...lines.map((l) => textWidth(l, 32, { weight: 600 }) + 56),
        ...quoteLines.map((q) => 20 + textWidth(q, 16)),
      ),
    ),
  );
  let body = `<rect x="0" y="0" width="4" height="${qH}" fill="${c.quoteBar}"/>`;
  body += quoteLines
    .map((q, i) => `<text x="20" y="${18 + i * 24}" font-size="16" class="muted">${esc(q)}</text>`)
    .join("");
  const surf = lines.map((l, i) => lineSurface(l, 32, 600, 0, top + i * 40 + 32));
  body += lines
    .map(
      (l, i) =>
        `<text x="0" y="${top + i * 40 + 32}" font-size="32" font-weight="600" class="fg">${esc(l)}</text>`,
    )
    .join("");

  const BW = 40;
  const S = surf.map((s) => surface(X(s.x1), X(s.x2), s.y));
  // 筋書き「見出しの上でひと休み」：サイトを直接開いたときと同じく、最初の行の右の端から顔を出す。
  // 上の引用を見上げ、見出しの頭まで歩いて字をのぞき込み、座ってひと休みして伸びをし、
  // 元の場所へ戻って面の内側へ沈む（沈んだ所からまた顔を出すので、1 周がつながる）
  const s0 = S[0];
  const a = new Actor({ id: "t", W: BW, x: X(0), y: s0.y, Wn: W, item: "glasses", below: true });
  const spawn = a.anchorsOf(s0)[0];
  a.x = spawn;
  a.moves = [[0, spawn, s0.y]];
  const left = (s) => X(Math.min(s.x1.a + a.D.body / 2 + 6, (s.x1.a + s.x2.a) / 2));
  a.wait(0.8).emerge().wait(0.5).lookAround().wait(0.3);
  // 引用を見上げる
  a.look(-LOOK * 0.4, -LOOK);
  a.wait(1.1);
  a.look(0, 0);
  a.hopTwice().wait(0.5);
  // 字を読みに行く行（2 行のときは下の行へ跳び降りる）
  const read = narrow ? S[1] : s0;
  if (narrow) {
    a.travel(S, { x: a.anchorsOf(read)[0], y: read.y });
    a.wait(0.5);
  }
  // 2 行のときは、上の行の字に頭がぶつからない所（上の行の右の端より右）で止まる（サイトの measure と同じ考え方）
  a.walkTo(narrow ? X(s0.x2.a + a.D.body / 2 + 6) : left(read));
  a.wait(0.3).peek().wait(0.3);
  a.itemReaction();
  a.wait(1);
  a.setFace(1);
  a.sit(3.2).wait(0.3).stretch().wait(0.6);
  // 元の場所へ戻って沈む
  if (narrow) a.travel(S, { x: spawn, y: s0.y });
  else a.walkTo(spawn);
  a.wait(0.4).lookAround().wait(0.3).submerge();
  const T = Math.ceil(a.t + 0.6);
  const out = a.render(T, theme, { width: W });
  body += out.markup;
  return {
    w: W,
    h: H,
    svg: svgDoc(W, H, body, theme, { label: TITLE, css: buddyStyle(theme) + out.css }),
  };
}

// ---------------------------------------------------------------------------
// 節の見出し（h2）
// ---------------------------------------------------------------------------

/**
 * 節の見出し。字は GitHub の h2（24px・太さ 600・行の高さ 30px）と同じ（中身を偽装）。
 * サイトの節の見出しと同じく、見出しの文字の上の右の端に、その場所の持ち物を置いておく（デザインをつける）。
 * キャラクターは上から跳び込んできて、持っていた物と置いてある物を持ち替え、見出しごとの筋書き（STORIES）で
 * 見出しの上を動き回り、物を持ち替えて元に戻してから、下の本文へ跳び降りて去る（1 周で元の姿に戻る）。
 * キャラクターが持ってくる物は、ひとつ前の見出しの持ち物（見出しを順に下りてきたように見える）。
 * 動きの部品（歩く・走る・跳ぶ・見回す・のぞき込む・座る・伸び・首をかしげる・腕を振る）はサイトと同じ。
 * <h2> の中に align="absbottom" で置くので、ベースラインは下端から 6px。
 */
export const HEADS = [
  { key: "ideas", title: "大切にしたこと", item: "question", from: "glasses" },
  { key: "pages", title: "ページ構成", item: "box", from: "question" },
  { key: "character", title: "キャラクター", item: null, from: "box" },
  { key: "stack", title: "技術構成", item: "paper", from: "box" },
  { key: "quality", title: "品質の確かめ方", item: "clock", from: "paper" },
  { key: "workflow", title: "開発の進め方", item: "flag", from: "clock" },
];

const H2 = 64;
const BW2 = 36;

/**
 * 見出しごとの筋書き。a はキャラクター、g は見出しの上の位置（left：見出しの頭、mid：中ほど、home：物の横）。
 * 呼ばれたときは物を持ち替えた直後で、物の横に立っている。終わったら物の横へ戻る
 */
const STORIES = {
  // 大切にしたこと：「？」を手に考えこみ、ひらめいて喜ぶ
  ideas(a, g) {
    a.wait(0.3).tilt().wait(0.3);
    a.walkTo(g.mid);
    a.wait(0.2).peek();
    a.walkTo(g.left);
    a.setFace(1);
    a.look(LOOK * 0.4, -LOOK);
    a.sit(3);
    a.look(0, 0);
    a.notice(0, -LOOK * 0.6);
    a.itemReaction();
    a.wait(0.8).hopTwice().wait(0.4);
    a.walkTo(g.home);
  },
  // ページ構成：箱を抱えて、どのページへ行くか迷い、端から端へ走って確かめる
  pages(a, g) {
    a.walkTo(g.mid);
    a.wait(0.2).lookAround().wait(0.2).tilt();
    a.walkTo(g.left, { run: true });
    a.itemReaction();
    a.wait(0.9).turnAround().wait(0.3);
    a.walkTo(g.mid, { run: true });
    a.wait(0.2).peek();
    a.itemReaction();
    a.wait(0.9).hopTwice().wait(0.3);
    a.walkTo(g.home);
  },
  // 技術構成：紙をめくりながら見出しを読み、座りこんで読みふける
  stack(a, g) {
    a.itemReaction();
    a.wait(0.9);
    a.walkTo(g.mid);
    a.wait(0.2).peek();
    a.walkTo(g.left);
    a.setFace(1);
    const t0 = a.t;
    a.sit(4.2);
    a.t = t0 + 1;
    a.itemReaction();
    a.t = t0 + 2.6;
    a.itemReaction();
    a.t = t0 + 4.2;
    a.wait(0.3).stretch().wait(0.5);
    a.walkTo(g.home);
  },
  // 品質の確かめ方：時計を見て見出しの頭まで走り、戻ってきて、間に合ったかを確かめる
  quality(a, g) {
    a.itemReaction();
    a.wait(1);
    a.walkTo(g.left, { run: true });
    a.itemReaction();
    a.wait(0.9).turnAround().wait(0.2);
    a.walkTo(g.mid, { run: true });
    a.itemReaction();
    a.wait(0.8).notice(LOOK, -LOOK * 0.4);
    a.hopTwice().wait(0.4);
    a.walkTo(g.home);
  },
  // 開発の進め方：旗を振りながら一歩ずつ進み、頭で手を振って、また進んで戻る
  workflow(a, g) {
    const steps = 3;
    const x0 = a.nx(g.home);
    const x1 = a.nx(g.left);
    for (let i = 1; i <= steps; i++) {
      a.walkTo(X(x0 + ((x1 - x0) * i) / steps));
      a.itemReaction();
      a.wait(0.8);
    }
    a.setFace(1);
    a.wave().wait(0.3);
    a.lookAround().wait(0.2);
    a.walkTo(g.home);
    a.itemReaction();
    a.wait(0.8);
  },
};

export function heading(h, theme) {
  const size = 24;
  const baseline = H2 - 6;
  const id = `h${h.key.slice(0, 3)}`;
  const ls = lineSurface(h.title, size, 600, 0, baseline);
  const W = Math.ceil(ls.w + BW2 * 2.2);
  let body = `<text x="0" y="${baseline}" font-size="${size}" font-weight="600" class="fg">${esc(h.title)}</text>`;
  const S = [surface(X(0), X(ls.x2), ls.y)];
  const a = new Actor({ id, W: BW2, x: X(-BW2 * 3), y: -BW2, Wn: W, item: h.from });
  // ♪ などは図の上端で切れない高さに出す
  a.emoteMinY = 15;
  const left = X(a.D.body / 2 + 3);
  const mid = X(ls.x2 * 0.5);
  // 上の左から跳び込む（入口でロゴへ跳び込むときと同じ：かがまず、高さ 0.8W）
  const enter = (tx) => {
    a.place(X(-BW2 * 1.5), -BW2 * 0.6);
    a.leap(tx, ls.y, { crouch: false, rise: BW2 * 0.8, approach: false });
  };
  // 下の本文へ跳び降りる（物を跳び越えて、図の下の右へ）
  const exit = () => a.leap(X(ls.x2 + BW2 * 1.2), H2 + BW2 * 1.2, { sup: S[0] });
  let css = "";
  let T;
  if (h.item) {
    // 置いてある物（サイトの slotOn：区間の右端から、物の幅の半分＋2px）
    const lootX = X(ls.x2 - BW2 * 0.2 - 2);
    const loot = new Loot({ id: `${id}-l`, item: h.item, x: lootX, y: ls.y, W: BW2 });
    a.loots.push(loot);
    a.t = 0.6;
    const sz = loot.size(loot.item(a.t));
    const home = X(lootX.a - (sz.w / 2 + BW2 * 0.3));
    enter(home);
    a.wait(0.25).swap(loot).wait(0.6);
    STORIES[h.key](a, { left, mid, home });
    a.wait(0.3).swap(loot).wait(0.8);
    exit();
    T = Math.ceil(a.t + 0.6);
  } else {
    // 「キャラクター」の見出し：サイトの経路探索の表示（scripts/companion-viz.ts）と同じ描き方で、
    // 足場の線・点・行き先・跳ぶ経路を出し、キャラクターがその経路で跳び込む。着いたら表示を消す。
    // 筋書き「自己紹介」：手を振ってあいさつし、見出しの頭まで歩いてのぞき込み、座ってひと休み。
    // 去る前にもう一度、跳び降りる先までの経路を出してから跳ぶ
    const ax = a.anchorsOf(S[0])[0];
    const x0 = -BW2 * 1.5;
    const y0 = -BW2 * 0.6;
    const ex = ls.x2 + BW2 * 1.2;
    const ey = H2 + BW2 * 1.2;
    const tShow = 0.5;
    a.t = tShow + 1.2;
    enter(ax);
    const landed = a.t;
    a.wait(0.3).wave().wait(0.3).lookAround().wait(0.2);
    a.walkTo(left);
    a.wait(0.2).peek();
    a.setFace(1);
    a.sit(2.6).wait(0.2).stretch().wait(0.4);
    a.walkTo(ax);
    a.wait(0.3).hopTwice().wait(0.3);
    const tShow2 = a.t;
    a.look(LOOK * 0.6, LOOK * 0.6);
    a.wait(1.2);
    const tExit = a.t;
    exit();
    const tGone = a.t;
    T = Math.ceil(a.t + 0.6);
    const c = THEMES[theme];
    const pc = (t) => `${((Math.min(Math.max(t, 0), T) / T) * 100).toFixed(3)}%`;
    // 跳ぶ経路（放物線。頂点は高いほうの端から rise 上）
    const arc = (xa, ya, xb, yb, rise) => {
      const apex = Math.min(ya, yb) - rise;
      const t1 = Math.sqrt(2 * (ya - apex));
      const TT = t1 + Math.sqrt(2 * (yb - apex));
      let d = "";
      for (let i = 0; i <= 20; i++) {
        const tt = (TT * i) / 20;
        d += `${i ? "L" : "M"}${r(xa + ((xb - xa) * tt) / TT)} ${r(ya - t1 * tt + 0.5 * tt * tt)}`;
      }
      return d;
    };
    const axn = ax.a;
    const exitRise = Math.min(BW2 * 0.4 + Math.abs(ex - axn) * 0.08, BW2 * 1.2);
    // [図形, 出る時刻, 消える時刻]
    const parts = [
      [
        `<line x1="0" y1="${r(ls.y - 0.5)}" x2="${r(ls.x2)}" y2="${r(ls.y - 0.5)}" class="v-free"/>`,
        [
          [tShow, landed + 0.9],
          [tShow2, tGone],
        ],
      ],
      [
        `<rect x="${r(axn - 3)}" y="${r(ls.y - 7)}" width="6" height="6" class="v-anchor"/>`,
        [
          [tShow + 0.3, landed + 0.9],
          [tShow2 + 0.2, tExit + 0.2],
        ],
      ],
      [
        `<path d="${arc(x0, y0, axn, ls.y, BW2 * 0.8)}" class="v-arc"/>`,
        [[tShow + 0.6, landed + 0.9]],
      ],
      [
        `<circle cx="${r(axn)}" cy="${r(ls.y - 4)}" r="7" class="v-ring"/>`,
        [[tShow + 0.6, landed + 0.9]],
      ],
      [`<path d="${arc(axn, ls.y, ex, ey, exitRise)}" class="v-arc"/>`, [[tShow2 + 0.4, tGone]]],
    ];
    parts.forEach(([svg, spans], i) => {
      const cls = `${id}-v${i}`;
      const kf = [`0% { opacity: 0; }`];
      for (const [on, off] of spans)
        kf.push(
          `${pc(on - 0.001)} { opacity: 0; }`,
          `${pc(on + 0.2)} { opacity: 1; }`,
          `${pc(off - 0.4)} { opacity: 1; }`,
          `${pc(off + 0.2)} { opacity: 0; }`,
        );
      kf.push(`100% { opacity: 0; }`);
      css += `.${cls} { opacity: 0; animation: ${cls} ${r(T)}s linear infinite; }\n@keyframes ${cls} { ${kf.join(" ")} }\n`;
      body += `<g class="${cls}">${svg}</g>`;
    });
    css += `.v-free { stroke: ${c.ink}; stroke-width: 2; }
.v-anchor { fill: ${c.ink}; stroke: ${c.ink}; stroke-width: 1; }
.v-arc { fill: none; stroke: ${c.ink}; stroke-width: 1.5; stroke-dasharray: 4 4; }
.v-ring { fill: none; stroke: ${c.ink}; stroke-width: 1.5; }
`;
  }
  const out = a.render(T, theme, { width: W });
  body += out.markup;
  return {
    w: W,
    h: H2,
    svg: svgDoc(W, H2, body, theme, { label: h.title, css: buddyStyle(theme) + css + out.css }),
  };
}
