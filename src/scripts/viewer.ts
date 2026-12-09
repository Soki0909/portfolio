/**
 * 画像の拡大表示（components/ImageViewer.astro、#197・#205）。
 * - `[data-viewer-src]` のリンクを押すと、ページの上に重ねて大きく見せる（ページは移らない）
 * - × ・暗い所（画像とボタン以外）・Esc・ブラウザの「戻る」で閉じ、押した画像へフォーカスを戻す
 * - 開いているあいだは後ろのページをスクロールさせない（ImageViewer の CSS）
 * - ← → キーと左右のボタンで前後の画像へ
 * JS が動かないときや、新しいタブで開く操作（Ctrl・⌘・Shift・中ボタン）では、画像ファイルをそのまま開く。
 */
export function initViewer(): void {
  const dialog = document.querySelector<HTMLDialogElement>("[data-viewer]");
  const links = [...document.querySelectorAll<HTMLAnchorElement>("a[data-viewer-src]")];
  if (!dialog || links.length === 0) return;
  const img = dialog.querySelector<HTMLImageElement>("[data-viewer-img]")!;
  const caption = dialog.querySelector<HTMLElement>("[data-viewer-caption]")!;
  const count = dialog.querySelector<HTMLElement>("[data-viewer-count]")!;
  dialog.classList.toggle("is-single", links.length === 1);
  let index = 0;
  /** 開いたときに履歴を 1 つ積んだか。スマホの「戻る」で、ページを離れずに拡大表示だけを閉じるため */
  let pushed = false;

  const show = (i: number) => {
    index = (i + links.length) % links.length;
    const a = links[index]!;
    img.src = a.dataset.viewerSrc!;
    img.width = Number(a.dataset.viewerWidth);
    img.height = Number(a.dataset.viewerHeight);
    const text = a.dataset.viewerAlt ?? a.querySelector("img")?.alt ?? "";
    img.alt = text;
    caption.textContent = text;
    count.textContent = `${index + 1} / ${links.length}`;
  };

  links.forEach((a, i) =>
    a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      show(i);
      dialog.showModal();
      history.pushState({ viewer: true }, "");
      pushed = true;
    }),
  );
  dialog.querySelector("[data-viewer-prev]")?.addEventListener("click", () => show(index - 1));
  dialog.querySelector("[data-viewer-next]")?.addEventListener("click", () => show(index + 1));
  dialog.querySelector("[data-viewer-close]")?.addEventListener("click", () => dialog.close());
  // 暗い所（画像・説明・ボタン以外）を押したら閉じる
  dialog.addEventListener("click", (e) => {
    const t = e.target as Element;
    if (!t.closest("img, figcaption, button")) dialog.close();
  });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") show(index - 1);
    else if (e.key === "ArrowRight") show(index + 1);
  });
  window.addEventListener("popstate", () => {
    if (!dialog.open) return;
    pushed = false;
    dialog.close();
  });
  dialog.addEventListener("close", () => {
    // × ・Esc などで閉じたときは、開いたときに積んだ履歴を戻しておく
    if (pushed) {
      pushed = false;
      history.back();
    }
    links[index]?.focus({ preventScroll: true });
  });
}
