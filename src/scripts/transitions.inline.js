// ページ間遷移の種類（戻る・入口から）と、一覧と詳細で共有するカバーの名前付け。
// pagereveal は最初の描画の前に発火するため、head でブロッキングに読み込む。
(() => {
  const refOf = (url) => {
    if (!url) return null;
    const m = new URL(url, location.href).pathname.match(/^\/(works|activities)\/([^/]+)$/);
    return m ? m[1] + "/" + m[2] : null;
  };
  const pathOf = (url) => (url ? new URL(url, location.href).pathname : "");
  /** 一覧のカードのカバーに、詳細の画像と同じ名前を付ける（付いたら true） */
  const nameCover = (ref, on) => {
    const card = document.querySelector('[data-card][data-ref="' + CSS.escape(ref) + '"]');
    const cover = card && card.querySelector("[data-cover]");
    if (!cover) return false;
    cover.style.viewTransitionName = on ? "cover-" + ref.replace("/", "-") : "";
    cover.style.viewTransitionClass = on ? "cover" : "";
    return true;
  };
  const isBack = (act) =>
    !!act &&
    act.navigationType === "traverse" &&
    act.from &&
    act.entry &&
    act.from.index >= 0 &&
    act.entry.index >= 0 &&
    act.entry.index < act.from.index;

  const addTypes = (vt, from, back, to) => {
    if (back) vt.types.add("back");
    if (pathOf(from) === "/") vt.types.add("entrance");
    else if (pathOf(to) === "/") vt.types.add("exit");
  };
  /** ヘッダーのロゴに、入口の大きなロゴと同じ名前を付ける（入口から来たとき、ロゴがつながる）。
   *  入口へ戻るときは名前を付けない（入口のロゴは部品から組み上がる） */
  const nameLogo = (vt) => {
    const logo = document.querySelector("[data-site-header] .brand-logo");
    if (!logo) return;
    logo.style.viewTransitionName = "kume-logo";
    vt.finished.finally(() => (logo.style.viewTransitionName = ""));
  };

  // 古いページ側（一覧から詳細へ移る直前）
  addEventListener("pageswap", (e) => {
    if (!e.viewTransition || !e.activation) return;
    const to = e.activation.entry && e.activation.entry.url;
    addTypes(e.viewTransition, location.href, isBack(e.activation), to);
    const ref = refOf(to);
    if (ref) nameCover(ref, true);
  });

  // 相棒（scripts/companion.ts）が、遷移が終わってから動き出すための合図
  window.__pageReveal = new Promise((resolve) =>
    addEventListener("pagereveal", (e) => resolve(e.viewTransition), { once: true }),
  );

  // 新しいページ側。render-blocking（#page-end）のため、ここでは DOM がそろっている
  addEventListener("pagereveal", (e) => {
    if (!e.viewTransition) return;
    const act = window.navigation && navigation.activation;
    const from = act && act.from && act.from.url;
    addTypes(e.viewTransition, from, isBack(act), location.href);
    // 入口から：入口の大きなロゴ（kume-logo）がヘッダーのロゴの位置へ移る
    if (pathOf(from) === "/") nameLogo(e.viewTransition);
    // 詳細の画像が最初の画面の外（スマホなど）にあるときは、カバーを移さず画面ごと切り替える
    const dc = document.querySelector("[data-detail-cover]");
    if (dc) {
      if (dc.getBoundingClientRect().top > innerHeight * 0.85) dc.style.viewTransitionName = "none";
    }
    const ref = refOf(from);
    if (ref && nameCover(ref, true)) {
      e.viewTransition.finished.finally(() => nameCover(ref, false));
    }
  });
})();
