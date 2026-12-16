/**
 * 編集の台本（v4。v3 は #353、v2 は #344・#346）：どこから映すか、カメラをいつどこへ向けるか。
 * コマ番号は収録の印（scenario.ts の mark / click）から相対で決めるので、収録の秒数が変わっても追従する。
 *
 * カメラの規則（#343・#350）：
 * - 寄るのは「Open を押す」「持ち替え → 掴んで運ぶ → カードを押す」「終わりの一言」だけ。寄るなら 1.45 倍以上
 * - 持ち替えは、物へ向かう最後の長い移動（走る → 跳ぶ）が始まる所から寄って追う
 * - スクロールと遷移は等倍。ページの構成と見た目を見せる
 * - サイトのアニメーション（組み上がり・遷移）の最中は、カメラを止めておく
 * - 最後は終わりの一言に寄ったまま、終わりの画面へ切り替える
 */
import { BASE, frame, markOf, toOut, union, type Key, type Point } from "./camera.ts";
import type { Rect, Take } from "./types.ts";

export type Edit = {
  /** 映し始めるコマ（収録のコマ番号） */
  start: number;
  /** 映し終えるコマ（含まない） */
  end: number;
  keys: Key[];
  /** 最後に出す終わりの画面の長さ（コマ） */
  outro: number;
};

export function makeEdit(take: Take): Edit {
  const m = (n: string) => markOf(take, n);
  const at = (n: string, d = 0) => m(n).frame + d;
  const rect = (n: string) => m(n).rect!;
  const { width: VW, height: VH } = take.viewport;

  /** キャラクターの位置（出力の点。吹き出しと持ち物が入るよう少し上）。画面の外にいるときは null */
  const buddy = (f: number): Point | null => {
    const b = take.states[f]?.boxes?.["buddy"];
    if (!b) return null;
    const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 - 8 };
    if (c.x < 0 || c.x > VW || c.y < 40 || c.y > VH) return null;
    return toOut(c);
  };

  /** キャラクターの箱を、頭の上の吹き出しまで広げる */
  const withBubble = (r: Rect): Rect => ({
    x: r.x - 100,
    y: r.y - 46,
    width: r.width + 200,
    height: r.height + 46,
  });

  /**
   * 物へ向かう最後の長い移動が始まるコマ。持ち替えたコマから遡り、横へ走る・跳ぶあいだは続け、
   * 0.2 秒より長く止まるか、真下へ落ちる所（スクロールに置いていかれて降りてくる）で区切る
   */
  const approachStart = (from: number, to: number) => {
    const c = (f: number) => {
      const b = take.states[f]?.boxes?.["buddy"];
      return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
    };
    const vel = (f: number) => {
      const a = c(f - 4);
      const b = c(f);
      return a && b ? { dx: (b.x - a.x) / 4, dy: (b.y - a.y) / 4 } : { dx: 0, dy: 0 };
    };
    const moving = (f: number) => {
      const { dx, dy } = vel(f);
      const falling = dy > 3 && dy > 2 * Math.abs(dx);
      return Math.hypot(dx, dy) > 1.5 && !falling;
    };
    let f = to;
    while (f > from && !moving(f)) f--;
    let start = f;
    for (let gap = 0; f > from && gap <= 12; f--) {
      if (moving(f)) {
        start = f;
        gap = 0;
      } else gap++;
    }
    return start;
  };
  const approach = approachStart(at("scrolled"), at("swap"));

  const keys: Key[] = [
    // 1. 入口：ロゴが組み上がるあいだは等倍で止める（サイトの動きが主役）
    { at: 0, to: BASE, dur: 0.01, why: "入口の全体" },
    // 2. カーソルが Open へ向かうのと同時に、ロゴと Open が入る広さへ寄る
    {
      at: at("toOpen", 4),
      to: frame(union(rect("entrance"), rect("toOpen")), { scale: 1.5 }),
      why: "Open を押すところ（ロゴも入れて、遷移でヘッダーへ移る始まりを見せる）",
    },
    // 3. 押したら引く：ページが変わり、ロゴがヘッダーへ移る。Home の組み上がりは等倍で止めて見せる
    { at: at("open", 3), to: BASE, dur: 0.9, why: "遷移（ページが変わる）" },
    // 4. Home は等倍のまま、流れるようにスクロールする（ページの構成と、ついてくるキャラクター）
    // 5. 物へ向かう長い移動（横へ走る → 跳ぶ）が始まる所で、キャラクターに大きく寄って追う。
    //    大きく跳ぶあいだだけ引き、着いたら寄り直して持ち替えを見せる
    {
      at: approach - 30,
      to: { ...BASE, scale: 2.4 },
      minScale: 1.5,
      dur: 0.6,
      track: buddy,
      why: "持ち替えに向かうキャラクターを追う",
    },
    // 6. 同じ倍率のまま、掴むところへ（持ち替えた場所で掴むので、ほぼ動かない）
    {
      at: at("toBuddy", 2),
      to: frame(rect("grab"), { scale: 2.4 }),
      dur: 0.7,
      why: "キャラクターを掴むところ（開いた手 → 閉じた手）",
    },
    // 7. 運び始めたら、行き先（作品のカード）が入るまで引く。運ぶ時間に合わせて動く
    {
      at: at("carry", 0),
      to: frame(union(withBubble(rect("grab")), withBubble(rect("drop"))), { scale: 1.5 }),
      dur: 1.2,
      why: "好きな所へ運べることを見せる（掴んだところから、次に開くカードの上まで）",
    },
    // 8. 同じ倍率のまま、カードを押すところへ
    {
      at: at("toCard", 2),
      to: frame(rect("toCard"), { scale: 1.5 }),
      dur: 0.8,
      why: "作品のカードを押すところ",
    },
    // 9. 押したら引く：カードの画像が詳細へ移る遷移。詳細は等倍のまま一番下まで流す
    { at: at("card", 3), to: BASE, dur: 1.0, why: "遷移と、詳細ページの構成を見せる" },
    // 10. 一番下：フッターのロゴに乗ったキャラクターと、終わりの一言（吹き出し）へ寄る
    {
      at: at("end", -30),
      to: frame(union(rect("footer"), withBubble(rect("end"))), { scale: 2.0 }),
      dur: 1.1,
      why: "終わりの一言（最後の場面）",
    },
  ];

  // 30 秒に収める：入口はロゴの部品が出始める所から、最後は言い終えて 1.1 秒で切り替える
  return { start: 24, end: Math.min(take.frames.length, at("said", 66)), keys, outro: 114 };
}
