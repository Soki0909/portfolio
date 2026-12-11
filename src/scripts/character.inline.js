// キャラクターの表示（#264）。head に直接埋め込み、最初の描画の前に当てる（消したキャラクターが一瞬出ないように）。
// - 消すと選んだら html に data-character="off"。既定（保存なし）は表示する
// - 戻る・進む（pageshow）、先読みした /home の表示（prerenderingchange）、別のタブでの変更（storage）でも当て直す
// 切り替えの操作は scripts/character.ts、動きの停止と再開は scripts/companion.ts。保存の名前は同じにする。
(() => {
  const KEY = "kume-character";
  const root = document.documentElement;
  const apply = () => {
    let off = false;
    try {
      off = localStorage.getItem(KEY) === "off";
    } catch {
      /* 保存が使えなくても表示する */
    }
    if (off) root.dataset.character = "off";
    else delete root.dataset.character;
    dispatchEvent(new Event("kume-character"));
  };
  apply();
  window.__kumeCharacter = apply;
  addEventListener("pageshow", apply);
  addEventListener("storage", (e) => {
    if (e.key === KEY) apply();
  });
  document.addEventListener("prerenderingchange", apply);
})();
