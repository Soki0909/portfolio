// ページ間遷移の種類（戻る・詳細へ・入口から）と、一覧→詳細で共有するカバーの名前付け。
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

  const addTypes = (vt, from, to, back) => {
    if (back) vt.types.add("back");
    if (pathOf(from) === "/") vt.types.add("entrance");
  };

  // 古いページ側（一覧から詳細へ移る直前）
  addEventListener("pageswap", (e) => {
    if (!e.viewTransition || !e.activation) return;
    const to = e.activation.entry && e.activation.entry.url;
    addTypes(e.viewTransition, location.href, to, isBack(e.activation));
    const ref = refOf(to);
    if (ref && nameCover(ref, true)) e.viewTransition.types.add("detail");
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
    addTypes(e.viewTransition, from, location.href, isBack(act));
    // 入口から：入口の大きなロゴ（kume-logo）がヘッダーのロゴの位置へ移る
    if (pathOf(from) === "/") {
      const logo = document.querySelector("[data-site-header] .brand-logo");
      if (logo) {
        logo.style.viewTransitionName = "kume-logo";
        e.viewTransition.finished.finally(() => (logo.style.viewTransitionName = ""));
      }
    }
    // 詳細の画像が最初の画面の外（スマホなど）にあるときは、カバーを移さず画面ごと切り替える
    const dc = document.querySelector("[data-detail-cover]");
    if (dc) {
      if (dc.getBoundingClientRect().top > innerHeight * 0.85) dc.style.viewTransitionName = "none";
      else e.viewTransition.types.add("detail");
    }
    const ref = refOf(from);
    if (ref && nameCover(ref, true)) {
      e.viewTransition.types.add("detail");
      e.viewTransition.finished.finally(() => nameCover(ref, false));
    }
  });
})();
