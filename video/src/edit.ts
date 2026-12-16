/**
 * 編集の台本（v3、#353。v2 は #344・#346）：どこから映すか、カメラをいつどこへ向けるか。
 * コマ番号は収録の印（scenario.ts の mark / click）から相対で決めるので、収録の秒数が変わっても追従する。
 *
 * カメラの規則（#343・#350）：
 * - 寄るのは「Open を押す」「掴む」「持ち替え」「カードを押す」「終わりの一言」だけ。寄るなら 1.45 倍以上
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
    x: r.x - 70,
    y: r.y - 46,
    width: r.width + 140,
    height: r.height + 46,
  });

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
    // 6. 放したら等倍へ戻す。スクロールはページの構成を見せるので引きのまま
    { at: at("drop", 30), to: BASE, dur: 1.0, why: "スクロールでページの構成を見せる" },
    // 7. 止まったら、キャラクターに大きく寄って追う。物を拾いに跳んで行き、持ち替えるまで
    {
      at: at("scrolled", 12),
      to: { ...BASE, scale: 2.6 },
      dur: 0.9,
      track: buddy,
      why: "持ち替えに向かうキャラクターを追う",
    },
    // 8. カードへ：カーソルが向かうのと同時に、カードが入る広さへ引きながら動く
    {
      at: at("toCard", 2),
      to: frame(rect("toCard"), { scale: 1.6 }),
      dur: 0.85,
      why: "代表作品のカードを押すところ（押す前に止まるよう少し速く）",
    },
    // 9. 押したら引く：カードの画像が詳細へ移る遷移。詳細は等倍のまま一番下までスクロールする
    { at: at("card", 3), to: BASE, dur: 1.0, why: "遷移と、詳細ページの構成を見せる" },
    // 10. 一番下：フッターのロゴに乗ったキャラクターと、終わりの一言（吹き出し）へ寄る
    {
      at: at("end", -30),
      to: frame(union(rect("footer"), withBubble(rect("end"))), { scale: 2.0 }),
      dur: 1.1,
      why: "終わりの一言（最後の場面）",
    },
  ];

  return { start: 6, end: take.frames.length, keys, outro: 150 };
}
