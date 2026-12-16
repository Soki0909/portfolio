/**
 * 編集の台本（v2、#344・#346）：どこから映すか、カメラをいつどこへ向けるか。
 * コマ番号は収録の印（scenario.ts の mark / click）から相対で決めるので、収録の秒数が変わっても追従する。
 *
 * カメラの規則（#343）：
 * - 寄るのは操作のまとまりごとに 1 回。寄るなら 1.45 倍以上。カーソルが動き出すのと同時に寄り始める
 * - 引くのは、ページが変わるとき・行き先を見せるときだけ。理由は各キーの why に書く
 * - サイトのアニメーション（組み上がり・遷移）の最中は、カメラを止めておく
 * - 最後は等倍で終える
 */
import { BASE, frame, markOf, toOut, union, type Key, type Point } from "./camera.ts";
import type { Take } from "./types.ts";

export type Edit = {
  /** 映し始めるコマ（収録のコマ番号） */
  start: number;
  /** 映し終えるコマ（含まない） */
  end: number;
  keys: Key[];
  /** 配色がダークへ変わるコマ（URL のバーも合わせる） */
  dark: number;
  /** 最後に出す「9me.dev」の長さ（コマ） */
  outro: number;
};

export function makeEdit(take: Take): Edit {
  const m = (n: string) => markOf(take, n);
  const at = (n: string, d = 0) => m(n).frame + d;
  const rect = (n: string) => m(n).rect!;
  const { width: VW, height: VH } = take.viewport;

  /** キャラクターの位置（出力の点）。画面の外にいるときは null */
  const buddy = (f: number): Point | null => {
    const b = take.states[f]?.boxes?.["buddy"];
    if (!b) return null;
    const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    if (c.x < 0 || c.x > VW || c.y < 40 || c.y > VH) return null;
    return toOut(c);
  };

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
    // 4. キャラクターへ大きく寄る（小さいので 2.2 倍）。カーソルが向かい始めるのと同時
    {
      at: at("toBuddy", 2),
      to: frame(rect("grab"), { scale: 2.2 }),
      dur: 0.95,
      why: "キャラクターを掴むところ（開いた手 → 閉じた手）",
    },
    // 5. 運び始めたら、行き先（ロゴ）が入るまで引く。運ぶ時間に合わせて動く
    {
      at: at("carry", 0),
      to: frame(union(rect("grab"), rect("drop")), { scale: 1.6 }),
      dur: 1.2,
      why: "行き先を見せる（掴んだところからロゴまで）",
    },
    // 6. スクロール：寄ったまま、キャラクターを追う（画面の中ほどにいるあいだは動かない）
    {
      at: at("scroll1", -4),
      to: { ...BASE, scale: 1.6 },
      follow: buddy,
      why: "スクロールについてくるキャラクターを追う",
    },
    // 7. カードへ：カーソルが向かうのと同時に、同じ倍率のまま横に動く（倍率の小さな変化は震えに見える）
    {
      at: at("toCard", 2),
      to: frame(rect("toCard"), { scale: 1.6 }),
      why: "代表作品のカードを押すところ",
    },
    // 8. 押したら引く：カードの画像が詳細へ移る遷移
    { at: at("card", 3), to: BASE, dur: 1.0, why: "遷移（作品の詳細へ）" },
    // 9. 配色の切り替えボタンへ大きく寄る（小さいアイコンなので 2.3 倍）。押す前に止まるよう少し速く
    {
      at: at("toTheme", 2),
      to: frame(rect("toTheme"), { scale: 2.3 }),
      dur: 0.85,
      why: "配色の切り替えボタンを押すところ",
    },
    // 10. 押したら、広がる円を追って引く：ページ全体がダークになる
    { at: at("theme", 4), to: BASE, dur: 1.2, why: "円が広がってページ全体の配色が変わる" },
  ];

  return { start: 6, end: take.frames.length, keys, dark: at("theme", 10), outro: 96 };
}
