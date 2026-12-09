/**
 * 詳細ページの「画像」：押すとページの上で大きく見る（#197）。
 * JS が動かないときや、新しいタブで開く操作（Ctrl・⌘・中ボタン）では、画像ファイルをそのまま開く。
 * ← → で前後の画像へ、Esc・枠の外・「閉じる」で閉じ、押した画像へフォーカスを戻す。
 */
export function initViewer(): void {
  const dialog = document.querySelector<HTMLDialogElement>("[data-viewer]");
  const links = [
    ...document.querySelectorAll<HTMLAnchorElement>("[data-gallery] [data-viewer-src]"),
  ];
  if (!dialog || links.length === 0) return;
  const img = dialog.querySelector<HTMLImageElement>("[data-viewer-img]")!;
  const caption = dialog.querySelector<HTMLElement>("[data-viewer-caption]")!;
  const count = dialog.querySelector<HTMLElement>("[data-viewer-count]")!;
  dialog.classList.toggle("is-single", links.length === 1);
  let index = 0;

  const show = (i: number) => {
    index = (i + links.length) % links.length;
    const a = links[index]!;
    img.src = a.dataset.viewerSrc!;
    img.width = Number(a.dataset.viewerWidth);
    img.height = Number(a.dataset.viewerHeight);
    const text = a.querySelector("img")?.alt ?? "";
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
    }),
  );
  dialog.querySelector("[data-viewer-prev]")?.addEventListener("click", () => show(index - 1));
  dialog.querySelector("[data-viewer-next]")?.addEventListener("click", () => show(index + 1));
  dialog.querySelector("[data-viewer-close]")?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") show(index - 1);
    else if (e.key === "ArrowRight") show(index + 1);
  });
  dialog.addEventListener("close", () => links[index]?.focus());
}
