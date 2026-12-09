// 配色（#172）。head に直接埋め込み、最初の描画の前に当てる（白い画面が一瞬出ないように）。
// - 保存した選択（ライト・ダーク）を html の data-theme に。自動（保存なし）は data-theme なしで OS に従う
// - data-theme-pref に選択（auto / light / dark）を置き、切り替えのアイコンと説明に使う
// - theme-color（ブラウザの枠の色）も選択に合わせる。自動のときは media 付きの既定値に戻す
// - 先読みした /home の表示（prerenderingchange）、戻る・進む（pageshow）、別のタブでの変更（storage）でも当て直す
// 切り替えの操作は scripts/theme.ts。保存の名前と色は両方で同じにする。
(() => {
  const KEY = "kume-theme";
  const BG = { light: "#ffffff", dark: "#121212" };
  const root = document.documentElement;
  const apply = () => {
    let pref = "auto";
    try {
      const v = localStorage.getItem(KEY);
      if (v === "light" || v === "dark") pref = v;
    } catch {
      /* 保存が使えなくても自動で表示する */
    }
    if (pref === "auto") delete root.dataset.theme;
    else root.dataset.theme = pref;
    root.dataset.themePref = pref;
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
      m.content = pref === "auto" ? m.dataset.default : BG[pref];
    }
    dispatchEvent(new Event("kume-theme"));
  };
  apply();
  window.__kumeTheme = apply;
  addEventListener("pageshow", apply);
  addEventListener("storage", (e) => {
    if (e.key === KEY) apply();
  });
  document.addEventListener("prerenderingchange", apply);
})();
