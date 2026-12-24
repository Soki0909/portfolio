/**
 * 見出しを渡り歩くキャラクター。区切りの線・題名の字・絵の上を足場にして、見出しごとの筋書きで動く。
 * - PC：線から顔を出す → 絵の上へ降りる → 線へ戻って走る → 題名の字の上へ降りて、置いてある物と持ち替え、
 *   筋書きを演じて、物を元に戻し、下の本文へ跳び降りる
 * - スマホ：線から顔を出し、置いてある物と持ち替える → 番号の上へ降りる → 題名の字の上へ降りて筋書きを演じる →
 *   絵の上へ跳び上がる → 線へ戻り、物を元に戻して、線の中へ沈む
 * どちらも 1 周で元の姿に戻る。持ってくる物は、ひとつ前の見出しに置いてあった物。
 * 動きの部品（歩く・走る・跳ぶ・のぞき込む・座るなど）と速さは、サイトの companion.ts と同じ（motion.mjs）。
 */
import { r } from "./lib.mjs";
import { Actor, LOOK, Loot, X, buddyStyle, surface } from "./motion.mjs";

/** 体の幅（px）。スマホと PC。上の余白に、持ち物を載せて跳ねても収まる大きさ */
const BODY = { phone: 40, pc: 48 };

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
};
/** [置いてある物, 持ってくる物]。キャラクターの見出しには物を置かず、跳ぶ経路を見せる */
const ITEMS = {
  principles: ["question", "glasses"],
  pages: ["box", "question"],
  character: [null, "box"],
  stack: ["paper", "box"],
  quality: ["clock", "paper"],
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
 * 見出しの図 f に、キャラクターを足す。高さは足もとの y
 * line：区切りの線の高さ、title：題名の字（x1・x2・y）、number：番号の上、scene：絵の上（left は絵の左端の px）
 */
export function walk(f, id, { phone, line, title, number, scene }) {
  const c = f.c;
  const W = phone ? BODY.phone : BODY.pc;
  const [item, from] = ITEMS[id];
  const plus = (x, d) => X(x.a + d, x.p);
  // 物を置く足場。スマホは線の右、PC は題名の右の端
  const edge = phone ? X(-62, 100) : X(title.x2);
  const y = phone ? line : title.y;
  const lootX = plus(edge, -W * 0.2 - 2);
  const loot = item && new Loot({ id: "l", item, x: lootX, y, W });
  const home = loot ? plus(lootX, -(loot.size(item).w / 2 + W * 0.3)) : plus(edge, -W * 0.45);
  const start = phone ? home : X(-70, 100);
  const a = new Actor({ id: "b", W, x: start, y: line, Wn: f.w, item: from, below: true });
  // ♪ などが図の上端で切れない高さ
  a.emoteMinY = 15;
  if (loot) a.loots.push(loot);
  // 線の上は余白が少ないので、頭が図の上端で切れない高さに抑える
  const LOW = W * 0.18;
  const hop = (x, to, up) => a.leap(x, to, { approach: false, rise: up });
  /** 絵の上に降りて、足もとを見て、線へ戻る */
  const visit = () => {
    hop(scene.x, scene.y, phone ? undefined : LOW);
    a.wait(0.4).peek().wait(0.2);
    a.itemReaction();
    a.wait(1);
  };
  const shows = []; // 先に見せる経路 [図形, 出る時刻, 消える時刻]
  const path = (d) => `<path d="${d}" fill="none" stroke="${c.path}" stroke-width="2.5"/>`;
  const rise = (x0, x1) => Math.min(W * 0.4 + Math.abs(x1 - x0) * 0.08, W * 1.2);

  a.wait(0.4).emerge().wait(0.4);
  if (phone) {
    if (loot) a.swap(loot).wait(0.6);
    else a.wave().wait(0.3);
    a.walkTo(X(number.x + 12));
    a.wait(0.3);
    hop(X(number.x), number.y, LOW);
    a.wait(0.4).lookAround().wait(0.2);
    // 番号と絵の間の空いた所で演じる。文字にも絵にも重ならない
    const lo = number.x * 2 + W * 0.55;
    const hi = Math.max(lo + 1, Math.min(title.x2 - W * 0.25, scene.left - W * 0.5));
    hop(X(lo), title.y);
    STORIES[id](a, { left: X(lo), mid: X((lo + hi) / 2), home: X(hi) });
    a.wait(0.3);
    visit();
    hop(home, line, LOW);
    a.wait(0.3);
    if (loot) a.swap(loot).wait(0.7);
    a.lookAround().submerge();
  } else {
    a.lookAround().wait(0.2);
    visit();
    hop(start, line, LOW);
    const over = X(home.a + W * 1.4);
    a.walkTo(over, { run: true });
    a.look(-LOOK * 0.6, LOOK);
    const t0 = a.t;
    a.wait(loot ? 0.4 : 1.4);
    hop(home, title.y, LOW);
    if (!loot)
      shows.push(
        [path(arc(over.a, line, home.a, title.y, LOW)), t0 + 0.2, a.t + 0.9],
        [
          `<circle cx="${r(home.a)}" cy="${r(title.y - 2)}" r="7" fill="none" stroke="${c.goal}" stroke-width="2.5"/>`,
          t0 + 0.2,
          a.t + 0.9,
        ],
      );
    if (loot) a.wait(0.25).swap(loot).wait(0.6);
    const left = X(title.x1 + W * 0.25 + 3);
    STORIES[id](a, { left, mid: X((left.a + home.a) / 2), home });
    if (loot) a.wait(0.3).swap(loot).wait(0.8);
    const [ex, ey] = [title.x2 + W * 1.2, f.h + W * 1.2];
    const t1 = a.t;
    if (!loot) {
      a.look(LOOK * 0.6, LOOK * 0.6);
      a.wait(1.2);
    }
    a.leap(X(ex), ey, { sup: surface(X(title.x1), X(title.x2), title.y) });
    if (!loot) shows.push([path(arc(home.a, title.y, ex, ey, rise(home.a, ex))), t1 + 0.3, a.t]);
  }
  const T = Math.ceil(a.t + 0.6);

  // キャラクターの節だけは、サイトの経路探索の表示と同じ線で、これから跳ぶ経路を先に見せる
  const pc = (t) => `${r((Math.min(Math.max(t, 0), T) / T) * 100)}%`;
  shows.forEach(([svg, on, off], i) => {
    f.css.push(
      `@keyframes v${i}{0%,${pc(on)}{opacity:0}${pc(on + 0.2)},${pc(off - 0.4)}{opacity:1}${pc(off)},100%{opacity:0}}.v${i}{opacity:0;animation:v${i} ${T}s linear infinite}`,
    );
    f.add(`<g class="v${i}">${svg}</g>`);
  });
  // 紙は体の横に持つので、置いてある物と重ならない所まで離れて立つ
  const stand = from === "paper" ? plus(home, -W * 0.35) : home;
  const out = a.render(T, f.theme, { width: f.w, rest: { x: stand, y, item: from } });
  f.css.push(buddyStyle(f.theme), out.css);
  f.add(out.markup);
}
