/**
 * 配色の切り替え（components/ThemeSwitch.astro、#172）。
 * 選択を保存し、head の theme.inline.js（window.__kumeTheme）で当て直す。
 * ボタンの押下状態と、切り替えボタンの読み上げ名（いまの配色）をそろえる。
 */
const KEY = "kume-theme";
type Pref = "auto" | "light" | "dark";
const LABEL: Record<Pref, string> = { auto: "自動", light: "ライト", dark: "ダーク" };
const dark = matchMedia("(prefers-color-scheme: dark)");

declare global {
  interface Window {
    __kumeTheme?: () => void;
  }
}

const pref = (): Pref => {
  const v = document.documentElement.dataset.themePref;
  return v === "light" || v === "dark" ? v : "auto";
};

const sync = () => {
  const p = pref();
  const now = p === "auto" ? (dark.matches ? "ダーク" : "ライト") : LABEL[p];
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-theme-choice]")) {
    b.setAttribute("aria-pressed", String(b.dataset.themeChoice === p));
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-theme-button]")) {
    b.setAttribute("aria-label", `配色：${LABEL[p]}${p === "auto" ? `（いまは${now}）` : ""}`);
  }
};

export function initThemeSwitch(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-theme-choice]")) {
    b.addEventListener("click", () => {
      // 選んだら選択肢を閉じる
      b.closest<HTMLElement>("[popover]")?.hidePopover();
      const next = (b.dataset.themeChoice ?? "auto") as Pref;
      try {
        if (next === "auto") localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, next);
      } catch {
        // 保存できないときは、このページだけに当てる
        const root = document.documentElement;
        if (next === "auto") delete root.dataset.theme;
        else root.dataset.theme = next;
        root.dataset.themePref = next;
        sync();
        return;
      }
      window.__kumeTheme?.();
    });
  }
  addEventListener("kume-theme", sync);
  dark.addEventListener("change", sync);
  sync();
}
