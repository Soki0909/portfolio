/**
 * 操作シナリオ（v2、#344）。秒数は実際の時間。編集で早送り・コマの差し替えはしない。
 *
 * 間の取り方（#343）：
 * - サイトのアニメーションが見せ場のとき（ロゴの組み上がり・遷移・キャラクターが跳ぶところ）は、
 *   カーソルを動かさずに待つ。画面で動くものを一つにして、視線を割らない
 * - カーソルは操作の少し前に着き、押す前に一拍おく（ホバーの変化を見せる）
 * - 操作の結果は、止まってから 1 秒前後見せる
 */
import type { Director } from "./record/director.ts";

export const SITE = "https://9me.dev";

const BUDDY = "[data-companion] [data-buddy-hop]";
const CARD = 'main article[data-card]:has(a[href="/works/recooplay"])';

export async function scenario(d: Director) {
  d.follow("buddy", BUDDY);

  // 1. 入口：ロゴが部品から組み上がるのを、等倍のまま見せる
  await d.open(`${SITE}/`);
  await d.mark("entrance", "[data-logo-wrap]");
  await d.wait(1.5);

  // 2. カーソルが入ってきて Open へ（ホバーで白黒が反転）→ 一拍おいて押す
  await d.mark("toOpen", "[data-entrance-link]");
  await d.moveTo("[data-entrance-link]", { duration: 0.9 });
  await d.wait(0.5);
  await d.click("open");

  // 3. View Transition でロゴがヘッダーへ移り、Home のロゴと眼鏡が組み上がる。カーソルは止めて待つ
  await d.wait(1.2);
  await d.mark("home", "main");
  await d.wait(0.9);

  // 4. キャラクターを掴む：歩いていても毎コマ追って真上へ。開いた手 → 押すと閉じた手
  await d.mark("toBuddy", BUDDY);
  await d.moveTo(BUDDY, { track: true, duration: 0.8, offset: { x: 0.5, y: 0.55 } });
  for (let i = 0; i < 4 && !(await d.isOver("[data-companion]")); i++) {
    await d.moveTo(BUDDY, { track: true, duration: 0.2, offset: { x: 0.5, y: 0.55 } });
  }
  if (!(await d.isOver("[data-companion]"))) throw new Error("キャラクターを掴めない位置にいる");
  // 真上に着いたら、少しのあいだ一緒に動いて（開いた手を見せて）から押す。止まって待つと歩いて離れる
  await d.moveTo(BUDDY, { track: true, duration: 0.25, offset: { x: 0.5, y: 0.55 }, bow: 0 });
  if (!(await d.isOver("[data-companion]"))) throw new Error("キャラクターから外れた");
  await d.mark("grab", BUDDY);
  // 押したらすぐ真上へ持ち上げる。サイトは押して 6px 動かすと掴む（押したまま待つと 0.32 秒後）。
  // 待つと、そのあいだにキャラクターが歩いて離れ、あとからカーソルへ吸い寄せられて見える
  await d.press();
  await d.wait(0.05);
  await d.moveTo({ x: d.cursor.x, y: d.cursor.y - 30 }, { duration: 0.3, bow: 0 });
  // 持ち上げたまま一拍（ぶら下がる様子を見せる）
  await d.wait(0.3);
  const logo = await d.rect("main [data-kume]");
  await d.mark("carry", "main [data-kume]");
  await d.moveTo({ x: logo.x + logo.width * 0.7, y: logo.y - 24 }, { duration: 1.2 });
  await d.wait(0.2);
  await d.release();
  await d.mark("drop", BUDDY);
  await d.wait(1.1);

  // 5. スクロールに、キャラクターが跳び移りながらついてくる。2 回に分けて止め、追いつく様子を見せる
  await d.moveTo({ x: 700, y: 430 }, { duration: 0.5 });
  await d.mark("scroll1");
  await d.scroll(300, 0.9);
  await d.wait(1.4);
  await d.mark("scroll2");
  await d.scroll(300, 0.9);
  await d.wait(1.3);

  // 6. 代表作品のカード → 作品の詳細（カードの画像が詳細へ移る遷移）
  await d.mark("toCard", CARD);
  await d.moveTo(CARD, { offset: { x: 0.55, y: 0.35 } });
  await d.wait(0.5);
  await d.click("card");
  await d.wait(1.4);
  await d.mark("detail", "main");
  await d.wait(0.4);

  // 7. ダークモード：押した位置から円が広がって配色が変わる
  await d.mark("toTheme", "[data-theme-button]");
  await d.moveTo("[data-theme-button]");
  await d.wait(0.4);
  await d.click("theme");
  await d.wait(1.5);
  d.hide();
  await d.mark("dark");
  await d.wait(0.8);
  await d.mark("end");
}
