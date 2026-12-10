/**
 * 配色の切り替え（components/ThemeSwitch.astro・入口、#172・#210）。
 * - ワンタップでダーク⇔ライトを切り替える。既定（保存なし）は OS の設定に従う
 * - 選んだ配色が OS の設定と同じなら保存を消し、OS に従う状態に戻す（2 回押せば既定に戻る）
 * - 押した位置から円が広がって新しい配色に変わる（View Transitions。入口の反転と同じ動き）
 * 保存した値は head の theme.inline.js（window.__kumeTheme）が描画の前に当てる。保存の名前は両方で同じにする。
 */
const KEY = "kume-theme";
type Theme = "light" | "dark";
const os = matchMedia("(prefers-color-scheme: dark)");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
/** 円が広がる時間と緩急（入口の反転と同じ） */
const WAVE_MS = 820;
const WAVE_EASE = "cubic-bezier(0.33, 0, 0.12, 1)";

declare global {
  interface Window {
    __kumeTheme?: () => void;
  }
}

/** いま見えている配色 */
export const isDark = (): boolean => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : os.matches;
};

const sync = () => {
  const dark = isDark();
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-theme-button]")) {
    b.setAttribute("aria-pressed", String(dark));
  }
};

const commit = (next: Theme) => {
  const root = document.documentElement;
  try {
    if (next === (os.matches ? "dark" : "light")) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // 保存できないときは、このページだけに当てる
    root.dataset.theme = next;
    sync();
    return;
  }
  window.__kumeTheme?.();
};

type VT = { ready: Promise<void>; finished: Promise<void> };

/**
 * 配色を切り替える。x・y（画面上の位置）から円を広げる。
 * View Transitions がない・動きを減らす設定のときは、その場で切り替える
 */
export function toggleTheme(x = innerWidth / 2, y = innerHeight / 2): void {
  const next: Theme = isDark() ? "light" : "dark";
  const doc = document as Document & {
    startViewTransition?: (arg: { update: () => void; types: string[] }) => VT;
  };
  if (!doc.startViewTransition || reduce.matches) {
    commit(next);
    return;
  }
  let vt: VT;
  try {
    vt = doc.startViewTransition({ update: () => commit(next), types: ["theme"] });
  } catch {
    commit(next);
    return;
  }
  const r = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
  vt.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: WAVE_MS, easing: WAVE_EASE, pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {
      /* 途中で次の切り替えが始まったときなど。配色はもう替わっている */
    });
}

export function initThemeSwitch(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-theme-button]")) {
    b.addEventListener("click", () => {
      const r = b.getBoundingClientRect();
      toggleTheme(r.left + r.width / 2, r.top + r.height / 2);
    });
  }
  addEventListener("kume-theme", sync);
  os.addEventListener("change", sync);
  sync();
}
