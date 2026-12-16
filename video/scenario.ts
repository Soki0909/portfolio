/**
 * 操作シナリオ（v3、#352。v2 は #344）。秒数は実際の時間。編集で早送り・コマの差し替えはしない。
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

  // 5. Home を等倍で一度にスクロールし、ページの構成を見せる。一度に動かすと途中では拾わず、
  //    止まった時点で見えている「代表作品」の見出しの箱を拾いに行く
  await d.moveTo({ x: 700, y: 430 }, { duration: 0.5 });
  await d.mark("scroll");
  await d.scroll(600, 1.4);
  await d.mark("scrolled");

  // 6. 持ち替え：止まると、置いてある物へ跳んで行って持ち替える。カーソルは動かさずに待つ
  const before = d.pageInfo?.holding;
  if (!(await d.until((p) => p.holding !== before, 6))) throw new Error("持ち替えなかった");
  await d.mark("swap", BUDDY);
  await d.wait(1.0);

  // 7. 代表作品のカード → 作品の詳細（カードの画像が詳細へ移る遷移）
  await d.mark("toCard", CARD);
  await d.moveTo(CARD, { offset: { x: 0.55, y: 0.35 } });
  await d.wait(0.5);
  await d.click("card");
  await d.wait(1.4);
  await d.mark("detail", "main");
  await d.wait(0.3);

  // 8. 詳細を一番下まで等倍でスクロールする。4 回に分け、そのたびにキャラクターが追いつく間をおく
  await d.moveTo({ x: 640, y: 420 }, { duration: 0.5 });
  await d.mark("down");
  for (let i = 0; i < 4; i++) {
    const p = d.pageInfo!;
    const rest = p.maxY - p.scrollY;
    await d.scroll(Math.ceil(rest / (4 - i)) + (i === 3 ? 40 : 0), 1.0);
    if (i < 3) await d.wait(0.5);
  }
  await d.mark("bottom");
  d.hide();

  // 9. 一番下：キャラクターが手を振って、終わりの一言を言う。言い終えてから少し見せて終える
  // 台詞は src/data/companion.ts の eventLines.end（どちらかを選ぶ）。1 文字ずつ出る
  const ENDS = ["最後まで見てくれてありがとう", "ここでおしまい"];
  if (!(await d.until((p) => !!p.say && ENDS.some((e) => e.startsWith(p.say)), 4)))
    throw new Error("終わりの一言が出ない");
  await d.mark("end", BUDDY);
  await d.until((p) => ENDS.includes(p.say), 3);
  await d.mark("said", BUDDY);
  await d.mark("footer", "footer [data-kume]");
  await d.wait(1.4);
  await d.mark("last");
}
