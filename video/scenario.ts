/**
 * 操作シナリオ（#336）。秒数は実際の時間。編集で早送り・コマの差し替えはしない。
 */
import type { Director } from "./record/director.ts";

export const SITE = "https://9me.dev";

export async function scenario(d: Director) {
  // 1. 入口：ロゴが部品から組み上がる
  await d.open(`${SITE}/`);
  await d.mark("entrance", "[data-logo-wrap]");
  await d.wait(2.0);

  // 2. ロゴの横の余白を押すと、部品が飛び出して文字がほどける
  const logo = await d.rect("[data-logo-wrap]");
  await d.moveTo({ x: logo.x - 70, y: logo.y + logo.height * 0.35 });
  await d.click("burst1");
  await d.wait(0.45);
  await d.moveTo({ x: logo.x + logo.width + 60, y: logo.y + logo.height * 0.7 }, { duration: 0.7 });
  await d.click("burst2");
  await d.wait(0.7);

  // 3. Open へ（ホバーで反転）→ クリック
  await d.moveTo("[data-entrance-link]", { duration: 0.75 });
  await d.wait(0.35);
  await d.click("open");

  // 4. View Transition でロゴがヘッダーへ移り、Home が組み上がる
  await d.wait(1.0);
  await d.mark("home", "main");

  // 5. キャラクターを掴んで、ロゴの上へ運ぶ
  const hop = "[data-companion] [data-buddy-hop]";
  // 歩いていても追いかけて掴む（毎コマ位置を測り直す）。外れたら追い直す
  await d.moveTo(hop, { track: true, duration: 0.7, offset: { x: 0.5, y: 0.6 } });
  for (let i = 0; i < 4 && !(await d.isOver("[data-companion]")); i++) {
    await d.moveTo(hop, { track: true, duration: 0.2, offset: { x: 0.5, y: 0.6 } });
  }
  if (!(await d.isOver("[data-companion]"))) throw new Error("キャラクターを掴めない位置にいる");
  await d.mark("grab", hop);
  await d.press();
  await d.wait(0.4);
  const big = await d.rect("main [data-kume]");
  await d.moveTo({ x: big.x + big.width * 0.62, y: big.y - 30 }, { duration: 0.9, bow: 0.15 });
  await d.wait(0.15);
  await d.release();
  await d.mark("drop", hop);
  await d.wait(0.9);

  // 6. 下へスクロールし、代表作品のカードにホバー
  await d.moveTo({ x: 900, y: 520 }, { duration: 0.6 });
  await d.mark("scroll");
  await d.scroll(430, 1.4);
  await d.wait(0.5);
  const card = 'main article[data-card]:has(a[href="/works/recooplay"])';
  await d.mark("cards", card);
  await d.moveTo(card, { duration: 0.7, offset: { x: 0.55, y: 0.3 } });
  await d.wait(0.7);
  await d.click("card");

  // 7. 作品の詳細
  await d.wait(1.3);
  await d.mark("detail", "main");

  // 8. ダークモード
  await d.moveTo("[data-theme-button]", { duration: 0.8 });
  await d.wait(0.3);
  await d.click("theme");
  await d.wait(1.1);

  // 9. ヘッダーのロゴで Home へ戻る（ダークのまま、ロゴと眼鏡が組み上がる）
  await d.moveTo(".site-header a.brand", { duration: 0.8 });
  await d.wait(0.25);
  await d.click("back");
  await d.wait(0.7);
  d.hide();
  await d.wait(2.0);
  await d.mark("end");
}
