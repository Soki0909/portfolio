/**
 * 操作シナリオ（v4。v3 は #352、v2 は #344）。秒数は実際の時間。編集で早送り・コマの差し替えはしない。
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
/** Home をスクロールする量（px）と、流す速さ（px/秒）。詳細ページの流す速さ */
const HOME_SCROLL = 600;
const HOME_SPEED = 300;
const DETAIL_SPEED = 520;
/** 詳細の一番下の手前で減速する長さ（秒） */
const END_EASE = 2.0;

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

  // 4. Home を一定の速さで流れるようにスクロールする。キャラクターが跳び移りながらついてくる。
  //    スクロールしているあいだは拾わず、止まった時点で見えている「代表作品」の箱を拾いに行く
  await d.moveTo({ x: 700, y: 430 }, { duration: 0.6 });
  await d.mark("scroll");
  await d.glide(HOME_SCROLL, HOME_SCROLL / HOME_SPEED, 0.5);
  await d.mark("scrolled");

  // 5. 持ち替え：止まると、置いてある物へ走って跳んで行き、持ち替える。カーソルは動かさずに待つ
  const before = d.pageInfo?.holding;
  if (!(await d.until((p) => p.holding !== before, 6))) throw new Error("持ち替えなかった");
  await d.mark("swap", BUDDY);
  await d.wait(0.9);

  // 6. キャラクターを掴んで、次に開く作品のカードの上へ運ぶ（掴んで好きな所へ動かせる）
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
  // 押したらすぐ真上へ持ち上げる。サイトは押して 6px 動かすと掴む（押したまま待つと 0.32 秒後）
  await d.press();
  await d.wait(0.05);
  await d.moveTo({ x: d.cursor.x, y: d.cursor.y - 30 }, { duration: 0.3, bow: 0 });
  await d.wait(0.3);
  const card = await d.rect(CARD);
  await d.mark("carry", CARD);
  await d.moveTo({ x: card.x + card.width * 0.5, y: card.y - 30 }, { duration: 1.2 });
  await d.wait(0.2);
  await d.release();
  await d.mark("drop", BUDDY);
  await d.wait(1.0);

  // 7. そのカードを押す → 作品の詳細（カードの画像が詳細へ移る遷移）
  await d.mark("toCard", CARD);
  await d.moveTo(CARD, { offset: { x: 0.55, y: 0.45 } });
  await d.wait(0.4);
  await d.click("card");
  await d.wait(1.3);
  await d.mark("detail", "main");

  // 8. 詳細を、一定の速さで一番下まで流す。キャラクターが跳び移りながらついてくる。
  //    一番下の手前は長くゆっくり減速し、そのあいだにキャラクターがフッターまで降りきる。
  //    サイトは、一番下に着いてキャラクターが立ち止まると終わりの一言を言う
  await d.moveTo({ x: 640, y: 420 }, { duration: 0.5 });
  await d.mark("down");
  const p = d.pageInfo!;
  const rest = p.maxY - p.scrollY + 40;
  // 等速の部分が DETAIL_SPEED になる長さ（加減速の部分は平均して半分の速さ）
  await d.glide(rest, rest / DETAIL_SPEED + (0.6 + END_EASE) / 2, 0.6, END_EASE);
  await d.mark("bottom");
  d.hide();

  // 9. 一番下：キャラクターが手を振って、終わりの一言を言う。言い終えてから少し見せて終える
  // 台詞は src/data/companion.ts の eventLines.end。「最後まで見てくれてありがとう」を使う（乱数の種で選ぶ）
  const END = "最後まで見てくれてありがとう";
  const OTHER = "ここでおしまい";
  if (!(await d.until((p) => !!p.say && (END.startsWith(p.say) || OTHER.startsWith(p.say)), 5)))
    throw new Error("終わりの一言が出ない");
  if (!END.startsWith(d.pageInfo!.say) && process.env["DEMO_ANY_END"] !== "1")
    throw new Error(`終わりの一言が「${OTHER}」になった（DEMO_SEED を変える）`);
  await d.mark("end", BUDDY);
  await d.until((p) => p.say === END, 3);
  await d.mark("said", BUDDY);
  await d.mark("footer", "footer [data-kume]");
  await d.wait(1.4);
  await d.mark("last");
}
