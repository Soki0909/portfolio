/**
 * 見出しの図版。作品名の見出し（h1）と、節の見出し（h2）。
 * 字は GitHub の見出しと同じ書体・大きさ・太さで描き、ふつうの見出しに見せる。
 * キャラクターの動きは motion.mjs（サイトの scripts/companion.ts と同じ式）で作る。
 * 足場はサイトと同じく、文字の行の字形の上端（行の中でいちばん高い字の上端で、平ら）。
 */
import { Actor, Loot, X, buddyStyle, surface } from "./motion.mjs";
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
 * 動き：5 秒は何もしない（ふつうの見出し）。そのあと、サイトを直接開いたときと同じく、
 * 見出しの行の端から面の内側を通って顔を出し、見回して、小さく 2 回跳ね、行の端から降りて去る。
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
  // 顔を出す所：最初の行の右の端（サイトの目指す点：区間の右端から体の半分＋2px）
  const s0 = S[0];
  const a = new Actor({ id: "t", W: BW, x: X(0), y: s0.y, Wn: W, item: "glasses", below: true });
  const spawn = a.anchorsOf(s0)[0];
  a.x = spawn;
  a.moves = [[0, spawn, s0.y]];
  a.wait(5).emerge().wait(0.8).lookAround().wait(0.7).hopTwice().wait(0.9);
  if (narrow) {
    // 2 行目へ跳び降り、行の右の端まで歩く
    const s1 = S[1];
    a.travel(S, { x: a.anchorsOf(s1)[0], y: s1.y });
    a.wait(0.8);
  }
  // 行の右の端から走り出て、図の下へ落ちる（読み進めた人についていく）
  const last = S.at(-1);
  a.walkTo(X(last.x2.a + BW * 0.35), { run: true });
  a.fall({ vx0: a.D.run * 0.5, surfaces: [], floorY: H + BW * 1.5 });
  const T = Math.ceil(a.t + 9);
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
 * 見えてしばらくすると、キャラクターが上から跳び込んできて、持っていた物と置いてある物を持ち替え、
 * 下の本文へ跳び降りて去る。しばらくして、もう一度来て持ち替え、元に戻す（1 周で元の姿に戻る）。
 * キャラクターが持ってくる物は、ひとつ前の見出しの持ち物（見出しを順に下りてきたように見える）。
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

export function heading(h, theme) {
  const size = 24;
  const baseline = H2 - 6;
  const id = `h${h.key.slice(0, 3)}`;
  const ls = lineSurface(h.title, size, 600, 0, baseline);
  const W = Math.ceil(ls.w + BW2 * 2.2);
  let body = `<text x="0" y="${baseline}" font-size="${size}" font-weight="600" class="fg">${esc(h.title)}</text>`;
  const S = [surface(X(0), X(ls.x2), ls.y)];
  const a = new Actor({ id, W: BW2, x: X(-BW2 * 3), y: -BW2, Wn: W, item: h.from });
  // 置いてある物（サイトの slotOn：区間の右端から、物の幅の半分＋2px）
  const lootX = X(ls.x2 - BW2 * 0.2 - 2);
  const loot = h.item ? new Loot({ id: `${id}-l`, item: h.item, x: lootX, y: ls.y, W: BW2 }) : null;
  if (loot) a.loots.push(loot);
  const visit = (enter) => {
    // 上の左から跳び込む（入口でロゴへ跳び込むときと同じ：かがまず、高さ 0.8W）
    a.t = enter;
    a.place(X(-BW2 * 1.5), -BW2 * 0.6);
    const sz = loot.size(loot.item(a.t));
    const stand = X(lootX.a - (sz.w / 2 + BW2 * 0.3));
    a.leap(stand, ls.y, { crouch: false, rise: BW2 * 0.8, approach: false });
    a.wait(0.25).swap(loot).wait(1.4);
    // 下の本文へ跳び降りる（物を跳び越えて、図の下の右へ）
    a.leap(X(ls.x2 + BW2 * 1.2), H2 + BW2 * 1.2, { sup: S[0] });
  };
  let T;
  let css = "";
  if (loot) {
    visit(1.4);
    const back = a.t + 12;
    visit(back);
    T = Math.ceil(a.t + 12);
  } else {
    // 「キャラクター」の見出し：サイトの経路探索の表示（scripts/companion-viz.ts）と同じ描き方で、
    // 足場の線・点・行き先・跳ぶ経路を出し、キャラクターがその経路で跳び込む。着いたら表示を消し、ふつうの見出しに戻る
    const ax = a.anchorsOf(S[0])[0];
    const axn = ax.a;
    const x0 = -BW2 * 1.5;
    const y0 = -BW2 * 0.6;
    const plans = [];
    const visitViz = (enter) => {
      const tShow = enter;
      a.t = enter + 1.3;
      a.place(X(x0), y0);
      a.leap(ax, ls.y, { crouch: false, rise: BW2 * 0.8, approach: false });
      const landed = a.t;
      a.wait(0.5).lookAround().wait(0.4).hopTwice().wait(1.2);
      a.leap(X(ls.x2 + BW2 * 1.2), H2 + BW2 * 1.2, { sup: S[0] });
      plans.push({ tShow, landed });
    };
    visitViz(1.0);
    visitViz(a.t + 12);
    T = Math.ceil(a.t + 10);
    const c = THEMES[theme];
    const pc = (t) => `${((Math.min(Math.max(t, 0), T) / T) * 100).toFixed(3)}%`;
    // 跳ぶ経路（放物線。頂点は高いほうの端から 0.8W 上）
    const apex = Math.min(y0, ls.y) - BW2 * 0.8;
    const t1 = Math.sqrt(2 * (y0 - apex));
    const TT = t1 + Math.sqrt(2 * (ls.y - apex));
    let d = "";
    for (let i = 0; i <= 20; i++) {
      const tt = (TT * i) / 20;
      d += `${i ? "L" : "M"}${r(x0 + ((axn - x0) * tt) / TT)} ${r(y0 - t1 * tt + 0.5 * tt * tt)}`;
    }
    const parts = [
      [
        `<line x1="0" y1="${r(ls.y - 0.5)}" x2="${r(ls.x2)}" y2="${r(ls.y - 0.5)}" class="v-free"/>`,
        0,
      ],
      [`<rect x="${r(axn - 3)}" y="${r(ls.y - 7)}" width="6" height="6" class="v-anchor"/>`, 0.3],
      [`<path d="${d}" class="v-arc"/>`, 0.6],
      [`<circle cx="${r(axn)}" cy="${r(ls.y - 4)}" r="7" class="v-ring"/>`, 0.6],
    ];
    parts.forEach(([svg, dt], i) => {
      const cls = `${id}-v${i}`;
      const kf = [`0% { opacity: 0; }`];
      for (const p of plans) {
        kf.push(
          `${pc(p.tShow + dt - 0.001)} { opacity: 0; }`,
          `${pc(p.tShow + dt + 0.2)} { opacity: 1; }`,
        );
        kf.push(`${pc(p.landed + 0.3)} { opacity: 1; }`, `${pc(p.landed + 0.9)} { opacity: 0; }`);
      }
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
