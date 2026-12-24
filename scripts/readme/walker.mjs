/**
 * 見出しの上を動き回るキャラクター。見出しごとに筋書きがある。
 * - PC：上の左から見出しの字の上へ跳び込み、置いてある物と持ち替え、字の上を動き回り、元に戻して下へ跳び降りる
 * - スマホ：題名の上は番号と絵で埋まっているので、区切りの線を足場にする。線から顔を出し、線の中へ戻る
 * どちらも 1 周で元の姿に戻る。持ってくる物は、ひとつ前の見出しに置いてあった物。
 * 動きの部品（歩く・走る・跳ぶ・のぞき込む・座るなど）と速さは、サイトの companion.ts と同じ（motion.mjs）。
 */
import { r } from "./lib.mjs";
import { Actor, LOOK, Loot, X, buddyStyle, surface } from "./motion.mjs";

/** 体の幅（px）。線の上（スマホ）と、字の上（PC）。上の余白に、持ち物を載せて跳ねても収まる大きさ */
const BODY = { line: 40, text: 48 };

/** 筋書き。a はキャラクター、g は足場の上の位置（left：頭、mid：中ほど、home：物の横） */
const STORIES = {
  // 大切にしたこと：「？」を手に考えこみ、ひらめいて喜ぶ
  principles(a, g) {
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
  // キャラクター：手を振ってあいさつし、頭まで歩いてのぞき込み、座ってひと休みする
  character(a, g) {
    a.wait(0.3).wave().wait(0.3).lookAround().wait(0.2);
    a.walkTo(g.left);
    a.wait(0.2).peek();
    a.setFace(1);
    a.sit(2.6).wait(0.2).stretch().wait(0.4);
    a.walkTo(g.home);
    a.wait(0.3).hopTwice().wait(0.3);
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
  // 品質の確かめ方：時計を見て頭まで走り、戻ってきて、間に合ったかを確かめる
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
  // 開発の進め方：旗を振りながら一歩ずつ進み、頭で手を振って、また戻る
  process(a, g) {
    const lerp = (s) =>
      X(g.home.a + (g.left.a - g.home.a) * s, g.home.p + (g.left.p - g.home.p) * s);
    for (const s of [1 / 3, 2 / 3, 1]) {
      a.walkTo(lerp(s));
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
/** [置いてある物, 持ってくる物]。キャラクターの見出しには物を置かず、跳ぶ経路を見せる */
const ITEMS = {
  principles: ["question", "glasses"],
  pages: ["box", "question"],
  character: [null, "box"],
  stack: ["paper", "box"],
  quality: ["clock", "paper"],
  process: ["flag", "clock"],
};

/** 跳ぶ経路（放物線。頂点は高いほうの端から rise 上） */
function arc(x0, y0, x1, y1, rise) {
  const top = Math.min(y0, y1) - rise;
  const v = Math.sqrt(2 * (y0 - top));
  const T = v + Math.sqrt(2 * (y1 - top));
  return Array.from({ length: 21 }, (_, i) => {
    const t = (T * i) / 20;
    return `${i ? "L" : "M"}${r(x0 + ((x1 - x0) * t) / T)} ${r(y0 - v * t + 0.5 * t * t)}`;
  }).join("");
}

/**
 * 見出しの図 f に、キャラクターを足す。
 * line：区切りの線の上で動く（スマホ）。false なら字の上（PC）
 * x1・x2：足場の左右の端（X）、y：足場の高さ
 */
export function walk(f, id, { line, x1, x2, y }) {
  const c = f.c;
  const W = line ? BODY.line : BODY.text;
  const [item, from] = ITEMS[id];
  const ground = surface(x1, x2, y);
  const plus = (x, d) => X(x.a + d, x.p);
  const lootX = plus(x2, -W * 0.2 - 2);
  const loot = item && new Loot({ id: "l", item, x: lootX, y, W });
  const home = loot ? plus(lootX, -(loot.size(item).w / 2 + W * 0.3)) : plus(x2, -W * 0.45);
  const left = plus(x1, W * 0.25 + 3);
  const mid = X((left.a + home.a) / 2, (left.p + home.p) / 2);
  const start = line ? home : X(-W * 1.5);
  const a = new Actor({
    id: "b",
    W,
    x: start,
    y: line ? y : -W * 0.6,
    Wn: f.w,
    item: from,
    below: line,
  });
  // ♪ などが図の上端で切れない高さ
  a.emoteMinY = 15;
  if (loot) a.loots.push(loot);

  // 登場
  const tShow = 0.5;
  if (line) a.wait(0.5).emerge();
  else {
    a.t = loot ? 0.6 : tShow + 1.2;
    a.moves.push([a.t, start, -W * 0.6]);
    a.leap(home, y, { crouch: false, rise: W * 0.5, approach: false });
  }
  const landed = a.t;
  if (loot) a.wait(0.25).swap(loot).wait(0.6);
  STORIES[id](a, { left, mid, home });
  if (loot) a.wait(0.3).swap(loot).wait(0.8);
  // 退場
  const tShow2 = a.t;
  const [ex, ey] = [x2.a + W * 1.2, f.h + W * 1.2];
  if (!loot && !line) {
    a.look(LOOK * 0.6, LOOK * 0.6);
    a.wait(1.2);
  }
  if (line) a.submerge();
  else a.leap(X(ex), ey, { sup: ground });
  const gone = a.t;
  const T = Math.ceil(a.t + 0.6);

  // キャラクターの節だけは、サイトの経路探索の表示と同じ線で、これから跳ぶ経路を先に見せる
  if (!loot && !line) {
    const pc = (t) => `${r((Math.min(Math.max(t, 0), T) / T) * 100)}%`;
    const hx = home.a;
    const exitRise = Math.min(W * 0.4 + Math.abs(ex - hx) * 0.08, W * 1.2);
    const path = (d) => `<path d="${d}" fill="none" stroke="${c.path}" stroke-width="2.5"/>`;
    const parts = [
      [
        `<path d="M${r(x1.a)} ${r(y - 1)}H${r(x2.a)}" stroke="${c.path}" stroke-width="1.5"/>`,
        [
          [tShow, landed + 0.9],
          [tShow2, gone],
        ],
      ],
      [path(arc(start.a, -W * 0.6, hx, y, W * 0.5)), [[tShow + 0.4, landed + 0.9]]],
      [
        `<circle cx="${r(hx)}" cy="${r(y - 2)}" r="7" fill="none" stroke="${c.goal}" stroke-width="2.5"/>`,
        [[tShow + 0.4, landed + 0.9]],
      ],
      [path(arc(hx, y, ex, ey, exitRise)), [[tShow2 + 0.3, gone]]],
    ];
    parts.forEach(([svg, spans], i) => {
      const kf = spans.flatMap(([on, off]) => [
        `${pc(on)}{opacity:0}`,
        `${pc(on + 0.2)}{opacity:1}`,
        `${pc(off - 0.4)}{opacity:1}`,
        `${pc(off + 0.2)}{opacity:0}`,
      ]);
      f.css.push(
        `@keyframes v${i}{0%{opacity:0}${kf.join("")}100%{opacity:0}}.v${i}{opacity:0;animation:v${i} ${T}s linear infinite}`,
      );
      f.add(`<g class="v${i}">${svg}</g>`);
    });
  }
  // 紙は体の横に持つので、置いてある物と重ならない所まで離れて立つ
  const stand = from === "paper" ? plus(home, -W * 0.35) : home;
  const out = a.render(T, f.theme, { width: f.w, rest: { x: stand, y, item: from } });
  f.css.push(buddyStyle(f.theme), out.css);
  f.add(out.markup);
}
