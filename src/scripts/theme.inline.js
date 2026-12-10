// 配色（#172・#210）。head に直接埋め込み、最初の描画の前に当てる（白い画面が一瞬出ないように）。
// - 保存した配色（ライト・ダーク）を html の data-theme に。保存がなければ data-theme なしで OS に従う
// - theme-color（ブラウザの枠の色）も配色に合わせる。保存がないときは media 付きの既定値に戻す
// - 先読みした /home の表示（prerenderingchange）、戻る・進む（pageshow）、別のタブでの変更（storage）でも当て直す
// 切り替えの操作は scripts/theme.ts。保存の名前と色は両方で同じにする。
(() => {
  const KEY = "kume-theme";
  const BG = { light: "#ffffff", dark: "#121212" };
  const root = document.documentElement;
  const apply = () => {
    let pref = "";
    try {
      const v = localStorage.getItem(KEY);
      if (v === "light" || v === "dark") pref = v;
    } catch {
      /* 保存が使えなくても OS の設定で表示する */
    }
    if (pref) root.dataset.theme = pref;
    else delete root.dataset.theme;
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
      m.content = pref ? BG[pref] : m.dataset.default;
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
