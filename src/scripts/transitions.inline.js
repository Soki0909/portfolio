// ページ間遷移の方向（戻る）と、一覧→詳細の共有要素の名前付け。
// pagereveal は最初の描画の前に発火するため、head でブロッキングに読み込む。
(() => {
  const refOf = (url) => {
    if (!url) return null;
    const m = new URL(url, location.href).pathname.match(/^\/(works|activities)\/([^/]+)$/);
    return m ? m[1] + "/" + m[2] : null;
  };
  const nameCard = (ref, on) => {
    const card = document.querySelector('[data-card][data-ref="' + CSS.escape(ref) + '"]');
    if (!card) return;
    const slug = ref.replace("/", "-");
    const title = card.querySelector("[data-card-title]");
    const cover = card.querySelector("[data-cover]");
    if (title) title.style.viewTransitionName = on ? "title-" + slug : "";
    if (cover) cover.style.viewTransitionName = on ? "cover-" + slug : "";
  };
  const isBack = (act) =>
    !!act &&
    act.navigationType === "traverse" &&
    act.from &&
    act.entry &&
    act.from.index >= 0 &&
    act.entry.index >= 0 &&
    act.entry.index < act.from.index;

  addEventListener("pageswap", (e) => {
    if (!e.viewTransition || !e.activation) return;
    const ref = refOf(e.activation.entry && e.activation.entry.url);
    if (ref) nameCard(ref, true);
    if (isBack(e.activation)) e.viewTransition.types.add("back");
  });

  addEventListener("pagereveal", (e) => {
    if (!e.viewTransition) return;
    const act = window.navigation && navigation.activation;
    if (isBack(act)) e.viewTransition.types.add("back");
    const ref = refOf(act && act.from && act.from.url);
    if (ref) {
      // 新しいページの DOM がそろってから名前を付ける
      const apply = () => nameCard(ref, true);
      if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", apply, { once: true });
      else apply();
      e.viewTransition.finished.finally(() => nameCard(ref, false));
    }
  });
})();
