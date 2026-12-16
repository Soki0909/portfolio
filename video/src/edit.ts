/**
 * 編集の台本：どこから映すか、カメラをいつどこへ向けるか（#338）。
 * コマ番号は収録の印（scenario.ts の mark / click）から相対で決めるので、収録の秒数が変わっても追従する。
 * サイトの動き（ロゴの組み上がり・遷移・円が広がる配色の切り替え）の最中は、カメラを引いて止めておく。
 */
import { center, markOf, type Key } from "./camera.ts";
import type { Take } from "./types.ts";

export type Edit = {
  /** 映し始めるコマ（収録のコマ番号） */
  start: number;
  /** 映し終えるコマ（含まない） */
  end: number;
  keys: Key[];
  /** 締めの文字を出し始めるコマ */
  outro: number;
  /** 配色がダークへ変わるコマ（URL のバーも合わせる） */
  dark: number;
};

export function makeEdit(take: Take): Edit {
  const m = (n: string) => markOf(take, n);
  const at = (n: string, d = 0) => m(n).frame + d;
  const logo = center(m("entrance").rect!);
  const grab = center(m("grab").rect!);
  const drop = center(m("drop").rect!);
  const cards = m("cards").rect!;
  const end = take.frames.length;

  const keys: Key[] = [
    // 1. 入口：ロゴに寄った状態から、組み上がりに合わせてゆっくり引く
    { at: 0, dur: 1, z: 1.7, focus: { x: logo.x, y: logo.y + 10 } },
    { at: 20, dur: 150, z: 1.4, focus: { x: logo.x, y: logo.y + 30 } },
    // 2. 余白を押す：押す位置とロゴが入る広さ
    { at: at("burst1", -40), dur: 50, z: 1.3, focus: { x: logo.x, y: logo.y + 40 } },
    // 3. Open へ寄る
    { at: at("open", -55), dur: 50, z: 1.55, focus: { x: logo.x, y: logo.y + 110 } },
    // 4. 押したら全体へ引き、遷移と Home の組み上がりを見せる
    { at: at("open", 4), dur: 48, z: 1, focus: "window" },
    // 5. キャラクターを掴む：ロゴとキャラクターが入るように寄り、運ぶあいだは止める
    {
      at: at("grab", -50),
      dur: 50,
      z: 1.22,
      focus: { x: (grab.x + drop.x) / 2, y: (grab.y + drop.y) / 2 + 30 },
    },
    // 6. スクロール：引いて、代表作品のカードへ寄る
    { at: at("scroll", -20), dur: 50, z: 1, focus: "window" },
    {
      at: at("cards", -10),
      dur: 60,
      z: 1.25,
      focus: { x: take.viewport.width / 2, y: cards.y + cards.height * 0.4 },
    },
    // 7. 詳細へ：押したら引く（画像が移る遷移を見せる）
    { at: at("card", 4), dur: 48, z: 1, focus: "window" },
    // 作品名・受賞・担当に軽く寄る
    { at: at("detail", -20), dur: 50, z: 1.18, focus: { x: 420, y: 300 } },
    // 8. 配色の切り替え：右上から円が広がるので、全体へ引いておく
    { at: at("theme", -40), dur: 40, z: 1, focus: "window" },
    // 9. 締め：Home の組み上がりのあと、枠を小さくして上へ寄せ、URL を下に出す
    { at: end - 110, dur: 70, z: 0.8, focus: "window", shift: { x: 0, y: 72 } },
  ];

  return {
    start: 10,
    end,
    keys,
    outro: end - 80,
    dark: at("theme", 12),
  };
}
