/**
 * 入口の振る舞い。
 * - ロゴ：部品から組み上がる（同じタブで 2 回目以降は短く）
 * - 画面のどこを押しても /home へ進む（リンクの押せる範囲を画面全体に広げている）。Enter キーでも進む
 * - 移るときの動き（ロゴがヘッダーの位置へ移り、本編が降りてくる）はページ間の遷移で行う（global.css の entrance）
 */
import { assemblePieces } from "./site";

export function initEntrance() {
  const link = document.querySelector<HTMLAnchorElement>("[data-entrance-link]");
  const logo = document.querySelector<SVGSVGElement>("[data-logo-wrap] [data-kume]");
  if (!link || !logo) return;

  const seen = (() => {
    try {
      return sessionStorage.getItem("kume-entered") === "1";
    } catch {
      return false;
    }
  })();
  assemblePieces(
    logo,
    seen ? { duration: 560, stagger: 12 } : { delay: 200, duration: 900, stagger: 36 },
  );

  const leave = () => {
    try {
      sessionStorage.setItem("kume-entered", "1");
    } catch {
      /* 保存できなくても続ける */
    }
    // 組み上がりの途中なら終わらせ、完成した形で移す
    for (const a of logo.getAnimations({ subtree: true })) a.finish();
  };
  link.addEventListener("click", leave);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // リンク等にフォーカスがあるときはブラウザ標準の動作（click）に任せる
    if (event.target instanceof Element && event.target.closest("a, button, input, textarea"))
      return;
    leave();
    location.assign(link.href);
  });
}
